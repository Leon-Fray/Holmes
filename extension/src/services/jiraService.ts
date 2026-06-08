import * as vscode from 'vscode';
import {
  JiraConfig,
  JiraIssueResponse,
  JiraTicket,
} from '../types/jira';
import {
  fieldToText,
  isValidTicketKey,
  normalizeTicketKey,
  parseDescriptionSections,
} from './jiraAdfParser';

const JIRA_TOKEN_KEY = 'holmes.jira.apiToken';

export async function getJiraApiToken(
  context: vscode.ExtensionContext
): Promise<string | undefined> {
  return context.secrets.get(JIRA_TOKEN_KEY);
}

export async function setJiraApiToken(
  context: vscode.ExtensionContext,
  token: string
): Promise<void> {
  await context.secrets.store(JIRA_TOKEN_KEY, token);
}

export async function promptForJiraCredentials(
  context: vscode.ExtensionContext
): Promise<void> {
  const config = vscode.workspace.getConfiguration('holmes.jira');
  const baseUrl = await vscode.window.showInputBox({
    prompt: 'Jira site URL (e.g. https://yourorg.atlassian.net)',
    value: config.get<string>('baseUrl', ''),
    ignoreFocusOut: true,
  });
  if (baseUrl === undefined) return;

  const email = await vscode.window.showInputBox({
    prompt: 'Atlassian account email',
    value: config.get<string>('email', ''),
    ignoreFocusOut: true,
  });
  if (email === undefined) return;

  const existing = await getJiraApiToken(context);
  const token = await vscode.window.showInputBox({
    prompt: 'Jira API token (create at id.atlassian.com/manage-profile/security/api-tokens)',
    password: true,
    value: existing ? '••••••••' : '',
    ignoreFocusOut: true,
  });
  if (token === undefined) return;

  await config.update('baseUrl', baseUrl.trim().replace(/\/$/, ''), vscode.ConfigurationTarget.Global);
  await config.update('email', email.trim(), vscode.ConfigurationTarget.Global);
  if (token && token !== '••••••••') {
    await setJiraApiToken(context, token);
  }

  vscode.window.showInformationMessage('Holmes Jira credentials saved.');
}

export function getJiraConfig(
  context: vscode.ExtensionContext,
  apiToken?: string
): JiraConfig | null {
  const config = vscode.workspace.getConfiguration('holmes.jira');
  const baseUrl = config.get<string>('baseUrl', '').trim().replace(/\/$/, '');
  const email = config.get<string>('email', '').trim();

  if (!baseUrl || !email || !apiToken) {
    return null;
  }

  return {
    baseUrl,
    email,
    apiToken,
    acceptanceCriteriaField: config.get<string>('acceptanceCriteriaField') || undefined,
    technicalRequirementsField: config.get<string>('technicalRequirementsField') || undefined,
  };
}

export async function isJiraConfigured(context: vscode.ExtensionContext): Promise<boolean> {
  const token = await getJiraApiToken(context);
  return getJiraConfig(context, token) !== null;
}

export async function importJiraTicket(
  context: vscode.ExtensionContext,
  ticketKeyInput: string
): Promise<JiraTicket> {
  const ticketKey = normalizeTicketKey(ticketKeyInput);
  if (!isValidTicketKey(ticketKey)) {
    throw new Error(`Invalid Jira ticket key "${ticketKeyInput}". Expected format: PROJ-123`);
  }

  const apiToken = await getJiraApiToken(context);
  const jiraConfig = getJiraConfig(context, apiToken);
  if (!jiraConfig) {
    throw new Error(
      'Jira is not configured. Run "Holmes: Configure Jira" and set base URL, email, and API token.'
    );
  }

  const issue = await fetchIssue(jiraConfig, ticketKey);
  return mapIssueToTicket(issue, jiraConfig);
}

async function fetchIssue(config: JiraConfig, ticketKey: string): Promise<JiraIssueResponse> {
  const fields = [
    'summary',
    'description',
    'status',
    'labels',
    'issuetype',
    'priority',
    'parent',
  ];
  if (config.acceptanceCriteriaField) {
    fields.push(config.acceptanceCriteriaField);
  }
  if (config.technicalRequirementsField) {
    fields.push(config.technicalRequirementsField);
  }

  const url = `${config.baseUrl}/rest/api/3/issue/${ticketKey}?fields=${fields.join(',')}`;
  const auth = Buffer.from(`${config.email}:${config.apiToken}`).toString('base64');

  const response = await fetch(url, {
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(30_000),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Jira authentication failed. Check email, API token, and site URL.');
  }
  if (response.status === 404) {
    throw new Error(`Jira ticket "${ticketKey}" was not found or you do not have access.`);
  }
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Jira request failed (${response.status}): ${body.slice(0, 200)}`);
  }

  return (await response.json()) as JiraIssueResponse;
}

function mapIssueToTicket(issue: JiraIssueResponse, config: JiraConfig): JiraTicket {
  const fields = issue.fields;
  const descriptionText = fieldToText(fields.description);
  const parsed = parseDescriptionSections(descriptionText);

  const customAc = config.acceptanceCriteriaField
    ? fieldToText(fields[config.acceptanceCriteriaField])
    : '';
  const customTech = config.technicalRequirementsField
    ? fieldToText(fields[config.technicalRequirementsField])
    : '';

  const acceptanceCriteria = customAc || parsed.acceptanceCriteria;
  const technicalRequirements = customTech || parsed.technicalRequirements;

  const summary = fields.summary ?? issue.key;
  const bodyForStory = parsed.body || descriptionText;
  const userStory = bodyForStory
    ? `${summary}\n\n${bodyForStory}`.trim()
    : summary;

  return {
    key: issue.key,
    summary,
    description: descriptionText,
    userStory,
    acceptanceCriteria,
    technicalRequirements,
    status: fields.status?.name ?? 'Unknown',
    labels: fields.labels ?? [],
    issueType: fields.issuetype?.name ?? 'Unknown',
    priority: fields.priority?.name ?? 'Unknown',
    epicKey: fields.parent?.key,
    epicSummary: fields.parent?.fields?.summary,
  };
}

export async function importViaBackend(
  backendUrl: string,
  ticketKey: string,
  backendApiKey?: string
): Promise<JiraTicket> {
  const base = backendUrl.replace(/\/$/, '');
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (backendApiKey) {
    headers.Authorization = `Bearer ${backendApiKey}`;
  }

  const response = await fetch(
    `${base}/api/jira/${encodeURIComponent(normalizeTicketKey(ticketKey))}`,
    { headers, signal: AbortSignal.timeout(30_000) }
  );

  const body = (await response.json()) as { ticket?: JiraTicket; error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? `Backend Jira import failed (${response.status}).`);
  }
  if (!body.ticket) {
    throw new Error('Backend returned an empty Jira ticket.');
  }
  return body.ticket;
}

import { JiraConfig, JiraIssueResponse, JiraTicket } from '../types/jira';
import {
  fieldToText,
  isValidTicketKey,
  normalizeTicketKey,
  parseDescriptionSections,
} from './jiraAdfParser';

export function getJiraConfigFromEnv(): JiraConfig | null {
  const baseUrl = (process.env.JIRA_BASE_URL ?? '').trim().replace(/\/$/, '');
  const email = (process.env.JIRA_EMAIL ?? '').trim();
  const apiToken = (process.env.JIRA_API_TOKEN ?? '').trim();

  if (!baseUrl || !email || !apiToken) {
    return null;
  }

  return {
    baseUrl,
    email,
    apiToken,
    acceptanceCriteriaField: process.env.JIRA_ACCEPTANCE_CRITERIA_FIELD || undefined,
    technicalRequirementsField: process.env.JIRA_TECHNICAL_REQUIREMENTS_FIELD || undefined,
  };
}

export async function importJiraTicket(
  config: JiraConfig,
  ticketKeyInput: string
): Promise<JiraTicket> {
  const ticketKey = normalizeTicketKey(ticketKeyInput);
  if (!isValidTicketKey(ticketKey)) {
    throw new Error(`Invalid Jira ticket key "${ticketKeyInput}". Expected format: PROJ-123`);
  }

  const issue = await fetchIssue(config, ticketKey);
  return mapIssueToTicket(issue, config);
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
  if (config.acceptanceCriteriaField) fields.push(config.acceptanceCriteriaField);
  if (config.technicalRequirementsField) fields.push(config.technicalRequirementsField);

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
    throw new Error('Jira authentication failed. Check JIRA_EMAIL, JIRA_API_TOKEN, and JIRA_BASE_URL.');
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

  const summary = fields.summary ?? issue.key;
  const bodyForStory = parsed.body || descriptionText;
  const userStory = bodyForStory ? `${summary}\n\n${bodyForStory}`.trim() : summary;

  return {
    key: issue.key,
    summary,
    description: descriptionText,
    userStory,
    acceptanceCriteria: customAc || parsed.acceptanceCriteria,
    technicalRequirements: customTech || parsed.technicalRequirements,
    status: fields.status?.name ?? 'Unknown',
    labels: fields.labels ?? [],
    issueType: fields.issuetype?.name ?? 'Unknown',
    priority: fields.priority?.name ?? 'Unknown',
    epicKey: fields.parent?.key,
    epicSummary: fields.parent?.fields?.summary,
  };
}

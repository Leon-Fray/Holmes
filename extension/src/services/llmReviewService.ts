import * as vscode from 'vscode';
import { ReviewRequest, ReviewResult } from '../types/review';
import { buildSystemPrompt, buildUserPrompt } from './promptBuilder';
import { getLlmEndpointConfig, promptForProvider } from './llmProvider';
import { normalizeReviewResult, RawReviewResult } from './statusRules';

const SECRET_KEY = 'holmes.apiKey';

export async function getApiKey(context: vscode.ExtensionContext): Promise<string | undefined> {
  return context.secrets.get(SECRET_KEY);
}

export async function setApiKey(
  context: vscode.ExtensionContext,
  key: string
): Promise<void> {
  await context.secrets.store(SECRET_KEY, key);
}

export async function clearApiKey(context: vscode.ExtensionContext): Promise<void> {
  await context.secrets.delete(SECRET_KEY);
}

export async function runLlmReview(
  context: vscode.ExtensionContext,
  request: ReviewRequest
): Promise<ReviewResult> {
  const apiKey = await getApiKey(context);
  if (!apiKey) {
    throw new Error('No API key configured. Set your key via Holmes: Configure API Key or use mock mode.');
  }

  const { baseUrl: apiBaseUrl, model } = getLlmEndpointConfig();
  const normalizedBaseUrl = apiBaseUrl.replace(/\/$/, '');

  const response = await fetch(`${apiBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: buildSystemPrompt() },
        { role: 'user', content: buildUserPrompt(request) },
      ],
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`LLM request failed (${response.status}): ${body.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('LLM returned an empty response.');
  }

  let parsed: RawReviewResult;
  try {
    parsed = JSON.parse(content) as RawReviewResult;
  } catch {
    throw new Error('LLM response was not valid JSON.');
  }

  return { ...normalizeReviewResult(parsed), isMock: false };
}

export async function promptForApiKey(
  context: vscode.ExtensionContext,
  options?: { skipProviderPrompt?: boolean }
): Promise<void> {
  if (!options?.skipProviderPrompt) {
    const provider = await promptForProvider();
    if (!provider) {
      return;
    }
  }

  const { label } = getLlmEndpointConfig();
  const existing = await getApiKey(context);
  const value = await vscode.window.showInputBox({
    prompt: `Enter your ${label} API key for Holmes`,
    password: true,
    value: existing ? '••••••••' : '',
    ignoreFocusOut: true,
  });

  if (value && value !== '••••••••') {
    await setApiKey(context, value);
    vscode.window.showInformationMessage(`Holmes ${label} API key saved securely.`);
  }
}

export async function selectLlmProvider(context: vscode.ExtensionContext): Promise<void> {
  const provider = await promptForProvider();
  if (!provider) {
    return;
  }

  const { label } = getLlmEndpointConfig();
  const choice = await vscode.window.showInformationMessage(
    `Holmes will use ${label} for AI reviews.`,
    'Configure API Key'
  );

  if (choice === 'Configure API Key') {
    await promptForApiKey(context, { skipProviderPrompt: true });
  }
}

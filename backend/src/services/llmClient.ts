import { ReviewRequest, ReviewResult } from '../types/review';
import { buildSystemPrompt, buildUserPrompt } from '../prompts/reviewPrompt';
import { normalizeReviewResult, RawReviewResult } from './statusRules';

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export async function runLlmReview(
  request: ReviewRequest,
  config: LlmConfig
): Promise<ReviewResult> {
  const baseUrl = config.baseUrl.replace(/\/$/, '');

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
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

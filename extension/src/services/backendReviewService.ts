import * as vscode from 'vscode';
import { ReviewRequest, ReviewResult } from '../types/review';

export async function runBackendReview(
  request: ReviewRequest,
  backendUrl: string,
  apiKey?: string
): Promise<ReviewResult> {
  const base = backendUrl.replace(/\/$/, '');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetch(`${base}/api/review`, {
    method: 'POST',
    headers,
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(130_000),
  });

  const body = (await response.json()) as {
    result?: ReviewResult;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(body.error ?? `Backend review failed (${response.status}).`);
  }

  if (!body.result) {
    throw new Error('Backend returned an empty review result.');
  }

  return body.result;
}

export function getBackendConfig(): { url: string; apiKey: string } {
  const config = vscode.workspace.getConfiguration('holmes');
  return {
    url: config.get<string>('backendUrl', '').trim(),
    apiKey: config.get<string>('backendApiKey', '').trim(),
  };
}

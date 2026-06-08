import * as vscode from 'vscode';
import { ReviewRequest, ReviewResult } from '../types/review';
import { generateMockReview } from './mockReviewService';
import { getApiKey, runLlmReview } from './llmReviewService';
import { getBackendConfig, runBackendReview } from './backendReviewService';

export class ReviewService {
  constructor(private readonly context: vscode.ExtensionContext) {}

  async runReview(request: ReviewRequest): Promise<ReviewResult> {
    const config = vscode.workspace.getConfiguration('holmes');
    const useMockWhenNoKey = config.get<boolean>('useMockWhenNoKey', true);
    const { url: backendUrl, apiKey: backendApiKey } = getBackendConfig();

    if (backendUrl) {
      return this.runViaBackend(request, backendUrl, backendApiKey, useMockWhenNoKey);
    }

    return this.runDirect(request, useMockWhenNoKey);
  }

  private async runViaBackend(
    request: ReviewRequest,
    backendUrl: string,
    backendApiKey: string,
    useMockWhenNoKey: boolean
  ): Promise<ReviewResult> {
    try {
      const result = await runBackendReview(request, backendUrl, backendApiKey || undefined);
      return {
        ...result,
        reviewedAt: result.reviewedAt ?? new Date().toISOString(),
        reviewType: request.reviewType,
        fileName: request.fileName,
        ticketId: request.ticketId,
      };
    } catch (err) {
      if (useMockWhenNoKey) {
        vscode.window.showWarningMessage(
          `Holmes backend review failed: ${(err as Error).message}. Falling back to mock review.`
        );
        return this.finalizeMock(request);
      }
      throw err;
    }
  }

  private async runDirect(
    request: ReviewRequest,
    useMockWhenNoKey: boolean
  ): Promise<ReviewResult> {
    const apiKey = await getApiKey(this.context);
    let result: ReviewResult;

    if (!apiKey) {
      if (!useMockWhenNoKey) {
        throw new Error(
          'No API key configured. Run "Holmes: Configure API Key", set holmes.backendUrl, or enable mock mode.'
        );
      }
      result = generateMockReview(request);
    } else {
      try {
        result = await runLlmReview(this.context, request);
      } catch (err) {
        if (useMockWhenNoKey) {
          vscode.window.showWarningMessage(
            `Holmes AI review failed: ${(err as Error).message}. Falling back to mock review.`
          );
          result = generateMockReview(request);
        } else {
          throw err;
        }
      }
    }

    return {
      ...result,
      reviewedAt: new Date().toISOString(),
      reviewType: request.reviewType,
      fileName: request.fileName,
      ticketId: request.ticketId,
    };
  }

  private finalizeMock(request: ReviewRequest): ReviewResult {
    const result = generateMockReview(request);
    return {
      ...result,
      reviewedAt: new Date().toISOString(),
      reviewType: request.reviewType,
      fileName: request.fileName,
      ticketId: request.ticketId,
    };
  }
}

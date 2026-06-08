import {
  ReviewHistoryEntry,
  ReviewRequest,
  ReviewResult,
  ReviewType,
} from '../types/review';
import { generateMockReview } from './mockReviewService';
import { runLlmReview } from './llmClient';
import { StorageService } from './storageService';

export interface ReviewServiceConfig {
  llmApiKey: string;
  llmBaseUrl: string;
  llmModel: string;
  useMockWhenNoKey: boolean;
}

export class ReviewService {
  constructor(
    private readonly config: ReviewServiceConfig,
    private readonly storage: StorageService
  ) {}

  async runReview(request: ReviewRequest): Promise<{
    result: ReviewResult;
    ledger: ReturnType<StorageService['getLedger']>;
  }> {
    this.validateRequest(request);

    let result: ReviewResult;

    if (!this.config.llmApiKey) {
      if (!this.config.useMockWhenNoKey) {
        throw new Error('No LLM API key configured and mock mode is disabled.');
      }
      result = generateMockReview(request);
    } else {
      try {
        result = await runLlmReview(request, {
          apiKey: this.config.llmApiKey,
          baseUrl: this.config.llmBaseUrl,
          model: this.config.llmModel,
        });
      } catch (err) {
        if (this.config.useMockWhenNoKey) {
          result = generateMockReview(request);
          result.summary = `LLM review failed (${(err as Error).message}). Mock results shown. ${result.summary}`;
        } else {
          throw err;
        }
      }
    }

    result = {
      ...result,
      reviewedAt: new Date().toISOString(),
      reviewType: request.reviewType,
      fileName: request.fileName,
      ticketId: request.ticketId,
    };

    const entry: ReviewHistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: result.reviewedAt ?? new Date().toISOString(),
      ticketId: request.ticketId ?? '',
      reviewType: request.reviewType,
      fileName: request.fileName,
      alignmentScore: result.alignmentScore,
      recommendedStatus: result.recommendedStatus,
      result,
    };

    const ledger = this.storage.saveReview(entry, result);
    return { result, ledger };
  }

  private validateRequest(request: ReviewRequest): void {
    if (!request.codeContent?.trim()) {
      throw new Error('codeContent is required and cannot be empty.');
    }
    if (!request.fileName?.trim()) {
      throw new Error('fileName is required.');
    }
    if (!request.reviewType) {
      throw new Error('reviewType is required.');
    }
    const validTypes: ReviewType[] = ['current-file', 'selected-code', 'git-diff'];
    if (!validTypes.includes(request.reviewType)) {
      throw new Error(`Invalid reviewType. Must be one of: ${validTypes.join(', ')}`);
    }
    if (!request.userStory?.trim() && !request.acceptanceCriteria?.trim()) {
      throw new Error('userStory or acceptanceCriteria must be provided.');
    }
  }
}

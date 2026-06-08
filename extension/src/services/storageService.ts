import * as vscode from 'vscode';
import {
  emptyLedgerCounts,
  LedgerCounts,
  ReviewHistoryEntry,
  ReviewResult,
} from '../types/review';
import { mapCategoriesToLedger } from './statusRules';

const LEDGER_KEY = 'holmes.ledgerCounts';
const HISTORY_KEY = 'holmes.reviewHistory';

export class StorageService {
  constructor(private readonly context: vscode.ExtensionContext) {}

  getLedgerCounts(): LedgerCounts {
    return this.context.globalState.get<LedgerCounts>(LEDGER_KEY) ?? emptyLedgerCounts();
  }

  async updateLedgerFromReview(result: ReviewResult): Promise<LedgerCounts> {
    const counts = { ...this.getLedgerCounts() };
    const mapped = mapCategoriesToLedger(result.aiErrorCategories);

    if (result.missingRequirements.length > 0) {
      counts['Requirement misses'] += result.missingRequirements.length;
    }
    if (result.documentationGaps.length > 0) {
      counts['Undocumented API changes'] += result.documentationGaps.length;
    }

    for (const [cat, n] of Object.entries(mapped)) {
      const key = cat as keyof LedgerCounts;
      if (key in counts && n) {
        counts[key] += n;
      }
    }

    await this.context.globalState.update(LEDGER_KEY, counts);
    return counts;
  }

  getHistory(): ReviewHistoryEntry[] {
    return this.context.globalState.get<ReviewHistoryEntry[]>(HISTORY_KEY) ?? [];
  }

  async saveReview(entry: ReviewHistoryEntry): Promise<void> {
    const history = this.getHistory();
    history.unshift(entry);
    const trimmed = history.slice(0, 100);
    await this.context.globalState.update(HISTORY_KEY, trimmed);
  }
}

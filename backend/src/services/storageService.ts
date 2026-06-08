import * as fs from 'fs';
import * as path from 'path';
import {
  emptyLedgerCounts,
  LedgerCounts,
  ReviewHistoryEntry,
  ReviewResult,
  StoredData,
} from '../types/review';
import { mapCategoriesToLedger } from './statusRules';

export class StorageService {
  private data: StoredData;
  private readonly filePath: string;

  constructor(dataDir: string) {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.filePath = path.join(dataDir, 'holmes-data.json');
    this.data = this.load();
  }

  private load(): StoredData {
    if (!fs.existsSync(this.filePath)) {
      return { reviews: [], ledger: emptyLedgerCounts() };
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as StoredData;
      return {
        reviews: parsed.reviews ?? [],
        ledger: { ...emptyLedgerCounts(), ...parsed.ledger },
      };
    } catch {
      return { reviews: [], ledger: emptyLedgerCounts() };
    }
  }

  private persist(): void {
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
  }

  getLedger(): LedgerCounts {
    return { ...this.data.ledger };
  }

  getReviews(limit = 50): ReviewHistoryEntry[] {
    return this.data.reviews.slice(0, limit);
  }

  saveReview(entry: ReviewHistoryEntry, result: ReviewResult): LedgerCounts {
    this.data.reviews.unshift(entry);
    this.data.reviews = this.data.reviews.slice(0, 500);
    this.updateLedger(result);
    this.persist();
    return this.getLedger();
  }

  private updateLedger(result: ReviewResult): void {
    if (result.missingRequirements.length > 0) {
      this.data.ledger['Requirement misses'] += result.missingRequirements.length;
    }
    if (result.documentationGaps.length > 0) {
      this.data.ledger['Undocumented API changes'] += result.documentationGaps.length;
    }
    const mapped = mapCategoriesToLedger(result.aiErrorCategories);
    for (const [cat, n] of Object.entries(mapped)) {
      const key = cat as keyof LedgerCounts;
      if (key in this.data.ledger && n) {
        this.data.ledger[key] += n;
      }
    }
  }
}

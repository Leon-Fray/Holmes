import {
  LedgerCounts,
  ReviewContext,
  ReviewResult,
  ReviewType,
} from '../types/review';

export type WebviewToExtensionMessage =
  | { type: 'ready' }
  | { type: 'saveContext'; context: ReviewContext }
  | { type: 'review'; reviewType: ReviewType }
  | { type: 'importJira'; ticketId?: string }
  | { type: 'generateJiraComment' }
  | { type: 'exportMarkdown' }
  | { type: 'copyJiraComment' }
  | { type: 'requestLedger' };

export type ExtensionToWebviewMessage =
  | { type: 'init'; context: ReviewContext; ledger: LedgerCounts; hasApiKey: boolean; hasJira: boolean }
  | { type: 'contextUpdated'; context: ReviewContext }
  | { type: 'jiraImportStarted' }
  | { type: 'jiraImportComplete'; context: ReviewContext; ticket: { key: string; status: string; labels: string[]; issueType: string; epic?: string } }
  | { type: 'jiraImportError'; message: string }
  | { type: 'reviewStarted'; reviewType: ReviewType }
  | { type: 'reviewComplete'; result: ReviewResult; ledger: LedgerCounts }
  | { type: 'reviewError'; message: string }
  | { type: 'jiraComment'; comment: string }
  | { type: 'exportComplete'; filePath: string }
  | { type: 'ledgerUpdate'; ledger: LedgerCounts }
  | { type: 'info'; message: string };

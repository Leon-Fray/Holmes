export type ReviewType = 'current-file' | 'selected-code' | 'git-diff';

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export type RiskLevel = 'Low' | 'Medium' | 'High';

export type RecommendedStatus =
  | 'Likely Ready for Review'
  | 'Needs Human Review'
  | 'Needs Revision';

export interface ReviewRequest {
  codeContent: string;
  fileName: string;
  language: string;
  userStory: string;
  acceptanceCriteria: string;
  technicalRequirements: string;
  reviewType: ReviewType;
  ticketId?: string;
}

export interface ReviewResult {
  alignmentScore: number;
  confidence: ConfidenceLevel;
  coveredRequirements: string[];
  missingRequirements: string[];
  documentationGaps: string[];
  suggestedTests: string[];
  aiErrorCategories: string[];
  riskLevel: RiskLevel;
  summary: string;
  recommendedStatus: RecommendedStatus;
  isMock?: boolean;
  reviewedAt?: string;
  reviewType?: ReviewType;
  fileName?: string;
  ticketId?: string;
}

export interface ReviewContext {
  ticketId: string;
  userStory: string;
  acceptanceCriteria: string;
  technicalRequirements: string;
  jiraStatus?: string;
  jiraLabels?: string[];
  jiraEpic?: string;
  jiraIssueType?: string;
}

export const LEDGER_CATEGORIES = [
  'Requirement misses',
  'Missing edge-case tests',
  'Undocumented API changes',
  'Hallucinated method calls',
  'Security concerns',
  'Missing validation',
] as const;

export type LedgerCategory = (typeof LEDGER_CATEGORIES)[number];

export type LedgerCounts = Record<LedgerCategory, number>;

export function emptyLedgerCounts(): LedgerCounts {
  return {
    'Requirement misses': 0,
    'Missing edge-case tests': 0,
    'Undocumented API changes': 0,
    'Hallucinated method calls': 0,
    'Security concerns': 0,
    'Missing validation': 0,
  };
}

export interface ReviewHistoryEntry {
  id: string;
  timestamp: string;
  ticketId: string;
  reviewType: ReviewType;
  fileName: string;
  alignmentScore: number;
  recommendedStatus: RecommendedStatus;
  result: ReviewResult;
}

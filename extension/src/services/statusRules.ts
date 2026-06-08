import {
  ConfidenceLevel,
  RecommendedStatus,
  ReviewResult,
  RiskLevel,
} from '../types/review';

export interface RawReviewResult {
  alignmentScore?: number;
  confidence?: string;
  coveredRequirements?: string[];
  missingRequirements?: string[];
  documentationGaps?: string[];
  suggestedTests?: string[];
  aiErrorCategories?: string[];
  riskLevel?: string;
  summary?: string;
  recommendedStatus?: string;
}

export function normalizeReviewResult(raw: RawReviewResult): ReviewResult {
  const alignmentScore = clampScore(raw.alignmentScore ?? 0);
  const riskLevel = normalizeRisk(raw.riskLevel);
  const hasHighSecurity = riskLevel === 'High' && hasSecurityIssue(raw);

  return {
    alignmentScore,
    confidence: normalizeConfidence(raw.confidence),
    coveredRequirements: raw.coveredRequirements ?? [],
    missingRequirements: raw.missingRequirements ?? [],
    documentationGaps: raw.documentationGaps ?? [],
    suggestedTests: raw.suggestedTests ?? [],
    aiErrorCategories: raw.aiErrorCategories ?? [],
    riskLevel,
    summary: raw.summary ?? 'Review completed.',
    recommendedStatus: computeRecommendedStatus(
      alignmentScore,
      hasHighSecurity
    ),
  };
}

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

function normalizeConfidence(value?: string): ConfidenceLevel {
  const v = (value ?? 'Medium').toLowerCase();
  if (v === 'high') return 'High';
  if (v === 'low') return 'Low';
  return 'Medium';
}

function normalizeRisk(value?: string): RiskLevel {
  const v = (value ?? 'Medium').toLowerCase();
  if (v === 'low') return 'Low';
  if (v === 'high') return 'High';
  return 'Medium';
}

function hasSecurityIssue(raw: RawReviewResult): boolean {
  const securityPatterns = /security|insecure|vulnerab|injection|xss|csrf|secret|credential/i;
  const categories = (raw.aiErrorCategories ?? []).join(' ');
  const gaps = (raw.missingRequirements ?? []).join(' ');
  const summary = raw.summary ?? '';
  return securityPatterns.test(`${categories} ${gaps} ${summary}`);
}

export function computeRecommendedStatus(
  alignmentScore: number,
  hasHighSecurityIssue: boolean
): RecommendedStatus {
  if (hasHighSecurityIssue) {
    return 'Needs Revision';
  }

  if (alignmentScore < 70) {
    return 'Needs Revision';
  }
  if (alignmentScore < 90) {
    return 'Needs Human Review';
  }
  return 'Likely Ready for Review';
}

export function mapCategoriesToLedger(
  categories: string[]
): Partial<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const cat of categories) {
    const normalized = normalizeCategory(cat);
    if (normalized) {
      counts[normalized] = (counts[normalized] ?? 0) + 1;
    }
  }
  return counts;
}

function normalizeCategory(cat: string): string | null {
  const lower = cat.toLowerCase();
  if (lower.includes('requirement')) return 'Requirement misses';
  if (lower.includes('edge') || lower.includes('test')) return 'Missing edge-case tests';
  if (lower.includes('document') || lower.includes('openapi') || lower.includes('api change'))
    return 'Undocumented API changes';
  if (lower.includes('hallucin')) return 'Hallucinated method calls';
  if (lower.includes('security') || lower.includes('insecure')) return 'Security concerns';
  if (lower.includes('validat')) return 'Missing validation';
  return null;
}

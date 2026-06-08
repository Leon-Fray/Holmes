import { ReviewRequest, ReviewResult } from '../types/review';

export function generateMockReview(request: ReviewRequest): ReviewResult {
  const hasRequirements =
    request.userStory.trim().length > 0 ||
    request.acceptanceCriteria.trim().length > 0;

  if (!hasRequirements) {
    return {
      alignmentScore: 0,
      confidence: 'Low',
      coveredRequirements: [],
      missingRequirements: [
        'User story or acceptance criteria must be provided before review.',
      ],
      documentationGaps: [],
      suggestedTests: [],
      aiErrorCategories: [],
      riskLevel: 'Low',
      summary:
        'Review could not be performed — requirement context is missing. Paste a user story and acceptance criteria, then retry.',
      recommendedStatus: 'Needs Revision',
      isMock: true,
    };
  }

  if (!request.codeContent.trim()) {
    return {
      alignmentScore: 0,
      confidence: 'Low',
      coveredRequirements: [],
      missingRequirements: ['No code content was available for review.'],
      documentationGaps: [],
      suggestedTests: [],
      aiErrorCategories: [],
      riskLevel: 'Low',
      summary: 'Review could not be performed — the selected source was empty.',
      recommendedStatus: 'Needs Revision',
      isMock: true,
    };
  }

  const coveredRequirements = [
    'Basic authentication flow appears implemented',
    'JWT token generation is present in the reviewed code',
    'Error responses return structured JSON payloads',
  ];

  const missingRequirements = [
    'Session expiration after 30 minutes of inactivity is not enforced',
    'Audit logging for authentication events is not implemented',
    'Expired session error codes (401/403) are not consistently handled',
  ];

  const documentationGaps = [
    'OpenAPI specification does not document the new /auth/session endpoint',
    'README missing SESSION_TIMEOUT environment variable documentation',
    'No runbook entry for session invalidation behavior',
  ];

  const suggestedTests = [
    'Unit test: session expires after configured inactivity timeout',
    'Integration test: expired token returns 401 with correct error body',
    'Edge case: concurrent requests with same token near expiration boundary',
    'Negative path: audit log write failure should not block authentication',
    'Regression test: existing login flow unaffected by session changes',
  ];

  const aiErrorCategories = [
    'Requirement misses',
    'Missing edge-case tests',
    'Undocumented API changes',
    'Missing validation',
  ];

  return {
    alignmentScore: 72,
    confidence: 'Medium',
    coveredRequirements,
    missingRequirements,
    documentationGaps,
    suggestedTests,
    aiErrorCategories,
    riskLevel: 'Medium',
    summary:
      'The reviewed code partially satisfies the authentication user story. Core JWT handling is present, but session expiration, audit logging, and documentation updates required by the acceptance criteria appear incomplete. Human validation is required before marking this work ready for review.',
    recommendedStatus: 'Needs Human Review',
    isMock: true,
  };
}

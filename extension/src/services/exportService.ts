import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { ReviewResult } from '../types/review';

export async function exportMarkdownSummary(
  result: ReviewResult,
  ticketId?: string
): Promise<string> {
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) {
    throw new Error('No workspace folder open. Cannot export review summary.');
  }

  const exportDir = path.join(
    workspaceFolder.uri.fsPath,
    'docs',
    'holmes-review-summaries'
  );

  if (!fs.existsSync(exportDir)) {
    fs.mkdirSync(exportDir, { recursive: true });
  }

  const slug = ticketId?.trim() || new Date().toISOString().replace(/[:.]/g, '-');
  const safeSlug = slug.replace(/[^a-zA-Z0-9-_]/g, '-');
  const fileName = `holmes-review-${safeSlug}.md`;
  const filePath = path.join(exportDir, fileName);

  const markdown = buildMarkdown(result, ticketId);
  fs.writeFileSync(filePath, markdown, 'utf8');

  const doc = await vscode.workspace.openTextDocument(filePath);
  await vscode.window.showTextDocument(doc, { preview: false });

  return filePath;
}

function buildMarkdown(result: ReviewResult, ticketId?: string): string {
  const lines: string[] = [
    '# Holmes Review Summary',
    '',
    `**Ticket:** ${ticketId?.trim() || 'N/A'}`,
    `**Date:** ${result.reviewedAt ?? new Date().toISOString()}`,
    `**Review Type:** ${result.reviewType ?? 'N/A'}`,
    `**File:** ${result.fileName ?? 'N/A'}`,
    `**Mode:** ${result.isMock ? 'Mock (demo)' : 'AI Review'}`,
    '',
    '---',
    '',
    '## Alignment Score',
    '',
    `**${result.alignmentScore}%** — ${result.recommendedStatus}`,
    '',
    `- **Confidence:** ${result.confidence}`,
    `- **Risk Level:** ${result.riskLevel}`,
    '',
    '## Summary',
    '',
    result.summary,
    '',
    '## Covered Requirements',
    '',
    ...listOrNone(result.coveredRequirements),
    '',
    '## Missing Requirements',
    '',
    ...listOrNone(result.missingRequirements),
    '',
    '## Documentation Gaps',
    '',
    ...listOrNone(result.documentationGaps),
    '',
    '## Suggested Tests',
    '',
    ...listOrNone(result.suggestedTests),
    '',
    '## AI Error Categories',
    '',
    ...listOrNone(result.aiErrorCategories),
    '',
    '---',
    '',
    '_AI-generated review output requires human validation. Holmes does not guarantee correctness, security, or production readiness._',
    '',
  ];

  return lines.join('\n');
}

function listOrNone(items: string[]): string[] {
  if (items.length === 0) {
    return ['_None identified._'];
  }
  return items.map((item) => `- ${item}`);
}

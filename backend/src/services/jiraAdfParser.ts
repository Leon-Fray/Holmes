import { AdfNode } from '../types/jira';

export function adfToPlainText(node: AdfNode | string | null | undefined): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  const children = (node.content ?? []).map(adfToPlainText).join('');
  switch (node.type) {
    case 'paragraph':
    case 'heading':
      return `${children}\n`;
    case 'listItem':
      return `- ${children.trim()}\n`;
    case 'doc':
      return children;
    default:
      return children;
  }
}

export function fieldToText(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'type' in value) {
    return adfToPlainText(value as AdfNode).trim();
  }
  return String(value);
}

export function parseDescriptionSections(text: string): {
  body: string;
  acceptanceCriteria: string;
  technicalRequirements: string;
} {
  const lines = text.split('\n');
  let current: 'body' | 'ac' | 'tech' = 'body';
  const sections = { body: [] as string[], ac: [] as string[], tech: [] as string[] };

  for (const line of lines) {
    const lower = line.trim().toLowerCase().replace(/[#*_]/g, '').trim();
    if (/^acceptance criteria?:?\s*$/i.test(lower) || /^ac:?\s*$/i.test(lower)) {
      current = 'ac';
      continue;
    }
    if (/^technical requirements?:?\s*$/i.test(lower)) {
      current = 'tech';
      continue;
    }
    sections[current].push(line);
  }

  return {
    body: sections.body.join('\n').trim(),
    acceptanceCriteria: sections.ac.join('\n').trim(),
    technicalRequirements: sections.tech.join('\n').trim(),
  };
}

export function normalizeTicketKey(input: string): string {
  return input.trim().toUpperCase();
}

export function isValidTicketKey(key: string): boolean {
  return /^[A-Z][A-Z0-9]+-\d+$/.test(key);
}

import {
  ExtensionToWebviewMessage,
  WebviewToExtensionMessage,
} from './messages';
import {
  LedgerCounts,
  LEDGER_CATEGORIES,
  ReviewContext,
  ReviewResult,
} from '../types/review';

declare const acquireVsCodeApi: () => {
  postMessage: (msg: WebviewToExtensionMessage) => void;
  getState: () => unknown;
  setState: (state: unknown) => void;
};

const vscode = acquireVsCodeApi();

let latestResult: ReviewResult | null = null;
let latestJiraComment = '';

const els = {
  ticketId: document.getElementById('ticketId') as HTMLInputElement,
  userStory: document.getElementById('userStory') as HTMLTextAreaElement,
  acceptanceCriteria: document.getElementById('acceptanceCriteria') as HTMLTextAreaElement,
  technicalRequirements: document.getElementById('technicalRequirements') as HTMLTextAreaElement,
  banner: document.getElementById('banner') as HTMLDivElement,
  results: document.getElementById('results') as HTMLDivElement,
  scoreValue: document.getElementById('scoreValue') as HTMLSpanElement,
  progressFill: document.getElementById('progressFill') as HTMLDivElement,
  statusBadge: document.getElementById('statusBadge') as HTMLSpanElement,
  confidence: document.getElementById('confidence') as HTMLSpanElement,
  riskLevel: document.getElementById('riskLevel') as HTMLSpanElement,
  summary: document.getElementById('summary') as HTMLParagraphElement,
  coveredList: document.getElementById('coveredList') as HTMLUListElement,
  missingList: document.getElementById('missingList') as HTMLUListElement,
  docsList: document.getElementById('docsList') as HTMLUListElement,
  testsList: document.getElementById('testsList') as HTMLUListElement,
  errorsList: document.getElementById('errorsList') as HTMLUListElement,
  ledgerGrid: document.getElementById('ledgerGrid') as HTMLDivElement,
  jiraOutput: document.getElementById('jiraOutput') as HTMLPreElement,
  jiraMeta: document.getElementById('jiraMeta') as HTMLDivElement,
  importJiraBtn: document.getElementById('importJiraBtn') as HTMLButtonElement,
  reviewButtons: document.querySelectorAll<HTMLButtonElement>('[data-review]'),
  actionButtons: document.querySelectorAll<HTMLButtonElement>('[data-action]'),
};

function getContext(): ReviewContext {
  return {
    ticketId: els.ticketId.value,
    userStory: els.userStory.value,
    acceptanceCriteria: els.acceptanceCriteria.value,
    technicalRequirements: els.technicalRequirements.value,
  };
}

function setContext(ctx: ReviewContext): void {
  els.ticketId.value = ctx.ticketId ?? '';
  els.userStory.value = ctx.userStory ?? '';
  els.acceptanceCriteria.value = ctx.acceptanceCriteria ?? '';
  els.technicalRequirements.value = ctx.technicalRequirements ?? '';
  renderJiraMeta(ctx);
}

function renderJiraMeta(ctx: ReviewContext): void {
  if (!ctx.jiraStatus && !ctx.jiraIssueType && !ctx.jiraEpic && !(ctx.jiraLabels?.length)) {
    els.jiraMeta.className = 'jira-meta hidden';
    els.jiraMeta.innerHTML = '';
    return;
  }

  const parts: string[] = [];
  if (ctx.jiraIssueType) parts.push(`<span class="jira-tag">${escapeHtml(ctx.jiraIssueType)}</span>`);
  if (ctx.jiraStatus) parts.push(`<span class="jira-tag status">${escapeHtml(ctx.jiraStatus)}</span>`);
  if (ctx.jiraEpic) parts.push(`<span class="jira-tag epic">Epic: ${escapeHtml(ctx.jiraEpic)}</span>`);
  if (ctx.jiraLabels?.length) {
    for (const label of ctx.jiraLabels) {
      parts.push(`<span class="jira-tag label">${escapeHtml(label)}</span>`);
    }
  }

  els.jiraMeta.innerHTML = parts.join('');
  els.jiraMeta.className = 'jira-meta';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showBanner(text: string, kind: 'mock' | 'loading' | 'error'): void {
  els.banner.textContent = text;
  els.banner.className = `banner ${kind}`;
}

function hideBanner(): void {
  els.banner.className = 'banner hidden';
}

function setLoading(loading: boolean): void {
  els.reviewButtons.forEach((btn) => {
    btn.disabled = loading;
  });
  els.actionButtons.forEach((btn) => {
    if (btn.dataset.action !== 'copyJira') {
      btn.disabled = loading && !latestResult;
    }
  });
}

function renderList(ul: HTMLUListElement, items: string[]): void {
  ul.innerHTML = '';
  if (items.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'None identified';
    ul.appendChild(li);
    return;
  }
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = item;
    ul.appendChild(li);
  }
}

function scoreClass(score: number): string {
  if (score < 70) return 'low';
  if (score < 90) return 'mid';
  return '';
}

function statusClass(status: string): string {
  if (status === 'Likely Ready for Review') return 'status-ready';
  if (status === 'Needs Human Review') return 'status-review';
  return 'status-revision';
}

function renderResult(result: ReviewResult): void {
  latestResult = result;
  els.results.classList.add('visible');

  const cls = scoreClass(result.alignmentScore);
  els.scoreValue.textContent = `${result.alignmentScore}%`;
  els.scoreValue.className = `score-value ${cls}`;
  els.progressFill.style.width = `${result.alignmentScore}%`;
  els.progressFill.className = `progress-fill ${cls}`;

  els.statusBadge.textContent = result.recommendedStatus;
  els.statusBadge.className = `status-badge ${statusClass(result.recommendedStatus)}`;

  els.confidence.textContent = result.confidence;
  els.riskLevel.textContent = result.riskLevel;
  els.summary.textContent = result.summary;

  renderList(els.coveredList, result.coveredRequirements);
  renderList(els.missingList, result.missingRequirements);
  renderList(els.docsList, result.documentationGaps);
  renderList(els.testsList, result.suggestedTests);
  renderList(els.errorsList, result.aiErrorCategories);

  if (result.isMock) {
    showBanner(
      'Demo mode — configure an API key via "Holmes: Configure API Key" for live AI review.',
      'mock'
    );
  } else {
    hideBanner();
  }

  document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((btn) => {
    btn.disabled = false;
  });
}

function renderLedger(ledger: LedgerCounts): void {
  els.ledgerGrid.innerHTML = '';
  for (const cat of LEDGER_CATEGORIES) {
    const div = document.createElement('div');
    div.className = 'ledger-item';
    div.innerHTML = `<div class="ledger-count">${ledger[cat]}</div><div class="ledger-label">${cat}</div>`;
    els.ledgerGrid.appendChild(div);
  }
}

function debounceSave(): void {
  vscode.postMessage({ type: 'saveContext', context: getContext() });
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleSave(): void {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(debounceSave, 400);
}

[els.ticketId, els.userStory, els.acceptanceCriteria, els.technicalRequirements].forEach(
  (el) => el.addEventListener('input', scheduleSave)
);

els.reviewButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const reviewType = btn.dataset.review as 'current-file' | 'selected-code' | 'git-diff';
    vscode.postMessage({ type: 'review', reviewType });
  });
});

document.querySelector('[data-action="jira"]')?.addEventListener('click', () => {
  vscode.postMessage({ type: 'generateJiraComment' });
});

document.querySelector('[data-action="copyJira"]')?.addEventListener('click', () => {
  vscode.postMessage({ type: 'copyJiraComment' });
});

document.querySelector('[data-action="export"]')?.addEventListener('click', () => {
  vscode.postMessage({ type: 'exportMarkdown' });
});

els.importJiraBtn?.addEventListener('click', () => {
  vscode.postMessage({ type: 'importJira', ticketId: els.ticketId.value.trim() || undefined });
});

window.addEventListener('message', (event: MessageEvent<ExtensionToWebviewMessage>) => {
  const msg = event.data;

  switch (msg.type) {
    case 'init':
      setContext(msg.context);
      renderLedger(msg.ledger);
      if (!msg.hasJira) {
        els.importJiraBtn.title = 'Configure Jira via Holmes: Configure Jira';
      }
      break;
    case 'contextUpdated':
      setContext(msg.context);
      break;
    case 'reviewStarted':
      setLoading(true);
      showBanner(`Reviewing ${msg.reviewType.replace(/-/g, ' ')}…`, 'loading');
      els.banner.innerHTML = '<span class="spinner"></span>Review in progress…';
      els.banner.className = 'banner loading';
      break;
    case 'reviewComplete':
      setLoading(false);
      renderResult(msg.result);
      renderLedger(msg.ledger);
      break;
    case 'reviewError':
      setLoading(false);
      showBanner(msg.message, 'error');
      break;
    case 'jiraComment':
      latestJiraComment = msg.comment;
      els.jiraOutput.textContent = msg.comment;
      els.jiraOutput.classList.add('visible');
      break;
    case 'exportComplete':
      showBanner(`Exported to ${msg.filePath}`, 'mock');
      setTimeout(hideBanner, 4000);
      break;
    case 'ledgerUpdate':
      renderLedger(msg.ledger);
      break;
    case 'info':
      showBanner(msg.message, 'mock');
      setTimeout(hideBanner, 3000);
      break;
    case 'jiraImportStarted':
      els.importJiraBtn.disabled = true;
      showBanner('Importing ticket from Jira…', 'loading');
      els.banner.innerHTML = '<span class="spinner"></span>Importing from Jira…';
      els.banner.className = 'banner loading';
      break;
    case 'jiraImportComplete':
      els.importJiraBtn.disabled = false;
      setContext(msg.context);
      hideBanner();
      showBanner(`Imported ${msg.ticket.key} (${msg.ticket.status})`, 'mock');
      setTimeout(hideBanner, 4000);
      break;
    case 'jiraImportError':
      els.importJiraBtn.disabled = false;
      showBanner(msg.message, 'error');
      break;
  }
});

vscode.postMessage({ type: 'ready' });

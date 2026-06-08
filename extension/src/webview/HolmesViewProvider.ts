import * as vscode from 'vscode';
import * as path from 'path';
import { ReviewContext, ReviewHistoryEntry, ReviewType } from '../types/review';
import { gitService } from '../services/gitService';
import { ReviewService } from '../services/reviewService';
import { StorageService } from '../services/storageService';
import { exportMarkdownSummary } from '../services/exportService';
import { generateJiraComment } from '../services/jiraCommentService';
import { getApiKey } from '../services/llmReviewService';
import {
  importJiraTicket,
  importViaBackend,
  isJiraConfigured,
} from '../services/jiraService';
import { getBackendConfig } from '../services/backendReviewService';
import {
  ExtensionToWebviewMessage,
  WebviewToExtensionMessage,
} from './messages';

const CONTEXT_KEY = 'holmes.reviewContext';

export class HolmesViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'holmes.panel';

  private view?: vscode.WebviewView;
  private latestResult: import('../types/review').ReviewResult | null = null;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly context: vscode.ExtensionContext,
    private readonly reviewService: ReviewService,
    private readonly storageService: StorageService
  ) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.webview.html = this.getHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (msg: WebviewToExtensionMessage) => {
      await this.handleMessage(msg);
    });
  }

  async focus(): Promise<void> {
    if (this.view) {
      this.view.show?.(true);
    } else {
      await vscode.commands.executeCommand('holmes.panel.focus');
    }
  }

  async triggerReview(reviewType: ReviewType): Promise<void> {
    await this.focus();
    await this.handleMessage({ type: 'review', reviewType });
  }

  private postMessage(msg: ExtensionToWebviewMessage): void {
    this.view?.webview.postMessage(msg);
  }

  private getSavedContext(): ReviewContext {
    return (
      this.context.workspaceState.get<ReviewContext>(CONTEXT_KEY) ?? {
        ticketId: '',
        userStory: '',
        acceptanceCriteria: '',
        technicalRequirements: '',
      }
    );
  }

  private async saveContext(ctx: ReviewContext): Promise<void> {
    await this.context.workspaceState.update(CONTEXT_KEY, ctx);
  }

  private async handleMessage(msg: WebviewToExtensionMessage): Promise<void> {
    switch (msg.type) {
      case 'ready':
        await this.sendInit();
        break;
      case 'saveContext':
        await this.saveContext(msg.context);
        break;
      case 'review':
        await this.runReview(msg.reviewType);
        break;
      case 'importJira':
        await this.handleJiraImport(msg.ticketId);
        break;
      case 'generateJiraComment':
        await this.handleJiraComment(false);
        break;
      case 'copyJiraComment':
        await this.handleJiraComment(true);
        break;
      case 'exportMarkdown':
        await this.handleExport();
        break;
      case 'requestLedger':
        this.postMessage({
          type: 'ledgerUpdate',
          ledger: this.storageService.getLedgerCounts(),
        });
        break;
    }
  }

  private async sendInit(): Promise<void> {
    const hasApiKey = !!(await getApiKey(this.context));
    const hasJira = await isJiraConfigured(this.context);
    this.postMessage({
      type: 'init',
      context: this.getSavedContext(),
      ledger: this.storageService.getLedgerCounts(),
      hasApiKey,
      hasJira,
    });
  }

  async importJiraTicket(ticketId?: string): Promise<void> {
    await this.focus();
    await this.handleJiraImport(ticketId);
  }

  private async handleJiraImport(ticketIdInput?: string): Promise<void> {
    let ticketKey = ticketIdInput?.trim() || this.getSavedContext().ticketId.trim();

    if (!ticketKey) {
      ticketKey = (await vscode.window.showInputBox({
        prompt: 'Enter Jira ticket key',
        placeHolder: 'PROJ-123',
        ignoreFocusOut: true,
      }))?.trim() ?? '';
    }

    if (!ticketKey) {
      return;
    }

    this.postMessage({ type: 'jiraImportStarted' });

    try {
      const { url: backendUrl, apiKey: backendApiKey } = getBackendConfig();
      const locallyConfigured = await isJiraConfigured(this.context);

      let ticket;
      if (locallyConfigured) {
        ticket = await importJiraTicket(this.context, ticketKey);
      } else if (backendUrl) {
        ticket = await importViaBackend(backendUrl, ticketKey, backendApiKey || undefined);
      } else {
        throw new Error(
          'Jira is not configured. Run "Holmes: Configure Jira" or set Jira credentials on the backend.'
        );
      }

      const epicLabel = ticket.epicKey
        ? `${ticket.epicKey}${ticket.epicSummary ? `: ${ticket.epicSummary}` : ''}`
        : undefined;

      const context: ReviewContext = {
        ticketId: ticket.key,
        userStory: ticket.userStory,
        acceptanceCriteria: ticket.acceptanceCriteria,
        technicalRequirements: ticket.technicalRequirements,
        jiraStatus: ticket.status,
        jiraLabels: ticket.labels,
        jiraEpic: epicLabel,
        jiraIssueType: ticket.issueType,
      };

      await this.saveContext(context);

      this.postMessage({
        type: 'jiraImportComplete',
        context,
        ticket: {
          key: ticket.key,
          status: ticket.status,
          labels: ticket.labels,
          issueType: ticket.issueType,
          epic: epicLabel,
        },
      });

      vscode.window.showInformationMessage(
        `Imported ${ticket.key}: ${ticket.summary} (${ticket.status})`
      );
    } catch (err) {
      const message = (err as Error).message;
      this.postMessage({ type: 'jiraImportError', message });
      vscode.window.showErrorMessage(`Holmes Jira import failed: ${message}`);
    }
  }

  private async runReview(reviewType: ReviewType): Promise<void> {
    const reqContext = this.getSavedContext();

    if (!reqContext.userStory.trim() && !reqContext.acceptanceCriteria.trim()) {
      this.postMessage({
        type: 'reviewError',
        message: 'Provide a user story or acceptance criteria before reviewing.',
      });
      return;
    }

    this.postMessage({ type: 'reviewStarted', reviewType });

    try {
      const codePayload = await this.collectCode(reviewType);

      const result = await this.reviewService.runReview({
        ...codePayload,
        userStory: reqContext.userStory,
        acceptanceCriteria: reqContext.acceptanceCriteria,
        technicalRequirements: reqContext.technicalRequirements,
        reviewType,
        ticketId: reqContext.ticketId,
      });

      this.latestResult = result;

      const ledger = await this.storageService.updateLedgerFromReview(result);

      const entry: ReviewHistoryEntry = {
        id: `${Date.now()}`,
        timestamp: result.reviewedAt ?? new Date().toISOString(),
        ticketId: reqContext.ticketId,
        reviewType,
        fileName: codePayload.fileName,
        alignmentScore: result.alignmentScore,
        recommendedStatus: result.recommendedStatus,
        result,
      };
      await this.storageService.saveReview(entry);

      this.postMessage({ type: 'reviewComplete', result, ledger });
    } catch (err) {
      this.postMessage({
        type: 'reviewError',
        message: (err as Error).message,
      });
    }
  }

  private async collectCode(reviewType: ReviewType): Promise<{
    codeContent: string;
    fileName: string;
    language: string;
  }> {
    const editor = vscode.window.activeTextEditor;

    switch (reviewType) {
      case 'selected-code': {
        if (!editor) {
          throw new Error('No active editor. Open a file and select code to review.');
        }
        const selection = editor.document.getText(editor.selection);
        if (!selection.trim()) {
          throw new Error('No code selected. Highlight code in the editor first.');
        }
        return {
          codeContent: selection,
          fileName: path.basename(editor.document.fileName),
          language: editor.document.languageId,
        };
      }
      case 'current-file': {
        if (!editor) {
          throw new Error('No active editor. Open a file to review.');
        }
        const content = editor.document.getText();
        if (!content.trim()) {
          throw new Error('The current file is empty.');
        }
        return {
          codeContent: content,
          fileName: path.basename(editor.document.fileName),
          language: editor.document.languageId,
        };
      }
      case 'git-diff': {
        const diff = await gitService.getDiff();
        return {
          codeContent: diff.content,
          fileName: diff.fileName,
          language: 'diff',
        };
      }
      default:
        throw new Error(`Unknown review type: ${reviewType}`);
    }
  }

  private async handleJiraComment(copy: boolean): Promise<void> {
    if (!this.latestResult) {
      this.postMessage({
        type: 'reviewError',
        message: 'Run a review first before generating a Jira comment.',
      });
      return;
    }

    const ctx = this.getSavedContext();
    const comment = generateJiraComment(this.latestResult, ctx.ticketId);

    if (copy) {
      await vscode.env.clipboard.writeText(comment);
      this.postMessage({ type: 'info', message: 'Jira comment copied to clipboard.' });
    }

    this.postMessage({ type: 'jiraComment', comment });
  }

  private async handleExport(): Promise<void> {
    if (!this.latestResult) {
      this.postMessage({
        type: 'reviewError',
        message: 'Run a review first before exporting.',
      });
      return;
    }

    try {
      const ctx = this.getSavedContext();
      const filePath = await exportMarkdownSummary(this.latestResult, ctx.ticketId);
      this.postMessage({ type: 'exportComplete', filePath });
      vscode.window.showInformationMessage(`Holmes review exported to ${filePath}`);
    } catch (err) {
      this.postMessage({
        type: 'reviewError',
        message: (err as Error).message,
      });
    }
  }

  private getHtml(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'main.js')
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'main.css')
    );
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="${styleUri}" />
  <title>Holmes</title>
</head>
<body>
  <div id="banner" class="banner hidden"></div>

  <div class="section">
    <h2>Requirements</h2>
    <label for="ticketId">Ticket ID</label>
    <div class="ticket-row">
      <input id="ticketId" type="text" placeholder="PROJ-123" />
      <button id="importJiraBtn" data-action="importJira">Import from Jira</button>
    </div>
    <div id="jiraMeta" class="jira-meta hidden"></div>
    <label for="userStory">User Story</label>
    <textarea id="userStory" placeholder="As a user, I want to..."></textarea>
    <label for="acceptanceCriteria">Acceptance Criteria</label>
    <textarea id="acceptanceCriteria" placeholder="1. Given... When... Then..."></textarea>
    <label for="technicalRequirements">Technical Requirements</label>
    <textarea id="technicalRequirements" placeholder="Optional technical constraints..."></textarea>
    <div class="btn-row">
      <button class="primary" data-review="current-file">Review Current File</button>
      <button data-review="selected-code">Review Selected Code</button>
      <button data-review="git-diff">Review Git Diff</button>
    </div>
  </div>

  <div id="results">
    <div class="section score-section">
      <h2>Requirement Alignment</h2>
      <div class="score-value" id="scoreValue">0%</div>
      <div class="progress-bar"><div class="progress-fill" id="progressFill" style="width:0%"></div></div>
      <span class="status-badge status-review" id="statusBadge">Pending</span>
      <div class="meta-row">
        <div class="meta-item"><span>Confidence: </span><strong id="confidence">—</strong></div>
        <div class="meta-item"><span>Risk: </span><strong id="riskLevel">—</strong></div>
      </div>
      <p id="summary" style="margin-top:12px;text-align:left;font-size:12px;color:var(--text-muted)"></p>
    </div>

    <div class="section list-section">
      <h3>Covered Requirements</h3>
      <ul id="coveredList"></ul>
    </div>
    <div class="section list-section">
      <h3>Missing Requirements</h3>
      <ul id="missingList"></ul>
    </div>
    <div class="section list-section">
      <h3>Documentation Gaps</h3>
      <ul id="docsList"></ul>
    </div>
    <div class="section list-section">
      <h3>Suggested Tests</h3>
      <ul id="testsList"></ul>
    </div>
    <div class="section list-section">
      <h3>AI Error Categories</h3>
      <ul id="errorsList"></ul>
    </div>

    <div class="section">
      <h2>Actions</h2>
      <div class="btn-row">
        <button data-action="jira" disabled>Generate Jira Comment</button>
        <button data-action="copyJira" disabled>Copy to Clipboard</button>
        <button data-action="export" disabled>Export Markdown Summary</button>
      </div>
      <pre id="jiraOutput" class="jira-output"></pre>
    </div>
  </div>

  <div class="section">
    <h2>AI Error Ledger</h2>
    <div class="ledger-grid" id="ledgerGrid"></div>
  </div>

  <p class="disclaimer">AI review output requires human validation. Holmes does not guarantee correctness, security, or production readiness.</p>

  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}

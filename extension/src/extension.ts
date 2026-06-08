import * as vscode from 'vscode';
import { HolmesViewProvider } from './webview/HolmesViewProvider';
import { ReviewService } from './services/reviewService';
import { StorageService } from './services/storageService';
import { promptForApiKey, selectLlmProvider } from './services/llmReviewService';
import { promptForJiraCredentials } from './services/jiraService';

let viewProvider: HolmesViewProvider | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const reviewService = new ReviewService(context);
  const storageService = new StorageService(context);

  viewProvider = new HolmesViewProvider(context.extensionUri, context, reviewService, storageService);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(HolmesViewProvider.viewType, viewProvider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('holmes.openPanel', async () => {
      await viewProvider?.focus();
    }),
    vscode.commands.registerCommand('holmes.reviewCurrentFile', async () => {
      await viewProvider?.triggerReview('current-file');
    }),
    vscode.commands.registerCommand('holmes.reviewSelectedCode', async () => {
      await viewProvider?.triggerReview('selected-code');
    }),
    vscode.commands.registerCommand('holmes.reviewGitDiff', async () => {
      await viewProvider?.triggerReview('git-diff');
    }),
    vscode.commands.registerCommand('holmes.configureApiKey', async () => {
      await promptForApiKey(context);
    }),
    vscode.commands.registerCommand('holmes.selectLlmProvider', async () => {
      await selectLlmProvider(context);
    }),
    vscode.commands.registerCommand('holmes.configureJira', async () => {
      await promptForJiraCredentials(context);
    }),
    vscode.commands.registerCommand('holmes.importJiraTicket', async () => {
      await viewProvider?.importJiraTicket();
    })
  );

  if (context.extensionMode === vscode.ExtensionMode.Development) {
    setTimeout(() => {
      void viewProvider?.focus();
    }, 500);
  }
}

export function deactivate(): void {
  viewProvider = undefined;
}

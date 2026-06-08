import { execFile } from 'child_process';
import { promisify } from 'util';
import * as vscode from 'vscode';

const execFileAsync = promisify(execFile);

export interface GitDiffResult {
  content: string;
  fileName: string;
  changedFiles: string[];
}

export class GitService {
  async getDiff(): Promise<GitDiffResult> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
      throw new Error('No workspace folder open. Open a Git repository to review diffs.');
    }

    const cwd = workspaceFolder.uri.fsPath;

    try {
      await execFileAsync('git', ['rev-parse', '--is-inside-work-tree'], { cwd });
    } catch {
      throw new Error('This workspace is not a Git repository.');
    }

    let diffOutput = '';
    try {
      const { stdout } = await execFileAsync(
        'git',
        ['diff', 'HEAD', '--no-color'],
        { cwd, maxBuffer: 10 * 1024 * 1024 }
      );
      diffOutput = stdout;
    } catch (err) {
      throw new Error(`Failed to retrieve Git diff: ${(err as Error).message}`);
    }

    if (!diffOutput.trim()) {
      const { stdout: staged } = await execFileAsync(
        'git',
        ['diff', '--cached', '--no-color'],
        { cwd, maxBuffer: 10 * 1024 * 1024 }
      ).catch(() => ({ stdout: '' }));

      diffOutput = staged;
    }

    if (!diffOutput.trim()) {
      throw new Error('No Git changes detected. Stage or modify files before reviewing the diff.');
    }

    const changedFiles = [...diffOutput.matchAll(/^diff --git a\/(.+?) b\//gm)].map(
      (m) => m[1]
    );

    return {
      content: diffOutput,
      fileName: changedFiles.length === 1 ? changedFiles[0] : `git-diff (${changedFiles.length} files)`,
      changedFiles,
    };
  }
}

export const gitService = new GitService();

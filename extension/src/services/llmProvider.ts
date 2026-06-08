import * as vscode from 'vscode';

export type LlmProvider = 'openai' | 'deepseek' | 'custom';

export interface LlmEndpointConfig {
  provider: LlmProvider;
  baseUrl: string;
  model: string;
  label: string;
}

const PRESETS: Record<Exclude<LlmProvider, 'custom'>, Omit<LlmEndpointConfig, 'provider'>> = {
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    label: 'OpenAI',
  },
  deepseek: {
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    label: 'DeepSeek',
  },
};

export function getCurrentProvider(): LlmProvider {
  const config = vscode.workspace.getConfiguration('holmes');
  return config.get<LlmProvider>('llmProvider', 'openai');
}

export function getLlmEndpointConfig(): LlmEndpointConfig {
  const provider = getCurrentProvider();

  if (provider === 'custom') {
    const config = vscode.workspace.getConfiguration('holmes');
    return {
      provider,
      baseUrl: config.get<string>('apiBaseUrl', 'https://api.openai.com/v1'),
      model: config.get<string>('model', 'gpt-4o-mini'),
      label: 'Custom',
    };
  }

  const preset = PRESETS[provider];
  return { provider, ...preset };
}

export async function promptForProvider(): Promise<LlmProvider | undefined> {
  const current = getCurrentProvider();
  const picked = await vscode.window.showQuickPick(
    [
      {
        label: 'OpenAI',
        description: 'api.openai.com · gpt-4o-mini',
        provider: 'openai' as const,
        picked: current === 'openai',
      },
      {
        label: 'DeepSeek',
        description: 'api.deepseek.com · deepseek-chat',
        provider: 'deepseek' as const,
        picked: current === 'deepseek',
      },
      {
        label: 'Custom',
        description: 'Use holmes.apiBaseUrl and holmes.model settings',
        provider: 'custom' as const,
        picked: current === 'custom',
      },
    ].map((item) => ({
      ...item,
      label: item.picked ? `$(check) ${item.label}` : item.label,
    })),
    {
      placeHolder: 'Select LLM provider for Holmes reviews',
      title: 'Holmes: LLM Provider',
    }
  );

  if (!picked) {
    return undefined;
  }

  await vscode.workspace
    .getConfiguration('holmes')
    .update('llmProvider', picked.provider, vscode.ConfigurationTarget.Global);

  return picked.provider;
}

export type LlmProvider = 'openai' | 'deepseek' | 'custom';

export interface ResolvedLlmConfig {
  provider: LlmProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  label: string;
}

const PRESETS: Record<Exclude<LlmProvider, 'custom'>, { baseUrl: string; model: string; label: string }> = {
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

function parseProvider(value: string | undefined): LlmProvider {
  if (value === 'deepseek' || value === 'custom') {
    return value;
  }
  return 'openai';
}

export function resolveLlmConfig(env: NodeJS.ProcessEnv): ResolvedLlmConfig {
  const provider = parseProvider(env.LLM_PROVIDER);
  const apiKey = env.LLM_API_KEY ?? env.OPENAI_API_KEY ?? '';

  if (provider === 'custom') {
    return {
      provider,
      apiKey,
      baseUrl: env.LLM_BASE_URL ?? env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1',
      model: env.LLM_MODEL ?? env.OPENAI_MODEL ?? 'gpt-4o-mini',
      label: 'Custom',
    };
  }

  const preset = PRESETS[provider];
  return {
    provider,
    apiKey,
    baseUrl: env.LLM_BASE_URL ?? env.OPENAI_BASE_URL ?? preset.baseUrl,
    model: env.LLM_MODEL ?? env.OPENAI_MODEL ?? preset.model,
    label: preset.label,
  };
}

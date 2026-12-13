const PROVIDERS = {
  openai: {
    id: 'openai',
    name: 'OpenAI (ChatGPT)',
    shortName: 'ChatGPT',
    envKey: 'OPENAI_API_KEY',
    defaultModel: process.env.OPENAI_DEFAULT_MODEL || 'gpt-4o-mini',
    models: [
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', supportsVision: true, description: 'Fast & capable everyday model' },
      { id: 'gpt-4o', name: 'GPT-4o', supportsVision: true, description: 'Flagship multimodal reasoning' },
      { id: 'gpt-4.1-mini', name: 'GPT-4.1 Mini', supportsVision: true, description: 'Balanced speed and coding accuracy' },
    ],
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    envKey: 'GEMINI_API_KEY',
    defaultModel: process.env.GEMINI_DEFAULT_MODEL || 'gemini-3.5-flash-lite',
    models: [
      { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash Lite', supportsVision: true, description: 'Fast & efficient multimodal assistant' },
      { id: 'gemini-3-flash-preview', name: 'Gemini 3 Flash', supportsVision: true, description: 'Balanced reasoning and multimodal speed' },
      { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro', supportsVision: true, description: 'Advanced coding and complex reasoning' },
      { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', supportsVision: true, description: 'Low-latency general responses' },
    ],
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    envKey: 'DEEPSEEK_API_KEY',
    defaultModel: process.env.DEEPSEEK_DEFAULT_MODEL || 'deepseek-chat',
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek Chat (V3)', supportsVision: false, description: 'Strong general & coding performance' },
      { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner (R1)', supportsVision: false, description: 'Step-by-step analytical reasoning' },
    ],
  },
};

const FALLBACK_PRIORITY = ['openai', 'gemini', 'deepseek'];

function getEnabledProvidersFromEnv() {
  const raw = process.env.AI_ENABLED_PROVIDERS || 'openai,gemini,deepseek';
  return raw
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter((p) => Boolean(PROVIDERS[p]));
}

function isProviderConfigured(providerId) {
  const cfg = PROVIDERS[providerId];
  if (!cfg) return false;
  const key = process.env[cfg.envKey];
  if (!key || key.trim() === '' || key.includes('your-')) return false;
  return getEnabledProvidersFromEnv().includes(providerId);
}

function getPublicModelsCatalog(disabledByUser = []) {
  const disabledSet = new Set(disabledByUser || []);
  return Object.values(PROVIDERS).map((provider) => ({
    id: provider.id,
    name: provider.name,
    shortName: provider.shortName,
    defaultModel: provider.defaultModel,
    configured: isProviderConfigured(provider.id),
    enabledByUser: !disabledSet.has(provider.id),
    models: provider.models,
  }));
}

function resolveProviderForModel(modelId, explicitProvider) {
  if (explicitProvider && PROVIDERS[explicitProvider]) {
    const provider = PROVIDERS[explicitProvider];
    const hasModel = provider.models.some((m) => m.id === modelId);
    return {
      providerId: explicitProvider,
      modelId: hasModel ? modelId : provider.defaultModel,
    };
  }

  for (const provider of Object.values(PROVIDERS)) {
    if (provider.models.some((m) => m.id === modelId)) {
      return { providerId: provider.id, modelId };
    }
  }

  return {
    providerId: 'openai',
    modelId: PROVIDERS.openai.defaultModel,
  };
}

module.exports = {
  PROVIDERS,
  FALLBACK_PRIORITY,
  getEnabledProvidersFromEnv,
  isProviderConfigured,
  getPublicModelsCatalog,
  resolveProviderForModel,
};

const mongoose = require('mongoose');
const openaiService = require('./openai');
const geminiService = require('./gemini');
const deepseekService = require('./deepseek');
const ApiLog = require('../../models/ApiLog');
const User = require('../../models/User');
const {
  PROVIDERS,
  FALLBACK_PRIORITY,
  isProviderConfigured,
  getEnabledProvidersFromEnv,
  resolveProviderForModel,
} = require('../../config/aiConfig');
const { estimateTokens } = require('../../utils/tokenUtils');

const SERVICES = {
  openai: openaiService,
  gemini: geminiService,
  deepseek: deepseekService,
};

function buildProviderSequence(preferredProvider, disabledByUser = [], hasImages = false) {
  const disabledSet = new Set(disabledByUser || []);
  const enabledEnv = new Set(getEnabledProvidersFromEnv());

  const ordered = [
    preferredProvider,
    ...FALLBACK_PRIORITY.filter((p) => p !== preferredProvider),
  ].filter((p) => Boolean(PROVIDERS[p]));

  return ordered.filter((p) => {
    if (!enabledEnv.has(p) || disabledSet.has(p)) return false;
    if (hasImages && p === 'deepseek') return false;
    return true;
  });
}

async function recordUsageAndLog({
  userId,
  provider,
  model,
  endpoint,
  status,
  latencyMs,
  usage = {},
  fallbackFrom = '',
  errorMessage = '',
}) {
  if (mongoose.connection.readyState !== 1) {
    return;
  }
  try {
    await ApiLog.create({
      userId,
      provider,
      model,
      endpoint,
      status,
      latencyMs,
      promptTokens: usage.promptTokens || 0,
      completionTokens: usage.completionTokens || 0,
      totalTokens: usage.totalTokens || 0,
      fallbackFrom,
      errorMessage,
    });

    if (userId && status !== 'error') {
      await User.updateOne(
        { _id: userId },
        {
          $inc: {
            'tokenUsage.totalPromptTokens': usage.promptTokens || 0,
            'tokenUsage.totalCompletionTokens': usage.completionTokens || 0,
            'tokenUsage.totalTokens': usage.totalTokens || 0,
            'tokenUsage.dailyRequests': 1,
          },
        }
      );
    }
  } catch (err) {
    console.warn('[AIManager] Failed to persist API log:', err.message);
  }
}

function finalizeUsage(result, systemPrompt, messages) {
  if (result.usage && result.usage.totalTokens > 0) {
    return result.usage;
  }
  const promptText = `${systemPrompt}\n${messages.map((m) => m.content).join('\n')}`;
  const promptTokens = estimateTokens(promptText);
  const completionTokens = estimateTokens(result.content);
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
  };
}

async function executeWithFallback({
  user,
  preferredModel,
  preferredProvider,
  systemPrompt = '',
  messages = [],
  images = [],
  endpoint = '/api/ai/generate',
  stream = false,
  onChunk,
  onFallback,
  signal,
}) {
  const { providerId: initialProvider, modelId: initialModel } = resolveProviderForModel(
    preferredModel,
    preferredProvider
  );

  const disabledByUser = user?.settings?.disabledProviders || [];
  const candidateProviders = buildProviderSequence(
    initialProvider,
    disabledByUser,
    images.length > 0
  );

  if (candidateProviders.length === 0) {
    throw new Error('No AI providers are enabled. Please check your provider settings or server configuration.');
  }

  const errors = [];
  let firstFailedProvider = '';
  let firstFailureReason = '';

  for (let i = 0; i < candidateProviders.length; i += 1) {
    const providerId = candidateProviders[i];
    const modelId = i === 0 && providerId === initialProvider ? initialModel : PROVIDERS[providerId].defaultModel;

    if (!isProviderConfigured(providerId)) {
      const reason = `${PROVIDERS[providerId].shortName} API key is not configured on the server`;
      errors.push(`${PROVIDERS[providerId].shortName}: ${reason}`);
      if (!firstFailedProvider) {
        firstFailedProvider = providerId;
        firstFailureReason = reason;
      }
      await recordUsageAndLog({
        userId: user?._id,
        provider: providerId,
        model: modelId,
        endpoint,
        status: 'error',
        latencyMs: 0,
        errorMessage: reason,
      });
      continue;
    }

    if (firstFailedProvider && onFallback) {
      onFallback({
        used: true,
        originalProvider: firstFailedProvider,
        fallbackProvider: providerId,
        model: modelId,
        reason: firstFailureReason,
      });
    }

    const startTime = Date.now();
    let hasStreamedAnyChunk = false;
    try {
      const service = SERVICES[providerId];

      const result = stream
        ? await service.streamResponse({
            model: modelId,
            systemPrompt,
            messages,
            images,
            signal,
            onChunk: (chunk) => {
              hasStreamedAnyChunk = true;
              if (onChunk) onChunk(chunk);
            },
          })
        : await service.generateResponse({
            model: modelId,
            systemPrompt,
            messages,
            images,
            signal,
          });

      const latencyMs = Date.now() - startTime;
      const usage = finalizeUsage(result, systemPrompt, messages);
      const fallbackInfo = firstFailedProvider
        ? {
            used: true,
            originalProvider: firstFailedProvider,
            fallbackProvider: providerId,
            reason: firstFailureReason,
          }
        : {
            used: false,
            originalProvider: '',
            fallbackProvider: '',
            reason: '',
          };

      await recordUsageAndLog({
        userId: user?._id,
        provider: providerId,
        model: result.model,
        endpoint,
        status: fallbackInfo.used ? 'fallback' : 'success',
        latencyMs,
        usage,
        fallbackFrom: fallbackInfo.originalProvider,
      });

      return {
        ...result,
        usage,
        fallbackInfo,
        latencyMs,
      };
    } catch (err) {
      if (signal?.aborted) {
        throw err;
      }

      const latencyMs = Date.now() - startTime;
      const reason = err.message || 'Provider request failed';
      errors.push(`${PROVIDERS[providerId].shortName}: ${reason}`);

      if (!firstFailedProvider) {
        firstFailedProvider = providerId;
        firstFailureReason = reason;
      }

      await recordUsageAndLog({
        userId: user?._id,
        provider: providerId,
        model: modelId,
        endpoint,
        status: 'error',
        latencyMs,
        errorMessage: reason,
      });

      // If streaming already sent partial content to the client, do not silently concatenate another provider mid-stream
      if (stream && hasStreamedAnyChunk) {
        throw err;
      }
    }
  }

  const finalError = new Error(
    `All available AI providers failed (${errors.join(' | ')})`
  );
  finalError.statusCode = 502;
  throw finalError;
}

async function generateConversationTitle({ firstUserMessage, user }) {
  const clean = (firstUserMessage || '').trim();
  if (!clean) return 'New Conversation';
  const fallbackTitle = clean.length > 48 ? `${clean.slice(0, 48)}...` : clean;

  try {
    const result = await executeWithFallback({
      user,
      preferredProvider: user?.settings?.defaultProvider || 'openai',
      preferredModel: user?.settings?.defaultModel,
      systemPrompt:
        'Generate a concise, descriptive 3 to 6 word title for this conversation. Return ONLY the title text without quotes or trailing punctuation.',
      messages: [{ role: 'user', content: clean.slice(0, 500) }],
      endpoint: 'internal:title',
      stream: false,
    });
    const title = (result.content || '').replace(/^["']|["']$/g, '').trim();
    return title ? title.slice(0, 80) : fallbackTitle;
  } catch {
    return fallbackTitle;
  }
}

async function generateFollowUpQuestions({ lastUserMessage, lastAssistantMessage, user }) {
  try {
    const result = await executeWithFallback({
      user,
      preferredProvider: user?.settings?.defaultProvider || 'openai',
      preferredModel: user?.settings?.defaultModel,
      systemPrompt:
        'Suggest 3 concise, relevant follow-up questions the user might ask next. Return ONLY a JSON array of 3 strings.',
      messages: [
        {
          role: 'user',
          content: `User asked: ${lastUserMessage.slice(0, 400)}\nAssistant replied: ${lastAssistantMessage.slice(0, 800)}`,
        },
      ],
      endpoint: 'internal:followups',
      stream: false,
    });

    const match = (result.content || '').match(/\[[\s\S]*\]/);
    if (!match) return [];
    const parsed = JSON.parse(match[0]);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => typeof item === 'string' && item.trim())
      .slice(0, 3);
  } catch {
    return [];
  }
}

module.exports = {
  executeWithFallback,
  generateConversationTitle,
  generateFollowUpQuestions,
};

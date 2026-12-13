const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';

function buildDeepSeekMessages(systemPrompt, messages) {
  const formatted = [];
  if (systemPrompt) {
    formatted.push({ role: 'system', content: systemPrompt });
  }

  for (const msg of messages) {
    formatted.push({
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      content: msg.content || '',
    });
  }

  return formatted;
}

async function parseErrorResponse(response) {
  let message = `DeepSeek API error (${response.status})`;
  try {
    const data = await response.json();
    if (data?.error?.message) {
      message = data.error.message;
    }
  } catch {
    // ignore json parse failure
  }
  const err = new Error(message);
  err.status = response.status;
  err.provider = 'deepseek';
  return err;
}

async function generateResponse({
  model = process.env.DEEPSEEK_DEFAULT_MODEL || 'deepseek-chat',
  systemPrompt = '',
  messages = [],
  images = [],
  maxTokens = parseInt(process.env.MAX_TOKENS_PER_RESPONSE || '4096', 10),
  signal,
}) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    const err = new Error('DeepSeek API key is not configured.');
    err.status = 503;
    throw err;
  }

  if (images.length > 0) {
    const err = new Error('DeepSeek models do not support direct image vision analysis.');
    err.status = 400;
    throw err;
  }

  const timeoutMs = parseInt(process.env.AI_REQUEST_TIMEOUT_MS || '60000', 10);
  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);

  const response = await fetch(DEEPSEEK_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: buildDeepSeekMessages(systemPrompt, messages),
      max_tokens: maxTokens,
      temperature: 0.7,
    }),
    signal: combinedSignal,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content || '';
  const usage = {
    promptTokens: data?.usage?.prompt_tokens || 0,
    completionTokens: data?.usage?.completion_tokens || 0,
    totalTokens: data?.usage?.total_tokens || 0,
  };

  return {
    content,
    model: data.model || model,
    provider: 'deepseek',
    usage,
  };
}

async function streamResponse({
  model = process.env.DEEPSEEK_DEFAULT_MODEL || 'deepseek-chat',
  systemPrompt = '',
  messages = [],
  images = [],
  maxTokens = parseInt(process.env.MAX_TOKENS_PER_RESPONSE || '4096', 10),
  signal,
  onChunk,
}) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    const err = new Error('DeepSeek API key is not configured.');
    err.status = 503;
    throw err;
  }

  if (images.length > 0) {
    const err = new Error('DeepSeek models do not support direct image vision analysis.');
    err.status = 400;
    throw err;
  }

  const timeoutMs = parseInt(process.env.AI_REQUEST_TIMEOUT_MS || '60000', 10);
  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);

  const response = await fetch(DEEPSEEK_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: buildDeepSeekMessages(systemPrompt, messages),
      max_tokens: maxTokens,
      temperature: 0.7,
      stream: true,
    }),
    signal: combinedSignal,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullContent = '';
  let resolvedModel = model;
  let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') continue;

      try {
        const parsed = JSON.parse(payload);
        if (parsed.model) resolvedModel = parsed.model;
        const delta = parsed?.choices?.[0]?.delta?.content;
        if (delta) {
          fullContent += delta;
          if (onChunk) onChunk(delta);
        }
        if (parsed.usage) {
          usage = {
            promptTokens: parsed.usage.prompt_tokens || 0,
            completionTokens: parsed.usage.completion_tokens || 0,
            totalTokens: parsed.usage.total_tokens || 0,
          };
        }
      } catch {
        // Ignore partial JSON chunk
      }
    }
  }

  return {
    content: fullContent,
    model: resolvedModel,
    provider: 'deepseek',
    usage,
  };
}

module.exports = {
  generateResponse,
  streamResponse,
};

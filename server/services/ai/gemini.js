const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

function buildGeminiPayload(systemPrompt, messages, images = [], maxTokens = 4096) {
  const contents = messages.map((msg, index) => {
    const isLastUser = index === messages.length - 1 && msg.role === 'user';
    const parts = [{ text: msg.content || (isLastUser && images.length > 0 ? 'Analyze the attached image(s).' : '') }];

    if (isLastUser && images.length > 0) {
      for (const img of images) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.base64,
          },
        });
      }
    }

    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });

  const payload = {
    contents,
    generationConfig: {
      maxOutputTokens: maxTokens,
      temperature: 0.7,
    },
  };

  if (systemPrompt) {
    payload.systemInstruction = {
      parts: [{ text: systemPrompt }],
    };
  }

  return payload;
}

async function parseErrorResponse(response) {
  let message = `Gemini API error (${response.status})`;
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
  err.provider = 'gemini';
  return err;
}

async function generateResponse({
  model = process.env.GEMINI_DEFAULT_MODEL || 'gemini-3.5-flash-lite',
  systemPrompt = '',
  messages = [],
  images = [],
  maxTokens = parseInt(process.env.MAX_TOKENS_PER_RESPONSE || '4096', 10),
  signal,
}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('Gemini API key is not configured.');
    err.status = 503;
    throw err;
  }

  const timeoutMs = parseInt(process.env.AI_REQUEST_TIMEOUT_MS || '60000', 10);
  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);

  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildGeminiPayload(systemPrompt, messages, images, maxTokens)),
    signal: combinedSignal,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const content = parts.map((p) => p.text || '').join('');
  const meta = data?.usageMetadata || {};

  return {
    content,
    model,
    provider: 'gemini',
    usage: {
      promptTokens: meta.promptTokenCount || 0,
      completionTokens: meta.candidatesTokenCount || 0,
      totalTokens: meta.totalTokenCount || 0,
    },
  };
}

async function streamResponse({
  model = process.env.GEMINI_DEFAULT_MODEL || 'gemini-3.5-flash-lite',
  systemPrompt = '',
  messages = [],
  images = [],
  maxTokens = parseInt(process.env.MAX_TOKENS_PER_RESPONSE || '4096', 10),
  signal,
  onChunk,
}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('Gemini API key is not configured.');
    err.status = 503;
    throw err;
  }

  const timeoutMs = parseInt(process.env.AI_REQUEST_TIMEOUT_MS || '60000', 10);
  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);

  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildGeminiPayload(systemPrompt, messages, images, maxTokens)),
    signal: combinedSignal,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullContent = '';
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
      if (!payload || payload === '[DONE]') continue;

      try {
        const parsed = JSON.parse(payload);
        const parts = parsed?.candidates?.[0]?.content?.parts || [];
        const text = parts.map((p) => p.text || '').join('');
        if (text) {
          fullContent += text;
          if (onChunk) onChunk(text);
        }
        if (parsed?.usageMetadata) {
          usage = {
            promptTokens: parsed.usageMetadata.promptTokenCount || 0,
            completionTokens: parsed.usageMetadata.candidatesTokenCount || 0,
            totalTokens: parsed.usageMetadata.totalTokenCount || 0,
          };
        }
      } catch {
        // Ignore partial JSON chunk
      }
    }
  }

  return {
    content: fullContent,
    model,
    provider: 'gemini',
    usage,
  };
}

module.exports = {
  generateResponse,
  streamResponse,
};

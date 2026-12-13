import api, { API_BASE_URL } from './api';

export const aiService = {
  async getModels() {
    const { data } = await api.get('/ai/models');
    return data;
  },
  async getMonitoring() {
    const { data } = await api.get('/ai/monitoring');
    return data;
  },
  async generate(payload) {
    const { data } = await api.post('/ai/generate', payload);
    return data;
  },
  async summarize(payload) {
    const { data } = await api.post('/ai/summarize', payload);
    return data;
  },
  async translate(payload) {
    const { data } = await api.post('/ai/translate', payload);
    return data;
  },
  async explainCode(payload) {
    const { data } = await api.post('/ai/explain-code', payload);
    return data;
  },
  async streamChat(payload, { signal, onEvent }) {
    const token = localStorage.getItem('nexaai_token');
    const response = await fetch(`${API_BASE_URL}/ai/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      let msg = `Request failed (${response.status})`;
      try {
        const errData = await response.json();
        if (errData?.message) msg = errData.message;
      } catch {
        // ignore json parse failure
      }
      throw new Error(msg);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';

      for (const block of blocks) {
        const lines = block.split('\n');
        let eventName = 'message';
        let dataStr = '';

        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataStr += line.slice(5).trim();
          }
        }

        if (dataStr) {
          try {
            const parsed = JSON.parse(dataStr);
            onEvent(eventName, parsed);
          } catch {
            // ignore malformed event chunk
          }
        }
      }
    }
  },
};

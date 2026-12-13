const request = require('supertest');
const path = require('path');
const fs = require('fs');
const app = require('../app');
const Conversation = require('../models/Conversation');
const UploadedFile = require('../models/UploadedFile');
const { executeWithFallback } = require('../services/ai/aiManager');
const { connectTestDB, clearTestDB, disconnectTestDB } = require('./testSetup');

function makeSseStream(chunks) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe('3. API Endpoints, 5. AI Providers, 6. Fallback, 7. Chat, 8. Files & Assistants', () => {
  let token;
  let userId;
  const origFetch = global.fetch;

  beforeAll(async () => {
    await connectTestDB();
    await clearTestDB();

    const res = await request(app).post('/api/auth/register').send({
      name: 'QA Engineer',
      email: 'qa@nexaai.test',
      password: 'QaPassword123!',
    });
    token = res.body.token;
    userId = res.body.user.id;
  });

  afterEach(() => {
    global.fetch = origFetch;
  });

  afterAll(async () => {
    const files = await UploadedFile.find({ userId });
    for (const f of files) {
      if (f.path && fs.existsSync(f.path)) {
        try {
          fs.unlinkSync(f.path);
        } catch {
          // ignore cleanup failure
        }
      }
    }
    await clearTestDB();
    await disconnectTestDB();
  });

  describe('AI Providers, Secret Redaction & Fallback Policy', () => {
    test('GET /api/ai/models returns provider catalog without exposing API keys', async () => {
      const res = await request(app)
        .get('/api/ai/models')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      const raw = JSON.stringify(res.body);
      expect(raw).not.toContain('sk-test-openai-mock-key');
      expect(raw).not.toContain('test-gemini-mock-key');
      expect(raw).not.toContain('sk-test-deepseek-mock-key');
      expect(res.body.providers.map((p) => p.id)).toEqual(['openai', 'gemini', 'deepseek']);
    });

    test('Provider selection: OpenAI, Gemini, and DeepSeek work individually when selected', async () => {
      global.fetch = async (url) => {
        const u = String(url);
        if (u.includes('api.openai.com')) {
          return new Response(
            JSON.stringify({
              model: 'gpt-4o-mini',
              choices: [{ message: { content: 'OpenAI reply' } }],
              usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('generativelanguage.googleapis.com')) {
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'Gemini reply' }] } }],
              usageMetadata: { promptTokenCount: 6, candidatesTokenCount: 4, totalTokenCount: 10 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (u.includes('api.deepseek.com')) {
          return new Response(
            JSON.stringify({
              model: 'deepseek-chat',
              choices: [{ message: { content: 'DeepSeek reply' } }],
              usage: { prompt_tokens: 4, completion_tokens: 6, total_tokens: 10 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        throw new Error(`Unexpected fetch URL: ${u}`);
      };

      const resOpenAI = await request(app)
        .post('/api/ai/generate')
        .set('Authorization', `Bearer ${token}`)
        .send({ prompt: 'Hello', provider: 'openai', model: 'gpt-4o-mini' });
      expect(resOpenAI.status).toBe(200);
      expect(resOpenAI.body.provider).toBe('openai');
      expect(resOpenAI.body.content).toBe('OpenAI reply');
      expect(resOpenAI.body.fallbackInfo.used).toBe(false);

      const resGemini = await request(app)
        .post('/api/ai/generate')
        .set('Authorization', `Bearer ${token}`)
        .send({ prompt: 'Hello', provider: 'gemini', model: 'gemini-3.5-flash-lite' });
      expect(resGemini.status).toBe(200);
      expect(resGemini.body.provider).toBe('gemini');
      expect(resGemini.body.content).toBe('Gemini reply');

      const resDeepSeek = await request(app)
        .post('/api/ai/generate')
        .set('Authorization', `Bearer ${token}`)
        .send({ prompt: 'Hello', provider: 'deepseek', model: 'deepseek-chat' });
      expect(resDeepSeek.status).toBe(200);
      expect(resDeepSeek.body.provider).toBe('deepseek');
      expect(resDeepSeek.body.content).toBe('DeepSeek reply');
    });

    test('Fallback Scenarios: OpenAI fails -> Gemini; OpenAI + Gemini fail -> DeepSeek; All fail -> 502', async () => {
      // Scenario A: OpenAI fails (429 quota) -> Gemini succeeds
      global.fetch = async (url) => {
        if (String(url).includes('api.openai.com')) {
          return new Response(JSON.stringify({ error: { message: 'Quota exhausted' } }), { status: 429 });
        }
        if (String(url).includes('generativelanguage.googleapis.com')) {
          return new Response(
            JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Gemini rescued' }] } }] }),
            { status: 200 }
          );
        }
        return new Response('unexpected', { status: 500 });
      };

      const fallback1 = await executeWithFallback({
        user: { _id: userId, settings: { disabledProviders: [] } },
        preferredProvider: 'openai',
        preferredModel: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'Hi' }],
      });
      expect(fallback1.provider).toBe('gemini');
      expect(fallback1.fallbackInfo.used).toBe(true);
      expect(fallback1.fallbackInfo.originalProvider).toBe('openai');
      expect(fallback1.fallbackInfo.fallbackProvider).toBe('gemini');

      // Scenario B: OpenAI (401 invalid key) + Gemini (503 timeout/unavailable) -> DeepSeek succeeds
      global.fetch = async (url) => {
        const u = String(url);
        if (u.includes('api.openai.com')) {
          return new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), { status: 401 });
        }
        if (u.includes('generativelanguage.googleapis.com')) {
          return new Response(JSON.stringify({ error: { message: 'Model unavailable' } }), { status: 503 });
        }
        if (u.includes('api.deepseek.com')) {
          return new Response(
            JSON.stringify({
              model: 'deepseek-chat',
              choices: [{ message: { content: 'DeepSeek rescued' } }],
            }),
            { status: 200 }
          );
        }
        return new Response('unexpected', { status: 500 });
      };

      const fallback2 = await executeWithFallback({
        user: { _id: userId, settings: { disabledProviders: [] } },
        preferredProvider: 'openai',
        preferredModel: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'Hi' }],
      });
      expect(fallback2.provider).toBe('deepseek');
      expect(fallback2.fallbackInfo.used).toBe(true);
      expect(fallback2.fallbackInfo.fallbackProvider).toBe('deepseek');

      // Scenario C: All 3 fail -> returns error 502 without leaking API keys
      global.fetch = async () =>
        new Response(JSON.stringify({ error: { message: 'Upstream failure' } }), { status: 503 });

      const allFail = await request(app)
        .post('/api/ai/generate')
        .set('Authorization', `Bearer ${token}`)
        .send({ prompt: 'Hi', provider: 'openai' });
      expect(allFail.status).toBe(502);
      expect(allFail.body.message).toMatch(/All available AI providers failed/i);
      expect(allFail.body.message).not.toContain('sk-test-');
    });

    test('AI utility endpoints validate empty prompts and execute summarize, translate, explain-code, and monitoring', async () => {
      global.fetch = async () =>
        new Response(
          JSON.stringify({
            model: 'gpt-4o-mini',
            choices: [{ message: { content: 'Utility response' } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
          }),
          { status: 200 }
        );

      const emptyGen = await request(app)
        .post('/api/ai/generate')
        .set('Authorization', `Bearer ${token}`)
        .send({ prompt: '   ' });
      expect(emptyGen.status).toBe(400);

      const sumRes = await request(app)
        .post('/api/ai/summarize')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: 'Long text to summarize.' });
      expect(sumRes.status).toBe(200);
      expect(sumRes.body.content).toBe('Utility response');

      const transRes = await request(app)
        .post('/api/ai/translate')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: 'Hello world', targetLanguage: 'Spanish' });
      expect(transRes.status).toBe(200);

      const codeRes = await request(app)
        .post('/api/ai/explain-code')
        .set('Authorization', `Bearer ${token}`)
        .send({ code: 'const x = 1;', language: 'JavaScript', mode: 'explain' });
      expect(codeRes.status).toBe(200);

      const monRes = await request(app)
        .get('/api/ai/monitoring')
        .set('Authorization', `Bearer ${token}`);
      expect(monRes.status).toBe(200);
      expect(monRes.body.tokenUsage.totalTokens).toBeGreaterThan(0);
    });
  });

  describe('Chat Endpoints, SSE Streaming, Fallback Integrity, Share & Export', () => {
    let conversationId;
    let shareToken;

    test('POST /api/chat/message saves conversation & maintains context without duplicate records on fallback', async () => {
      global.fetch = async (url) => {
        if (String(url).includes('api.openai.com')) {
          return new Response(JSON.stringify({ error: { message: 'Rate limited' } }), { status: 429 });
        }
        if (String(url).includes('generativelanguage.googleapis.com')) {
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'First Gemini response' }] } }],
            }),
            { status: 200 }
          );
        }
        return new Response('{}', { status: 500 });
      };

      const res = await request(app)
        .post('/api/chat/message')
        .set('Authorization', `Bearer ${token}`)
        .send({ message: 'Explain JWT in one sentence.' });
      expect(res.status).toBe(200);
      conversationId = res.body.conversation._id;
      expect(res.body.fallbackInfo.used).toBe(true);
      expect(res.body.fallbackInfo.fallbackProvider).toBe('gemini');
      expect(res.body.conversation.messages.length).toBe(2);

      // Verify exactly 1 user + 1 assistant message persisted in DB (no duplicates)
      const dbConv = await Conversation.findById(conversationId);
      expect(dbConv.messages.length).toBe(2);
    });

    test('POST /api/ai/stream emits SSE meta, fallback, chunk, and done events', async () => {
      global.fetch = async (url) => {
        if (String(url).includes('api.openai.com')) {
          return new Response(
            makeSseStream([
              'data: {"model":"gpt-4o-mini","choices":[{"delta":{"content":"Streamed "}}]}\n\n',
              'data: {"choices":[{"delta":{"content":"reply"}}],"usage":{"prompt_tokens":4,"completion_tokens":2,"total_tokens":6}}\n\n',
              'data: [DONE]\n\n',
            ]),
            { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
          );
        }
        // Title & follow-up calls
        return new Response(
          JSON.stringify({
            model: 'gpt-4o-mini',
            choices: [{ message: { content: '["Follow up 1?"]' } }],
          }),
          { status: 200 }
        );
      };

      const res = await request(app)
        .post('/api/ai/stream')
        .set('Authorization', `Bearer ${token}`)
        .send({ conversationId, message: 'Follow-up stream message', provider: 'openai' });

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(res.text).toContain('event: meta');
      expect(res.text).toContain('event: chunk');
      expect(res.text).toContain('Streamed ');
      expect(res.text).toContain('event: done');
    });

    test('Conversation list, search, rename, pin, regenerate, feedback, share, export TXT/PDF, and delete', async () => {
      const listRes = await request(app)
        .get('/api/chat/conversations?page=1&limit=10')
        .set('Authorization', `Bearer ${token}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.conversations.length).toBeGreaterThanOrEqual(1);

      const putRes = await request(app)
        .put(`/api/chat/${conversationId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'JWT Security Discussion', isPinned: true });
      expect(putRes.status).toBe(200);
      expect(putRes.body.conversation.title).toBe('JWT Security Discussion');
      expect(putRes.body.conversation.isPinned).toBe(true);

      const searchRes = await request(app)
        .get('/api/chat/conversations?search=JWT%20Security')
        .set('Authorization', `Bearer ${token}`);
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.conversations.some((c) => c._id === conversationId)).toBe(true);

      global.fetch = async () =>
        new Response(
          JSON.stringify({
            model: 'gpt-4o-mini',
            choices: [{ message: { content: 'Regenerated response' } }],
          }),
          { status: 200 }
        );

      const regenRes = await request(app)
        .post(`/api/chat/${conversationId}/regenerate`)
        .set('Authorization', `Bearer ${token}`)
        .send({});
      expect(regenRes.status).toBe(200);
      expect(regenRes.body.assistantMessage.content).toBe('Regenerated response');

      const msgId = regenRes.body.assistantMessage._id;
      const fbRes = await request(app)
        .post(`/api/chat/${conversationId}/messages/${msgId}/feedback`)
        .set('Authorization', `Bearer ${token}`)
        .send({ feedback: 'like' });
      expect(fbRes.status).toBe(200);
      expect(fbRes.body.message.feedback).toBe('like');

      const shareRes = await request(app)
        .post(`/api/chat/${conversationId}/share`)
        .set('Authorization', `Bearer ${token}`)
        .send({ enable: true });
      expect(shareRes.status).toBe(200);
      shareToken = shareRes.body.shareToken;
      expect(shareToken).toBeTruthy();

      const publicShared = await request(app).get(`/api/chat/shared/${shareToken}`);
      expect(publicShared.status).toBe(200);
      expect(publicShared.body.conversation.title).toBe('JWT Security Discussion');

      const txtRes = await request(app)
        .get(`/api/chat/${conversationId}/export?format=txt`)
        .set('Authorization', `Bearer ${token}`);
      expect(txtRes.status).toBe(200);
      expect(txtRes.text).toContain('NexaAI Conversation Export');

      const pdfRes = await request(app)
        .get(`/api/chat/${conversationId}/export?format=pdf`)
        .set('Authorization', `Bearer ${token}`);
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers['content-type']).toContain('application/pdf');

      const delRes = await request(app)
        .delete(`/api/chat/${conversationId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(delRes.status).toBe(200);
    });
  });

  describe('File Upload, Extraction, Security & Assistants CRUD', () => {
    let uploadedFileId;
    let assistantId;

    test('Rejects empty 0-byte files, unsupported extensions, and oversized files', async () => {
      const emptyRes = await request(app)
        .post('/api/files/upload')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', Buffer.alloc(0), 'empty.txt');
      expect(emptyRes.status).toBe(400);
      expect(emptyRes.body.message).toMatch(/Empty/i);

      const badExtRes = await request(app)
        .post('/api/files/upload')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', Buffer.from('#!/bin/sh\nrm -rf /'), 'exploit.sh');
      expect(badExtRes.status).toBe(400);

      // Oversized > 10MB
      const oversized = Buffer.alloc(10 * 1024 * 1024 + 1024, 'a');
      const bigRes = await request(app)
        .post('/api/files/upload')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', oversized, 'too-big.txt');
      expect(bigRes.status).toBe(400);
    });

    test('Uploads TXT and PNG, sanitizes malicious path traversal filenames, analyzes document, and deletes file', async () => {
      const uploadRes = await request(app)
        .post('/api/files/upload')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', Buffer.from('Quarterly revenue increased by 24%.'), '../../etc/report.txt');
      expect(uploadRes.status).toBe(201);
      uploadedFileId = uploadRes.body.files[0].id;
      expect(uploadRes.body.files[0].originalName).toBe('report.txt');
      expect(uploadRes.body.files[0].hasExtractedText).toBe(true);

      // Upload 1x1 PNG image
      const pngBytes = Buffer.from(
        '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea73581840000000049454e44ae426082',
        'hex'
      );
      const imgRes = await request(app)
        .post('/api/files/upload')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', pngBytes, 'pixel.png');
      expect(imgRes.status).toBe(201);
      expect(imgRes.body.files[0].isImage).toBe(true);

      global.fetch = async () =>
        new Response(
          JSON.stringify({
            model: 'gpt-4o-mini',
            choices: [{ message: { content: 'Revenue rose by 24%.' } }],
          }),
          { status: 200 }
        );

      const analyzeRes = await request(app)
        .post('/api/files/analyze')
        .set('Authorization', `Bearer ${token}`)
        .send({ fileId: uploadedFileId, prompt: 'What was the revenue growth?' });
      expect(analyzeRes.status).toBe(200);
      expect(analyzeRes.body.analysis).toBe('Revenue rose by 24%.');

      const delRes = await request(app)
        .delete(`/api/files/${uploadedFileId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(delRes.status).toBe(200);
    });

    test('Assistants CRUD works cleanly', async () => {
      const listInit = await request(app)
        .get('/api/assistants')
        .set('Authorization', `Bearer ${token}`);
      expect(listInit.status).toBe(200);
      expect(listInit.body.assistants.length).toBeGreaterThanOrEqual(6);

      const createRes = await request(app)
        .post('/api/assistants')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'QA Security Persona',
          description: 'Audits APIs',
          systemPrompt: 'Focus on OWASP Top 10.',
        });
      expect(createRes.status).toBe(201);
      assistantId = createRes.body.assistant._id;

      const updateRes = await request(app)
        .put(`/api/assistants/${assistantId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'QA Security Persona v2' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.assistant.name).toBe('QA Security Persona v2');

      const delRes = await request(app)
        .delete(`/api/assistants/${assistantId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(delRes.status).toBe(200);
    });
  });
});

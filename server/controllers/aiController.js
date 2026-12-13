const fs = require('fs');
const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const CustomAssistant = require('../models/CustomAssistant');
const UploadedFile = require('../models/UploadedFile');
const ApiLog = require('../models/ApiLog');
const { getPublicModelsCatalog } = require('../config/aiConfig');
const {
  executeWithFallback,
  generateConversationTitle,
  generateFollowUpQuestions,
} = require('../services/ai/aiManager');
const { performWebSearch } = require('../services/webSearch');
const { readImageAsBase64 } = require('../utils/fileExtractor');
const { buildSystemPrompt, sanitizeInput } = require('../utils/tokenUtils');

async function resolveAttachments(userId, attachmentIds = []) {
  if (!Array.isArray(attachmentIds) || attachmentIds.length === 0) {
    return { attachmentsMeta: [], documentContexts: [], images: [] };
  }

  const validIds = attachmentIds.filter(
    (id) => typeof id === 'string' && mongoose.isValidObjectId(id)
  );
  if (validIds.length === 0) {
    return { attachmentsMeta: [], documentContexts: [], images: [] };
  }

  const files = await UploadedFile.find({
    _id: { $in: validIds },
    userId,
  });

  const attachmentsMeta = [];
  const documentContexts = [];
  const images = [];

  for (const file of files) {
    attachmentsMeta.push({
      fileId: file._id,
      name: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
      isImage: file.isImage,
    });

    if (file.isImage) {
      if (fs.existsSync(file.path)) {
        const base64 = await readImageAsBase64(file.path);
        images.push({ mimeType: file.mimeType, base64 });
      }
    } else if (file.extractedText) {
      documentContexts.push({
        name: file.originalName,
        extractedText: file.extractedText,
      });
    }
  }

  return { attachmentsMeta, documentContexts, images };
}

const getModels = async (req, res, next) => {
  try {
    const catalog = getPublicModelsCatalog(req.user?.settings?.disabledProviders || []);
    res.json({ providers: catalog });
  } catch (err) {
    next(err);
  }
};

const getMonitoring = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const [logs, stats] = await Promise.all([
      ApiLog.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
      ApiLog.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: { provider: '$provider', status: '$status' },
            count: { $sum: 1 },
            avgLatencyMs: { $avg: '$latencyMs' },
            tokens: { $sum: '$totalTokens' },
          },
        },
      ]),
    ]);

    res.json({
      tokenUsage: req.user.tokenUsage,
      dailyLimit: parseInt(process.env.MAX_DAILY_REQUESTS_PER_USER || '200', 10),
      breakdown: stats,
      recentLogs: logs,
    });
  } catch (err) {
    next(err);
  }
};

const generate = async (req, res, next) => {
  try {
    const {
      prompt,
      action = 'custom',
      tone = 'professional',
      targetLanguage = 'Spanish',
      provider,
      model,
    } = req.body;

    const cleanPrompt = sanitizeInput(prompt);
    if (!cleanPrompt) {
      return res.status(400).json({ message: 'Prompt content is required.' });
    }

    const actionPrompts = {
      email: `Write a well-structured ${tone} email based on the following details. Include a clear Subject line.`,
      grammar: 'Correct all grammar, spelling, punctuation, and awkward phrasing while preserving the original meaning. Also provide a brief list of key corrections made.',
      rewrite: `Rewrite the following text in a ${tone} tone, improving clarity and flow.`,
      summarize: 'Summarize the following content into a concise overview and bullet-point key takeaways.',
      translate: `Translate the following text accurately into ${targetLanguage}, preserving tone and context.`,
      description: `Write a compelling, ${tone} product or professional description based on the following details.`,
      blog: `Write a structured, engaging blog post with headings and a clear conclusion on the following topic (${tone} tone).`,
      explain_code: 'Explain the following code or programming concept clearly, step by step, with practical examples.',
      custom: 'Respond helpfully and accurately to the following request.',
    };

    const systemPrompt = buildSystemPrompt({
      assistantPrompt: actionPrompts[action] || actionPrompts.custom,
      userSettings: req.user.settings,
    });

    const result = await executeWithFallback({
      user: req.user,
      preferredProvider: provider || req.user.settings?.defaultProvider,
      preferredModel: model || req.user.settings?.defaultModel,
      systemPrompt,
      messages: [{ role: 'user', content: cleanPrompt }],
      endpoint: '/api/ai/generate',
      stream: false,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
};

const summarize = async (req, res, next) => {
  try {
    const cleanText = sanitizeInput(req.body.text || req.body.content);
    if (!cleanText) {
      return res.status(400).json({ message: 'Text to summarize is required.' });
    }

    const lengthHint = req.body.length || 'medium';
    const systemPrompt = buildSystemPrompt({
      assistantPrompt: `Summarize the provided text (${lengthHint} length). Provide a brief overview followed by key bullet points.`,
      userSettings: req.user.settings,
    });

    const result = await executeWithFallback({
      user: req.user,
      preferredProvider: req.body.provider || req.user.settings?.defaultProvider,
      preferredModel: req.body.model || req.user.settings?.defaultModel,
      systemPrompt,
      messages: [{ role: 'user', content: cleanText }],
      endpoint: '/api/ai/summarize',
      stream: false,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
};

const translate = async (req, res, next) => {
  try {
    const cleanText = sanitizeInput(req.body.text || req.body.content);
    const targetLanguage = sanitizeInput(req.body.targetLanguage || 'Spanish');
    const sourceLanguage = sanitizeInput(req.body.sourceLanguage || 'auto-detect');

    if (!cleanText) {
      return res.status(400).json({ message: 'Text to translate is required.' });
    }

    const systemPrompt = buildSystemPrompt({
      assistantPrompt: `Translate the user's text from ${sourceLanguage} to ${targetLanguage}. Preserve nuance, formatting, and tone. Provide only the translation and brief notes if idioms require clarification.`,
      userSettings: req.user.settings,
    });

    const result = await executeWithFallback({
      user: req.user,
      preferredProvider: req.body.provider || req.user.settings?.defaultProvider,
      preferredModel: req.body.model || req.user.settings?.defaultModel,
      systemPrompt,
      messages: [{ role: 'user', content: cleanText }],
      endpoint: '/api/ai/translate',
      stream: false,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
};

const explainCode = async (req, res, next) => {
  try {
    const code = sanitizeInput(req.body.code || req.body.prompt);
    const language = sanitizeInput(req.body.language || 'JavaScript');
    const mode = sanitizeInput(req.body.mode || 'explain');

    if (!code) {
      return res.status(400).json({ message: 'Code or programming prompt is required.' });
    }

    const supported = ['Java', 'JavaScript', 'Python', 'C', 'C++', 'SQL'];
    const langLabel = supported.includes(language) ? language : language || 'programming';

    const modeInstructions = {
      generate: `Generate clean, production-quality ${langLabel} source code for the request. Include brief usage notes and edge-case handling.`,
      explain: `Explain the following ${langLabel} code line by line / block by block in clear, beginner-friendly language.`,
      debug: `Analyze the following ${langLabel} code or error, identify the root cause(s), and provide the corrected code with explanations.`,
      optimize: `Review the following ${langLabel} code and suggest a more optimal, readable, and performant solution, comparing time/space complexity.`,
    };

    const systemPrompt = buildSystemPrompt({
      assistantPrompt: `You are NexaAI Coding Assistant specializing in ${langLabel}. ${
        modeInstructions[mode] || modeInstructions.explain
      } Always wrap code in properly tagged markdown code fences.`,
      userSettings: req.user.settings,
    });

    const result = await executeWithFallback({
      user: req.user,
      preferredProvider: req.body.provider || req.user.settings?.defaultProvider,
      preferredModel: req.body.model || req.user.settings?.defaultModel,
      systemPrompt,
      messages: [{ role: 'user', content: code }],
      endpoint: '/api/ai/explain-code',
      stream: false,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
};

function sendSseEvent(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

const streamChat = async (req, res) => {
  const abortController = new AbortController();
  let clientDisconnected = false;

  req.on('close', () => {
    if (!res.writableEnded) {
      clientDisconnected = true;
      abortController.abort();
    }
  });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    const {
      conversationId,
      message,
      provider,
      model,
      assistantId,
      webSearch = false,
      attachmentIds = [],
      action = 'send',
      messageId,
    } = req.body;

    const cleanMessage = sanitizeInput(message || '');

    if (action === 'send' && !cleanMessage && (!attachmentIds || attachmentIds.length === 0)) {
      sendSseEvent(res, 'error', { message: 'Message or attachment is required.' });
      return res.end();
    }

    let validatedAssistantId = null;
    if (assistantId) {
      if (typeof assistantId !== 'string' || !mongoose.isValidObjectId(assistantId)) {
        sendSseEvent(res, 'error', { message: 'Invalid assistantId.' });
        return res.end();
      }
      const ownedAssistant = await CustomAssistant.findOne({
        _id: assistantId,
        userId: req.user._id,
      });
      if (!ownedAssistant) {
        sendSseEvent(res, 'error', { message: 'Assistant not found.' });
        return res.end();
      }
      validatedAssistantId = ownedAssistant._id;
    }

    let conversation = null;
    if (conversationId) {
      if (typeof conversationId !== 'string' || !mongoose.isValidObjectId(conversationId)) {
        sendSseEvent(res, 'error', { message: 'Invalid conversationId.' });
        return res.end();
      }
      conversation = await Conversation.findOne({
        _id: conversationId,
        userId: req.user._id,
      });
      if (!conversation) {
        sendSseEvent(res, 'error', { message: 'Conversation not found.' });
        return res.end();
      }
    } else {
      conversation = await Conversation.create({
        userId: req.user._id,
        title: 'New Conversation',
        selectedProvider: provider || req.user.settings?.defaultProvider || 'openai',
        selectedModel: model || req.user.settings?.defaultModel || 'gpt-4o-mini',
        assistantId: validatedAssistantId,
        messages: [],
      });
    }

    const activeProvider = provider || conversation.selectedProvider || req.user.settings?.defaultProvider || 'openai';
    const activeModel = model || conversation.selectedModel || req.user.settings?.defaultModel || 'gpt-4o-mini';
    const activeAssistantId = assistantId !== undefined ? validatedAssistantId : conversation.assistantId;

    conversation.selectedProvider = activeProvider;
    conversation.selectedModel = activeModel;
    conversation.assistantId = activeAssistantId || null;

    let assistantPrompt = '';
    if (activeAssistantId) {
      const assistant = await CustomAssistant.findOne({
        _id: activeAssistantId,
        userId: req.user._id,
      });
      if (assistant) assistantPrompt = assistant.systemPrompt;
    }

    const { attachmentsMeta, documentContexts, images } = await resolveAttachments(
      req.user._id,
      attachmentIds
    );

    if (action === 'edit' && messageId) {
      const idx = conversation.messages.findIndex((m) => String(m._id) === String(messageId));
      if (idx === -1) {
        sendSseEvent(res, 'error', { message: 'Target message not found.' });
        return res.end();
      }
      conversation.messages[idx].content = cleanMessage;
      conversation.messages[idx].timestamp = new Date();
      conversation.messages = conversation.messages.slice(0, idx + 1);
    } else if (action === 'regenerate') {
      if (conversation.messages.length === 0) {
        sendSseEvent(res, 'error', { message: 'Nothing to regenerate.' });
        return res.end();
      }
      if (messageId) {
        const idx = conversation.messages.findIndex((m) => String(m._id) === String(messageId));
        if (idx !== -1) {
          conversation.messages = conversation.messages.slice(0, idx);
        }
      } else if (conversation.messages[conversation.messages.length - 1]?.role === 'assistant') {
        conversation.messages.pop();
      }
    } else if (action === 'continue') {
      // Keep full history and prompt continuation
    } else {
      conversation.messages.push({
        role: 'user',
        content: cleanMessage || 'Please analyze the attached file(s).',
        attachments: attachmentsMeta,
        timestamp: new Date(),
      });
    }

    const isFirstExchange = conversation.messages.filter((m) => m.role === 'user').length === 1 && conversation.title === 'New Conversation';
    const lastUserMsg = [...conversation.messages].reverse().find((m) => m.role === 'user');
    const queryForSearch = cleanMessage || lastUserMsg?.content || '';

    sendSseEvent(res, 'meta', {
      conversationId: conversation._id,
      userMessageId: lastUserMsg?._id || null,
    });

    let webSources = [];
    if (webSearch && queryForSearch) {
      webSources = await performWebSearch(queryForSearch);
      sendSseEvent(res, 'web_sources', { sources: webSources });
    }

    // Load documents referenced in recent user messages if none passed explicitly in regenerate/continue
    if (documentContexts.length === 0 && lastUserMsg?.attachments?.length > 0) {
      const fileIds = lastUserMsg.attachments.map((a) => a.fileId).filter(Boolean);
      const reloaded = await resolveAttachments(req.user._id, fileIds);
      documentContexts.push(...reloaded.documentContexts);
      images.push(...reloaded.images);
    }

    const systemPrompt = buildSystemPrompt({
      assistantPrompt,
      userSettings: req.user.settings,
      webSources,
      documentContexts,
    });

    const contextMessages = conversation.messages.slice(-20).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    if (action === 'continue') {
      contextMessages.push({
        role: 'user',
        content: 'Continue your previous response seamlessly from exactly where you left off without repeating earlier text.',
      });
    }

    let streamedText = '';
    let fallbackEventSent = null;

    const aiResult = await executeWithFallback({
      user: req.user,
      preferredProvider: activeProvider,
      preferredModel: activeModel,
      systemPrompt,
      messages: contextMessages,
      images,
      endpoint: '/api/ai/stream',
      stream: true,
      signal: abortController.signal,
      onFallback: (info) => {
        fallbackEventSent = info;
        sendSseEvent(res, 'fallback', info);
      },
      onChunk: (chunk) => {
        streamedText += chunk;
        sendSseEvent(res, 'chunk', { text: chunk });
      },
    });

    const finalContent = aiResult.content || streamedText;
    let savedAssistantMsg;

    if (action === 'continue' && conversation.messages[conversation.messages.length - 1]?.role === 'assistant') {
      const lastAssistant = conversation.messages[conversation.messages.length - 1];
      lastAssistant.content = `${lastAssistant.content}\n${finalContent}`.trim();
      lastAssistant.model = aiResult.model;
      lastAssistant.provider = aiResult.provider;
      lastAssistant.timestamp = new Date();
      savedAssistantMsg = lastAssistant;
    } else {
      conversation.messages.push({
        role: 'assistant',
        content: finalContent,
        model: aiResult.model,
        provider: aiResult.provider,
        webSources,
        fallbackInfo: aiResult.fallbackInfo || fallbackEventSent || { used: false },
        tokenUsage: aiResult.usage,
        timestamp: new Date(),
      });
      savedAssistantMsg = conversation.messages[conversation.messages.length - 1];
    }

    if (isFirstExchange) {
      conversation.title = await generateConversationTitle({
        firstUserMessage: queryForSearch,
        user: req.user,
      });
    }

    const followUps = await generateFollowUpQuestions({
      lastUserMessage: queryForSearch,
      lastAssistantMessage: finalContent,
      user: req.user,
    });
    savedAssistantMsg.suggestedFollowUps = followUps;

    await conversation.save();

    sendSseEvent(res, 'done', {
      conversationId: conversation._id,
      title: conversation.title,
      message: savedAssistantMsg,
      suggestedFollowUps: followUps,
      fallbackInfo: aiResult.fallbackInfo,
    });
    res.end();
  } catch (err) {
    if (clientDisconnected || err.name === 'AbortError') {
      return res.end();
    }
    sendSseEvent(res, 'error', { message: err.message || 'AI streaming failed.' });
    res.end();
  }
};

module.exports = {
  getModels,
  getMonitoring,
  generate,
  summarize,
  translate,
  explainCode,
  streamChat,
  resolveAttachments,
};

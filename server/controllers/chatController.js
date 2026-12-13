const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const CustomAssistant = require('../models/CustomAssistant');
const {
  executeWithFallback,
  generateConversationTitle,
  generateFollowUpQuestions,
} = require('../services/ai/aiManager');
const { performWebSearch } = require('../services/webSearch');
const { resolveAttachments } = require('./aiController');
const {
  buildSystemPrompt,
  generateShareToken,
  sanitizeInput,
} = require('../utils/tokenUtils');
const { streamConversationPdf, formatConversationTxt } = require('../utils/pdfExporter');

async function resolveOwnedAssistantId(assistantId, userId) {
  if (!assistantId) return null;
  if (typeof assistantId !== 'string' || !mongoose.isValidObjectId(assistantId)) {
    const err = new Error('Invalid assistant identifier.');
    err.statusCode = 400;
    throw err;
  }
  const owned = await CustomAssistant.findOne({ _id: assistantId, userId });
  if (!owned) {
    const err = new Error('Assistant not found.');
    err.statusCode = 404;
    throw err;
  }
  return owned._id;
}

const sendMessage = async (req, res, next) => {
  try {
    const {
      conversationId,
      message,
      provider,
      model,
      assistantId,
      webSearch = false,
      attachmentIds = [],
    } = req.body;

    const cleanMessage = sanitizeInput(message || '');
    if (!cleanMessage && (!attachmentIds || attachmentIds.length === 0)) {
      return res.status(400).json({ message: 'Message or attachment is required.' });
    }

    const validatedAssistantId = assistantId !== undefined
      ? await resolveOwnedAssistantId(assistantId, req.user._id)
      : undefined;

    let conversation = null;
    if (conversationId) {
      if (typeof conversationId !== 'string' || !mongoose.isValidObjectId(conversationId)) {
        return res.status(400).json({ message: 'Invalid conversation identifier.' });
      }
      conversation = await Conversation.findOne({
        _id: conversationId,
        userId: req.user._id,
      });
      if (!conversation) {
        return res.status(404).json({ message: 'Conversation not found.' });
      }
    } else {
      conversation = await Conversation.create({
        userId: req.user._id,
        title: 'New Conversation',
        selectedProvider: provider || req.user.settings?.defaultProvider || 'openai',
        selectedModel: model || req.user.settings?.defaultModel || 'gpt-4o-mini',
        assistantId: validatedAssistantId || null,
        messages: [],
      });
    }

    const activeProvider = provider || conversation.selectedProvider || req.user.settings?.defaultProvider || 'openai';
    const activeModel = model || conversation.selectedModel || req.user.settings?.defaultModel || 'gpt-4o-mini';

    conversation.selectedProvider = activeProvider;
    conversation.selectedModel = activeModel;
    if (validatedAssistantId !== undefined) conversation.assistantId = validatedAssistantId;

    let assistantPrompt = '';
    if (conversation.assistantId) {
      const assistant = await CustomAssistant.findOne({
        _id: conversation.assistantId,
        userId: req.user._id,
      });
      if (assistant) assistantPrompt = assistant.systemPrompt;
    }

    const { attachmentsMeta, documentContexts, images } = await resolveAttachments(
      req.user._id,
      attachmentIds
    );

    conversation.messages.push({
      role: 'user',
      content: cleanMessage || 'Please analyze the attached file(s).',
      attachments: attachmentsMeta,
      timestamp: new Date(),
    });

    const isFirstExchange =
      conversation.messages.filter((m) => m.role === 'user').length === 1 &&
      conversation.title === 'New Conversation';

    const webSources = webSearch && cleanMessage ? await performWebSearch(cleanMessage) : [];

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

    const aiResult = await executeWithFallback({
      user: req.user,
      preferredProvider: activeProvider,
      preferredModel: activeModel,
      systemPrompt,
      messages: contextMessages,
      images,
      endpoint: '/api/chat/message',
      stream: false,
    });

    const followUps = await generateFollowUpQuestions({
      lastUserMessage: cleanMessage,
      lastAssistantMessage: aiResult.content,
      user: req.user,
    });

    conversation.messages.push({
      role: 'assistant',
      content: aiResult.content,
      model: aiResult.model,
      provider: aiResult.provider,
      webSources,
      fallbackInfo: aiResult.fallbackInfo,
      suggestedFollowUps: followUps,
      tokenUsage: aiResult.usage,
      timestamp: new Date(),
    });

    if (isFirstExchange) {
      conversation.title = await generateConversationTitle({
        firstUserMessage: cleanMessage,
        user: req.user,
      });
    }

    await conversation.save();

    res.json({
      conversation,
      assistantMessage: conversation.messages[conversation.messages.length - 1],
      fallbackInfo: aiResult.fallbackInfo,
    });
  } catch (err) {
    next(err);
  }
};

const getConversations = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '20', 10)));
    const search = sanitizeInput(req.query.search || '');
    const archived = req.query.archived === 'true';

    const filter = {
      userId: req.user._id,
      isArchived: archived,
    };

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { 'messages.content': regex }];
    }

    const [total, conversations] = await Promise.all([
      Conversation.countDocuments(filter),
      Conversation.find(filter)
        .select('title selectedModel selectedProvider assistantId isPinned isArchived isShared shareToken updatedAt createdAt messages')
        .sort({ isPinned: -1, updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const summaries = conversations.map((c) => ({
      _id: c._id,
      title: c.title,
      selectedModel: c.selectedModel,
      selectedProvider: c.selectedProvider,
      assistantId: c.assistantId,
      isPinned: c.isPinned,
      isArchived: c.isArchived,
      isShared: c.isShared,
      shareToken: c.shareToken,
      messageCount: (c.messages || []).length,
      lastMessagePreview:
        c.messages && c.messages.length > 0
          ? c.messages[c.messages.length - 1].content.slice(0, 80)
          : '',
      updatedAt: c.updatedAt,
      createdAt: c.createdAt,
    }));

    res.json({
      conversations: summaries,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

const createConversation = async (req, res, next) => {
  try {
    const validatedAssistantId = await resolveOwnedAssistantId(req.body.assistantId, req.user._id);
    const conversation = await Conversation.create({
      userId: req.user._id,
      title: sanitizeInput(req.body.title || 'New Conversation') || 'New Conversation',
      selectedProvider: req.body.provider || req.user.settings?.defaultProvider || 'openai',
      selectedModel: req.body.model || req.user.settings?.defaultModel || 'gpt-4o-mini',
      assistantId: validatedAssistantId,
      messages: [],
    });

    res.status(201).json({ conversation });
  } catch (err) {
    next(err);
  }
};

const getConversation = async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    res.json({ conversation });
  } catch (err) {
    next(err);
  }
};

const updateConversation = async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    if (req.body.title !== undefined) {
      const cleanTitle = sanitizeInput(req.body.title);
      if (cleanTitle) conversation.title = cleanTitle.slice(0, 160);
    }
    if (typeof req.body.isPinned === 'boolean') {
      conversation.isPinned = req.body.isPinned;
    }
    if (typeof req.body.isArchived === 'boolean') {
      conversation.isArchived = req.body.isArchived;
    }
    if (req.body.selectedModel) {
      conversation.selectedModel = req.body.selectedModel;
    }
    if (['openai', 'gemini', 'deepseek'].includes(req.body.selectedProvider)) {
      conversation.selectedProvider = req.body.selectedProvider;
    }
    if (req.body.assistantId !== undefined) {
      conversation.assistantId = await resolveOwnedAssistantId(req.body.assistantId, req.user._id);
    }
    if (req.body.clearMessages === true) {
      conversation.messages = [];
    }

    await conversation.save();
    res.json({ conversation });
  } catch (err) {
    next(err);
  }
};

const deleteConversation = async (req, res, next) => {
  try {
    const conversation = await Conversation.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    res.json({ message: 'Conversation deleted successfully.' });
  } catch (err) {
    next(err);
  }
};

const clearAllHistory = async (req, res, next) => {
  try {
    await Conversation.deleteMany({ userId: req.user._id });
    res.json({ message: 'All conversations cleared.' });
  } catch (err) {
    next(err);
  }
};

const regenerateResponse = async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    const { messageId, provider, model } = req.body || {};
    if (messageId) {
      const idx = conversation.messages.findIndex((m) => String(m._id) === String(messageId));
      if (idx !== -1) {
        conversation.messages = conversation.messages.slice(0, idx);
      }
    } else if (conversation.messages[conversation.messages.length - 1]?.role === 'assistant') {
      conversation.messages.pop();
    }

    if (conversation.messages.length === 0) {
      return res.status(400).json({ message: 'No user message available to regenerate.' });
    }

    let assistantPrompt = '';
    if (conversation.assistantId) {
      const assistant = await CustomAssistant.findOne({
        _id: conversation.assistantId,
        userId: req.user._id,
      });
      if (assistant) assistantPrompt = assistant.systemPrompt;
    }

    const lastUserMsg = [...conversation.messages].reverse().find((m) => m.role === 'user');
    const fileIds = (lastUserMsg?.attachments || []).map((a) => a.fileId).filter(Boolean);
    const { documentContexts, images } = await resolveAttachments(req.user._id, fileIds);

    const systemPrompt = buildSystemPrompt({
      assistantPrompt,
      userSettings: req.user.settings,
      documentContexts,
    });

    const result = await executeWithFallback({
      user: req.user,
      preferredProvider: provider || conversation.selectedProvider,
      preferredModel: model || conversation.selectedModel,
      systemPrompt,
      messages: conversation.messages.slice(-20).map((m) => ({
        role: m.role,
        content: m.content,
      })),
      images,
      endpoint: `/api/chat/${conversation._id}/regenerate`,
      stream: false,
    });

    conversation.messages.push({
      role: 'assistant',
      content: result.content,
      model: result.model,
      provider: result.provider,
      fallbackInfo: result.fallbackInfo,
      tokenUsage: result.usage,
      timestamp: new Date(),
    });

    await conversation.save();

    res.json({
      conversation,
      assistantMessage: conversation.messages[conversation.messages.length - 1],
      fallbackInfo: result.fallbackInfo,
    });
  } catch (err) {
    next(err);
  }
};

const submitFeedback = async (req, res, next) => {
  try {
    const { feedback } = req.body;
    if (!['like', 'dislike', null].includes(feedback)) {
      return res.status(400).json({ message: 'Invalid feedback value.' });
    }

    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    const msg = conversation.messages.id(req.params.messageId);
    if (!msg) {
      return res.status(404).json({ message: 'Message not found.' });
    }

    msg.feedback = feedback;
    await conversation.save();
    res.json({ message: msg });
  } catch (err) {
    next(err);
  }
};

const toggleShare = async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    const enable = req.body?.enable !== undefined ? Boolean(req.body.enable) : !conversation.isShared;
    conversation.isShared = enable;
    if (enable && !conversation.shareToken) {
      conversation.shareToken = generateShareToken();
    } else if (!enable) {
      conversation.shareToken = undefined;
    }

    await conversation.save();
    res.json({
      isShared: conversation.isShared,
      shareToken: conversation.shareToken || null,
    });
  } catch (err) {
    next(err);
  }
};

const getSharedConversation = async (req, res, next) => {
  try {
    const conversation = await Conversation.findOne({
      shareToken: req.params.shareToken,
      isShared: true,
    }).select('title selectedModel selectedProvider messages createdAt updatedAt');

    if (!conversation) {
      return res.status(404).json({ message: 'Shared conversation not found or link has been revoked.' });
    }

    res.json({ conversation });
  } catch (err) {
    next(err);
  }
};

const exportConversation = async (req, res, next) => {
  try {
    const format = (req.query.format || 'txt').toLowerCase();
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    if (format === 'pdf') {
      return streamConversationPdf(res, conversation);
    }

    const safeTitle = (conversation.title || 'NexaAI-Conversation')
      .replace(/[^a-zA-Z0-9-_ ]/g, '')
      .trim()
      .slice(0, 60) || 'NexaAI-Conversation';

    const textContent = formatConversationTxt(conversation);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.txt"`);
    res.send(textContent);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  sendMessage,
  getConversations,
  createConversation,
  getConversation,
  updateConversation,
  deleteConversation,
  clearAllHistory,
  regenerateResponse,
  submitFeedback,
  toggleShare,
  getSharedConversation,
  exportConversation,
};

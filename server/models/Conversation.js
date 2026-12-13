const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedFile' },
    name: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, default: 0 },
    isImage: { type: Boolean, default: false },
  },
  { _id: false }
);

const webSourceSchema = new mongoose.Schema(
  {
    title: { type: String, default: '' },
    url: { type: String, default: '' },
    snippet: { type: String, default: '' },
    source: { type: String, default: '' },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ['user', 'assistant', 'system'],
    required: true,
  },
  content: {
    type: String,
    default: '',
  },
  model: {
    type: String,
    default: '',
  },
  provider: {
    type: String,
    default: '',
  },
  attachments: {
    type: [attachmentSchema],
    default: [],
  },
  webSources: {
    type: [webSourceSchema],
    default: [],
  },
  fallbackInfo: {
    used: { type: Boolean, default: false },
    originalProvider: { type: String, default: '' },
    fallbackProvider: { type: String, default: '' },
    reason: { type: String, default: '' },
  },
  feedback: {
    type: String,
    enum: ['like', 'dislike', null],
    default: null,
  },
  suggestedFollowUps: {
    type: [String],
    default: [],
  },
  tokenUsage: {
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
    totalTokens: { type: Number, default: 0 },
  },
  isError: {
    type: Boolean,
    default: false,
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

const conversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: 'New Conversation',
      trim: true,
      maxlength: 160,
    },
    selectedModel: {
      type: String,
      default: 'gpt-4o-mini',
    },
    selectedProvider: {
      type: String,
      enum: ['openai', 'gemini', 'deepseek'],
      default: 'openai',
    },
    assistantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomAssistant',
      default: null,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    isShared: {
      type: Boolean,
      default: false,
    },
    shareToken: {
      type: String,
      unique: true,
      sparse: true,
    },
    messages: {
      type: [messageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

conversationSchema.index({ userId: 1, isArchived: 1, isPinned: -1, updatedAt: -1 });

module.exports = mongoose.model('Conversation', conversationSchema);

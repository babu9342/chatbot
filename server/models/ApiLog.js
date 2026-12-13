const mongoose = require('mongoose');

const apiLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    provider: {
      type: String,
      required: true,
    },
    model: {
      type: String,
      default: '',
    },
    endpoint: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['success', 'error', 'fallback'],
      required: true,
    },
    latencyMs: {
      type: Number,
      default: 0,
    },
    promptTokens: {
      type: Number,
      default: 0,
    },
    completionTokens: {
      type: Number,
      default: 0,
    },
    totalTokens: {
      type: Number,
      default: 0,
    },
    fallbackFrom: {
      type: String,
      default: '',
    },
    errorMessage: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

apiLogSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('ApiLog', apiLogSchema);

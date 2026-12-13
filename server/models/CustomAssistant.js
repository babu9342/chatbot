const mongoose = require('mongoose');

const customAssistantSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Assistant name is required'],
      trim: true,
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Description cannot exceed 300 characters'],
    },
    systemPrompt: {
      type: String,
      required: [true, 'System instructions are required'],
      trim: true,
      maxlength: [4000, 'System prompt cannot exceed 4000 characters'],
    },
    category: {
      type: String,
      default: 'Custom',
      trim: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('CustomAssistant', customAssistantSchema);

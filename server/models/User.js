const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    settings: {
      defaultProvider: {
        type: String,
        enum: ['openai', 'gemini', 'deepseek'],
        default: 'openai',
      },
      defaultModel: {
        type: String,
        default: 'gpt-4o-mini',
      },
      theme: {
        type: String,
        enum: ['light', 'dark'],
        default: 'light',
      },
      language: {
        type: String,
        default: 'English',
      },
      responseLength: {
        type: String,
        enum: ['concise', 'balanced', 'detailed'],
        default: 'balanced',
      },
      customInstructions: {
        type: String,
        default: '',
        maxlength: 2000,
      },
      soundEnabled: {
        type: Boolean,
        default: true,
      },
      disabledProviders: {
        type: [String],
        default: [],
      },
    },
    tokenUsage: {
      totalPromptTokens: { type: Number, default: 0 },
      totalCompletionTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
      dailyRequests: { type: Number, default: 0 },
      dailyResetAt: { type: Date, default: Date.now },
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);

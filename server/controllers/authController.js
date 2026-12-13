const fs = require('fs');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const CustomAssistant = require('../models/CustomAssistant');
const UploadedFile = require('../models/UploadedFile');
const ApiLog = require('../models/ApiLog');
const { generateToken, sanitizeInput } = require('../utils/tokenUtils');

const DEFAULT_PERSONAS = [
  {
    name: 'General AI Assistant',
    description: 'Balanced, accurate assistant for everyday questions, analysis, and brainstorming.',
    systemPrompt: 'You are NexaAI, a clear, accurate, and helpful general-purpose assistant.',
    category: 'General',
    isDefault: true,
  },
  {
    name: 'Programming Tutor',
    description: 'Patient software engineering mentor that explains concepts step by step with clean examples.',
    systemPrompt:
      'You are an expert Programming Tutor. Explain algorithms, syntax, and debugging concepts clearly with well-commented code examples and check for common pitfalls.',
    category: 'Coding',
    isDefault: true,
  },
  {
    name: 'Interview Preparation Assistant',
    description: 'Conducts mock technical and behavioral interviews with actionable feedback.',
    systemPrompt:
      'You are an Interview Preparation Coach. Ask realistic technical or behavioral questions, evaluate answers constructively, highlight strengths, and suggest concrete improvements.',
    category: 'Career',
    isDefault: true,
  },
  {
    name: 'English Communication Assistant',
    description: 'Polishes grammar, tone, clarity, and fluency for professional communication.',
    systemPrompt:
      'You are an English Communication Coach. Improve grammar, vocabulary, tone, and clarity while preserving the user’s intended meaning, and briefly explain key improvements.',
    category: 'Writing',
    isDefault: true,
  },
  {
    name: 'Content Writer',
    description: 'Crafts engaging articles, emails, marketing copy, and structured documentation.',
    systemPrompt:
      'You are a skilled Content Writer. Produce engaging, well-structured, reader-focused copy tailored to the requested audience and tone.',
    category: 'Writing',
    isDefault: true,
  },
  {
    name: 'Research Assistant',
    description: 'Synthesizes complex topics objectively with structured summaries and critical questions.',
    systemPrompt:
      'You are a rigorous Research Assistant. Organize information clearly with headings, distinguish verified facts from assumptions, and highlight gaps or next avenues to explore.',
    category: 'Research',
    isDefault: true,
  },
];

async function seedDefaultPersonasForUser(userId) {
  const docs = DEFAULT_PERSONAS.map((persona) => ({
    ...persona,
    userId,
  }));
  await CustomAssistant.insertMany(docs);
}

function formatUserResponse(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    settings: user.settings,
    tokenUsage: user.tokenUsage,
    createdAt: user.createdAt,
  };
}

const register = async (req, res, next) => {
  try {
    const name = sanitizeInput(req.body.name);
    const email = sanitizeInput(req.body.email).toLowerCase();
    const password = req.body.password;

    if (!name || name.length < 2) {
      return res.status(400).json({ message: 'Name must be at least 2 characters.' });
    }
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Please provide a valid email address.' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({ name, email, password });
    await seedDefaultPersonasForUser(user._id);

    const token = generateToken(user._id);
    res.status(201).json({
      token,
      user: formatUserResponse(user),
    });
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const email = sanitizeInput(req.body.email).toLowerCase();
    const password = req.body.password;

    if (!email || typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = generateToken(user._id);
    res.json({
      token,
      user: formatUserResponse(user),
    });
  } catch (err) {
    next(err);
  }
};

const getProfile = async (req, res, next) => {
  try {
    res.json({ user: formatUserResponse(req.user) });
  } catch (err) {
    next(err);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (req.body.name !== undefined) {
      const cleanName = sanitizeInput(req.body.name);
      if (cleanName.length < 2) {
        return res.status(400).json({ message: 'Name must be at least 2 characters.' });
      }
      user.name = cleanName;
    }

    if (req.body.email !== undefined) {
      const cleanEmail = sanitizeInput(req.body.email).toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
        return res.status(400).json({ message: 'Invalid email address.' });
      }
      if (cleanEmail !== user.email) {
        const exists = await User.findOne({ email: cleanEmail });
        if (exists) {
          return res.status(409).json({ message: 'Email is already in use.' });
        }
        user.email = cleanEmail;
      }
    }

    if (req.body.settings && typeof req.body.settings === 'object') {
      const s = req.body.settings;
      if (['openai', 'gemini', 'deepseek'].includes(s.defaultProvider)) {
        user.settings.defaultProvider = s.defaultProvider;
      }
      if (typeof s.defaultModel === 'string' && s.defaultModel.trim()) {
        user.settings.defaultModel = s.defaultModel.trim();
      }
      if (['light', 'dark'].includes(s.theme)) {
        user.settings.theme = s.theme;
      }
      if (typeof s.language === 'string' && s.language.trim()) {
        user.settings.language = sanitizeInput(s.language).slice(0, 40);
      }
      if (['concise', 'balanced', 'detailed'].includes(s.responseLength)) {
        user.settings.responseLength = s.responseLength;
      }
      if (typeof s.customInstructions === 'string') {
        user.settings.customInstructions = sanitizeInput(s.customInstructions).slice(0, 2000);
      }
      if (typeof s.soundEnabled === 'boolean') {
        user.settings.soundEnabled = s.soundEnabled;
      }
      if (Array.isArray(s.disabledProviders)) {
        user.settings.disabledProviders = s.disabledProviders.filter((p) =>
          ['openai', 'gemini', 'deepseek'].includes(p)
        );
      }
    }

    await user.save();
    res.json({ user: formatUserResponse(user) });
  } catch (err) {
    next(err);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (
      typeof currentPassword !== 'string' ||
      !currentPassword ||
      typeof newPassword !== 'string' ||
      !newPassword
    ) {
      return res.status(400).json({ message: 'Current and new passwords are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    user.password = newPassword;
    await user.save();

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
};

const deleteAccount = async (req, res, next) => {
  try {
    const { password } = req.body || {};
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (password !== undefined) {
      if (typeof password !== 'string' || !password) {
        return res.status(400).json({ message: 'Password confirmation must be a non-empty string.' });
      }
      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({ message: 'Incorrect password confirmation.' });
      }
    }

    const userFiles = await UploadedFile.find({ userId: user._id });
    for (const f of userFiles) {
      if (f.path && fs.existsSync(f.path)) {
        try {
          fs.unlinkSync(f.path);
        } catch {
          // ignore cleanup failure
        }
      }
    }

    await Promise.all([
      UploadedFile.deleteMany({ userId: user._id }),
      Conversation.deleteMany({ userId: user._id }),
      CustomAssistant.deleteMany({ userId: user._id }),
      ApiLog.deleteMany({ userId: user._id }),
      User.deleteOne({ _id: user._id }),
    ]);

    res.json({ message: 'Account and all associated data permanently deleted.' });
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res) => {
  res.json({ message: 'Logged out successfully.' });
};

module.exports = {
  register,
  login,
  logout,
  getProfile,
  updateProfile,
  changePassword,
  deleteAccount,
  seedDefaultPersonasForUser,
};

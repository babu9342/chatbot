const CustomAssistant = require('../models/CustomAssistant');
const { seedDefaultPersonasForUser } = require('./authController');
const { sanitizeInput } = require('../utils/tokenUtils');

const getAssistants = async (req, res, next) => {
  try {
    let assistants = await CustomAssistant.find({ userId: req.user._id }).sort({
      isDefault: -1,
      createdAt: 1,
    });

    if (assistants.length === 0) {
      await seedDefaultPersonasForUser(req.user._id);
      assistants = await CustomAssistant.find({ userId: req.user._id }).sort({
        isDefault: -1,
        createdAt: 1,
      });
    }

    res.json({ assistants });
  } catch (err) {
    next(err);
  }
};

const createAssistant = async (req, res, next) => {
  try {
    const name = sanitizeInput(req.body.name);
    const description = sanitizeInput(req.body.description || '');
    const systemPrompt = sanitizeInput(req.body.systemPrompt);
    const category = sanitizeInput(req.body.category || 'Custom');

    if (!name || !systemPrompt) {
      return res.status(400).json({ message: 'Assistant name and system instructions are required.' });
    }

    const assistant = await CustomAssistant.create({
      userId: req.user._id,
      name,
      description,
      systemPrompt,
      category,
      isDefault: false,
    });

    res.status(201).json({ assistant });
  } catch (err) {
    next(err);
  }
};

const updateAssistant = async (req, res, next) => {
  try {
    const assistant = await CustomAssistant.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!assistant) {
      return res.status(404).json({ message: 'Assistant not found.' });
    }

    if (req.body.name !== undefined) {
      const name = sanitizeInput(req.body.name);
      if (!name) return res.status(400).json({ message: 'Assistant name cannot be empty.' });
      assistant.name = name;
    }
    if (req.body.description !== undefined) {
      assistant.description = sanitizeInput(req.body.description);
    }
    if (req.body.systemPrompt !== undefined) {
      const systemPrompt = sanitizeInput(req.body.systemPrompt);
      if (!systemPrompt) return res.status(400).json({ message: 'System instructions cannot be empty.' });
      assistant.systemPrompt = systemPrompt;
    }
    if (req.body.category !== undefined) {
      assistant.category = sanitizeInput(req.body.category) || 'Custom';
    }

    await assistant.save();
    res.json({ assistant });
  } catch (err) {
    next(err);
  }
};

const deleteAssistant = async (req, res, next) => {
  try {
    const assistant = await CustomAssistant.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!assistant) {
      return res.status(404).json({ message: 'Assistant not found.' });
    }

    res.json({ message: 'Assistant deleted successfully.' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAssistants,
  createAssistant,
  updateAssistant,
  deleteAssistant,
};

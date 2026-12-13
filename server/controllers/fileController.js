const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const UploadedFile = require('../models/UploadedFile');
const {
  extractTextFromFile,
  readImageAsBase64,
  isImageMimeOrExt,
} = require('../utils/fileExtractor');
const { executeWithFallback } = require('../services/ai/aiManager');
const { buildSystemPrompt, sanitizeInput } = require('../utils/tokenUtils');

function formatFilePublic(fileDoc) {
  return {
    id: fileDoc._id,
    originalName: fileDoc.originalName,
    mimeType: fileDoc.mimeType,
    size: fileDoc.size,
    isImage: fileDoc.isImage,
    hasExtractedText: Boolean(fileDoc.extractedText),
    previewText: fileDoc.extractedText ? fileDoc.extractedText.slice(0, 300) : '',
    createdAt: fileDoc.createdAt,
  };
}

const uploadFiles = async (req, res, next) => {
  try {
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ message: 'No files were uploaded.' });
    }

    const emptyFiles = files.filter((f) => !f.size || f.size === 0);
    if (emptyFiles.length > 0) {
      for (const f of files) {
        if (f.path && fs.existsSync(f.path)) {
          try {
            fs.unlinkSync(f.path);
          } catch {
            // ignore cleanup error
          }
        }
      }
      return res.status(400).json({ message: 'Empty (0-byte) files are not allowed.' });
    }

    const savedFiles = [];
    for (const file of files) {
      const safeOriginalName = path.basename(file.originalname).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 200) || 'uploaded-file';
      const isImage = isImageMimeOrExt(file.mimetype, safeOriginalName);
      let extractedText = '';

      if (!isImage) {
        try {
          extractedText = await extractTextFromFile(
            file.path,
            file.mimetype,
            safeOriginalName
          );
        } catch (extractErr) {
          console.warn('[FileUpload] Text extraction warning:', extractErr.message);
        }
      }

      const doc = await UploadedFile.create({
        userId: req.user._id,
        originalName: safeOriginalName,
        filename: file.filename,
        mimeType: file.mimetype,
        size: file.size,
        path: file.path,
        extractedText,
        isImage,
      });

      savedFiles.push(formatFilePublic(doc));
    }

    res.status(201).json({ files: savedFiles });
  } catch (err) {
    next(err);
  }
};

const listFiles = async (req, res, next) => {
  try {
    const files = await UploadedFile.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ files: files.map(formatFilePublic) });
  } catch (err) {
    next(err);
  }
};

const analyzeFile = async (req, res, next) => {
  try {
    const { fileId, prompt, action = 'analyze', provider, model } = req.body;
    if (!fileId || typeof fileId !== 'string' || !mongoose.isValidObjectId(fileId)) {
      return res.status(400).json({ message: 'Valid fileId is required.' });
    }

    const fileDoc = await UploadedFile.findOne({
      _id: fileId,
      userId: req.user._id,
    });

    if (!fileDoc) {
      return res.status(404).json({ message: 'Uploaded file not found.' });
    }

    const cleanPrompt = sanitizeInput(prompt || '');
    const actionPromptMap = {
      summarize: 'Provide a clear, structured summary of this file including key takeaways.',
      extract_text: 'Extract and transcribe all visible text and structured information cleanly.',
      describe: 'Describe the contents of this image in detail.',
      analyze: 'Analyze this file thoroughly and highlight the most important details.',
    };

    const userQuestion = cleanPrompt || actionPromptMap[action] || actionPromptMap.analyze;
    const images = [];
    const documentContexts = [];

    if (fileDoc.isImage) {
      if (!fs.existsSync(fileDoc.path)) {
        return res.status(404).json({ message: 'Image file is no longer available on disk.' });
      }
      const base64 = await readImageAsBase64(fileDoc.path);
      images.push({ mimeType: fileDoc.mimeType, base64 });
    } else {
      documentContexts.push({
        name: fileDoc.originalName,
        extractedText: fileDoc.extractedText || '(No extractable text found in file.)',
      });
    }

    const systemPrompt = buildSystemPrompt({
      userSettings: req.user.settings,
      documentContexts,
    });

    const result = await executeWithFallback({
      user: req.user,
      preferredProvider: provider || req.user.settings?.defaultProvider,
      preferredModel: model || req.user.settings?.defaultModel,
      systemPrompt,
      messages: [{ role: 'user', content: userQuestion }],
      images,
      endpoint: '/api/files/analyze',
      stream: false,
    });

    res.json({
      analysis: result.content,
      provider: result.provider,
      model: result.model,
      usage: result.usage,
      fallbackInfo: result.fallbackInfo,
      file: formatFilePublic(fileDoc),
    });
  } catch (err) {
    next(err);
  }
};

const deleteFile = async (req, res, next) => {
  try {
    const fileDoc = await UploadedFile.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!fileDoc) {
      return res.status(404).json({ message: 'File not found.' });
    }

    if (fileDoc.path && fs.existsSync(fileDoc.path)) {
      try {
        fs.unlinkSync(fileDoc.path);
      } catch {
        // ignore disk unlink error
      }
    }

    res.json({ message: 'File deleted successfully.' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  uploadFiles,
  listFiles,
  analyzeFile,
  deleteFile,
};

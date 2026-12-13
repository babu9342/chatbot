const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const MAX_EXTRACTED_CHARS = 35000;

async function extractTextFromFile(filePath, mimeType, originalName) {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    const buffer = await fs.promises.readFile(filePath);
    const data = await pdfParse(buffer);
    return (data.text || '').trim().slice(0, MAX_EXTRACTED_CHARS);
  }

  if (
    ext === '.docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ path: filePath });
    return (result.value || '').trim().slice(0, MAX_EXTRACTED_CHARS);
  }

  if (ext === '.txt' || ext === '.csv' || mimeType.startsWith('text/') || mimeType.includes('csv')) {
    const content = await fs.promises.readFile(filePath, 'utf8');
    return content.trim().slice(0, MAX_EXTRACTED_CHARS);
  }

  return '';
}

async function readImageAsBase64(filePath) {
  const buffer = await fs.promises.readFile(filePath);
  return buffer.toString('base64');
}

function isImageMimeOrExt(mimeType = '', originalName = '') {
  const ext = path.extname(originalName).toLowerCase();
  return (
    mimeType.startsWith('image/') ||
    ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)
  );
}

module.exports = {
  extractTextFromFile,
  readImageAsBase64,
  isImageMimeOrExt,
};

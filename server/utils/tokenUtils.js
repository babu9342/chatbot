const jwt = require('jsonwebtoken');
const crypto = require('crypto');

function generateToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function generateShareToken() {
  return crypto.randomBytes(16).toString('hex');
}

function estimateTokens(text = '') {
  if (!text) return 0;
  return Math.ceil(String(text).length / 4);
}

function sanitizeInput(text = '') {
  if (typeof text !== 'string') return '';
  return text.replace(/\u0000/g, '').trim();
}

function buildSystemPrompt({
  assistantPrompt = '',
  userSettings = {},
  webSources = [],
  documentContexts = [],
}) {
  const parts = [
    'You are NexaAI, a helpful, accurate, and thoughtful AI assistant.',
  ];

  if (assistantPrompt) {
    parts.push(`Persona Instructions:\n${assistantPrompt}`);
  }

  if (userSettings.customInstructions) {
    parts.push(`User Custom Instructions:\n${userSettings.customInstructions}`);
  }

  if (userSettings.language && userSettings.language !== 'English') {
    parts.push(`Preferred Response Language: ${userSettings.language}. Respond in ${userSettings.language} unless the user asks for another language.`);
  }

  if (userSettings.responseLength === 'concise') {
    parts.push('Response Style: Keep answers concise, direct, and to the point.');
  } else if (userSettings.responseLength === 'detailed') {
    parts.push('Response Style: Provide thorough, well-structured, detailed explanations with examples when helpful.');
  }

  if (documentContexts.length > 0) {
    const docsText = documentContexts
      .map(
        (doc, idx) =>
          `[Document ${idx + 1}: ${doc.name}]\n${doc.extractedText.slice(0, 12000)}`
      )
      .join('\n\n');
    parts.push(
      `The user attached the following document(s). Base your answer on their content when relevant and cite the document name:\n\n${docsText}`
    );
  }

  if (webSources.length > 0) {
    const sourcesText = webSources
      .map(
        (s, idx) =>
          `[${idx + 1}] Title: ${s.title}\nURL: ${s.url}\nSnippet: ${s.snippet}`
      )
      .join('\n\n');
    parts.push(
      `Web Search Results (retrieved in real time — clearly distinguish these web-search facts from general AI knowledge and cite sources inline like [1], [2]):\n\n${sourcesText}`
    );
  }

  return parts.join('\n\n');
}

module.exports = {
  generateToken,
  generateShareToken,
  estimateTokens,
  sanitizeInput,
  buildSystemPrompt,
};

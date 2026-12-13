const path = require('path');
const dns = require('dns');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

function getTestMongoUri() {
  const baseUri = process.env.MONGODB_URI;
  if (!baseUri) {
    throw new Error('MONGODB_URI is required to run integration tests against nexaai_test.');
  }
  const url = new URL(baseUri);
  url.pathname = '/nexaai_test';
  return url.toString();
}

async function connectTestDB() {
  const uri = getTestMongoUri();
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'nexaai_jest_test_secret_at_least_32_chars_long';
  process.env.AI_ENABLED_PROVIDERS = 'openai,gemini,deepseek';
  process.env.OPENAI_API_KEY = 'sk-test-openai-mock-key';
  process.env.GEMINI_API_KEY = 'test-gemini-mock-key';
  process.env.DEEPSEEK_API_KEY = 'sk-test-deepseek-mock-key';

  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  } catch (err) {
    if (uri.startsWith('mongodb+srv://') && /querySrv|ECONNREFUSED|ENOTFOUND/i.test(err.message)) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    } else {
      throw err;
    }
  }
}

async function clearTestDB() {
  if (mongoose.connection.readyState !== 1) return;
  if (mongoose.connection.name !== 'nexaai_test') {
    throw new Error(`Refusing to clear non-test database: ${mongoose.connection.name}`);
  }
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

async function disconnectTestDB() {
  if (mongoose.connection.readyState === 1) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
};

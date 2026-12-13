const express = require('express');
const {
  getModels,
  getMonitoring,
  generate,
  summarize,
  translate,
  explainCode,
  streamChat,
} = require('../controllers/aiController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter, enforceDailyUsageLimit } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);

router.get('/models', getModels);
router.get('/monitoring', getMonitoring);
router.post('/generate', aiLimiter, enforceDailyUsageLimit, generate);
router.post('/stream', aiLimiter, enforceDailyUsageLimit, streamChat);
router.post('/summarize', aiLimiter, enforceDailyUsageLimit, summarize);
router.post('/translate', aiLimiter, enforceDailyUsageLimit, translate);
router.post('/explain-code', aiLimiter, enforceDailyUsageLimit, explainCode);

module.exports = router;

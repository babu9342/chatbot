const express = require('express');
const {
  sendMessage,
  getConversations,
  createConversation,
  getConversation,
  updateConversation,
  deleteConversation,
  clearAllHistory,
  regenerateResponse,
  submitFeedback,
  toggleShare,
  getSharedConversation,
  exportConversation,
} = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter, enforceDailyUsageLimit } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

// Public shared conversation route
router.get('/shared/:shareToken', getSharedConversation);

router.use(protect);

router.post('/message', aiLimiter, enforceDailyUsageLimit, sendMessage);
router.get('/conversations', getConversations);
router.post('/conversations', createConversation);
router.delete('/history/all', clearAllHistory);

router.get('/:id', getConversation);
router.put('/:id', updateConversation);
router.delete('/:id', deleteConversation);
router.post('/:id/regenerate', aiLimiter, enforceDailyUsageLimit, regenerateResponse);
router.post('/:id/messages/:messageId/feedback', submitFeedback);
router.post('/:id/share', toggleShare);
router.get('/:id/export', exportConversation);

module.exports = router;

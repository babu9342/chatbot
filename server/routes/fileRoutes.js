const express = require('express');
const {
  uploadFiles,
  listFiles,
  analyzeFile,
  deleteFile,
} = require('../controllers/fileController');
const { protect } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const { aiLimiter, enforceDailyUsageLimit } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listFiles);
router.post('/upload', upload.array('files', 5), uploadFiles);
router.post('/analyze', aiLimiter, enforceDailyUsageLimit, analyzeFile);
router.delete('/:id', deleteFile);

module.exports = router;

const express = require('express');
const {
  getAssistants,
  createAssistant,
  updateAssistant,
  deleteAssistant,
} = require('../controllers/assistantController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getAssistants);
router.post('/', createAssistant);
router.put('/:id', updateAssistant);
router.delete('/:id', deleteAssistant);

module.exports = router;

const express = require('express');
const feedbackController = require('../controllers/feedbackController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const {
  createFeedbackValidator,
  updateFeedbackValidator,
  feedbackIdValidator,
} = require('../validators/feedbackValidator');

const router = express.Router();

router.use(protect);

router.post('/', createFeedbackValidator, validate, feedbackController.createFeedback);
router.get('/', feedbackController.getFeedbackList);
router.get('/:id', feedbackIdValidator, validate, feedbackController.getFeedbackById);
router.put('/:id', updateFeedbackValidator, validate, feedbackController.updateFeedback);
router.delete('/:id', feedbackIdValidator, validate, feedbackController.deleteFeedback);
router.post('/:id/analyze', feedbackIdValidator, validate, feedbackController.retryAnalyzeFeedback);

module.exports = router;


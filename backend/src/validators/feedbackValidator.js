const { body, param } = require('express-validator');

const createFeedbackValidator = [
  body('customerName')
    .trim()
    .notEmpty()
    .withMessage('Customer name is required')
    .isLength({ max: 120 })
    .withMessage('Customer name cannot exceed 120 characters'),
  body('productId')
    .notEmpty()
    .withMessage('Product ID is required')
    .isMongoId()
    .withMessage('Invalid product ID'),
  body('category')
    .trim()
    .notEmpty()
    .withMessage('Category is required')
    .isLength({ max: 80 })
    .withMessage('Category cannot exceed 80 characters'),
  body('feedbackText')
    .trim()
    .notEmpty()
    .withMessage('Feedback text is required')
    .isLength({ max: 5000 })
    .withMessage('Feedback text cannot exceed 5000 characters'),
  body('rating')
    .notEmpty()
    .withMessage('Rating is required')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be an integer between 1 and 5'),
];

const updateFeedbackValidator = [
  param('id').isMongoId().withMessage('Invalid feedback ID'),
  body('customerName')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Customer name cannot be empty')
    .isLength({ max: 120 })
    .withMessage('Customer name cannot exceed 120 characters'),
  body('productId').optional().isMongoId().withMessage('Invalid product ID'),
  body('category')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Category cannot be empty')
    .isLength({ max: 80 })
    .withMessage('Category cannot exceed 80 characters'),
  body('feedbackText')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Feedback text cannot be empty')
    .isLength({ max: 5000 })
    .withMessage('Feedback text cannot exceed 5000 characters'),
  body('rating')
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be an integer between 1 and 5'),
];

const feedbackIdValidator = [param('id').isMongoId().withMessage('Invalid feedback ID')];

module.exports = {
  createFeedbackValidator,
  updateFeedbackValidator,
  feedbackIdValidator,
};


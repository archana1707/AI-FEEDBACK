const { body, param } = require('express-validator');

const createProductValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Product name is required')
    .isLength({ max: 120 })
    .withMessage('Product name cannot exceed 120 characters'),
  body('description')
    .trim()
    .notEmpty()
    .withMessage('Product description is required')
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),
  body('category')
    .trim()
    .notEmpty()
    .withMessage('Product category is required')
    .isLength({ max: 80 })
    .withMessage('Category cannot exceed 80 characters'),
];

const updateProductValidator = [
  param('id').isMongoId().withMessage('Invalid product ID'),
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Product name cannot be empty')
    .isLength({ max: 120 })
    .withMessage('Product name cannot exceed 120 characters'),
  body('description')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Product description cannot be empty')
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),
  body('category')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Product category cannot be empty')
    .isLength({ max: 80 })
    .withMessage('Category cannot exceed 80 characters'),
];

const productIdValidator = [param('id').isMongoId().withMessage('Invalid product ID')];

module.exports = {
  createProductValidator,
  updateProductValidator,
  productIdValidator,
};


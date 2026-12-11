const express = require('express');
const productController = require('../controllers/productController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const {
  createProductValidator,
  updateProductValidator,
  productIdValidator,
} = require('../validators/productValidator');

const router = express.Router();

router.use(protect);

router.post('/', createProductValidator, validate, productController.createProduct);
router.get('/', productController.getProducts);
router.get('/:id', productIdValidator, validate, productController.getProductById);
router.put('/:id', updateProductValidator, validate, productController.updateProduct);
router.delete('/:id', productIdValidator, validate, productController.deleteProduct);

module.exports = router;


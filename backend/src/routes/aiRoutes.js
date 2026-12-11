const express = require('express');
const aiController = require('../controllers/aiController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { productIdValidator } = require('../validators/productValidator');

const router = express.Router();

router.use(protect);

router.get('/insights', aiController.getInsights);
router.get('/product/:id/summary', productIdValidator, validate, aiController.getProductSummary);

module.exports = router;


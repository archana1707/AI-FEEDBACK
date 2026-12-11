const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/stats', dashboardController.getStats);
router.get('/trends', dashboardController.getTrends);
router.get('/sentiment', dashboardController.getSentiment);

module.exports = router;


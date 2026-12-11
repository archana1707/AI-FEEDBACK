const asyncHandler = require('../utils/asyncHandler');
const { sendResponse } = require('../utils/apiResponse');
const dashboardService = require('../services/dashboardService');

const getStats = asyncHandler(async (_req, res) => {
  const stats = await dashboardService.getDashboardStats();
  return sendResponse(res, 200, 'Dashboard statistics retrieved', stats);
});

const getTrends = asyncHandler(async (req, res) => {
  const { days = 30 } = req.query;
  const result = await dashboardService.getDashboardTrends(days);
  return sendResponse(res, 200, 'Dashboard trends retrieved', result);
});

const getSentiment = asyncHandler(async (_req, res) => {
  const result = await dashboardService.getSentimentDistribution();
  return sendResponse(res, 200, 'Sentiment distribution retrieved', result);
});

module.exports = {
  getStats,
  getTrends,
  getSentiment,
};


const asyncHandler = require('../utils/asyncHandler');
const { sendResponse } = require('../utils/apiResponse');
const insightsService = require('../services/insightsService');

const getInsights = asyncHandler(async (_req, res) => {
  const insights = await insightsService.getOverallInsights();
  return sendResponse(res, 200, 'AI insights generated successfully', insights);
});

const getProductSummary = asyncHandler(async (req, res) => {
  const summary = await insightsService.getProductInsights(req.params.id);
  return sendResponse(res, 200, 'Product AI summary generated successfully', summary);
});

module.exports = {
  getInsights,
  getProductSummary,
};


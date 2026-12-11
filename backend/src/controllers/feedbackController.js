const Feedback = require('../models/Feedback');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendResponse } = require('../utils/apiResponse');
const aiService = require('../services/aiService');
const { invalidateDashboardCache } = require('../services/cacheService');

const runAnalysisAndPersist = async (feedback, productName) => {
  try {
    const analysis = await aiService.analyzeFeedback({
      feedbackText: feedback.feedbackText,
      productName,
      category: feedback.category,
      rating: feedback.rating,
    });

    feedback.sentiment = analysis.sentiment;
    feedback.confidence = analysis.confidence;
    feedback.keyIssue = analysis.keyIssue;
    feedback.summary = analysis.summary;
    feedback.analysisStatus = 'Completed';
    feedback.analysisError = '';
  } catch (err) {
    feedback.analysisStatus = 'Failed';
    feedback.analysisError = err.message || 'AI analysis failed';
  }

  await feedback.save();
  await invalidateDashboardCache();
  return feedback;
};

const createFeedback = asyncHandler(async (req, res) => {
  const { customerName, productId, category, feedbackText, rating } = req.body;

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Referenced product not found');
  }

  const feedback = await Feedback.create({
    customerName,
    productId,
    category,
    feedbackText,
    rating: Number(rating),
    analysisStatus: 'Pending',
  });

  await runAnalysisAndPersist(feedback, product.name);
  await feedback.populate('productId', 'name category');

  const message =
    feedback.analysisStatus === 'Completed'
      ? 'Feedback submitted and analyzed successfully'
      : 'Feedback saved, but AI analysis failed. You can retry analysis later.';

  return sendResponse(res, 201, message, { feedback });
});

const getFeedbackList = asyncHandler(async (req, res) => {
  const {
    search = '',
    productId = '',
    category = '',
    sentiment = '',
    startDate = '',
    endDate = '',
    page = 1,
    limit = 10,
  } = req.query;

  const query = {};

  if (search && search.trim()) {
    const regex = new RegExp(search.trim(), 'i');
    query.$or = [
      { customerName: regex },
      { feedbackText: regex },
      { keyIssue: regex },
      { summary: regex },
    ];
  }

  if (productId && productId.trim()) {
    query.productId = productId.trim();
  }

  if (category && category.trim()) {
    query.category = category.trim();
  }

  if (sentiment && sentiment.trim()) {
    query.sentiment = sentiment.trim();
  }

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      const start = new Date(startDate);
      if (!Number.isNaN(start.getTime())) {
        query.createdAt.$gte = start;
      }
    }
    if (endDate) {
      const end = new Date(endDate);
      if (!Number.isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }
    if (Object.keys(query.createdAt).length === 0) {
      delete query.createdAt;
    }
  }

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
  const skip = (pageNum - 1) * limitNum;

  const [items, total, categories] = await Promise.all([
    Feedback.find(query)
      .populate('productId', 'name category')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Feedback.countDocuments(query),
    Feedback.distinct('category'),
  ]);

  return sendResponse(res, 200, 'Feedback retrieved successfully', {
    items,
    categories: categories.sort(),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

const getFeedbackById = asyncHandler(async (req, res) => {
  const feedback = await Feedback.findById(req.params.id)
    .populate('productId', 'name category')
    .lean();

  if (!feedback) {
    throw new ApiError(404, 'Feedback not found');
  }

  return sendResponse(res, 200, 'Feedback retrieved successfully', { feedback });
});

const updateFeedback = asyncHandler(async (req, res) => {
  const { customerName, productId, category, feedbackText, rating, reanalyze } = req.body;

  const feedback = await Feedback.findById(req.params.id);
  if (!feedback) {
    throw new ApiError(404, 'Feedback not found');
  }

  const existingProduct = await Product.findById(feedback.productId).lean();
  const previousProductName = existingProduct?.name || '';
  let productName = previousProductName;
  let productChanged = false;

  if (productId !== undefined && String(productId) !== String(feedback.productId)) {
    const newProduct = await Product.findById(productId);
    if (!newProduct) {
      throw new ApiError(404, 'Referenced product not found');
    }
    feedback.productId = productId;
    productName = newProduct.name;
    productChanged = true;
  }

  const textChanged =
    feedbackText !== undefined && feedbackText.trim() !== feedback.feedbackText;
  const categoryChanged =
    category !== undefined && category.trim() !== feedback.category;
  const ratingChanged =
    rating !== undefined && Number(rating) !== feedback.rating;

  if (customerName !== undefined) feedback.customerName = customerName;
  if (category !== undefined) feedback.category = category;
  if (feedbackText !== undefined) feedback.feedbackText = feedbackText;
  if (rating !== undefined) feedback.rating = Number(rating);

  const shouldReanalyze =
    textChanged ||
    categoryChanged ||
    ratingChanged ||
    productChanged ||
    reanalyze === true;

  if (shouldReanalyze) {
    await runAnalysisAndPersist(feedback, productName);
  } else {
    await feedback.save();
    await invalidateDashboardCache();
  }

  await feedback.populate('productId', 'name category');

  return sendResponse(res, 200, 'Feedback updated successfully', { feedback });
});

const deleteFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.findById(req.params.id);
  if (!feedback) {
    throw new ApiError(404, 'Feedback not found');
  }

  await feedback.deleteOne();
  await invalidateDashboardCache();

  return sendResponse(res, 200, 'Feedback deleted successfully');
});

const retryAnalyzeFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.findById(req.params.id).populate('productId', 'name category');
  if (!feedback) {
    throw new ApiError(404, 'Feedback not found');
  }

  await runAnalysisAndPersist(feedback, feedback.productId?.name || '');
  await feedback.populate('productId', 'name category');

  const message =
    feedback.analysisStatus === 'Completed'
      ? 'AI analysis completed successfully'
      : 'AI analysis failed; feedback preserved for retry';

  return sendResponse(res, 200, message, { feedback });
});

module.exports = {
  createFeedback,
  getFeedbackList,
  getFeedbackById,
  updateFeedback,
  deleteFeedback,
  retryAnalyzeFeedback,
};

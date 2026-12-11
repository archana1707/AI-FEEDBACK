const Product = require('../models/Product');
const Feedback = require('../models/Feedback');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendResponse } = require('../utils/apiResponse');
const { invalidateDashboardCache } = require('../services/cacheService');

const createProduct = asyncHandler(async (req, res) => {
  const { name, description, category } = req.body;

  const product = await Product.create({ name, description, category });
  await invalidateDashboardCache();

  return sendResponse(res, 201, 'Product created successfully', { product });
});

const getProducts = asyncHandler(async (req, res) => {
  const { search = '', category = '', page = 1, limit = 20 } = req.query;

  const query = {};
  if (search && search.trim()) {
    const regex = new RegExp(search.trim(), 'i');
    query.$or = [{ name: regex }, { description: regex }, { category: regex }];
  }
  if (category && category.trim()) {
    query.category = category.trim();
  }

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const skip = (pageNum - 1) * limitNum;

  const [products, total, categories, feedbackCounts] = await Promise.all([
    Product.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum).lean(),
    Product.countDocuments(query),
    Product.distinct('category'),
    Feedback.aggregate([
      {
        $group: {
          _id: '$productId',
          count: { $sum: 1 },
          averageRating: { $avg: '$rating' },
        },
      },
    ]),
  ]);

  const countMap = new Map(
    feedbackCounts.map((item) => [
      String(item._id),
      {
        feedbackCount: item.count,
        averageRating: item.averageRating ? Number(item.averageRating.toFixed(2)) : 0,
      },
    ])
  );

  const enrichedProducts = products.map((product) => {
    const stats = countMap.get(String(product._id)) || {
      feedbackCount: 0,
      averageRating: 0,
    };
    return {
      ...product,
      ...stats,
    };
  });

  return sendResponse(res, 200, 'Products retrieved successfully', {
    items: enrichedProducts,
    categories: categories.sort(),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

const getProductById = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id).lean();
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const feedbackCount = await Feedback.countDocuments({ productId: product._id });
  return sendResponse(res, 200, 'Product retrieved successfully', {
    product: { ...product, feedbackCount },
  });
});

const updateProduct = asyncHandler(async (req, res) => {
  const { name, description, category } = req.body;

  const product = await Product.findById(req.params.id);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  if (name !== undefined) product.name = name;
  if (description !== undefined) product.description = description;
  if (category !== undefined) product.category = category;

  await product.save();
  await invalidateDashboardCache();

  return sendResponse(res, 200, 'Product updated successfully', { product });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  await Feedback.deleteMany({ productId: product._id });
  await product.deleteOne();
  await invalidateDashboardCache();

  return sendResponse(res, 200, 'Product deleted successfully');
});

module.exports = {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};


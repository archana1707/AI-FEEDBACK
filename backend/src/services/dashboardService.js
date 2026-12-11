const Feedback = require('../models/Feedback');
const {
  getCache,
  setCache,
  getDashboardCacheVersion,
} = require('./cacheService');
const aiService = require('./aiService');
const config = require('../config/env');

const buildFallbackAiSummary = ({
  totalFeedback,
  positiveFeedback,
  negativeFeedback,
  neutralFeedback,
  mostReportedIssues,
}) => {
  if (totalFeedback === 0) {
    return 'No customer feedback has been collected yet. Add feedback entries to generate analytics and AI insights.';
  }

  const positivePct = Math.round((positiveFeedback / totalFeedback) * 100);
  const negativePct = Math.round((negativeFeedback / totalFeedback) * 100);
  const topIssueText =
    mostReportedIssues.length > 0
      ? ` The most frequently reported issue is "${mostReportedIssues[0].issue}" (${mostReportedIssues[0].count} report${mostReportedIssues[0].count > 1 ? 's' : ''}).`
      : '';

  return `Across ${totalFeedback} feedback entries, ${positivePct}% are positive, ${negativePct}% are negative, and ${neutralFeedback} are neutral.${topIssueText}`;
};

const getDashboardStats = async () => {
  const cacheKey = 'dashboard:stats';
  const cached = await getCache(cacheKey);
  if (cached !== null) {
    return { ...cached, cached: true };
  }

  const cacheVersion = getDashboardCacheVersion();

  const [summaryAgg, productAgg, categoryAgg, recentFeedbackDocs, issuesAgg] = await Promise.all([
    Feedback.aggregate([
      {
        $group: {
          _id: null,
          totalFeedback: { $sum: 1 },
          positiveFeedback: {
            $sum: { $cond: [{ $eq: ['$sentiment', 'Positive'] }, 1, 0] },
          },
          negativeFeedback: {
            $sum: { $cond: [{ $eq: ['$sentiment', 'Negative'] }, 1, 0] },
          },
          neutralFeedback: {
            $sum: { $cond: [{ $eq: ['$sentiment', 'Neutral'] }, 1, 0] },
          },
          averageRating: { $avg: '$rating' },
        },
      },
    ]),
    Feedback.aggregate([
      {
        $group: {
          _id: '$productId',
          total: { $sum: 1 },
          positive: {
            $sum: { $cond: [{ $eq: ['$sentiment', 'Positive'] }, 1, 0] },
          },
          negative: {
            $sum: { $cond: [{ $eq: ['$sentiment', 'Negative'] }, 1, 0] },
          },
          neutral: {
            $sum: { $cond: [{ $eq: ['$sentiment', 'Neutral'] }, 1, 0] },
          },
          averageRating: { $avg: '$rating' },
        },
      },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product',
        },
      },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          productId: '$_id',
          productName: { $ifNull: ['$product.name', 'Unknown Product'] },
          total: 1,
          positive: 1,
          negative: 1,
          neutral: 1,
          averageRating: { $round: ['$averageRating', 2] },
        },
      },
      { $sort: { total: -1 } },
    ]),
    Feedback.aggregate([
      {
        $group: {
          _id: '$category',
          total: { $sum: 1 },
          positive: {
            $sum: { $cond: [{ $eq: ['$sentiment', 'Positive'] }, 1, 0] },
          },
          negative: {
            $sum: { $cond: [{ $eq: ['$sentiment', 'Negative'] }, 1, 0] },
          },
          neutral: {
            $sum: { $cond: [{ $eq: ['$sentiment', 'Neutral'] }, 1, 0] },
          },
          averageRating: { $avg: '$rating' },
        },
      },
      {
        $project: {
          _id: 0,
          category: '$_id',
          total: 1,
          positive: 1,
          negative: 1,
          neutral: 1,
          averageRating: { $round: ['$averageRating', 2] },
        },
      },
      { $sort: { total: -1 } },
    ]),
    Feedback.find()
      .populate('productId', 'name category')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    Feedback.aggregate([
      {
        $match: {
          sentiment: { $in: ['Negative', 'Neutral'] },
          keyIssue: { $exists: true, $ne: '' },
        },
      },
      {
        $lookup: {
          from: 'products',
          localField: 'productId',
          foreignField: '_id',
          as: 'product',
        },
      },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $toLower: '$keyIssue' },
          issue: { $first: '$keyIssue' },
          count: { $sum: 1 },
          affectedProducts: { $addToSet: { $ifNull: ['$product.name', 'Unknown Product'] } },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 0,
          issue: 1,
          count: 1,
          affectedProducts: 1,
        },
      },
    ]),
  ]);

  const summaryRaw = summaryAgg[0] || {
    totalFeedback: 0,
    positiveFeedback: 0,
    negativeFeedback: 0,
    neutralFeedback: 0,
    averageRating: 0,
  };

  const summary = {
    totalFeedback: summaryRaw.totalFeedback || 0,
    positiveFeedback: summaryRaw.positiveFeedback || 0,
    negativeFeedback: summaryRaw.negativeFeedback || 0,
    neutralFeedback: summaryRaw.neutralFeedback || 0,
    averageRating: summaryRaw.averageRating
      ? Number(summaryRaw.averageRating.toFixed(2))
      : 0,
  };

  let aiSummary = buildFallbackAiSummary({
    ...summary,
    mostReportedIssues: issuesAgg,
  });

  if (summary.totalFeedback > 0 && aiService.isAiConfigured()) {
    try {
      const sampleText = recentFeedbackDocs
        .map(
          (item) =>
            `- [${item.sentiment || 'Pending'}] (${item.productId?.name || 'Product'}): ${
              item.summary || item.feedbackText.slice(0, 120)
            }`
        )
        .join('\n');

      const prompt = `Provide a concise 2-3 sentence executive summary of customer feedback based ONLY on these real statistics and recent items.
Stats: Total=${summary.totalFeedback}, Positive=${summary.positiveFeedback}, Negative=${summary.negativeFeedback}, Neutral=${summary.neutralFeedback}, AvgRating=${summary.averageRating}/5.
Top Issues: ${issuesAgg.map((i) => `${i.issue} (${i.count})`).join(', ') || 'None'}.
Recent Feedback:
${sampleText}

Return ONLY a JSON object: {"summary": "<2-3 sentences>"}`;

      const aiResult = await aiService.generateJsonFromPrompt(prompt);
      if (aiResult && typeof aiResult.summary === 'string' && aiResult.summary.trim()) {
        aiSummary = aiResult.summary.trim();
      }
    } catch (_err) {
      // Keep deterministic MongoDB-backed summary if AI call fails
    }
  }

  const payload = {
    summary,
    productBreakdown: productAgg,
    categoryBreakdown: categoryAgg,
    recentFeedback: recentFeedbackDocs,
    mostReportedIssues: issuesAgg,
    aiSummary,
  };

  await setCache(cacheKey, payload, config.redisTtlSeconds, {
    expectedVersion: cacheVersion,
  });

  return { ...payload, cached: false };
};

const getDashboardTrends = async (days = 30) => {
  const numericDays = Math.min(Math.max(parseInt(days, 10) || 30, 1), 365);
  const cacheKey = `dashboard:trends:${numericDays}`;
  const cached = await getCache(cacheKey);
  if (cached !== null) {
    return { trends: cached, cached: true };
  }

  const cacheVersion = getDashboardCacheVersion();

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - numericDays);
  startDate.setHours(0, 0, 0, 0);

  const trends = await Feedback.aggregate([
    { $match: { createdAt: { $gte: startDate } } },
    {
      $group: {
        _id: {
          $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
        },
        total: { $sum: 1 },
        positive: {
          $sum: { $cond: [{ $eq: ['$sentiment', 'Positive'] }, 1, 0] },
        },
        negative: {
          $sum: { $cond: [{ $eq: ['$sentiment', 'Negative'] }, 1, 0] },
        },
        neutral: {
          $sum: { $cond: [{ $eq: ['$sentiment', 'Neutral'] }, 1, 0] },
        },
        averageRating: { $avg: '$rating' },
      },
    },
    {
      $project: {
        _id: 0,
        date: '$_id',
        total: 1,
        positive: 1,
        negative: 1,
        neutral: 1,
        averageRating: { $round: ['$averageRating', 2] },
      },
    },
    { $sort: { date: 1 } },
  ]);

  await setCache(cacheKey, trends, config.redisTtlSeconds, {
    expectedVersion: cacheVersion,
  });

  return { trends, cached: false };
};

const getSentimentDistribution = async () => {
  const cacheKey = 'dashboard:sentiment';
  const cached = await getCache(cacheKey);
  if (cached !== null) {
    return { distribution: cached, cached: true };
  }

  const cacheVersion = getDashboardCacheVersion();

  const agg = await Feedback.aggregate([
    {
      $group: {
        _id: { $ifNull: ['$sentiment', 'Unanalyzed'] },
        count: { $sum: 1 },
      },
    },
  ]);

  const total = agg.reduce((sum, item) => sum + item.count, 0);
  const distribution = ['Positive', 'Negative', 'Neutral'].map((label) => {
    const found = agg.find((item) => item._id === label);
    const count = found ? found.count : 0;
    const percentage = total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0;
    return { name: label, value: count, percentage };
  });

  const unanalyzed = agg.find((item) => item._id === 'Unanalyzed');
  if (unanalyzed && unanalyzed.count > 0) {
    distribution.push({
      name: 'Unanalyzed',
      value: unanalyzed.count,
      percentage: total > 0 ? Number(((unanalyzed.count / total) * 100).toFixed(1)) : 0,
    });
  }

  await setCache(cacheKey, distribution, config.redisTtlSeconds, {
    expectedVersion: cacheVersion,
  });

  return { distribution, cached: false };
};

module.exports = {
  getDashboardStats,
  getDashboardTrends,
  getSentimentDistribution,
};

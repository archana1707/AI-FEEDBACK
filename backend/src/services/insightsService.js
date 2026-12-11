const Feedback = require('../models/Feedback');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const aiService = require('./aiService');

const buildDeterministicRecurringIssues = (feedbackDocs) => {
  const issueMap = new Map();

  for (const fb of feedbackDocs) {
    if (fb.sentiment !== 'Negative' && fb.rating > 2) {
      continue;
    }

    const rawIssue = (fb.keyIssue || '').trim() || (fb.summary || '').trim() || fb.feedbackText.slice(0, 60);
    if (!rawIssue) continue;

    const normalizedKey = rawIssue.toLowerCase();
    if (!issueMap.has(normalizedKey)) {
      issueMap.set(normalizedKey, {
        issue: rawIssue,
        count: 0,
        affectedProducts: new Set(),
        sampleFeedback: [],
      });
    }

    const entry = issueMap.get(normalizedKey);
    entry.count += 1;
    if (fb.productId?.name) {
      entry.affectedProducts.add(fb.productId.name);
    }
    if (entry.sampleFeedback.length < 3) {
      entry.sampleFeedback.push(fb.feedbackText);
    }
  }

  return Array.from(issueMap.values())
    .map((item) => ({
      issue: item.issue,
      count: item.count,
      affectedProducts: Array.from(item.affectedProducts),
      sampleFeedback: item.sampleFeedback,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
};

const buildDeterministicProductSummary = (productName, productFeedback) => {
  const total = productFeedback.length;
  const positive = productFeedback.filter((f) => f.sentiment === 'Positive').length;
  const negative = productFeedback.filter((f) => f.sentiment === 'Negative').length;
  const neutral = productFeedback.filter((f) => f.sentiment === 'Neutral').length;
  const avgRating =
    total > 0
      ? Number((productFeedback.reduce((acc, f) => acc + f.rating, 0) / total).toFixed(2))
      : 0;

  const strengths = productFeedback
    .filter((f) => f.sentiment === 'Positive' && (f.keyIssue || f.summary))
    .map((f) => f.keyIssue || f.summary)
    .slice(0, 5);

  const recurringIssues = buildDeterministicRecurringIssues(productFeedback).map((item) => ({
    issue: item.issue,
    count: item.count,
  }));

  const weaknesses = recurringIssues.map((r) => r.issue).slice(0, 5);

  const improvementSuggestions =
    weaknesses.length > 0
      ? weaknesses.map((w) => `Address and resolve "${w}" reported by customers.`)
      : ['Continue monitoring customer reviews as more feedback is collected.'];

  const aiSummary =
    total === 0
      ? `No feedback has been submitted for ${productName} yet.`
      : `${productName} has ${total} feedback entries (${positive} positive, ${negative} negative, ${neutral} neutral) with an average rating of ${avgRating}/5.${
          weaknesses.length > 0 ? ` Primary concerns include: ${weaknesses.slice(0, 2).join(', ')}.` : ''
        }`;

  return {
    total,
    positive,
    negative,
    neutral,
    averageRating: avgRating,
    recurringIssues,
    strengths: Array.from(new Set(strengths)),
    weaknesses,
    aiSummary,
    improvementSuggestions,
  };
};

const getOverallInsights = async () => {
  const feedbackDocs = await Feedback.find()
    .populate('productId', 'name category')
    .sort({ createdAt: -1 })
    .lean();

  const total = feedbackDocs.length;
  if (total === 0) {
    return {
      hasSufficientData: false,
      aiEnhanced: false,
      message: 'Insufficient feedback data. Submit customer feedback to generate AI insights.',
      overallSentiment: {
        total: 0,
        positive: 0,
        negative: 0,
        neutral: 0,
        averageRating: 0,
        overallOpinion: 'No feedback records found in MongoDB.',
      },
      recurringIssues: [],
      positiveHighlights: {
        summary: 'No positive feedback recorded yet.',
        appreciatedFeatures: [],
      },
      productSummaries: [],
    };
  }

  const positiveDocs = feedbackDocs.filter((f) => f.sentiment === 'Positive');
  const negativeDocs = feedbackDocs.filter((f) => f.sentiment === 'Negative');
  const neutralDocs = feedbackDocs.filter((f) => f.sentiment === 'Neutral');

  const positive = positiveDocs.length;
  const negative = negativeDocs.length;
  const neutral = neutralDocs.length;
  const averageRating = Number(
    (feedbackDocs.reduce((sum, f) => sum + f.rating, 0) / total).toFixed(2)
  );

  let recurringIssues = buildDeterministicRecurringIssues(feedbackDocs);
  let appreciatedFeatures = Array.from(
    new Set(
      positiveDocs
        .map((f) => f.keyIssue || f.summary)
        .filter((val) => typeof val === 'string' && val.trim().length > 0)
    )
  ).slice(0, 6);

  let overallOpinion =
    positive >= negative
      ? `Overall customer sentiment leans positive (${positive} positive vs ${negative} negative across ${total} submissions, average rating ${averageRating}/5).`
      : `Customer feedback highlights significant areas for improvement (${negative} negative vs ${positive} positive across ${total} submissions, average rating ${averageRating}/5).`;

  let positiveSummary =
    positive > 0
      ? `Customers left ${positive} positive review${positive > 1 ? 's' : ''}, highlighting ${
          appreciatedFeatures.slice(0, 3).join(', ') || 'overall product satisfaction'
        }.`
      : 'No positive feedback has been classified yet.';

  // Group feedback by product
  const productGroups = new Map();
  for (const fb of feedbackDocs) {
    const pid = fb.productId?._id ? String(fb.productId._id) : 'unknown';
    const pname = fb.productId?.name || 'Unknown Product';
    const pcat = fb.productId?.category || fb.category;
    if (!productGroups.has(pid)) {
      productGroups.set(pid, {
        productId: pid,
        productName: pname,
        category: pcat,
        items: [],
      });
    }
    productGroups.get(pid).items.push(fb);
  }

  let productSummaries = Array.from(productGroups.values()).map((group) => {
    const summaryData = buildDeterministicProductSummary(group.productName, group.items);
    return {
      productId: group.productId,
      productName: group.productName,
      category: group.category,
      ...summaryData,
    };
  });

  let aiEnhanced = false;

  if (aiService.isAiConfigured()) {
    try {
      const compactFeedback = feedbackDocs.slice(0, 60).map((f) => ({
        product: f.productId?.name || 'Unknown',
        category: f.category,
        rating: f.rating,
        sentiment: f.sentiment || 'Pending',
        keyIssue: f.keyIssue || '',
        text: f.feedbackText.slice(0, 220),
      }));

      const prompt = `You are analyzing real customer feedback stored in MongoDB. Based ONLY on the feedback entries provided below, return a JSON object with this exact structure:
{
  "overallOpinion": "<2-3 sentence summary of overall customer sentiment>",
  "recurringIssues": [
    {
      "issue": "<grouped complaint title>",
      "count": <integer count of matching complaints from the data>,
      "affectedProducts": ["<product name>"]
    }
  ],
  "positiveHighlights": {
    "summary": "<1-2 sentence summary of positive customer experiences>",
    "appreciatedFeatures": ["<feature 1>", "<feature 2>"]
  },
  "productSummaries": [
    {
      "productName": "<exact product name>",
      "aiSummary": "<1-2 sentence product summary>",
      "strengths": ["<strength>"],
      "weaknesses": ["<weakness>"],
      "improvementSuggestions": ["<actionable suggestion>"]
    }
  ]
}

Stats: total=${total}, positive=${positive}, negative=${negative}, neutral=${neutral}, averageRating=${averageRating}
Feedback entries:
${JSON.stringify(compactFeedback)}`;

      const aiData = await aiService.generateJsonFromPrompt(prompt);

      if (aiData && typeof aiData === 'object') {
        if (typeof aiData.overallOpinion === 'string' && aiData.overallOpinion.trim()) {
          overallOpinion = aiData.overallOpinion.trim();
        }
        if (Array.isArray(aiData.recurringIssues) && aiData.recurringIssues.length > 0) {
          recurringIssues = aiData.recurringIssues
            .filter((item) => item && typeof item.issue === 'string' && item.issue.trim())
            .map((item) => ({
              issue: item.issue.trim(),
              count: Math.max(1, parseInt(item.count, 10) || 1),
              affectedProducts: Array.isArray(item.affectedProducts)
                ? item.affectedProducts.filter((p) => typeof p === 'string')
                : [],
            }));
        }
        if (aiData.positiveHighlights && typeof aiData.positiveHighlights === 'object') {
          if (
            typeof aiData.positiveHighlights.summary === 'string' &&
            aiData.positiveHighlights.summary.trim()
          ) {
            positiveSummary = aiData.positiveHighlights.summary.trim();
          }
          if (
            Array.isArray(aiData.positiveHighlights.appreciatedFeatures) &&
            aiData.positiveHighlights.appreciatedFeatures.length > 0
          ) {
            appreciatedFeatures = aiData.positiveHighlights.appreciatedFeatures.filter(
              (f) => typeof f === 'string' && f.trim()
            );
          }
        }
        if (Array.isArray(aiData.productSummaries)) {
          productSummaries = productSummaries.map((existing) => {
            const matched = aiData.productSummaries.find(
              (p) =>
                p &&
                typeof p.productName === 'string' &&
                p.productName.toLowerCase() === existing.productName.toLowerCase()
            );
            if (!matched) return existing;
            return {
              ...existing,
              aiSummary:
                typeof matched.aiSummary === 'string' && matched.aiSummary.trim()
                  ? matched.aiSummary.trim()
                  : existing.aiSummary,
              strengths:
                Array.isArray(matched.strengths) && matched.strengths.length > 0
                  ? matched.strengths
                  : existing.strengths,
              weaknesses:
                Array.isArray(matched.weaknesses) && matched.weaknesses.length > 0
                  ? matched.weaknesses
                  : existing.weaknesses,
              improvementSuggestions:
                Array.isArray(matched.improvementSuggestions) &&
                matched.improvementSuggestions.length > 0
                  ? matched.improvementSuggestions
                  : existing.improvementSuggestions,
            };
          });
        }
        aiEnhanced = true;
      }
    } catch (_err) {
      // Fall back gracefully to deterministic MongoDB aggregation
    }
  }

  return {
    hasSufficientData: total >= 1,
    aiEnhanced,
    overallSentiment: {
      total,
      positive,
      negative,
      neutral,
      averageRating,
      overallOpinion,
    },
    recurringIssues,
    positiveHighlights: {
      summary: positiveSummary,
      appreciatedFeatures,
    },
    productSummaries,
  };
};

const getProductInsights = async (productId) => {
  const product = await Product.findById(productId).lean();
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const productFeedback = await Feedback.find({ productId })
    .populate('productId', 'name category')
    .sort({ createdAt: -1 })
    .lean();

  if (productFeedback.length === 0) {
    return {
      hasSufficientData: false,
      aiEnhanced: false,
      product,
      stats: { total: 0, positive: 0, negative: 0, neutral: 0, averageRating: 0 },
      recurringIssues: [],
      strengths: [],
      weaknesses: [],
      aiSummary: `No feedback submitted for ${product.name} yet.`,
      improvementSuggestions: [],
    };
  }

  const base = buildDeterministicProductSummary(product.name, productFeedback);
  let aiEnhanced = false;

  if (aiService.isAiConfigured()) {
    try {
      const compactEntries = productFeedback.slice(0, 40).map((f) => ({
        rating: f.rating,
        sentiment: f.sentiment || 'Pending',
        keyIssue: f.keyIssue || '',
        text: f.feedbackText.slice(0, 220),
      }));

      const prompt = `Analyze customer feedback for the product "${product.name}" (${product.category}) and return ONLY JSON:
{
  "recurringIssues": [{"issue": "<issue>", "count": <number>}],
  "strengths": ["<strength>"],
  "weaknesses": ["<weakness>"],
  "aiSummary": "<concise 2 sentence summary>",
  "improvementSuggestions": ["<actionable suggestion>"]
}

Feedback entries:
${JSON.stringify(compactEntries)}`;

      const aiResult = await aiService.generateJsonFromPrompt(prompt);
      if (aiResult && typeof aiResult === 'object') {
        if (Array.isArray(aiResult.recurringIssues) && aiResult.recurringIssues.length > 0) {
          base.recurringIssues = aiResult.recurringIssues;
        }
        if (Array.isArray(aiResult.strengths) && aiResult.strengths.length > 0) {
          base.strengths = aiResult.strengths;
        }
        if (Array.isArray(aiResult.weaknesses) && aiResult.weaknesses.length > 0) {
          base.weaknesses = aiResult.weaknesses;
        }
        if (typeof aiResult.aiSummary === 'string' && aiResult.aiSummary.trim()) {
          base.aiSummary = aiResult.aiSummary.trim();
        }
        if (
          Array.isArray(aiResult.improvementSuggestions) &&
          aiResult.improvementSuggestions.length > 0
        ) {
          base.improvementSuggestions = aiResult.improvementSuggestions;
        }
        aiEnhanced = true;
      }
    } catch (_err) {
      // Fallback remains populated from real MongoDB data
    }
  }

  return {
    hasSufficientData: true,
    aiEnhanced,
    product,
    stats: {
      total: base.total,
      positive: base.positive,
      negative: base.negative,
      neutral: base.neutral,
      averageRating: base.averageRating,
    },
    recurringIssues: base.recurringIssues,
    strengths: base.strengths,
    weaknesses: base.weaknesses,
    aiSummary: base.aiSummary,
    improvementSuggestions: base.improvementSuggestions,
  };
};

module.exports = {
  getOverallInsights,
  getProductInsights,
};


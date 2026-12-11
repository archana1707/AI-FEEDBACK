import { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  RefreshCw,
  Package,
  ThumbsUp,
  ThumbsDown,
  MinusCircle,
} from 'lucide-react';
import { fetchAiInsights } from '../api/insightsApi';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';

export default function InsightsPage() {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadInsights = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAiInsights();
      setInsights(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate AI insights.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  if (loading) {
    return <LoadingSpinner label="Analyzing feedback and generating AI insights..." fullHeight />;
  }

  if (error) {
    return (
      <div className="p-6 bg-white rounded-xl border border-rose-200 text-center">
        <p className="text-sm font-medium text-rose-700">{error}</p>
        <button
          type="button"
          onClick={loadInsights}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!insights?.hasSufficientData) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI Insights</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Recurring issue detection and product-level AI summaries
          </p>
        </div>
        <EmptyState
          icon={Sparkles}
          title="Insufficient feedback data"
          description={
            insights?.message ||
            'Add customer feedback entries first to unlock AI-powered recurring issue detection and product summaries.'
          }
        />
      </div>
    );
  }

  const { overallSentiment, recurringIssues, positiveHighlights, productSummaries, aiEnhanced } =
    insights;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">AI Insights</h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                aiEnhanced
                  ? 'bg-violet-50 text-violet-700 border-violet-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {aiEnhanced ? 'LLM Enhanced' : 'Aggregated from MongoDB'}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Generated dynamically from {overallSentiment.total} feedback entries in MongoDB
          </p>
        </div>

        <button
          type="button"
          onClick={loadInsights}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50"
        >
          <RefreshCw className="w-4 h-4" />
          Regenerate Insights
        </button>
      </div>

      {/* A. Overall Sentiment Summary */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-2 text-indigo-600 font-semibold text-sm">
          <Sparkles className="w-4 h-4" />
          Overall Sentiment Summary
        </div>
        <p className="text-slate-700 text-sm sm:text-base leading-relaxed">
          {overallSentiment.overallOpinion}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-100">
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <ThumbsUp className="w-3.5 h-3.5" />
              Positive
            </div>
            <p className="mt-1 text-xl font-bold text-emerald-900">{overallSentiment.positive}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-100">
            <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
              <ThumbsDown className="w-3.5 h-3.5" />
              Negative
            </div>
            <p className="mt-1 text-xl font-bold text-rose-900">{overallSentiment.negative}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-100">
            <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
              <MinusCircle className="w-3.5 h-3.5" />
              Neutral
            </div>
            <p className="mt-1 text-xl font-bold text-amber-900">{overallSentiment.neutral}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-100">
            <div className="text-xs font-medium text-indigo-700">Average Rating</div>
            <p className="mt-1 text-xl font-bold text-indigo-900">
              {overallSentiment.averageRating} / 5
            </p>
          </div>
        </div>
      </div>

      {/* B. Recurring Issue Detection & C. Positive Feedback Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
          <div className="flex items-center gap-2 text-rose-600 font-semibold text-sm mb-4">
            <AlertTriangle className="w-4 h-4" />
            Recurring Customer Complaints
          </div>
          {!recurringIssues?.length ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No recurring negative complaints detected yet.
            </p>
          ) : (
            <div className="space-y-3">
              {recurringIssues.map((item, idx) => (
                <div
                  key={`${item.issue}-${idx}`}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.issue}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Affected Products:{' '}
                      {item.affectedProducts?.length
                        ? item.affectedProducts.join(', ')
                        : 'General'}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 shrink-0">
                    {item.count} {item.count === 1 ? 'report' : 'reports'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
          <div className="flex items-center gap-2 text-emerald-600 font-semibold text-sm mb-3">
            <CheckCircle2 className="w-4 h-4" />
            Positive Feedback Analysis
          </div>
          <p className="text-sm text-slate-700 leading-relaxed mb-4">
            {positiveHighlights?.summary}
          </p>
          {positiveHighlights?.appreciatedFeatures?.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Commonly Appreciated Features
              </p>
              <div className="flex flex-wrap gap-2">
                {positiveHighlights.appreciatedFeatures.map((feat, idx) => (
                  <span
                    key={`${feat}-${idx}`}
                    className="px-3 py-1.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    {feat}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* D. Product-wise AI Summaries */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Package className="w-5 h-5 text-indigo-600" />
          Product-wise AI Summaries &amp; Recommendations
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {productSummaries.map((prod) => (
            <div
              key={prod.productId}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{prod.productName}</h3>
                  <p className="text-xs text-slate-500">
                    {prod.category} • {prod.total} feedback • Avg {prod.averageRating}/5
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                    +{prod.positive}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                    -{prod.negative}
                  </span>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  AI Summary
                </p>
                <p className="text-sm text-slate-700 leading-relaxed">{prod.aiSummary}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-semibold text-emerald-700 mb-1.5">Strengths</p>
                  {prod.strengths?.length ? (
                    <ul className="space-y-1 text-xs text-slate-600 list-disc list-inside">
                      {prod.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-400">No strengths recorded yet</p>
                  )}
                </div>

                <div>
                  <p className="text-xs font-semibold text-rose-700 mb-1.5">Weaknesses</p>
                  {prod.weaknesses?.length ? (
                    <ul className="space-y-1 text-xs text-slate-600 list-disc list-inside">
                      {prod.weaknesses.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-400">No weaknesses recorded yet</p>
                  )}
                </div>
              </div>

              {prod.improvementSuggestions?.length > 0 && (
                <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-100">
                  <p className="text-xs font-semibold text-indigo-800 flex items-center gap-1.5 mb-1.5">
                    <Lightbulb className="w-3.5 h-3.5" />
                    Improvement Suggestions
                  </p>
                  <ul className="space-y-1 text-xs text-indigo-900 list-disc list-inside">
                    {prod.improvementSuggestions.map((sug, i) => (
                      <li key={i}>{sug}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


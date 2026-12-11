import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  MinusCircle,
  Star,
  Sparkles,
  RefreshCw,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import {
  fetchDashboardStats,
  fetchDashboardTrends,
  fetchSentimentDistribution,
} from '../api/dashboardApi';
import { useAuth } from '../context/AuthContext';
import StatCard from '../components/dashboard/StatCard';
import SentimentPieChart from '../components/dashboard/SentimentPieChart';
import FeedbackTrendsChart from '../components/dashboard/FeedbackTrendsChart';
import ProductBarChart from '../components/dashboard/ProductBarChart';
import CategoryBarChart from '../components/dashboard/CategoryBarChart';
import LoadingSpinner from '../components/common/LoadingSpinner';
import Badge from '../components/common/Badge';

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [trends, setTrends] = useState([]);
  const [sentiment, setSentiment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsData, trendsData, sentimentData] = await Promise.all([
        fetchDashboardStats(),
        fetchDashboardTrends(30),
        fetchSentimentDistribution(),
      ]);
      setStats(statsData);
      setTrends(trendsData.trends || []);
      setSentiment(sentimentData.distribution || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load dashboard analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return <LoadingSpinner label="Loading analytics dashboard..." fullHeight />;
  }

  if (error) {
    return (
      <div className="p-6 bg-white rounded-xl border border-rose-200 text-center">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
        <p className="text-sm font-medium text-rose-700">{error}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
        >
          Try Again
        </button>
      </div>
    );
  }

  const summary = stats?.summary || {
    totalFeedback: 0,
    positiveFeedback: 0,
    negativeFeedback: 0,
    neutralFeedback: 0,
    averageRating: 0,
  };

  return (
    <div className="space-y-6">
      {/* Welcome header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time customer sentiment analytics and AI-detected product trends
          </p>
        </div>
        <div className="flex items-center gap-3">
          {stats?.cached && (
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
              Cached (Redis)
            </span>
          )}
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <Link
            to="/feedback"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition"
          >
            Manage Feedback
          </Link>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <StatCard
          title="Total Feedback"
          value={summary.totalFeedback}
          icon={MessageSquare}
          accent="indigo"
        />
        <StatCard
          title="Positive"
          value={summary.positiveFeedback}
          icon={ThumbsUp}
          accent="emerald"
        />
        <StatCard
          title="Negative"
          value={summary.negativeFeedback}
          icon={ThumbsDown}
          accent="rose"
        />
        <StatCard
          title="Neutral"
          value={summary.neutralFeedback}
          icon={MinusCircle}
          accent="amber"
        />
        <StatCard
          title="Average Rating"
          value={`${summary.averageRating || 0} / 5`}
          icon={Star}
          accent="violet"
        />
      </div>

      {/* AI-Generated Executive Summary */}
      <div className="bg-gradient-to-r from-indigo-600 to-violet-600 rounded-2xl p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-100">
              <Sparkles className="w-4 h-4" />
              AI-Generated Executive Summary
            </div>
            <p className="text-sm sm:text-base text-white/95 leading-relaxed">
              {stats?.aiSummary}
            </p>
          </div>
          <Link
            to="/insights"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-medium text-white shrink-0 transition"
          >
            Full AI Insights
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SentimentPieChart data={sentiment} />
        <FeedbackTrendsChart data={trends} />
        <ProductBarChart data={stats?.productBreakdown || []} />
        <CategoryBarChart data={stats?.categoryBreakdown || []} />
      </div>

      {/* Recent Feedback & Most Reported Issues */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Recent Feedback</h3>
            <Link
              to="/feedback"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View all
            </Link>
          </div>
          {!stats?.recentFeedback?.length ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No feedback submitted yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Customer</th>
                    <th className="px-5 py-3 font-medium">Product</th>
                    <th className="px-5 py-3 font-medium">Sentiment</th>
                    <th className="px-5 py-3 font-medium">Summary</th>
                    <th className="px-5 py-3 font-medium">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.recentFeedback.map((fb) => (
                    <tr key={fb._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {fb.customerName}
                      </td>
                      <td className="px-5 py-3 text-slate-600 whitespace-nowrap">
                        {fb.productId?.name || 'Unknown'}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        {fb.sentiment ? (
                          <Badge label={fb.sentiment} />
                        ) : (
                          <Badge label={fb.analysisStatus} />
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-600 max-w-xs truncate">
                        {fb.summary || fb.feedbackText}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {fb.rating}/5
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Most Reported Issues</h3>
          <p className="text-xs text-slate-500 mb-4">Top recurring problems detected by AI</p>
          {!stats?.mostReportedIssues?.length ? (
            <div className="py-8 text-center text-sm text-slate-400">
              No recurring issues reported yet.
            </div>
          ) : (
            <div className="space-y-3">
              {stats.mostReportedIssues.map((item, idx) => (
                <div
                  key={`${item.issue}-${idx}`}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{item.issue}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {item.affectedProducts?.join(', ') || 'All products'}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


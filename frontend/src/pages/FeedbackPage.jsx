import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  RefreshCw,
  MessageSquareText,
  FilterX,
  Star,
} from 'lucide-react';
import {
  fetchFeedback,
  createFeedback,
  updateFeedback,
  deleteFeedback,
  retryFeedbackAnalysis,
} from '../api/feedbackApi';
import { fetchProducts } from '../api/productApi';
import { useToast } from '../context/ToastContext';
import Badge from '../components/common/Badge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import Pagination from '../components/common/Pagination';
import ConfirmDialog from '../components/common/ConfirmDialog';
import FeedbackFormModal from '../components/feedback/FeedbackFormModal';
import FeedbackDetailModal from '../components/feedback/FeedbackDetailModal';

export default function FeedbackPage() {
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });

  const [search, setSearch] = useState('');
  const [productId, setProductId] = useState('');
  const [category, setCategory] = useState('');
  const [sentiment, setSentiment] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingFeedback, setEditingFeedback] = useState(null);
  const [viewingFeedback, setViewingFeedback] = useState(null);
  const [deletingFeedback, setDeletingFeedback] = useState(null);

  const loadProducts = useCallback(async () => {
    try {
      const data = await fetchProducts({ limit: 100 });
      setProducts(data.items || []);
    } catch {
      // Handled gracefully if products fail
    }
  }, []);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchFeedback({
        search: search || undefined,
        productId: productId || undefined,
        category: category || undefined,
        sentiment: sentiment || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        limit: 10,
      });
      setItems(data.items || []);
      setCategories(data.categories || []);
      setPagination(data.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 });
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load feedback.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, productId, category, sentiment, startDate, endDate, page, showToast]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFeedback();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadFeedback]);

  const resetFilters = () => {
    setSearch('');
    setProductId('');
    setCategory('');
    setSentiment('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const handleSaveFeedback = async (payload) => {
    setSubmitting(true);
    try {
      if (editingFeedback) {
        const res = await updateFeedback(editingFeedback._id, payload);
        showToast(res.message || 'Feedback updated successfully', 'success');
      } else {
        const res = await createFeedback(payload);
        const status = res.data?.feedback?.analysisStatus;
        showToast(
          res.message || 'Feedback submitted',
          status === 'Failed' ? 'warning' : 'success'
        );
      }
      setFormOpen(false);
      setEditingFeedback(null);
      loadFeedback();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save feedback.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteFeedback = async () => {
    if (!deletingFeedback) return;
    setSubmitting(true);
    try {
      await deleteFeedback(deletingFeedback._id);
      showToast('Feedback deleted successfully', 'success');
      setDeletingFeedback(null);
      loadFeedback();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete feedback.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryAnalysis = async (id) => {
    setRetryingId(id);
    try {
      const res = await retryFeedbackAnalysis(id);
      const updated = res.data?.feedback;
      showToast(
        res.message,
        updated?.analysisStatus === 'Completed' ? 'success' : 'warning'
      );
      if (viewingFeedback && viewingFeedback._id === id) {
        setViewingFeedback(updated);
      }
      loadFeedback();
    } catch (err) {
      showToast(err.response?.data?.message || 'Retry failed.', 'error');
    } finally {
      setRetryingId(null);
    }
  };

  const hasActiveFilters = Boolean(search || productId || category || sentiment || startDate || endDate);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Feedback Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Collect, search, filter, and analyze customer feedback with AI
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingFeedback(null);
            setFormOpen(true);
          }}
          disabled={products.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition"
        >
          <Plus className="w-4 h-4" />
          Add Feedback
        </button>
      </div>

      {products.length === 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
          <p className="text-sm text-amber-800">
            Create at least one product before submitting customer feedback.
          </p>
          <Link
            to="/products"
            className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-200/70 rounded-lg hover:bg-amber-200 shrink-0"
          >
            Go to Products
          </Link>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer, text, or key issue..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Products</option>
            {products.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={sentiment}
            onChange={(e) => {
              setSentiment(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Sentiments</option>
            <option value="Positive">Positive</option>
            <option value="Negative">Negative</option>
            <option value="Neutral">Neutral</option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              title="Start date"
              className="w-full px-2 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              title="End date"
              className="w-full px-2 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <FilterX className="w-3.5 h-3.5" />
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* Feedback Table */}
      {loading ? (
        <LoadingSpinner label="Loading feedback..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={MessageSquareText}
          title="No feedback found"
          description={
            hasActiveFilters
              ? 'No entries match your current filters. Try clearing filters.'
              : 'Get started by submitting your first customer feedback.'
          }
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 text-sm font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100"
              >
                Clear Filters
              </button>
            ) : products.length > 0 ? (
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
              >
                Add Feedback
              </button>
            ) : null
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5 font-medium">Customer</th>
                  <th className="px-4 py-3.5 font-medium">Product</th>
                  <th className="px-4 py-3.5 font-medium">Category</th>
                  <th className="px-4 py-3.5 font-medium">Rating</th>
                  <th className="px-4 py-3.5 font-medium">Sentiment</th>
                  <th className="px-4 py-3.5 font-medium">Key Issue / Summary</th>
                  <th className="px-4 py-3.5 font-medium">Date</th>
                  <th className="px-4 py-3.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((fb) => (
                  <tr key={fb._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-medium text-slate-900 whitespace-nowrap">
                      {fb.customerName}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                      {fb.productId?.name || 'Unknown'}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                      {fb.category}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-slate-800 font-medium">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        {fb.rating}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {fb.sentiment ? (
                          <Badge label={fb.sentiment} />
                        ) : (
                          <Badge label={fb.analysisStatus} />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="font-medium text-slate-900 truncate">
                        {fb.keyIssue || (fb.analysisStatus === 'Failed' ? 'Analysis failed' : 'Pending')}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {fb.summary || fb.feedbackText}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap text-xs">
                      {new Date(fb.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingFeedback(fb)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                          title="View details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {fb.analysisStatus !== 'Completed' && (
                          <button
                            type="button"
                            onClick={() => handleRetryAnalysis(fb._id)}
                            disabled={retryingId === fb._id}
                            className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 disabled:opacity-50"
                            title="Retry AI analysis"
                          >
                            <RefreshCw
                              className={`w-4 h-4 ${retryingId === fb._id ? 'animate-spin' : ''}`}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFeedback(fb);
                            setFormOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                          title="Edit feedback"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingFeedback(fb)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete feedback"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            onPageChange={setPage}
          />
        </div>
      )}

      <FeedbackFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingFeedback(null);
        }}
        onSubmit={handleSaveFeedback}
        products={products}
        initialData={editingFeedback}
        loading={submitting}
      />

      <FeedbackDetailModal
        isOpen={Boolean(viewingFeedback)}
        onClose={() => setViewingFeedback(null)}
        feedback={viewingFeedback}
        onRetryAnalysis={handleRetryAnalysis}
        retrying={retryingId === viewingFeedback?._id}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingFeedback)}
        onClose={() => setDeletingFeedback(null)}
        onConfirm={handleDeleteFeedback}
        title="Delete Feedback"
        message={`Are you sure you want to delete feedback from "${deletingFeedback?.customerName}"? This action cannot be undone.`}
        loading={submitting}
      />
    </div>
  );
}


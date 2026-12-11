import { useState, useEffect } from 'react';
import Modal from '../common/Modal';

export default function FeedbackFormModal({
  isOpen,
  onClose,
  onSubmit,
  products = [],
  initialData,
  loading,
}) {
  const [customerName, setCustomerName] = useState('');
  const [productId, setProductId] = useState('');
  const [category, setCategory] = useState('');
  const [rating, setRating] = useState(5);
  const [feedbackText, setFeedbackText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setCustomerName(initialData?.customerName || '');
      setProductId(initialData?.productId?._id || initialData?.productId || products[0]?._id || '');
      setCategory(initialData?.category || products[0]?.category || '');
      setRating(initialData?.rating || 5);
      setFeedbackText(initialData?.feedbackText || '');
      setError('');
    }
  }, [isOpen, initialData, products]);

  const handleProductChange = (selectedId) => {
    setProductId(selectedId);
    const prod = products.find((p) => p._id === selectedId);
    if (prod && !initialData) {
      setCategory(prod.category);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!customerName.trim() || !productId || !category.trim() || !feedbackText.trim()) {
      setError('Please complete all required fields.');
      return;
    }
    onSubmit({
      customerName: customerName.trim(),
      productId,
      category: category.trim(),
      rating: Number(rating),
      feedbackText: feedbackText.trim(),
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? 'Edit Feedback' : 'Submit Customer Feedback'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Customer Name
          </label>
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="e.g., Sarah Connor"
            className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Product</label>
            <select
              value={productId}
              onChange={(e) => handleProductChange(e.target.value)}
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            >
              <option value="" disabled>
                Select product
              </option>
              {products.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g., Battery, UI, Performance"
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Rating ({rating} / 5)
          </label>
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition ${
                  rating === star
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {star} ★
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Feedback Text
          </label>
          <textarea
            rows={4}
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder="Enter customer feedback for AI sentiment analysis..."
            className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            required
          />
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || products.length === 0}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
          >
            {loading
              ? 'Analyzing & Saving...'
              : initialData
              ? 'Update Feedback'
              : 'Submit Feedback'}
          </button>
        </div>
      </form>
    </Modal>
  );
}


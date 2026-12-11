import { RefreshCw, Star } from 'lucide-react';
import Modal from '../common/Modal';
import Badge from '../common/Badge';

export default function FeedbackDetailModal({
  isOpen,
  onClose,
  feedback,
  onRetryAnalysis,
  retrying,
}) {
  if (!feedback) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Feedback Details" maxWidth="max-w-xl">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{feedback.customerName}</h3>
            <p className="text-xs text-slate-500">
              {feedback.productId?.name || 'Unknown Product'} • {feedback.category} •{' '}
              {new Date(feedback.createdAt).toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              {feedback.rating}/5
            </span>
            {feedback.sentiment && <Badge label={feedback.sentiment} />}
            <Badge label={feedback.analysisStatus} />
          </div>
        </div>

        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">
            Customer Feedback
          </p>
          <p className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-200 leading-relaxed">
            {feedback.feedbackText}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
            <p className="text-xs font-medium text-indigo-700 mb-1">Key Issue / Observation</p>
            <p className="text-sm font-semibold text-slate-900">
              {feedback.keyIssue || 'Not analyzed yet'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-violet-50/60 border border-violet-100">
            <p className="text-xs font-medium text-violet-700 mb-1">Confidence Score</p>
            <p className="text-sm font-semibold text-slate-900">
              {feedback.confidence !== null && feedback.confidence !== undefined
                ? `${Math.round(feedback.confidence * 100)}%`
                : 'N/A'}
            </p>
          </div>
        </div>

        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">
            AI Summary
          </p>
          <p className="text-sm text-slate-700">
            {feedback.summary || 'No AI summary available yet.'}
          </p>
        </div>

        {feedback.analysisStatus === 'Failed' && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-rose-800">AI Analysis Failed</p>
              <p className="text-xs text-rose-700 mt-0.5">
                {feedback.analysisError || 'AI service was unavailable.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRetryAnalysis(feedback._id)}
              disabled={retrying}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
              {retrying ? 'Retrying...' : 'Retry AI Analysis'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}


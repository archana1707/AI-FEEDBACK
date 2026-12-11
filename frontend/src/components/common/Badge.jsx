const SENTIMENT_STYLES = {
  Positive: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Negative: 'bg-rose-50 text-rose-700 border-rose-200',
  Neutral: 'bg-amber-50 text-amber-700 border-amber-200',
  Completed: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Pending: 'bg-slate-100 text-slate-600 border-slate-200',
  Failed: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function Badge({ label, variant }) {
  const style =
    SENTIMENT_STYLES[variant || label] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style}`}
    >
      {label}
    </span>
  );
}


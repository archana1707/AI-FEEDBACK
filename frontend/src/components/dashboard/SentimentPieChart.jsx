import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const COLORS = {
  Positive: '#10b981',
  Negative: '#f43f5e',
  Neutral: '#f59e0b',
  Unanalyzed: '#94a3b8',
};

export default function SentimentPieChart({ data = [] }) {
  const nonZeroData = data.filter((d) => d.value > 0);

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
      <h3 className="text-base font-semibold text-slate-900 mb-1">Sentiment Distribution</h3>
      <p className="text-xs text-slate-500 mb-4">AI-classified customer sentiment breakdown</p>
      {nonZeroData.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-sm text-slate-400">
          No sentiment data available yet
        </div>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={nonZeroData}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={3}
                dataKey="value"
                nameKey="name"
              >
                {nonZeroData.map((entry) => (
                  <Cell key={entry.name} fill={COLORS[entry.name] || '#6366f1'} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value, name, props) => [
                  `${value} (${props.payload.percentage}%)`,
                  name,
                ]}
              />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}


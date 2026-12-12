import React from 'react';

interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  tone?: 'emerald' | 'amber' | 'neutral';
  loading?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  hint,
  tone = 'neutral',
  loading = false,
}) => {
  const valueColor =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'amber'
        ? 'text-amber-800'
        : 'text-slate-900';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <p className="text-xs font-semibold text-slate-500 sm:text-sm">{label}</p>
      {loading ? (
        <div className="mt-2 h-8 w-32 animate-pulse rounded-lg bg-slate-200" />
      ) : (
        <p className={`mt-1.5 text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${valueColor}`}>
          {value}
        </p>
      )}
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
};

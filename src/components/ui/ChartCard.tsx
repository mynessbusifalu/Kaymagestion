import React from 'react';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  loading?: boolean;
  error?: string | null;
  isEmpty?: boolean;
  emptyMessage?: string;
  children: React.ReactNode;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  loading = false,
  error = null,
  isEmpty = false,
  emptyMessage = 'Aucune donnée disponible sur cette période.',
  children,
}) => {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-slate-900 sm:text-base">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>

      {loading ? (
        <div className="flex h-56 items-center justify-center rounded-xl bg-slate-50">
          <p className="text-xs font-medium text-slate-500">Chargement du graphique...</p>
        </div>
      ) : error ? (
        <div className="flex h-56 items-center justify-center rounded-xl bg-red-50 px-4 text-center">
          <p className="text-xs font-medium text-red-700">{error}</p>
        </div>
      ) : isEmpty ? (
        <div className="flex h-56 items-center justify-center rounded-xl bg-slate-50/70 px-4 text-center">
          <p className="text-sm text-slate-500">{emptyMessage}</p>
        </div>
      ) : (
        <div className="h-60 w-full sm:h-64">{children}</div>
      )}
    </section>
  );
};

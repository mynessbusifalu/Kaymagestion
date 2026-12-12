import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ReportData } from '../hooks/useReportData.ts';
import { formatFCFA } from '../lib/format.ts';
import { ChartCard } from './ui/ChartCard.tsx';

interface ReportsChartsProps {
  report: ReportData | null;
  currency?: string;
  loading: boolean;
  error: string | null;
}

const PIE_COLORS = ['#059669', '#0284C7', '#EA580C', '#0F766E', '#475569'];

function formatAxisFCFA(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return String(value);
}

function truncateLabel(name: string, max = 14): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

const ReportsCharts: React.FC<ReportsChartsProps> = ({
  report,
  currency = 'FCFA',
  loading,
  error,
}) => {
  const series = report?.series ?? [];
  const paymentMethodSplit = report?.paymentMethodSplit ?? [];
  const top10Customers = report?.top10Customers ?? [];
  const granularityLabel =
    report?.granularity === 'month' ? 'Par mois' : 'Par jour';

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* 1. Bar chart: Revenue per day / month */}
      <ChartCard
        title="Chiffre d’affaires"
        subtitle={`${granularityLabel} · Ventes comptant et à crédit (${currency})`}
        loading={loading}
        error={error}
        isEmpty={series.length === 0}
        emptyMessage="Aucune vente enregistrée sur cette période."
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#475569' }}
              tickLine={false}
              axisLine={{ stroke: '#E2E8F0' }}
            />
            <YAxis
              tickFormatter={formatAxisFCFA}
              tick={{ fontSize: 11, fill: '#475569' }}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            <Tooltip
              formatter={(value: unknown, name: unknown) => [
                formatFCFA(Number(value) || 0, currency),
                String(name),
              ]}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #E2E8F0',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Bar
              dataKey="revenue"
              name="Chiffre d’affaires"
              fill="#059669"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* 2. Line chart: Debts vs Payments over time */}
      <ChartCard
        title="Dettes vs Paiements dans le temps"
        subtitle={`${granularityLabel} · Montants en ${currency}`}
        loading={loading}
        error={error}
        isEmpty={series.length === 0}
        emptyMessage="Aucune dette ni paiement sur cette période."
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#475569' }}
              tickLine={false}
              axisLine={{ stroke: '#E2E8F0' }}
            />
            <YAxis
              tickFormatter={formatAxisFCFA}
              tick={{ fontSize: 11, fill: '#475569' }}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            <Tooltip
              formatter={(value: unknown, name: unknown) => [
                formatFCFA(Number(value) || 0, currency),
                String(name),
              ]}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #E2E8F0',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Line
              type="monotone"
              dataKey="debts"
              name="Ventes à crédit"
              stroke="#B45309"
              strokeWidth={2.5}
              dot={{ r: 3, fill: '#B45309' }}
              activeDot={{ r: 5 }}
            />
            <Line
              type="monotone"
              dataKey="payments"
              name="Paiements encaissés"
              stroke="#059669"
              strokeWidth={2.5}
              dot={{ r: 3, fill: '#059669' }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* 3. Bar chart: Top 10 customers by balance */}
      <ChartCard
        title="Top 10 clients par solde"
        subtitle="Clients ayant les plus gros montants dus"
        loading={loading}
        error={error}
        isEmpty={top10Customers.length === 0}
        emptyMessage="Aucun client avec un solde positif."
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={top10Customers}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
            <XAxis
              type="number"
              tickFormatter={formatAxisFCFA}
              tick={{ fontSize: 11, fill: '#475569' }}
              tickLine={false}
              axisLine={{ stroke: '#E2E8F0' }}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={96}
              tickFormatter={(name: string) => truncateLabel(name, 13)}
              tick={{ fontSize: 11, fill: '#0F172A' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              formatter={(value: unknown) => [
                formatFCFA(Number(value) || 0, currency),
                'Solde dû',
              ]}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #E2E8F0',
                fontSize: '12px',
              }}
            />
            <Bar
              dataKey="balance"
              name="Solde dû"
              fill="#B45309"
              radius={[0, 4, 4, 0]}
              barSize={18}
            />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* 4. Donut chart: Payment methods split */}
      <ChartCard
        title="Modes de paiement"
        subtitle="Répartition Espèces, Wave et Orange Money"
        loading={loading}
        error={error}
        isEmpty={paymentMethodSplit.length === 0}
        emptyMessage="Aucun encaissement enregistré sur cette période."
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={paymentMethodSplit}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="46%"
              innerRadius="48%"
              outerRadius="76%"
              paddingAngle={2}
            >
              {paymentMethodSplit.map((slice, index) => (
                <Cell
                  key={slice.name}
                  fill={PIE_COLORS[index % PIE_COLORS.length]}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: unknown) => [
                formatFCFA(Number(value) || 0, currency),
                'Encaissé',
              ]}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #E2E8F0',
                fontSize: '12px',
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: '12px' }}
              formatter={(value: string) => truncateLabel(value, 20)}
            />
          </PieChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
};

export default ReportsCharts;

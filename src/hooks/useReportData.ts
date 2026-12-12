import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import { PAYMENT_METHOD_LABELS } from '../lib/format.ts';
import type { LedgerSnapshot } from '../lib/offlineStore.ts';

export interface ReportCustomerRow {
  id: string;
  name: string;
  whatsappNumber: string;
  totalDebt: number;
  totalPaid: number;
  balance: number;
  lastTransactionDate: string | null;
}

export interface ReportSeriesPoint {
  key: string;
  label: string;
  revenue: number;
  debts: number;
  payments: number;
  cumulativeDebt: number;
}

export interface ReportData {
  granularity: 'day' | 'month';
  kpis: {
    totalOwed: number;
    revenueThisMonth: number;
    paymentsThisMonth: number;
    debtorsCount: number;
    recoveryRate: number;
    periodRevenue: number;
    periodDebts: number;
    periodPayments: number;
  };
  series: ReportSeriesPoint[];
  paymentMethodSplit: { name: string; value: number }[];
  pieDebtors: { name: string; value: number }[];
  top10Customers: { name: string; balance: number }[];
  customerSummaries: ReportCustomerRow[];
}

function formatSeriesLabel(key: string, granularity: 'day' | 'month'): string {
  const months = [
    'janv.',
    'févr.',
    'mars',
    'avr.',
    'mai',
    'juin',
    'juil.',
    'août',
    'sept.',
    'oct.',
    'nov.',
    'déc.',
  ];
  if (granularity === 'month') {
    const [y, m] = key.split('-').map(Number);
    if (!y || !m) return key;
    return `${months[m - 1] ?? m} ${String(y).slice(2)}`;
  }
  const parts = key.split('-').map(Number);
  if (parts.length !== 3) return key;
  return `${String(parts[2]).padStart(2, '0')}/${String(parts[1]).padStart(2, '0')}`;
}

function buildOfflineReport(
  snapshot: LedgerSnapshot,
  startDate: string,
  endDate: string,
): ReportData {
  const startMs = Date.parse(startDate);
  const endMs = Date.parse(endDate);
  const daysSpan = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
  const granularity: 'day' | 'month' = daysSpan > 62 ? 'month' : 'day';

  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const perCustomer = new Map<
    string,
    { totalDebt: number; totalPaid: number; lastDate: string | null }
  >();
  for (const c of snapshot.customers) {
    perCustomer.set(c.id, { totalDebt: 0, totalPaid: 0, lastDate: null });
  }

  let revenueThisMonth = 0;
  let paymentsThisMonth = 0;
  let openingDebt = 0;
  const buckets = new Map<string, { revenue: number; debts: number; payments: number }>();
  const pmTotals = new Map<string, number>();

  for (const tx of snapshot.transactions) {
    if (tx.customerId) {
      const entry = perCustomer.get(tx.customerId);
      if (entry) {
        if (tx.type === 'sale_credit') entry.totalDebt += tx.amount;
        else if (tx.type === 'payment') entry.totalPaid += tx.amount;
        if (!entry.lastDate || tx.transactionDate > entry.lastDate) {
          entry.lastDate = tx.transactionDate;
        }
      }
    }

    if (tx.transactionDate.startsWith(monthPrefix)) {
      if (tx.type === 'cash_sale' || tx.type === 'sale_credit') {
        revenueThisMonth += tx.amount;
      } else if (tx.type === 'payment') {
        paymentsThisMonth += tx.amount;
      }
    }

    if (tx.transactionDate < startDate) {
      if (tx.type === 'sale_credit') openingDebt += tx.amount;
      else if (tx.type === 'payment') openingDebt -= tx.amount;
    } else if (tx.transactionDate <= endDate) {
      const bucketKey =
        granularity === 'month' ? tx.transactionDate.slice(0, 7) : tx.transactionDate;
      const b = buckets.get(bucketKey) ?? { revenue: 0, debts: 0, payments: 0 };
      if (tx.type === 'cash_sale') {
        b.revenue += tx.amount;
      } else if (tx.type === 'sale_credit') {
        b.revenue += tx.amount;
        b.debts += tx.amount;
      } else if (tx.type === 'payment') {
        b.payments += tx.amount;
      }
      buckets.set(bucketKey, b);

      if (tx.type === 'cash_sale' || tx.type === 'payment') {
        const pm = tx.paymentMethod || 'especes';
        pmTotals.set(pm, (pmTotals.get(pm) ?? 0) + tx.amount);
      }
    }
  }

  const customerSummaries: ReportCustomerRow[] = snapshot.customers
    .map((c) => {
      const stats = perCustomer.get(c.id) ?? { totalDebt: 0, totalPaid: 0, lastDate: null };
      return {
        id: c.id,
        name: c.name,
        whatsappNumber: c.whatsappNumber,
        totalDebt: stats.totalDebt,
        totalPaid: stats.totalPaid,
        balance: stats.totalDebt - stats.totalPaid,
        lastTransactionDate: stats.lastDate,
      };
    })
    .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name, 'fr'));

  const totalOwed = customerSummaries.reduce(
    (sum, c) => (c.balance > 0 ? sum + c.balance : sum),
    0,
  );
  const debtorsCount = customerSummaries.filter((c) => c.balance > 0).length;
  const allDebts = customerSummaries.reduce((sum, c) => sum + c.totalDebt, 0);
  const allPaid = customerSummaries.reduce((sum, c) => sum + c.totalPaid, 0);

  const sortedBuckets = Array.from(buckets.entries()).sort(([a], [b]) => a.localeCompare(b));
  let runningDebt = openingDebt;
  let periodRevenue = 0;
  let periodDebts = 0;
  let periodPayments = 0;

  const series: ReportSeriesPoint[] = sortedBuckets.map(([key, val]) => {
    periodRevenue += val.revenue;
    periodDebts += val.debts;
    periodPayments += val.payments;
    runningDebt = Math.max(0, runningDebt + val.debts - val.payments);
    return {
      key,
      label: formatSeriesLabel(key, granularity),
      revenue: val.revenue,
      debts: val.debts,
      payments: val.payments,
      cumulativeDebt: runningDebt,
    };
  });

  const positiveDebtors = customerSummaries.filter((c) => c.balance > 0);
  const top5 = positiveDebtors.slice(0, 5);
  const restSum = positiveDebtors.slice(5).reduce((sum, c) => sum + c.balance, 0);
  const pieDebtors = top5.map((c) => ({ name: c.name, value: c.balance }));
  if (restSum > 0) {
    pieDebtors.push({ name: 'Autres clients', value: restSum });
  }

  const paymentMethodSplit = Array.from(pmTotals.entries())
    .map(([method, value]) => ({
      name:
        PAYMENT_METHOD_LABELS[method as keyof typeof PAYMENT_METHOD_LABELS] ?? method,
      value,
    }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value);

  const top10Customers = positiveDebtors.slice(0, 10).map((c) => ({
    name: c.name,
    balance: c.balance,
  }));

  const recoveryRate =
    periodDebts > 0
      ? Math.round((periodPayments / periodDebts) * 100)
      : allDebts > 0
        ? Math.round((allPaid / allDebts) * 100)
        : 0;

  return {
    granularity,
    kpis: {
      totalOwed,
      revenueThisMonth,
      paymentsThisMonth,
      debtorsCount,
      recoveryRate,
      periodRevenue,
      periodDebts,
      periodPayments,
    },
    series,
    paymentMethodSplit,
    pieDebtors,
    top10Customers,
    customerSummaries,
  };
}

export function useReportData(params: {
  enabled: boolean;
  isOnline: boolean;
  pendingCount: number;
  snapshot: LedgerSnapshot | null;
  startDate: string;
  endDate: string;
}) {
  const { enabled, isOnline, pendingCount, snapshot, startDate, endDate } = params;
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled) return;
    if (!startDate || !endDate || startDate > endDate) {
      setError('La date de début doit précéder la date de fin.');
      return;
    }

    if (!isOnline || pendingCount > 0) {
      if (snapshot) {
        setData(buildOfflineReport(snapshot, startDate, endDate));
        setError(null);
      }
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ startDate, endDate }).toString();
      const res = await authFetch(`/api/reports?${qs}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Impossible de charger les statistiques.');
      }
      const report = (await res.json()) as ReportData;
      setData(report);
    } catch (err) {
      if (snapshot) {
        setData(buildOfflineReport(snapshot, startDate, endDate));
        setError(null);
      } else {
        setError(
          err instanceof Error ? err.message : 'Erreur lors du chargement des statistiques.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [enabled, isOnline, pendingCount, snapshot, startDate, endDate]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, error, reload: load };
}

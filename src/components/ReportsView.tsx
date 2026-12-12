import React, { Suspense, useMemo, useState } from 'react';
import { Calendar, FileText, Search } from 'lucide-react';
import { useReportData, type ReportCustomerRow } from '../hooks/useReportData.ts';
import {
  exportCustomerStatementPdf,
  exportCustomersToXlsx,
  exportTransactionsToXlsx,
} from '../lib/exportUtils.ts';
import {
  formatDateDDMMYYYY,
  formatFCFA,
  formatFrenchDate,
  getTodayISO,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_LABELS,
} from '../lib/format.ts';
import type {
  LedgerSnapshot,
  PaymentMethod,
  TransactionType,
} from '../lib/offlineStore.ts';
import { DataTable, type DataColumn } from './ui/DataTable.tsx';
import { ExportButton } from './ui/ExportButton.tsx';
import { StatCard } from './ui/StatCard.tsx';

const ReportsCharts = React.lazy(() => import('./ReportsCharts.tsx'));

type PeriodPreset = 'today' | '7d' | '30d' | 'month' | 'custom';
type TxTypeFilter = 'all' | TransactionType;

interface TransactionTableRow {
  id: string;
  customerId: string | null;
  customerName: string;
  type: TransactionType;
  paymentMethod: PaymentMethod;
  amount: number;
  note: string | null;
  transactionDate: string;
}

interface ReportsViewProps {
  snapshot: LedgerSnapshot | null;
  currency?: string;
  isOnline: boolean;
  pendingCount: number;
  onSelectCustomer: (customerId: string) => void;
}

function shiftDateISO(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getMonthStartISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  snapshot,
  currency = 'FCFA',
  isOnline,
  pendingCount,
  onSelectCustomer,
}) => {
  const today = getTodayISO();

  const [preset, setPreset] = useState<PeriodPreset>('30d');
  const [customStart, setCustomStart] = useState(shiftDateISO(29));
  const [customEnd, setCustomEnd] = useState(today);

  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState<TxTypeFilter>('all');
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedPdfCustomerId, setSelectedPdfCustomerId] = useState('');

  const { startDate, endDate } = useMemo(() => {
    if (preset === 'today') return { startDate: today, endDate: today };
    if (preset === '7d') return { startDate: shiftDateISO(6), endDate: today };
    if (preset === '30d') return { startDate: shiftDateISO(29), endDate: today };
    if (preset === 'month') return { startDate: getMonthStartISO(), endDate: today };
    return {
      startDate: customStart || shiftDateISO(29),
      endDate: customEnd || today,
    };
  }, [preset, customStart, customEnd, today]);

  const { data: report, loading, error, reload } = useReportData({
    enabled: !!snapshot,
    isOnline,
    pendingCount,
    snapshot,
    startDate,
    endDate,
  });

  const customerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of snapshot?.customers ?? []) {
      map.set(c.id, c.name);
    }
    return map;
  }, [snapshot]);

  const pdfTargetCustomerId =
    selectedPdfCustomerId && customerNameById.has(selectedPdfCustomerId)
      ? selectedPdfCustomerId
      : snapshot?.customers[0]?.id ?? '';

  const handleExportCustomerPdf = async () => {
    if (!snapshot || !pdfTargetCustomerId) return;
    const customer = snapshot.customers.find((c) => c.id === pdfTargetCustomerId);
    if (!customer) return;
    const customerTxs = snapshot.transactions
      .filter((tx) => tx.customerId === customer.id)
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
    const balance = customerTxs.reduce((sum, tx) => {
      if (tx.type === 'sale_credit') return sum + tx.amount;
      if (tx.type === 'payment') return sum - tx.amount;
      return sum;
    }, 0);

    await exportCustomerStatementPdf({
      shopName: snapshot.shopName || 'Kayma',
      customerName: customer.name,
      whatsappNumber: customer.whatsappNumber,
      balance,
      transactions: customerTxs,
      currency,
    });
  };

  const filteredTransactions: TransactionTableRow[] = useMemo(() => {
    if (!snapshot) return [];
    const q = txSearch.trim().toLowerCase();
    return snapshot.transactions
      .filter((tx) => {
        if (tx.transactionDate < startDate || tx.transactionDate > endDate) return false;
        if (txTypeFilter !== 'all' && tx.type !== txTypeFilter) return false;
        const cName = tx.customerId
          ? customerNameById.get(tx.customerId) ?? 'Client'
          : 'Client de passage';
        if (!q) return true;
        return (
          cName.toLowerCase().includes(q) ||
          (tx.note ?? '').toLowerCase().includes(q)
        );
      })
      .map((tx) => ({
        id: tx.id,
        customerId: tx.customerId,
        customerName: tx.customerId
          ? customerNameById.get(tx.customerId) ?? 'Client'
          : 'Client de passage',
        type: tx.type,
        paymentMethod: tx.paymentMethod ?? 'especes',
        amount: tx.amount,
        note: tx.note,
        transactionDate: tx.transactionDate,
      }));
  }, [snapshot, startDate, endDate, txTypeFilter, txSearch, customerNameById]);

  const filteredCustomers: ReportCustomerRow[] = useMemo(() => {
    const rows = report?.customerSummaries ?? [];
    const q = customerSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.whatsappNumber.toLowerCase().includes(q),
    );
  }, [report, customerSearch]);

  const txColumns: DataColumn<TransactionTableRow>[] = useMemo(
    () => [
      {
        key: 'date',
        label: 'Date',
        sortValue: (r) => r.transactionDate,
        render: (r) => (
          <span className="text-xs font-medium text-slate-700 tabular-nums sm:text-sm">
            {formatDateDDMMYYYY(r.transactionDate)}
          </span>
        ),
      },
      {
        key: 'customer',
        label: 'Client',
        sortValue: (r) => r.customerName,
        render: (r) => <span className="font-semibold text-slate-900">{r.customerName}</span>,
      },
      {
        key: 'type',
        label: 'Type',
        sortValue: (r) => r.type,
        render: (r) => (
          <div>
            <span
              className={`text-xs font-semibold ${
                r.type === 'sale_credit'
                  ? 'text-amber-800'
                  : r.type === 'cash_sale'
                    ? 'text-slate-800'
                    : 'text-emerald-700'
              }`}
            >
              {TRANSACTION_TYPE_LABELS[r.type]}
            </span>
            {r.type !== 'sale_credit' && (
              <p className="text-[11px] text-slate-500">
                {PAYMENT_METHOD_LABELS[r.paymentMethod]}
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'amount',
        label: 'Montant',
        align: 'right',
        sortValue: (r) => r.amount,
        render: (r) => {
          const isDebt = r.type === 'sale_credit';
          const isCash = r.type === 'cash_sale';
          return (
            <span
              className={`font-bold tabular-nums ${
                isDebt ? 'text-amber-800' : isCash ? 'text-slate-900' : 'text-emerald-700'
              }`}
            >
              {isDebt ? '+' : isCash ? '' : '-'} {formatFCFA(r.amount, currency)}
            </span>
          );
        },
      },
      {
        key: 'note',
        label: 'Note',
        sortValue: (r) => r.note ?? '',
        render: (r) => (
          <span className="block max-w-[220px] truncate text-xs text-slate-600">
            {r.note || '—'}
          </span>
        ),
      },
    ],
    [currency],
  );

  const customerColumns: DataColumn<ReportCustomerRow>[] = useMemo(
    () => [
      {
        key: 'name',
        label: 'Client',
        sortValue: (r) => r.name,
        render: (r) => <span className="font-semibold text-slate-900">{r.name}</span>,
      },
      {
        key: 'whatsapp',
        label: 'WhatsApp',
        sortValue: (r) => r.whatsappNumber,
        render: (r) => (
          <span className="text-xs text-slate-600 tabular-nums">{r.whatsappNumber}</span>
        ),
      },
      {
        key: 'totalDebt',
        label: 'Total dettes',
        align: 'right',
        sortValue: (r) => r.totalDebt,
        render: (r) => <span className="tabular-nums">{formatFCFA(r.totalDebt, currency)}</span>,
      },
      {
        key: 'totalPaid',
        label: 'Total payé',
        align: 'right',
        sortValue: (r) => r.totalPaid,
        render: (r) => (
          <span className="text-emerald-700 tabular-nums">{formatFCFA(r.totalPaid, currency)}</span>
        ),
      },
      {
        key: 'balance',
        label: 'Solde',
        align: 'right',
        sortValue: (r) => r.balance,
        render: (r) => (
          <span
            className={`font-bold tabular-nums ${
              r.balance > 0
                ? 'text-amber-800'
                : r.balance < 0
                  ? 'text-emerald-700'
                  : 'text-slate-600'
            }`}
          >
            {formatFCFA(r.balance, currency)}
          </span>
        ),
      },
      {
        key: 'lastDate',
        label: 'Dernière op.',
        align: 'right',
        sortValue: (r) => r.lastTransactionDate ?? '',
        render: (r) => (
          <span className="text-xs text-slate-600 tabular-nums">
            {formatDateDDMMYYYY(r.lastTransactionDate)}
          </span>
        ),
      },
    ],
    [currency],
  );

  const kpis = report?.kpis;

  return (
    <div className="space-y-8">
      {/* Shared Period Selector */}
      <section aria-label="Période des statistiques" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Chiffre d’affaires et statistiques
            </h1>
            <p className="text-xs text-slate-500 sm:text-sm">
              Période affichée : {formatDateDDMMYYYY(startDate)} au {formatDateDDMMYYYY(endDate)}
            </p>
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: 'today', label: "Aujourd'hui" },
                { id: '7d', label: '7 jours' },
                { id: '30d', label: '30 jours' },
                { id: 'month', label: 'Ce mois' },
                { id: 'custom', label: 'Personnalisé' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  preset === opt.id
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {preset === 'custom' && (
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Calendar className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Plage personnalisée</span>
            </div>
            <div className="flex flex-wrap gap-3">
              <div>
                <label htmlFor="report-start" className="block text-xs font-medium text-slate-600">
                  Du
                </label>
                <input
                  id="report-start"
                  type="date"
                  value={customStart}
                  max={customEnd || today}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="mt-1 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="report-end" className="block text-xs font-medium text-slate-600">
                  Au
                </label>
                <input
                  id="report-end"
                  type="date"
                  value={customEnd}
                  min={customStart}
                  max={today}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="mt-1 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm font-medium text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void reload()}
            className="min-h-[40px] rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <section
        aria-label="Indicateurs clés"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        <StatCard
          label="Chiffre d’affaires"
          value={formatFCFA(kpis?.periodRevenue ?? 0, currency)}
          hint={`Ce mois : ${formatFCFA(kpis?.revenueThisMonth ?? 0, currency)}`}
          tone="emerald"
          loading={loading && !report}
        />
        <StatCard
          label="Total des dettes"
          value={formatFCFA(kpis?.totalOwed ?? 0, currency)}
          hint={`${kpis?.debtorsCount ?? 0} client${(kpis?.debtorsCount ?? 0) > 1 ? 's' : ''} avec dette`}
          tone="amber"
          loading={loading && !report}
        />
        <StatCard
          label="Paiements encaissés"
          value={formatFCFA(kpis?.periodPayments ?? 0, currency)}
          hint={`Ce mois : ${formatFCFA(kpis?.paymentsThisMonth ?? 0, currency)}`}
          tone="emerald"
          loading={loading && !report}
        />
        <StatCard
          label="Taux de recouvrement"
          value={`${kpis?.recoveryRate ?? 0} %`}
          hint="Paiements / Dettes"
          tone="emerald"
          loading={loading && !report}
        />
      </section>

      {/* Lazy-Loaded Recharts Visualizations */}
      <section aria-label="Graphiques analytiques">
        <Suspense
          fallback={
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="flex h-72 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50"
                >
                  <p className="text-xs font-medium text-slate-500">
                    Chargement des graphiques...
                  </p>
                </div>
              ))}
            </div>
          }
        >
          <ReportsCharts
            report={report}
            currency={currency}
            loading={loading && !report}
            error={error}
          />
        </Suspense>
      </section>

      {/* Quick PDF Customer Statement Export */}
      {(snapshot?.customers.length ?? 0) > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Relevé de compte client (PDF)</h2>
                <p className="text-xs text-slate-600">
                  Téléchargez l’historique complet et le solde d’un client au format PDF.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Choisir un client pour le relevé PDF"
                value={pdfTargetCustomerId}
                onChange={(e) => setSelectedPdfCustomerId(e.target.value)}
                className="min-h-[44px] min-w-[200px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                {(snapshot?.customers ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ExportButton
                label="Exporter PDF"
                icon="pdf"
                disabled={!pdfTargetCustomerId}
                onExport={handleExportCustomerPdf}
              />
            </div>
          </div>
        </section>
      )}

      {/* Transactions Table + Excel Export */}
      <section aria-labelledby="tx-table-heading" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="tx-table-heading" className="text-lg font-bold text-slate-900">
              Tableau des transactions
            </h2>
            <p className="text-xs text-slate-500">
              {filteredTransactions.length} opération
              {filteredTransactions.length > 1 ? 's' : ''} sur la période
            </p>
          </div>

          <ExportButton
            label="Exporter en Excel"
            disabled={filteredTransactions.length === 0}
            onExport={() =>
              exportTransactionsToXlsx(
                filteredTransactions.map((t) => ({
                  transactionDate: t.transactionDate,
                  customerName: t.customerName,
                  type: t.type,
                  paymentMethod: t.paymentMethod,
                  amount: t.amount,
                  note: t.note,
                })),
              )
            }
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              placeholder="Rechercher par client ou note..."
              aria-label="Rechercher dans les transactions"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: 'all', label: 'Tous' },
                { id: 'cash_sale', label: 'Comptant' },
                { id: 'sale_credit', label: 'Crédits' },
                { id: 'payment', label: 'Paiements' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTxTypeFilter(opt.id)}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  txTypeFilter === opt.id
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          rows={filteredTransactions}
          columns={txColumns}
          rowKey={(r) => r.id}
          defaultSortKey="date"
          defaultSortDir="desc"
          pageSize={20}
          loading={!snapshot}
          emptyTitle="Aucune transaction trouvée"
          emptyDescription="Modifiez la période ou les filtres pour afficher d'autres opérations."
          onRowClick={(r) => {
            if (r.customerId && customerNameById.has(r.customerId)) {
              onSelectCustomer(r.customerId);
            }
          }}
          renderMobileCard={(r) => {
            const isDebt = r.type === 'sale_credit';
            const isCash = r.type === 'cash_sale';
            return (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {r.customerName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatFrenchDate(r.transactionDate)} · {TRANSACTION_TYPE_LABELS[r.type]}
                    {!isDebt ? ` · ${PAYMENT_METHOD_LABELS[r.paymentMethod]}` : ''}
                    {r.note ? ` · ${r.note}` : ''}
                  </p>
                </div>
                <span
                  className={`text-sm font-bold tabular-nums shrink-0 ${
                    isDebt ? 'text-amber-800' : isCash ? 'text-slate-900' : 'text-emerald-700'
                  }`}
                >
                  {isDebt ? '+' : isCash ? '' : '-'} {formatFCFA(r.amount, currency)}
                </span>
              </div>
            );
          }}
        />
      </section>

      {/* Customers Summary Table + Excel Export */}
      <section aria-labelledby="customers-table-heading" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="customers-table-heading" className="text-lg font-bold text-slate-900">
              Tableau des clients
            </h2>
            <p className="text-xs text-slate-500">
              {filteredCustomers.length} client{filteredCustomers.length > 1 ? 's' : ''}
            </p>
          </div>

          <ExportButton
            label="Exporter en Excel"
            disabled={filteredCustomers.length === 0}
            onExport={() =>
              exportCustomersToXlsx(
                filteredCustomers.map((c) => ({
                  name: c.name,
                  whatsappNumber: c.whatsappNumber,
                  totalDebt: c.totalDebt,
                  totalPaid: c.totalPaid,
                  balance: c.balance,
                  lastTransactionDate: c.lastTransactionDate,
                })),
              )
            }
          />
        </div>

        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
            placeholder="Filtrer les clients par nom..."
            aria-label="Filtrer le tableau des clients"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <DataTable
          rows={filteredCustomers}
          columns={customerColumns}
          rowKey={(r) => r.id}
          defaultSortKey="balance"
          defaultSortDir="desc"
          pageSize={20}
          loading={loading && !report}
          emptyTitle="Aucun client trouvé"
          emptyDescription="Ajoutez des clients pour consulter leur récapitulatif."
          onRowClick={(r) => onSelectCustomer(r.id)}
          renderMobileCard={(r) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{r.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums">{r.whatsappNumber}</p>
                </div>
                <span
                  className={`text-sm font-bold tabular-nums shrink-0 ${
                    r.balance > 0
                      ? 'text-amber-800'
                      : r.balance < 0
                        ? 'text-emerald-700'
                        : 'text-slate-600'
                  }`}
                >
                  {formatFCFA(r.balance, currency)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500 tabular-nums">
                <span>Dettes : {formatFCFA(r.totalDebt, currency)}</span>
                <span>Payé : {formatFCFA(r.totalPaid, currency)}</span>
                <span>Dern. : {formatDateDDMMYYYY(r.lastTransactionDate)}</span>
              </div>
            </div>
          )}
        />
      </section>
    </div>
  );
};

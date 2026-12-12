import React, { useMemo, useState } from 'react';
import { Calendar, Clock, Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { exportTransactionsToXlsx } from '../lib/exportUtils.ts';
import {
  formatDateDDMMYYYY,
  formatFCFA,
  formatFrenchDate,
  getTodayISO,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_LABELS,
} from '../lib/format.ts';
import type {
  CustomerRecord,
  PaymentMethod,
  TransactionRecord,
  TransactionType,
} from '../lib/offlineStore.ts';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { DataTable, type DataColumn } from './ui/DataTable.tsx';
import { EmptyState } from './ui/EmptyState.tsx';
import { ExportButton } from './ui/ExportButton.tsx';

type PeriodPreset = 'today' | '7d' | '30d' | 'month' | 'all' | 'custom';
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
  createdAt: string;
  raw: TransactionRecord;
}

interface TransactionsViewProps {
  transactions: TransactionRecord[];
  customers: CustomerRecord[];
  pendingTransactionIds: Set<string>;
  currency?: string;
  loading: boolean;
  onNewTransaction: (type?: TransactionType) => void;
  onEditTransaction: (tx: TransactionRecord) => void;
  onDeleteTransaction: (txId: string) => Promise<void>;
  onSelectCustomer: (customerId: string) => void;
}

function shiftDateISO(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function getMonthStartISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  customers,
  pendingTransactionIds,
  currency = 'FCFA',
  loading,
  onNewTransaction,
  onEditTransaction,
  onDeleteTransaction,
  onSelectCustomer,
}) => {
  const today = getTodayISO();

  const [preset, setPreset] = useState<PeriodPreset>('30d');
  const [customStart, setCustomStart] = useState(shiftDateISO(29));
  const [customEnd, setCustomEnd] = useState(today);
  const [typeFilter, setTypeFilter] = useState<TxTypeFilter>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [deletingTx, setDeletingTx] = useState<TransactionRecord | null>(null);

  const { startDate, endDate } = useMemo(() => {
    if (preset === 'all') return { startDate: null, endDate: null };
    if (preset === 'today') return { startDate: today, endDate: today };
    if (preset === '7d') return { startDate: shiftDateISO(6), endDate: today };
    if (preset === '30d') return { startDate: shiftDateISO(29), endDate: today };
    if (preset === 'month') return { startDate: getMonthStartISO(), endDate: today };
    return {
      startDate: customStart || shiftDateISO(29),
      endDate: customEnd || today,
    };
  }, [preset, customStart, customEnd, today]);

  const customerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customers) {
      map.set(c.id, c.name);
    }
    return map;
  }, [customers]);

  const filteredRows: TransactionTableRow[] = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (startDate && tx.transactionDate < startDate) return false;
        if (endDate && tx.transactionDate > endDate) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (customerFilter === 'walk_in' && tx.customerId !== null) return false;
        if (
          customerFilter !== 'all' &&
          customerFilter !== 'walk_in' &&
          tx.customerId !== customerFilter
        ) {
          return false;
        }
        const cName = tx.customerId
          ? customerNameById.get(tx.customerId) ?? 'Client supprimé'
          : 'Client de passage';
        if (!q) return true;
        return (
          cName.toLowerCase().includes(q) ||
          (tx.note ?? '').toLowerCase().includes(q) ||
          TRANSACTION_TYPE_LABELS[tx.type].toLowerCase().includes(q)
        );
      })
      .map((tx) => ({
        id: tx.id,
        customerId: tx.customerId,
        customerName: tx.customerId
          ? customerNameById.get(tx.customerId) ?? 'Client supprimé'
          : 'Client de passage',
        type: tx.type,
        paymentMethod: tx.paymentMethod ?? 'especes',
        amount: tx.amount,
        note: tx.note,
        transactionDate: tx.transactionDate,
        createdAt: tx.createdAt,
        raw: tx,
      }));
  }, [transactions, startDate, endDate, typeFilter, customerFilter, search, customerNameById]);

  const columns: DataColumn<TransactionTableRow>[] = useMemo(
    () => [
      {
        key: 'date',
        label: 'Date',
        sortValue: (r) => `${r.transactionDate}_${r.createdAt}`,
        render: (r) => (
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 tabular-nums sm:text-sm">
            <span>{formatDateDDMMYYYY(r.transactionDate)}</span>
            {pendingTransactionIds.has(r.id) && (
              <Clock className="h-3.5 w-3.5 text-amber-700" aria-label="En attente de synchro" />
            )}
          </div>
        ),
      },
      {
        key: 'customer',
        label: 'Client',
        sortValue: (r) => r.customerName,
        render: (r) =>
          r.customerId && customerNameById.has(r.customerId) ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (r.customerId) onSelectCustomer(r.customerId);
              }}
              className="font-semibold text-slate-900 hover:text-emerald-700 hover:underline text-left"
            >
              {r.customerName}
            </button>
          ) : (
            <span className="font-medium text-slate-600">{r.customerName}</span>
          ),
      },
      {
        key: 'type',
        label: 'Type',
        sortValue: (r) => r.type,
        render: (r) => {
          const color =
            r.type === 'sale_credit'
              ? 'text-amber-800'
              : r.type === 'cash_sale'
                ? 'text-slate-800'
                : 'text-emerald-700';
          return (
            <div>
              <span className={`text-xs font-semibold ${color}`}>
                {TRANSACTION_TYPE_LABELS[r.type]}
              </span>
              {r.type !== 'sale_credit' && (
                <p className="text-[11px] text-slate-500">
                  {PAYMENT_METHOD_LABELS[r.paymentMethod]}
                </p>
              )}
            </div>
          );
        },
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
          <span className="block max-w-[180px] truncate text-xs text-slate-600">
            {r.note || '—'}
          </span>
        ),
      },
      {
        key: 'actions',
        label: 'Actions',
        align: 'right',
        render: (r) => (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEditTransaction(r.raw);
              }}
              aria-label="Modifier la transaction"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDeletingTx(r.raw);
              }}
              aria-label="Annuler la transaction"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ),
      },
    ],
    [currency, customerNameById, pendingTransactionIds, onEditTransaction, onSelectCustomer],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Transactions</h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            {filteredRows.length} opération{filteredRows.length > 1 ? 's' : ''} affichée
            {filteredRows.length > 1 ? 's' : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <ExportButton
            label="Exporter en Excel"
            disabled={filteredRows.length === 0}
            onExport={() =>
              exportTransactionsToXlsx(
                filteredRows.map((r) => ({
                  transactionDate: r.transactionDate,
                  customerName: r.customerName,
                  type: r.type,
                  paymentMethod: r.paymentMethod,
                  amount: r.amount,
                  note: r.note,
                })),
              )
            }
          />
          <button
            type="button"
            onClick={() => onNewTransaction('cash_sale')}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nouvelle opération
          </button>
        </div>
      </div>

      {/* Period Filter */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              { id: 'today', label: "Aujourd'hui" },
              { id: '7d', label: '7 jours' },
              { id: '30d', label: '30 jours' },
              { id: 'month', label: 'Ce mois' },
              { id: 'all', label: 'Tout' },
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

        {preset === 'custom' && (
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Calendar className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Plage personnalisée</span>
            </div>
            <div className="flex flex-wrap gap-3">
              <div>
                <label htmlFor="tx-start" className="block text-xs font-medium text-slate-600">
                  Du
                </label>
                <input
                  id="tx-start"
                  type="date"
                  value={customStart}
                  max={customEnd || today}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="mt-1 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="tx-end" className="block text-xs font-medium text-slate-600">
                  Au
                </label>
                <input
                  id="tx-end"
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

        {/* Search, Type, Customer Filters */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par client ou note..."
              aria-label="Rechercher dans les transactions"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="md:col-span-4">
            <select
              aria-label="Filtrer par type d’opération"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TxTypeFilter)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              <option value="all">Tous les types</option>
              <option value="cash_sale">Vente comptant</option>
              <option value="sale_credit">Vente à crédit (dette)</option>
              <option value="payment">Paiement</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filtrer par client"
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              <option value="all">Tous les clients</option>
              <option value="walk_in">Clients de passage</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {transactions.length === 0 && !loading ? (
        <EmptyState
          title="Aucune transaction enregistrée"
          description="Enregistrez une vente comptant, une vente à crédit ou un paiement client."
          icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
          actionLabel="Nouvelle vente"
          onAction={() => onNewTransaction('cash_sale')}
        />
      ) : (
        <DataTable
          rows={filteredRows}
          columns={columns}
          rowKey={(r) => r.id}
          defaultSortKey="date"
          defaultSortDir="desc"
          pageSize={20}
          loading={loading}
          emptyTitle="Aucune transaction sur cette sélection"
          emptyDescription="Modifiez la période, le type ou le client pour afficher d’autres opérations."
          renderMobileCard={(r) => {
            const isDebt = r.type === 'sale_credit';
            const isCash = r.type === 'cash_sale';
            return (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {r.customerName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatFrenchDate(r.transactionDate)} · {TRANSACTION_TYPE_LABELS[r.type]}
                      {!isDebt ? ` · ${PAYMENT_METHOD_LABELS[r.paymentMethod]}` : ''}
                    </p>
                    {r.note && <p className="mt-1 text-xs text-slate-600">{r.note}</p>}
                  </div>
                  <span
                    className={`text-sm font-bold tabular-nums shrink-0 ${
                      isDebt ? 'text-amber-800' : isCash ? 'text-slate-900' : 'text-emerald-700'
                    }`}
                  >
                    {isDebt ? '+' : isCash ? '' : '-'} {formatFCFA(r.amount, currency)}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2">
                  {r.customerId && customerNameById.has(r.customerId) && (
                    <button
                      type="button"
                      onClick={() => r.customerId && onSelectCustomer(r.customerId)}
                      className="mr-auto text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Voir fiche client
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEditTransaction(r.raw)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingTx(r.raw)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Annuler
                  </button>
                </div>
              </div>
            );
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingTx)}
        title="Annuler cette transaction ?"
        description={
          deletingTx
            ? `L’opération de ${formatFCFA(deletingTx.amount, currency)} (${TRANSACTION_TYPE_LABELS[deletingTx.type]}) sera supprimée et les soldes seront recalculés.`
            : ''
        }
        confirmLabel="Annuler l’opération"
        onCancel={() => setDeletingTx(null)}
        onConfirm={async () => {
          if (deletingTx) {
            await onDeleteTransaction(deletingTx.id);
          }
        }}
      />
    </div>
  );
};

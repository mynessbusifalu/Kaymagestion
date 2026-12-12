import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Clock,
  FileText,
  MapPin,
  MessageCircle,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  buildWhatsAppReminderUrl,
  formatFCFA,
  formatFrenchDate,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_LABELS,
} from '../lib/format.ts';
import { exportCustomerStatementPdf } from '../lib/exportUtils.ts';
import type { CustomerRecord, TransactionRecord } from '../lib/offlineStore.ts';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { ExportButton } from './ui/ExportButton.tsx';

interface CustomerDetailViewProps {
  customer: CustomerRecord;
  balance: number;
  transactions: TransactionRecord[];
  shopName: string;
  currency?: string;
  whatsappTemplate?: string;
  pendingTransactionIds: Set<string>;
  isCustomerPending?: boolean;
  onBack: () => void;
  onEditCustomer: () => void;
  onDeleteCustomer: () => Promise<void>;
  onAddDebt: () => void;
  onAddPayment: () => void;
  onEditTransaction: (tx: TransactionRecord) => void;
  onDeleteTransaction: (txId: string) => Promise<void>;
}

export const CustomerDetailView: React.FC<CustomerDetailViewProps> = ({
  customer,
  balance,
  transactions,
  shopName,
  currency = 'FCFA',
  whatsappTemplate,
  pendingTransactionIds,
  isCustomerPending = false,
  onBack,
  onEditCustomer,
  onDeleteCustomer,
  onAddDebt,
  onAddPayment,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const [confirmDeleteCustomer, setConfirmDeleteCustomer] = useState(false);
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);

  const statusText =
    balance > 0 ? 'Solde à recevoir' : balance < 0 ? 'Crédit d’avance' : 'Compte soldé';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Retour
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEditCustomer}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Modifier
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteCustomer(true)}
            aria-label="Supprimer le client"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 lg:col-span-5">
          <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
            <h1 className="text-xl font-bold text-slate-900">{customer.name}</h1>
            <p className="mt-0.5 text-sm text-slate-600 tabular-nums">
              {customer.whatsappNumber}
              {isCustomerPending ? ' · En attente de synchro' : ''}
            </p>

            {(customer.address || customer.note) && (
              <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                {customer.address && (
                  <p className="flex items-start gap-1.5">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{customer.address}</span>
                  </p>
                )}
                {customer.note && (
                  <p className="flex items-start gap-1.5">
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{customer.note}</span>
                  </p>
                )}
              </div>
            )}

            <div className="mt-5 border-t border-slate-200/80 pt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {statusText}
              </p>
              <p
                className={`mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${
                  balance > 0
                    ? 'text-amber-800'
                    : balance < 0
                      ? 'text-emerald-700'
                      : 'text-slate-900'
                }`}
              >
                {formatFCFA(balance, currency)}
              </p>
            </div>
          </section>

          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onAddDebt}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-amber-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-amber-800 active:scale-[0.98]"
              >
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Ajouter dette</span>
              </button>
              <button
                type="button"
                onClick={onAddPayment}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 active:scale-[0.98]"
              >
                <ArrowDownLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Encaisser</span>
              </button>
            </div>

            {balance > 0 && (
              <a
                href={buildWhatsAppReminderUrl(
                  customer.whatsappNumber,
                  customer.name,
                  balance,
                  shopName,
                  whatsappTemplate,
                  currency,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-emerald-600 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
              >
                <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Rappel WhatsApp</span>
              </a>
            )}

            <div className="pt-1">
              <ExportButton
                label="Exporter en PDF (relevé client)"
                icon="pdf"
                onExport={() =>
                  exportCustomerStatementPdf({
                    shopName,
                    customerName: customer.name,
                    whatsappNumber: customer.whatsappNumber,
                    balance,
                    transactions,
                    currency,
                  })
                }
              />
            </div>
          </div>
        </div>

        <section
          aria-labelledby="history-heading"
          className="rounded-2xl border border-slate-200 bg-white lg:col-span-7"
        >
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 id="history-heading" className="text-base font-bold text-slate-900">
              Historique des opérations
            </h2>
            <p className="text-xs text-slate-500">
              {transactions.length} opération{transactions.length > 1 ? 's' : ''}
            </p>
          </div>

          {transactions.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-semibold text-slate-900">Aucune opération enregistrée</p>
              <p className="mt-1 text-xs text-slate-500">
                Appuyez sur « Ajouter dette » ou « Encaisser » pour commencer.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {transactions.map((tx) => {
                const isDebt = tx.type === 'sale_credit';
                const isCash = tx.type === 'cash_sale';
                const isPending = pendingTransactionIds.has(tx.id);
                return (
                  <li key={tx.id} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {TRANSACTION_TYPE_LABELS[tx.type]}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                          <span>{formatFrenchDate(tx.transactionDate)}</span>
                          {!isDebt && (
                            <span>· {PAYMENT_METHOD_LABELS[tx.paymentMethod ?? 'especes']}</span>
                          )}
                          {tx.note && <span>· {tx.note}</span>}
                          {isPending && (
                            <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                              <span aria-hidden="true">·</span>
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              En attente de synchro
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`mr-1 text-sm font-bold tabular-nums sm:text-base ${
                            isDebt
                              ? 'text-amber-800'
                              : isCash
                                ? 'text-slate-900'
                                : 'text-emerald-700'
                          }`}
                        >
                          {isDebt ? '+' : isCash ? '' : '-'} {formatFCFA(tx.amount, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          aria-label="Modifier cette opération"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTxId(tx.id)}
                          aria-label="Annuler cette opération"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmDeleteCustomer}
        title={`Supprimer ${customer.name} ?`}
        description="Ce client sera retiré de votre liste. Ses ventes passées resteront enregistrées sans nom de client."
        confirmLabel="Supprimer le client"
        onCancel={() => setConfirmDeleteCustomer(false)}
        onConfirm={onDeleteCustomer}
      />

      <ConfirmDialog
        open={Boolean(deletingTxId)}
        title="Annuler cette transaction ?"
        description="Cette opération sera supprimée et le solde du client sera immédiatement recalculé."
        confirmLabel="Annuler l’opération"
        onCancel={() => setDeletingTxId(null)}
        onConfirm={async () => {
          if (deletingTxId) {
            await onDeleteTransaction(deletingTxId);
          }
        }}
      />
    </div>
  );
};

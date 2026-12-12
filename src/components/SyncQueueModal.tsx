import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Clock,
  Pencil,
  RefreshCw,
  Store,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  formatFCFA,
  formatFrenchDate,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_LABELS,
} from '../lib/format.ts';
import type { CustomerRecord, QueuedOperation } from '../lib/offlineStore.ts';

interface SyncQueueModalProps {
  open: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  queue: QueuedOperation[];
  customers: CustomerRecord[];
  currency?: string;
  lastSyncedAt?: string;
  syncFeedback: { type: 'success' | 'error'; message: string } | null;
  onClose: () => void;
  onForceSync: () => void;
  onRemoveQueueItem: (queueId: string) => void;
}

function formatTime(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export const SyncQueueModal: React.FC<SyncQueueModalProps> = ({
  open,
  isOnline,
  isSyncing,
  queue,
  customers,
  currency = 'FCFA',
  lastSyncedAt,
  syncFeedback,
  onClose,
  onForceSync,
  onRemoveQueueItem,
}) => {
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  if (!open) return null;

  const customerMap = new Map<string, CustomerRecord>();
  for (const c of customers) {
    customerMap.set(c.id, c);
  }
  for (const item of queue) {
    if (item.op === 'create_customer' || item.op === 'update_customer') {
      customerMap.set(item.payload.id, {
        id: item.payload.id,
        name: item.payload.name,
        whatsappNumber: item.payload.whatsappNumber,
        address: item.payload.address ?? null,
        note: item.payload.note ?? null,
        createdAt: item.op === 'create_customer' ? item.payload.createdAt : '',
      });
    }
  }

  const txCount = queue.filter(
    (q) =>
      q.op === 'create_transaction' ||
      q.op === 'update_transaction' ||
      q.op === 'delete_transaction',
  ).length;
  const customerCount = queue.filter(
    (q) =>
      q.op === 'create_customer' ||
      q.op === 'update_customer' ||
      q.op === 'delete_customer',
  ).length;
  const lastSyncFormatted = formatTime(lastSyncedAt);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-queue-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
        <div className="border-b border-slate-100 px-6 pt-4 pb-4">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="sync-queue-title" className="text-lg font-bold text-slate-900">
                File de synchronisation
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {lastSyncFormatted
                  ? `Dernière synchronisation à ${lastSyncFormatted}`
                  : 'Aucune synchronisation récente enregistrée'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              aria-label="Fermer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              {isOnline ? (
                <>
                  <Wifi className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span className="text-emerald-800">Connexion active</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-4 w-4 text-amber-700" aria-hidden="true" />
                  <span className="text-amber-900">Mode hors ligne</span>
                </>
              )}
            </div>

            <div className="text-xs font-medium text-slate-600 tabular-nums">
              {queue.length === 0
                ? '0 opération en attente'
                : `${queue.length} en attente · ${txCount} op. · ${customerCount} client(s)`}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {syncFeedback && (
            <div
              role="status"
              className={`mb-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${
                syncFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {syncFeedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              )}
              <span className="font-medium">{syncFeedback.message}</span>
            </div>
          )}

          {queue.length === 0 ? (
            <div className="py-10 text-center">
              <CheckCircle2
                className="mx-auto h-10 w-10 text-emerald-600"
                aria-hidden="true"
              />
              <p className="mt-3 text-base font-semibold text-slate-900">
                Tout est synchronisé
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Aucune transaction ou fiche client n’est en attente sur cet appareil.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {queue.map((item, idx) => {
                const queuedTime = formatTime(item.queuedAt);
                const confirming = confirmRemoveId === item.queueId;

                let title = 'Opération en attente';
                let subtitle = `Élément #${idx + 1}`;
                let amountText: string | null = null;
                let amountTone = 'text-slate-900';
                let icon = <Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />;

                if (item.op === 'create_transaction' || item.op === 'update_transaction') {
                  const isDebt = item.payload.type === 'sale_credit';
                  const isCash = item.payload.type === 'cash_sale';
                  const customerName = item.payload.customerId
                    ? customerMap.get(item.payload.customerId)?.name ?? 'Client'
                    : 'Client de passage';
                  const pmText = isDebt
                    ? ''
                    : ` · ${PAYMENT_METHOD_LABELS[item.payload.paymentMethod ?? 'especes']}`;
                  title =
                    item.op === 'update_transaction'
                      ? `Modification : ${TRANSACTION_TYPE_LABELS[item.payload.type]}`
                      : TRANSACTION_TYPE_LABELS[item.payload.type];
                  subtitle = `${customerName} · ${formatFrenchDate(item.payload.transactionDate)}${pmText}${
                    item.payload.note ? ` · ${item.payload.note}` : ''
                  }`;
                  amountText = `${isDebt ? '+' : isCash ? '' : '-'} ${formatFCFA(
                    item.payload.amount,
                    currency,
                  )}`;
                  amountTone = isDebt
                    ? 'text-amber-800'
                    : isCash
                      ? 'text-slate-900'
                      : 'text-emerald-700';
                  icon =
                    item.op === 'update_transaction' ? (
                      <Pencil className="h-4 w-4 text-slate-700" aria-hidden="true" />
                    ) : isDebt ? (
                      <ArrowUpRight className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    ) : isCash ? (
                      <Banknote className="h-4 w-4 text-slate-700" aria-hidden="true" />
                    ) : (
                      <ArrowDownLeft className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    );
                } else if (item.op === 'create_customer') {
                  title = `Nouveau client : ${item.payload.name}`;
                  subtitle = item.payload.whatsappNumber;
                  icon = <UserPlus className="h-4 w-4 text-emerald-700" aria-hidden="true" />;
                } else if (item.op === 'update_customer') {
                  title = `Client modifié : ${item.payload.name}`;
                  subtitle = item.payload.whatsappNumber;
                  icon = <UserCheck className="h-4 w-4 text-slate-700" aria-hidden="true" />;
                } else if (item.op === 'delete_customer') {
                  title = 'Suppression de client';
                  subtitle =
                    customerMap.get(item.payload.id)?.name ?? 'Client supprimé hors ligne';
                  icon = <UserMinus className="h-4 w-4 text-red-600" aria-hidden="true" />;
                } else if (item.op === 'delete_transaction') {
                  title = 'Suppression d’opération';
                  subtitle = 'En attente d’application sur le serveur';
                  icon = <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />;
                } else if (item.op === 'update_shop') {
                  title = 'Nom de boutique';
                  subtitle = item.payload.shopName;
                  icon = <Store className="h-4 w-4 text-emerald-700" aria-hidden="true" />;
                }

                return (
                  <li key={item.queueId} className="py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                          {icon}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">{subtitle}</p>
                          <p className="mt-1 text-xs font-medium text-amber-800">
                            En attente d’envoi{queuedTime ? ` · ${queuedTime}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {amountText && (
                          <span className={`text-sm font-bold tabular-nums ${amountTone}`}>
                            {amountText}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmRemoveId(confirming ? null : item.queueId)
                          }
                          className="min-h-[32px] rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-red-600"
                        >
                          {confirming ? 'Annuler' : 'Retirer'}
                        </button>
                      </div>
                    </div>

                    {confirming && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-900">
                        <span>Retirer cette opération de la file ?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveQueueItem(item.queueId);
                            setConfirmRemoveId(null);
                          }}
                          className="min-h-[32px] rounded-lg bg-red-600 px-3 py-1 font-semibold text-white hover:bg-red-700"
                        >
                          Confirmer
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onForceSync}
            disabled={isSyncing}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing
              ? 'Synchronisation en cours...'
              : 'Forcer la resynchronisation'}
          </button>
        </div>
      </div>
    </div>
  );
};

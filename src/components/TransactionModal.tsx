import React, { useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { formatFCFA, getTodayISO, PAYMENT_METHOD_LABELS } from '../lib/format.ts';
import type {
  CustomerRecord,
  PaymentMethod,
  TransactionRecord,
  TransactionType,
} from '../lib/offlineStore.ts';

interface TransactionModalProps {
  open: boolean;
  initialType: TransactionType;
  editingTransaction?: TransactionRecord | null;
  preselectedCustomerId?: string | null;
  customers: CustomerRecord[];
  balancesByCustomer: Record<string, number>;
  currency?: string;
  onClose: () => void;
  onSave: (input: {
    customerId: string | null;
    type: TransactionType;
    paymentMethod: PaymentMethod;
    amount: number;
    note: string | null;
    transactionDate: string;
  }) => Promise<void>;
  onRequestNewCustomer: () => void;
}

const PRESET_AMOUNTS = [1000, 2000, 5000, 10000];

export const TransactionModal: React.FC<TransactionModalProps> = ({
  open,
  initialType,
  editingTransaction,
  preselectedCustomerId,
  customers,
  balancesByCustomer,
  currency = 'FCFA',
  onClose,
  onSave,
  onRequestNewCustomer,
}) => {
  const [type, setType] = useState<TransactionType>(initialType);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('especes');
  const [customerId, setCustomerId] = useState<string>('');
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [transactionDate, setTransactionDate] = useState(getTodayISO());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTransaction) {
      setType(editingTransaction.type);
      setPaymentMethod(editingTransaction.paymentMethod ?? 'especes');
      setCustomerId(editingTransaction.customerId ?? '');
      setAmountInput(String(editingTransaction.amount));
      setNote(editingTransaction.note ?? '');
      setTransactionDate(editingTransaction.transactionDate);
    } else {
      setType(initialType);
      setPaymentMethod('especes');
      setCustomerId(
        preselectedCustomerId ?? (initialType === 'cash_sale' ? '' : customers[0]?.id ?? ''),
      );
      setAmountInput('');
      setNote('');
      setTransactionDate(getTodayISO());
    }
    setError(null);
    setSubmitting(false);
  }, [open, initialType, editingTransaction, preselectedCustomerId, customers]);

  if (!open) return null;

  const isDebt = type === 'sale_credit';
  const isCashSale = type === 'cash_sale';
  const parsedAmount = Number(amountInput.replace(/\s+/g, ''));

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType !== 'cash_sale' && !customerId && customers.length > 0) {
      setCustomerId(preselectedCustomerId || customers[0].id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCashSale && !customerId) {
      setError('Veuillez choisir un client.');
      return;
    }
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      setError(`Saisissez un montant valide en ${currency} (supérieur à 0).`);
      return;
    }
    if (!transactionDate) {
      setError('Veuillez choisir une date.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSave({
        customerId: customerId || null,
        type,
        paymentMethod: isDebt ? 'especes' : paymentMethod,
        amount: parsedAmount,
        note: note.trim() || null,
        transactionDate,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer l’opération.',
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <h2 id="tx-modal-title" className="text-lg font-bold text-slate-900">
            {editingTransaction
              ? 'Modifier la transaction'
              : isCashSale
                ? 'Nouvelle vente comptant'
                : isDebt
                  ? 'Vente à crédit (dette)'
                  : 'Encaisser un paiement'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3 Transaction Types */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => handleTypeChange('cash_sale')}
            className={`min-h-[42px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              isCashSale
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Comptant
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('sale_credit')}
            className={`min-h-[42px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              isDebt
                ? 'bg-white text-amber-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Crédit (dette)
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('payment')}
            className={`min-h-[42px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              type === 'payment'
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Paiement
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {!preselectedCustomerId && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="tx-customer" className="block text-sm font-semibold text-slate-800">
                  {isCashSale ? 'Client (optionnel)' : 'Client'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestNewCustomer();
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Nouveau client
                </button>
              </div>
              {customers.length === 0 && !isCashSale ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestNewCustomer();
                  }}
                  className="mt-1.5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-400 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Créer votre premier client
                </button>
              ) : (
                <select
                  id="tx-customer"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                >
                  {isCashSale && <option value="">Client de passage</option>}
                  {customers.map((c) => {
                    const bal = balancesByCustomer[c.id] ?? 0;
                    return (
                      <option key={c.id} value={c.id}>
                        {c.name} ({formatFCFA(bal, currency)})
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
          )}

          <div>
            <label htmlFor="tx-amount" className="block text-sm font-semibold text-slate-800">
              Montant ({currency})
            </label>
            <input
              id="tx-amount"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              autoFocus
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="Ex : 5000"
              className="mt-1.5 min-h-[56px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-2xl font-bold text-slate-900 tabular-nums placeholder:text-slate-300 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            <div className="mt-2 grid grid-cols-4 gap-2">
              {PRESET_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmountInput(String(preset))}
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-700 tabular-nums hover:bg-slate-100"
                >
                  {preset.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}
                </button>
              ))}
            </div>
          </div>

          {!isDebt && (
            <div>
              <span className="block text-sm font-semibold text-slate-800">Mode de paiement</span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(['especes', 'wave', 'orange_money'] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      paymentMethod === method
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {PAYMENT_METHOD_LABELS[method]}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-note" className="block text-sm font-semibold text-slate-800">
                Note (optionnel)
              </label>
              <input
                id="tx-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex : Riz 25 kg"
                maxLength={200}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-sm font-semibold text-slate-800">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || (!isCashSale && customers.length === 0)}
            className={`min-h-[52px] w-full rounded-xl px-4 py-3 text-base font-semibold text-white transition-colors disabled:opacity-50 ${
              isDebt
                ? 'bg-amber-700 hover:bg-amber-800'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {submitting
              ? 'Enregistrement...'
              : editingTransaction
                ? 'Mettre à jour'
                : isCashSale
                  ? 'Enregistrer la vente'
                  : isDebt
                    ? 'Enregistrer la dette'
                    : 'Enregistrer le paiement'}
          </button>
        </form>
      </div>
    </div>
  );
};

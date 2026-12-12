import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { validatePhoneClient } from '../lib/format.ts';
import type { CustomerRecord } from '../lib/offlineStore.ts';

interface CustomerModalProps {
  open: boolean;
  editingCustomer?: CustomerRecord | null;
  onClose: () => void;
  onSave: (input: {
    name: string;
    whatsappNumber: string;
    address: string | null;
    note: string | null;
  }) => Promise<void>;
}

export const CustomerModal: React.FC<CustomerModalProps> = ({
  open,
  editingCustomer,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('+221');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(editingCustomer?.name ?? '');
      setWhatsappNumber(editingCustomer?.whatsappNumber ?? '+221');
      setAddress(editingCustomer?.address ?? '');
      setNote(editingCustomer?.note ?? '');
      setError(null);
      setSubmitting(false);
    }
  }, [open, editingCustomer]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Veuillez saisir le nom du client.');
      return;
    }

    const phoneResult = validatePhoneClient(whatsappNumber);
    if (phoneResult.valid === false) {
      setError(phoneResult.error);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSave({
        name: trimmedName,
        whatsappNumber: phoneResult.normalized,
        address: address.trim() || null,
        note: note.trim() || null,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer le client.',
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-center justify-between gap-3">
          <h2 id="customer-modal-title" className="text-lg font-bold text-slate-900">
            {editingCustomer ? 'Modifier le client' : 'Nouveau client'}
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="customer-name" className="block text-sm font-semibold text-slate-800">
              Nom du client
            </label>
            <input
              id="customer-name"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex : Moussa Diop"
              maxLength={80}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <label
              htmlFor="customer-whatsapp"
              className="block text-sm font-semibold text-slate-800"
            >
              Numéro WhatsApp (avec indicatif)
            </label>
            <input
              id="customer-whatsapp"
              type="tel"
              inputMode="tel"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="+221771234567"
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Sénégal : +221 · Côte d’Ivoire : +225 · Mali : +223
            </p>
          </div>

          <div>
            <label htmlFor="customer-address" className="block text-sm font-semibold text-slate-800">
              Adresse / Quartier (optionnel)
            </label>
            <input
              id="customer-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Ex : Médina, Rue 12"
              maxLength={160}
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <label htmlFor="customer-note" className="block text-sm font-semibold text-slate-800">
              Note sur le client (optionnel)
            </label>
            <textarea
              id="customer-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex : Paye chaque fin de semaine..."
              maxLength={300}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

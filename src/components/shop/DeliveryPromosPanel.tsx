import React, { useState } from 'react';
import { Plus, Tag, Trash2, Truck } from 'lucide-react';
import { formatDateDDMMYYYY, formatFCFA } from '../../lib/format.ts';
import type { DeliveryZoneRecord, DiscountCodeRecord } from '../../lib/offlineStore.ts';

interface DeliveryPromosPanelProps {
  zones: DeliveryZoneRecord[];
  codes: DiscountCodeRecord[];
  freeDeliveryThreshold: number | null;
  expressEnabled: boolean;
  expressFee: number;
  expressLabel: string;
  returnDays: number;
  onSaveDeliverySettings: (input: {
    freeDeliveryThreshold: number | null;
    expressEnabled: boolean;
    expressFee: number;
    expressLabel: string;
    returnDays: number;
  }) => Promise<void>;
  onCreateZone: (input: {
    name: string;
    fee: number;
    minDays: number;
    maxDays: number;
  }) => Promise<void>;
  onDeleteZone: (id: string) => Promise<void>;
  onCreateCode: (input: {
    code: string;
    discountType: 'percentage' | 'fixed';
    value: number;
    expiresAt: string | null;
    maxUses: number | null;
  }) => Promise<void>;
  onToggleCode: (id: string, isActive: boolean) => Promise<void>;
  onDeleteCode: (id: string) => Promise<void>;
}

export const DeliveryPromosPanel: React.FC<DeliveryPromosPanelProps> = ({
  zones,
  codes,
  freeDeliveryThreshold,
  expressEnabled,
  expressFee,
  expressLabel,
  returnDays,
  onSaveDeliverySettings,
  onCreateZone,
  onDeleteZone,
  onCreateCode,
  onToggleCode,
  onDeleteCode,
}) => {
  const [thresholdInput, setThresholdInput] = useState(
    freeDeliveryThreshold ? String(freeDeliveryThreshold) : '',
  );
  const [expEnabled, setExpEnabled] = useState(expressEnabled);
  const [expFee, setExpFee] = useState(String(expressFee || 3500));
  const [expLabel, setExpLabel] = useState(expressLabel || 'Livraison express (24h Dakar)');
  const [retDays, setRetDays] = useState(String(returnDays || 7));
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // New zone
  const [zoneName, setZoneName] = useState('');
  const [zoneFee, setZoneFee] = useState('1500');
  const [zoneMinDays, setZoneMinDays] = useState('1');
  const [zoneMaxDays, setZoneMaxDays] = useState('2');
  const [addingZone, setAddingZone] = useState(false);

  // New promo code
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'percentage' | 'fixed'>('percentage');
  const [promoValue, setPromoValue] = useState('10');
  const [promoExpires, setPromoExpires] = useState('');
  const [promoMaxUses, setPromoMaxUses] = useState('');
  const [addingPromo, setAddingPromo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      await onSaveDeliverySettings({
        freeDeliveryThreshold: thresholdInput.trim()
          ? Math.max(0, Number.parseInt(thresholdInput, 10) || 0)
          : null,
        expressEnabled: expEnabled,
        expressFee: Math.max(0, Number.parseInt(expFee, 10) || 0),
        expressLabel: expLabel.trim() || 'Livraison express (24h Dakar)',
        returnDays: Math.max(1, Number.parseInt(retDays, 10) || 7),
      });
      setSettingsSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim()) {
      setError('Indiquez le nom de la zone.');
      return;
    }
    setError(null);
    setAddingZone(true);
    try {
      await onCreateZone({
        name: zoneName.trim(),
        fee: Math.max(0, Number.parseInt(zoneFee, 10) || 0),
        minDays: Math.max(0, Number.parseInt(zoneMinDays, 10) || 1),
        maxDays: Math.max(1, Number.parseInt(zoneMaxDays, 10) || 2),
      });
      setZoneName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’ajouter cette zone.');
    } finally {
      setAddingZone(false);
    }
  };

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) {
      setError('Indiquez un code promo (ex : TABASKI15).');
      return;
    }
    setError(null);
    setAddingPromo(true);
    try {
      await onCreateCode({
        code: promoCode.trim().toUpperCase(),
        discountType: promoType,
        value: Math.max(1, Number.parseInt(promoValue, 10) || 10),
        expiresAt: promoExpires || null,
        maxUses: promoMaxUses ? Math.max(1, Number.parseInt(promoMaxUses, 10) || 1) : null,
      });
      setPromoCode('');
      setPromoExpires('');
      setPromoMaxUses('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de créer le code promo.');
    } finally {
      setAddingPromo(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Delivery Zones */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">Zones et tarifs de livraison</h2>
          </div>

          <div className="mt-4 space-y-2.5">
            {zones.length === 0 ? (
              <p className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-600">
                Aucune zone configurée. Ajoutez Dakar, Ziguinchor ou vos régions ci-dessous.
              </p>
            ) : (
              zones.map((z) => (
                <div
                  key={z.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">{z.name}</p>
                    <p className="text-xs text-slate-500">
                      <span className="font-semibold tabular-nums text-emerald-700">
                        {formatFCFA(z.fee)}
                      </span>{' '}
                      · {z.minDays} à {z.maxDays} jours
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteZone(z.id)}
                    aria-label={`Supprimer ${z.name}`}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddZone} className="mt-4 grid gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <input
              type="text"
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              placeholder="Zone (ex : Thiès / Mbour)"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900 sm:col-span-2"
            />
            <input
              type="number"
              min={0}
              value={zoneFee}
              onChange={(e) => setZoneFee(e.target.value)}
              placeholder="Tarif FCFA"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs tabular-nums text-slate-900"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                value={zoneMinDays}
                onChange={(e) => setZoneMinDays(e.target.value)}
                placeholder="Min j."
                className="min-h-[42px] w-1/2 rounded-xl border border-slate-300 px-2.5 text-xs tabular-nums text-slate-900"
              />
              <input
                type="number"
                min={1}
                value={zoneMaxDays}
                onChange={(e) => setZoneMaxDays(e.target.value)}
                placeholder="Max j."
                className="min-h-[42px] w-1/2 rounded-xl border border-slate-300 px-2.5 text-xs tabular-nums text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={addingZone}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 sm:col-span-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {addingZone ? 'Ajout...' : 'Ajouter cette zone'}
            </button>
          </form>

          {/* Threshold & Express */}
          <form onSubmit={handleSaveRules} className="mt-5 space-y-3 border-t border-slate-100 pt-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Seuil de livraison offerte (FCFA, laisser vide pour désactiver)
              </label>
              <input
                type="number"
                min={0}
                value={thresholdInput}
                onChange={(e) => setThresholdInput(e.target.value)}
                placeholder="Ex : 50000"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Délai de retour client (jours)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={retDays}
                onChange={(e) => setRetDays(e.target.value)}
                className="mt-1 min-h-[42px] w-32 rounded-xl border border-slate-300 px-3 text-sm tabular-nums text-slate-900"
              />
            </div>

            <label className="flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2">
              <input
                type="checkbox"
                checked={expEnabled}
                onChange={(e) => setExpEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span className="text-xs font-semibold text-slate-800">
                Proposer une option livraison express payante
              </span>
            </label>

            {expEnabled && (
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={expLabel}
                  onChange={(e) => setExpLabel(e.target.value)}
                  placeholder="Libellé express"
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
                />
                <input
                  type="number"
                  min={0}
                  value={expFee}
                  onChange={(e) => setExpFee(e.target.value)}
                  placeholder="Tarif express FCFA"
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs tabular-nums text-slate-900"
                />
              </div>
            )}

            {settingsSaved && (
              <p className="text-xs font-semibold text-emerald-700">
                Règles de livraison enregistrées.
              </p>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              {savingSettings ? 'Enregistrement...' : 'Enregistrer les règles'}
            </button>
          </form>
        </section>

        {/* Discount Codes */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-amber-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">Codes promo</h2>
          </div>

          <div className="mt-4 space-y-2.5">
            {codes.length === 0 ? (
              <p className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-600">
                Aucun code promo actif. Créez-en un ci-dessous (ex : WELCOME10).
              </p>
            ) : (
              codes.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {c.code}{' '}
                      <span className="font-semibold text-emerald-700">
                        ({c.discountType === 'percentage' ? `-${c.value} %` : `-${formatFCFA(c.value)}`})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Utilisé {c.usedCount} fois
                      {c.maxUses ? ` / ${c.maxUses}` : ''}
                      {c.expiresAt ? ` · Fin ${formatDateDDMMYYYY(c.expiresAt)}` : ' · Sans date de fin'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onToggleCode(c.id, !c.isActive)}
                      className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold ${
                        c.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {c.isActive ? 'Actif' : 'Désactivé'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteCode(c.id)}
                      aria-label={`Supprimer ${c.code}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddPromo} className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="Code (ex : TABASKI15)"
                className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-bold uppercase text-slate-900"
              />
              <select
                value={promoType}
                onChange={(e) => setPromoType(e.target.value as 'percentage' | 'fixed')}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
              >
                <option value="percentage">Pourcentage (%)</option>
                <option value="fixed">Montant fixe (FCFA)</option>
              </select>
              <input
                type="number"
                min={1}
                value={promoValue}
                onChange={(e) => setPromoValue(e.target.value)}
                placeholder="Valeur"
                className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs tabular-nums text-slate-900"
              />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-500">
                  Date de fin (optionnel)
                </label>
                <input
                  type="date"
                  value={promoExpires}
                  onChange={(e) => setPromoExpires(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500">
                  Limite d’utilisations (optionnel)
                </label>
                <input
                  type="number"
                  min={1}
                  value={promoMaxUses}
                  onChange={(e) => setPromoMaxUses(e.target.value)}
                  placeholder="Illimité"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs tabular-nums text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={addingPromo}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {addingPromo ? 'Création...' : 'Créer le code promo'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageCircle,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import {
  buildMultiItemWhatsAppOrderUrl,
  formatFCFA,
  validatePhoneClient,
} from '../../lib/format.ts';
import type { CartItem, CreatedOrderSummary, PublicShop } from './types.ts';

interface CheckoutModalProps {
  open: boolean;
  shop: PublicShop;
  items: CartItem[];
  onClose: () => void;
  onOrderConfirmed: () => void;
  onOpenPrivacyPolicy: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  open,
  shop,
  items,
  onClose,
  onOrderConfirmed,
  onOpenPrivacyPolicy,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('+221 ');
  const [customerCity, setCustomerCity] = useState(shop.city || 'Dakar');
  const [customerQuartier, setCustomerQuartier] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    shop.deliveryZones[0]?.id ?? '',
  );
  const [isExpress, setIsExpress] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'wave' | 'orange_money' | 'paiement_livraison'>(
    'paiement_livraison',
  );
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountAmount: number;
    label: string;
  } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  const [notes, setNotes] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<CreatedOrderSummary | null>(null);

  useEffect(() => {
    if (open && !selectedZoneId && shop.deliveryZones.length > 0) {
      setSelectedZoneId(shop.deliveryZones[0].id);
    }
  }, [open, selectedZoneId, shop.deliveryZones]);

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [items],
  );

  const selectedZone = useMemo(
    () => shop.deliveryZones.find((z) => z.id === selectedZoneId) ?? null,
    [shop.deliveryZones, selectedZoneId],
  );

  const deliveryFee = useMemo(() => {
    if (isExpress && shop.expressEnabled) {
      return shop.expressFee;
    }
    if (
      shop.freeDeliveryThreshold &&
      shop.freeDeliveryThreshold > 0 &&
      subtotal >= shop.freeDeliveryThreshold
    ) {
      return 0;
    }
    return selectedZone?.fee ?? 0;
  }, [isExpress, shop.expressEnabled, shop.expressFee, shop.freeDeliveryThreshold, subtotal, selectedZone]);

  const discountAmount = appliedPromo?.discountAmount ?? 0;
  const finalTotal = Math.max(0, subtotal - discountAmount + deliveryFee);

  if (!open) return null;

  const handleApplyPromo = async () => {
    const clean = promoInput.trim().toUpperCase();
    if (!clean) {
      setPromoError('Saisissez un code promo.');
      return;
    }
    setPromoError(null);
    setCheckingPromo(true);
    try {
      const res = await fetch(
        `/api/public/shops/${encodeURIComponent(shop.slug)}/validate-promo`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: clean, subtotal }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAppliedPromo(null);
        throw new Error(data.error || 'Code promo invalide.');
      }
      setAppliedPromo(data);
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : 'Code promo invalide.');
    } finally {
      setCheckingPromo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError('Votre panier est vide.');
      return;
    }
    if (!customerName.trim()) {
      setError('Veuillez saisir votre nom complet.');
      return;
    }
    const phoneCheck = validatePhoneClient(customerWhatsapp);
    if (phoneCheck.valid === false) {
      setError(phoneCheck.error);
      return;
    }
    if (!customerCity.trim() || !customerQuartier.trim() || !customerAddress.trim()) {
      setError('Veuillez compléter votre ville, votre quartier et votre adresse.');
      return;
    }
    if (!privacyAccepted) {
      setError('Veuillez accepter la politique de confidentialité pour commander.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/public/shops/${encodeURIComponent(shop.slug)}/orders`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: items.map((i) => ({
              productId: i.productId,
              variantId: i.variantId,
              quantity: i.quantity,
            })),
            customerName: customerName.trim(),
            customerWhatsapp: phoneCheck.normalized,
            customerCity: customerCity.trim(),
            customerQuartier: customerQuartier.trim(),
            customerAddress: customerAddress.trim(),
            deliveryZoneId: selectedZone?.id ?? null,
            isExpress,
            paymentMethod,
            discountCode: appliedPromo?.code ?? null,
            privacyAccepted: true,
            notes: notes.trim() || null,
            website: honeypot,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Impossible d’enregistrer la commande.');
      }
      setConfirmedOrder(data.order as CreatedOrderSummary);
      onOrderConfirmed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseAll = () => {
    setConfirmedOrder(null);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="max-h-[94vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 sm:max-w-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <h2
            id="checkout-modal-title"
            className="text-lg font-bold text-slate-900"
            style={{ fontFamily: `"${shop.headingFont}", Georgia, serif` }}
          >
            {confirmedOrder ? 'Commande confirmée' : 'Finaliser votre commande'}
          </h2>
          <button
            type="button"
            onClick={handleCloseAll}
            aria-label="Fermer"
            className="flex h-10 w-10 items-center justify-center rounded-[10px] text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {confirmedOrder ? (
          <div className="mt-5 space-y-5">
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <CheckCircle2
                className="mt-0.5 h-6 w-6 shrink-0"
                style={{ color: shop.primaryColor }}
                aria-hidden="true"
              />
              <div>
                <p className="text-base font-bold text-slate-900">
                  Merci {confirmedOrder.customerName} ! Commande #
                  {confirmedOrder.id.slice(0, 8).toUpperCase()} enregistrée.
                </p>
                <p className="mt-1 text-sm text-slate-700">
                  L’équipe de {shop.shopName} a bien reçu votre commande. Vous pouvez aussi envoyer
                  le récapitulatif directement sur WhatsApp pour un traitement prioritaire.
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 p-4 text-sm">
              <p className="font-bold text-slate-900">Récapitulatif</p>
              <ul className="space-y-2 border-b border-slate-100 pb-3">
                {confirmedOrder.items.map((item, idx) => (
                  <li key={idx} className="flex justify-between gap-2 text-slate-700">
                    <span>
                      {item.productName}
                      {item.variantLabel ? ` (${item.variantLabel})` : ''} × {item.quantity}
                    </span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {formatFCFA(item.lineTotal, shop.currency)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between text-slate-600">
                <span>Sous-total</span>
                <span className="tabular-nums">
                  {formatFCFA(confirmedOrder.subtotalAmount, shop.currency)}
                </span>
              </div>
              {confirmedOrder.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Code promo ({confirmedOrder.discountCode})</span>
                  <span className="tabular-nums">
                    -{formatFCFA(confirmedOrder.discountAmount, shop.currency)}
                  </span>
                </div>
              )}
              {confirmedOrder.deliveryZoneName && (
                <div className="flex justify-between text-slate-600">
                  <span>Livraison ({confirmedOrder.deliveryZoneName})</span>
                  <span className="tabular-nums">
                    {confirmedOrder.deliveryFee === 0
                      ? 'Gratuite'
                      : formatFCFA(confirmedOrder.deliveryFee, shop.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
                <span>Total à payer</span>
                <span className="tabular-nums">
                  {formatFCFA(confirmedOrder.totalAmount, shop.currency)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              {shop.whatsappNumber && (
                <a
                  href={buildMultiItemWhatsAppOrderUrl({
                    whatsappNumber: shop.whatsappNumber,
                    shopName: shop.shopName,
                    orderId: confirmedOrder.id,
                    items: confirmedOrder.items,
                    subtotalAmount: confirmedOrder.subtotalAmount,
                    discountCode: confirmedOrder.discountCode,
                    discountAmount: confirmedOrder.discountAmount,
                    deliveryZoneName: confirmedOrder.deliveryZoneName,
                    deliveryFee: confirmedOrder.deliveryFee,
                    totalAmount: confirmedOrder.totalAmount,
                    paymentMethod: confirmedOrder.paymentMethod,
                    customerName: confirmedOrder.customerName,
                    customerWhatsapp: confirmedOrder.customerWhatsapp,
                    customerCity: confirmedOrder.customerCity,
                    customerQuartier: confirmedOrder.customerQuartier,
                    customerAddress: confirmedOrder.customerAddress,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ backgroundColor: shop.primaryColor }}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[10px] px-5 py-3 text-sm font-bold text-white hover:opacity-95"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Confirmer sur WhatsApp
                </a>
              )}
              <button
                type="button"
                onClick={handleCloseAll}
                className="min-h-[48px] rounded-[10px] border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Continuer mes achats
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            {/* Anti-spam honeypot */}
            <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
              <label htmlFor="checkout-website">Site web</label>
              <input
                id="checkout-website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="co-name" className="block text-xs font-semibold text-slate-700">
                  Nom complet *
                </label>
                <input
                  id="co-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ex : Awa Ndiaye"
                  className="mt-1 min-h-[44px] w-full rounded-[10px] border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="co-phone" className="block text-xs font-semibold text-slate-700">
                  WhatsApp / Téléphone *
                </label>
                <input
                  id="co-phone"
                  type="tel"
                  required
                  value={customerWhatsapp}
                  onChange={(e) => setCustomerWhatsapp(e.target.value)}
                  placeholder="+221 77 123 45 67"
                  className="mt-1 min-h-[44px] w-full rounded-[10px] border border-slate-300 px-3.5 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="co-city" className="block text-xs font-semibold text-slate-700">
                  Ville *
                </label>
                <input
                  id="co-city"
                  type="text"
                  required
                  value={customerCity}
                  onChange={(e) => setCustomerCity(e.target.value)}
                  placeholder="Dakar"
                  className="mt-1 min-h-[44px] w-full rounded-[10px] border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="co-quartier" className="block text-xs font-semibold text-slate-700">
                  Quartier / Commune *
                </label>
                <input
                  id="co-quartier"
                  type="text"
                  required
                  value={customerQuartier}
                  onChange={(e) => setCustomerQuartier(e.target.value)}
                  placeholder="Ex : Mermoz, Sacré-Cœur, Almadies..."
                  className="mt-1 min-h-[44px] w-full rounded-[10px] border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="co-address" className="block text-xs font-semibold text-slate-700">
                  Adresse précise / Point de repère *
                </label>
                <input
                  id="co-address"
                  type="text"
                  required
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Rue, immeuble, villa ou point de repère pour le livreur"
                  className="mt-1 min-h-[44px] w-full rounded-[10px] border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {/* Delivery zones */}
            {shop.deliveryZones.length > 0 && (
              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Truck className="h-4 w-4" style={{ color: shop.primaryColor }} aria-hidden="true" />
                  Zone de livraison
                </span>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {shop.deliveryZones.map((zone) => {
                    const selected = selectedZoneId === zone.id && !isExpress;
                    const isFree =
                      shop.freeDeliveryThreshold &&
                      shop.freeDeliveryThreshold > 0 &&
                      subtotal >= shop.freeDeliveryThreshold;
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => {
                          setSelectedZoneId(zone.id);
                          setIsExpress(false);
                        }}
                        className={`rounded-[10px] border p-3 text-left transition-colors ${
                          selected
                            ? 'border-slate-900 bg-slate-50'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900">{zone.name}</p>
                        <p className="mt-0.5 text-xs font-semibold tabular-nums text-slate-700">
                          {isFree ? 'Gratuit' : formatFCFA(zone.fee, shop.currency)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {zone.minDays} à {zone.maxDays} jours
                        </p>
                      </button>
                    );
                  })}
                </div>

                {shop.expressEnabled && (
                  <label className="mt-2.5 flex min-h-[42px] cursor-pointer items-center justify-between rounded-[10px] border border-slate-200 px-3.5 py-2">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={isExpress}
                        onChange={(e) => setIsExpress(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      <span className="text-xs font-semibold text-slate-800">
                        {shop.expressLabel}
                      </span>
                    </div>
                    <span className="text-xs font-bold tabular-nums text-slate-900">
                      {formatFCFA(shop.expressFee, shop.currency)}
                    </span>
                  </label>
                )}
              </div>
            )}

            {/* Payment Preference */}
            <div>
              <span className="block text-xs font-semibold text-slate-700">
                Moyen de paiement souhaité *
              </span>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {[
                  { id: 'paiement_livraison' as const, label: 'Paiement à la livraison' },
                  { id: 'wave' as const, label: 'Wave' },
                  { id: 'orange_money' as const, label: 'Orange Money' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaymentMethod(opt.id)}
                    className={`min-h-[44px] rounded-[10px] border px-3 py-2 text-xs font-bold transition-colors ${
                      paymentMethod === opt.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Promo code */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <label htmlFor="co-promo" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                Code promo (optionnel)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="co-promo"
                  type="text"
                  value={promoInput}
                  onChange={(e) => {
                    setPromoInput(e.target.value.toUpperCase());
                    setPromoError(null);
                  }}
                  placeholder="Ex : WELCOME10"
                  className="min-h-[42px] flex-1 rounded-[10px] border border-slate-300 bg-white px-3 text-sm font-semibold uppercase text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleApplyPromo()}
                  disabled={checkingPromo}
                  className="min-h-[42px] rounded-[10px] border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
                >
                  {checkingPromo ? '...' : 'Appliquer'}
                </button>
              </div>
              {promoError && <p className="mt-1.5 text-xs font-medium text-red-600">{promoError}</p>}
              {appliedPromo && (
                <p className="mt-1.5 text-xs font-semibold text-emerald-700">
                  Code {appliedPromo.code} appliqué ({appliedPromo.label}) : -
                  {formatFCFA(appliedPromo.discountAmount, shop.currency)}
                </p>
              )}
            </div>

            {/* Optional delivery note */}
            <div>
              <label htmlFor="co-notes" className="block text-xs font-semibold text-slate-700">
                Précision livraison / taille (optionnel)
              </label>
              <input
                id="co-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex : Appeler 15 min avant arrivée"
                maxLength={250}
                className="mt-1 min-h-[42px] w-full rounded-[10px] border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Order Totals */}
            <div className="space-y-1.5 rounded-xl border border-slate-200 p-4 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Articles ({items.reduce((s, i) => s + i.quantity, 0)})</span>
                <span className="tabular-nums">{formatFCFA(subtotal, shop.currency)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Réduction ({appliedPromo?.code})</span>
                  <span className="tabular-nums">-{formatFCFA(discountAmount, shop.currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Livraison</span>
                <span className="tabular-nums">
                  {deliveryFee === 0 ? 'Gratuite' : formatFCFA(deliveryFee, shop.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">{formatFCFA(finalTotal, shop.currency)}</span>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              <span>
                J’accepte que mes coordonnées servent au traitement et à la livraison de cette
                commande selon la{' '}
                <button
                  type="button"
                  onClick={onOpenPrivacyPolicy}
                  className="font-semibold underline hover:text-slate-900"
                >
                  politique de confidentialité
                </button>
                .
              </span>
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              style={{ backgroundColor: shop.primaryColor }}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-[10px] px-5 py-3 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Validation en cours...
                </>
              ) : (
                `Valider la commande (${formatFCFA(finalTotal, shop.currency)})`
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

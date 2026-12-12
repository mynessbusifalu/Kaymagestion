import React from 'react';
import { AlertCircle, MapPin, MessageCircle, ShoppingBag } from 'lucide-react';
import { formatDateDDMMYYYY, formatFCFA } from '../../lib/format.ts';
import type { ShopOrderRecord } from '../../lib/offlineStore.ts';
import { STOREFRONT_ORDER_STATUSES, type OrderStatus } from '../../lib/shopDefaults.ts';

interface ShopOrdersPanelProps {
  orders: ShopOrderRecord[];
  busyOrderId: string | null;
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onConvertOrder: (order: ShopOrderRecord, action: 'debt' | 'payment' | 'dismiss') => Promise<void>;
}

const PAYMENT_LABELS: Record<string, string> = {
  wave: 'Wave',
  orange_money: 'Orange Money',
  paiement_livraison: 'Paiement à la livraison',
};

export const ShopOrdersPanel: React.FC<ShopOrdersPanelProps> = ({
  orders,
  busyOrderId,
  onUpdateStatus,
  onConvertOrder,
}) => {
  if (orders.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p className="font-medium">
            Règle dropshipping : commandez chez votre fournisseur uniquement après confirmation ou
            paiement du client.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <p className="mt-3 text-base font-bold text-slate-900">Aucune commande reçue</p>
          <p className="mt-1 text-sm text-slate-600">
            Lorsqu’un client commande sur votre boutique en ligne, le détail des articles, la marge
            et les boutons de suivi apparaissent ici.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <p className="font-medium">
          Règle dropshipping : ne commandez chez le fournisseur qu’après paiement ou confirmation
          ferme du client.
        </p>
      </div>

      <div className="space-y-3.5">
        {orders.map((order) => {
          const isBusy = busyOrderId === order.id;
          const canConvert =
            !order.convertedTransactionId &&
            order.status !== 'annulée' &&
            order.status !== 'dismissed';

          const waDigits = order.customerWhatsapp.replace(/\D/g, '');
          const subtotal = order.subtotalAmount || order.totalAmount;
          const supplierCost = order.supplierTotalCost ?? 0;
          const deliveryFee = order.deliveryFee ?? 0;
          const netProfit =
            order.profitAmount ?? Math.max(0, order.totalAmount - supplierCost - deliveryFee);

          return (
            <article
              key={order.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-slate-500">
                    <span>#{order.id.slice(0, 8).toUpperCase()}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateDDMMYYYY(order.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-800">
                      {PAYMENT_LABELS[order.paymentMethod || 'paiement_livraison'] ||
                        order.paymentMethod}
                    </span>
                  </div>

                  <p className="text-base font-bold text-slate-900">
                    {order.customerName}{' '}
                    <span className="font-medium text-slate-600 tabular-nums">
                      ({order.customerWhatsapp})
                    </span>
                  </p>

                  {(order.customerAddress || order.customerQuartier || order.customerCity) && (
                    <p className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      {[
                        order.customerAddress,
                        order.customerQuartier,
                        order.customerCity,
                        order.deliveryZoneName,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-start gap-1.5 sm:items-end">
                  <p className="text-lg font-bold tabular-nums text-emerald-700">
                    {formatFCFA(order.totalAmount)}
                  </p>
                  <select
                    aria-label="Statut de la commande"
                    disabled={isBusy}
                    value={
                      STOREFRONT_ORDER_STATUSES.some((s) => s.value === order.status)
                        ? order.status
                        : 'nouvelle'
                    }
                    onChange={(e) =>
                      void onUpdateStatus(order.id, e.target.value as OrderStatus)
                    }
                    className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    {STOREFRONT_ORDER_STATUSES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Order Items */}
              {order.items && order.items.length > 0 ? (
                <ul className="mt-3 space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs text-slate-700">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-2">
                      <span>
                        <strong>{item.productName}</strong>
                        {item.variantLabel ? ` (${item.variantLabel})` : ''} × {item.quantity}
                      </span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatFCFA(item.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-700">
                  {order.productName} × {order.quantity}
                </p>
              )}

              {/* Private Profit Breakdown */}
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-slate-500">Articles (net)</span>
                  <p className="font-bold tabular-nums text-slate-900">
                    {formatFCFA(Math.max(0, subtotal - (order.discountAmount ?? 0)))}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Livraison</span>
                  <p className="font-bold tabular-nums text-slate-900">
                    {formatFCFA(deliveryFee)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Coût fournisseur</span>
                  <p className="font-bold tabular-nums text-slate-900">
                    {formatFCFA(supplierCost)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Bénéfice estimé</span>
                  <p
                    className={`font-bold tabular-nums ${
                      netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatFCFA(netProfit)}
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <a
                  href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                    `Bonjour ${order.customerName}, nous confirmons la réception de votre commande #${order.id
                      .slice(0, 8)
                      .toUpperCase()} (${formatFCFA(order.totalAmount)}).`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Contacter sur WhatsApp
                </a>

                {canConvert ? (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onConvertOrder(order, 'debt')}
                      className="min-h-[40px] rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      Convertir en dette (carnet)
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onConvertOrder(order, 'payment')}
                      className="min-h-[40px] rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Encaisser (carnet)
                    </button>
                  </>
                ) : (
                  order.convertedTransactionId && (
                    <span className="text-xs font-semibold text-emerald-700">
                      Enregistrée dans le carnet
                    </span>
                  )
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

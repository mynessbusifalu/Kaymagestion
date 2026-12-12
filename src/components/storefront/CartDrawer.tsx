import React from 'react';
import { Minus, Package, Plus, ShoppingBag, Trash2, Truck, X } from 'lucide-react';
import { formatFCFA } from '../../lib/format.ts';
import type { CartItem } from './types.ts';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  currency: string;
  primaryColor: string;
  freeDeliveryThreshold: number | null;
  onClose: () => void;
  onUpdateQty: (key: string, quantity: number) => void;
  onRemoveItem: (key: string) => void;
  onCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  items,
  currency,
  primaryColor,
  freeDeliveryThreshold,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
}) => {
  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const remainingForFree =
    freeDeliveryThreshold && freeDeliveryThreshold > 0
      ? Math.max(0, freeDeliveryThreshold - subtotal)
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50"
      role="dialog"
      aria-modal="true"
      aria-label="Votre panier"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5" style={{ color: primaryColor }} aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Votre panier ({totalCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panier"
            className="flex h-10 w-10 items-center justify-center rounded-[10px] text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {freeDeliveryThreshold && freeDeliveryThreshold > 0 && items.length > 0 && (
          <div className="border-b border-slate-100 bg-slate-50 px-5 py-2.5 text-xs font-medium text-slate-700">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 shrink-0" style={{ color: primaryColor }} aria-hidden="true" />
              {remainingForFree === 0 ? (
                <span className="font-semibold" style={{ color: primaryColor }}>
                  Livraison standard offerte sur cette commande !
                </span>
              ) : (
                <span>
                  Ajoutez encore{' '}
                  <strong className="tabular-nums">
                    {formatFCFA(remainingForFree ?? 0, currency)}
                  </strong>{' '}
                  pour profiter de la livraison standard offerte.
                </span>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <ShoppingBag className="h-12 w-12 text-slate-300" aria-hidden="true" />
              <p className="mt-3 text-base font-bold text-slate-900">Votre panier est vide</p>
              <p className="mt-1 max-w-xs text-sm text-slate-500">
                Ajoutez un article depuis le catalogue pour préparer votre commande.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 min-h-[44px] rounded-[10px] border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Découvrir la boutique
              </button>
            </div>
          ) : (
            <ul className="space-y-4">
              {items.map((item) => (
                <li
                  key={item.key}
                  className="flex gap-3.5 border-b border-slate-100 pb-4 last:border-b-0"
                >
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.productName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                        <Package className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {item.productName}
                        </p>
                        {item.variantLabel && (
                          <p className="mt-0.5 text-xs text-slate-500">{item.variantLabel}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.key)}
                        aria-label={`Retirer ${item.productName}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="inline-flex items-center rounded-[10px] border border-slate-200">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, Math.max(1, item.quantity - 1))}
                          aria-label="Diminuer"
                          className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-50"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-[28px] text-center text-xs font-bold tabular-nums text-slate-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, Math.min(99, item.quantity + 1))}
                          aria-label="Augmenter"
                          className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-50"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <p className="text-sm font-bold tabular-nums text-slate-900">
                        {formatFCFA(item.unitPrice * item.quantity, currency)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50/70 p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-600">Sous-total</span>
              <span className="text-lg font-bold tabular-nums text-slate-900">
                {formatFCFA(subtotal, currency)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Frais de livraison et code promo calculés à l’étape suivante.
            </p>
            <button
              type="button"
              onClick={onCheckout}
              style={{ backgroundColor: primaryColor }}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-[10px] px-5 py-3 text-sm font-bold text-white transition-opacity hover:opacity-95"
            >
              Passer la commande
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

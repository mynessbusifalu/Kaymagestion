import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  MessageCircle,
  Minus,
  Package,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
} from 'lucide-react';
import { buildWhatsAppOrderUrl, formatFCFA, hexWithAlpha } from '../../lib/format.ts';
import type { PublicProduct, PublicShop, PublicVariant } from './types.ts';

interface ProductDetailViewProps {
  shop: PublicShop;
  product: PublicProduct;
  collectionTitle?: string | null;
  onBack: () => void;
  onAddToCart: (params: {
    product: PublicProduct;
    variant: PublicVariant | null;
    quantity: number;
  }) => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  shop,
  product,
  collectionTitle,
  onBack,
  onAddToCart,
}) => {
  const [selectedVariant, setSelectedVariant] = useState<PublicVariant | null>(
    product.variants[0] ?? null,
  );
  const [activeImage, setActiveImage] = useState<string | null>(
    product.variants[0]?.imageUrl || product.images[0] || product.imageUrl || null,
  );
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    const initialVariant = product.variants[0] ?? null;
    setSelectedVariant(initialVariant);
    setActiveImage(initialVariant?.imageUrl || product.images[0] || product.imageUrl || null);
    setQuantity(1);
  }, [product]);

  const allThumbnails = useMemo(() => {
    const list: string[] = [];
    for (const img of product.images) {
      if (img && !list.includes(img)) list.push(img);
    }
    for (const v of product.variants) {
      if (v.imageUrl && !list.includes(v.imageUrl)) list.push(v.imageUrl);
    }
    return list;
  }, [product]);

  const activePrice =
    selectedVariant?.price && selectedVariant.price > 0
      ? selectedVariant.price
      : product.price;

  // Dynamic delivery range incorporating dropshipping supplier lead time
  const minDeliveryDays = useMemo(() => {
    const baseMin =
      shop.deliveryZones.length > 0
        ? Math.min(...shop.deliveryZones.map((z) => z.minDays))
        : 1;
    return product.productType === 'dropshipping'
      ? baseMin + Math.max(0, product.supplierDeliveryDays || 7)
      : baseMin;
  }, [shop.deliveryZones, product]);

  const maxDeliveryDays = useMemo(() => {
    const baseMax =
      shop.deliveryZones.length > 0
        ? Math.max(...shop.deliveryZones.map((z) => z.maxDays))
        : 3;
    return product.productType === 'dropshipping'
      ? baseMax + Math.max(0, product.supplierDeliveryDays || 7)
      : baseMax;
  }, [shop.deliveryZones, product]);

  const handleSelectVariant = (variant: PublicVariant) => {
    setSelectedVariant(variant);
    if (variant.imageUrl) {
      setActiveImage(variant.imageUrl);
    }
  };

  const handleBuyClick = () => {
    onAddToCart({
      product,
      variant: selectedVariant,
      quantity,
    });
  };

  const whatsappDirectUrl = shop.whatsappNumber
    ? buildWhatsAppOrderUrl({
        whatsappNumber: shop.whatsappNumber,
        shopName: shop.shopName,
        productName: selectedVariant
          ? `${product.name} (${selectedVariant.name} : ${selectedVariant.value})`
          : product.name,
        unitPrice: activePrice,
        quantity,
        totalAmount: activePrice * quantity,
      })
    : null;

  const softTint = hexWithAlpha(shop.primaryColor, 0.08);
  const softAccentTint = hexWithAlpha(shop.accentColor, 0.14);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex min-h-[42px] items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Retour à {collectionTitle || 'la boutique'}
      </button>

      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left: Photo Gallery */}
        <div className="space-y-3 lg:col-span-6">
          <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
            {activeImage ? (
              <img
                src={activeImage}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-300">
                <Package className="h-14 w-14" aria-hidden="true" />
              </div>
            )}
          </div>

          {allThumbnails.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {allThumbnails.map((img, idx) => {
                const isSelected = activeImage === img;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImage(img)}
                    className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                      isSelected ? 'border-slate-900' : 'border-slate-200 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt="" className="h-full w-full object-cover" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Title, Price, Description, Variant Swatches, CTA, 4 Selling Points, Delivery */}
        <div className="space-y-6 lg:col-span-6">
          <div>
            {collectionTitle && (
              <p
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: shop.accentColor }}
              >
                {collectionTitle}
              </p>
            )}
            <h1
              className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
              style={{ fontFamily: `"${shop.headingFont}", Georgia, serif` }}
            >
              {product.name}
            </h1>
            <div className="mt-2.5 flex items-baseline gap-3">
              <p
                className="text-2xl font-bold tabular-nums"
                style={{ color: shop.primaryColor }}
              >
                {formatFCFA(activePrice, shop.currency)}
              </p>
              <span className="text-xs font-medium text-slate-500">
                {product.productType === 'dropshipping'
                  ? 'Sur commande partenaire'
                  : 'En stock local'}
              </span>
            </div>

            {/* Description right under title/price */}
            {product.description && (
              <p className="mt-4 text-sm leading-relaxed text-slate-700 sm:text-base">
                {product.description}
              </p>
            )}
          </div>

          {/* Variants with 1 image per variant */}
          {product.variants.length > 0 && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                {product.variants[0]?.name || 'Variante'} :{' '}
                <span className="font-semibold text-slate-900">
                  {selectedVariant?.value}
                </span>
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                {product.variants.map((variant) => {
                  const isSelected = selectedVariant?.id === variant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => handleSelectVariant(variant)}
                      style={isSelected ? { borderColor: shop.primaryColor } : undefined}
                      className={`flex items-center gap-2.5 rounded-[10px] border-2 bg-white p-1.5 pr-3 text-left transition-all ${
                        isSelected
                          ? 'shadow-sm'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <img
                        src={variant.imageUrl}
                        alt={variant.value}
                        className="h-11 w-11 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">{variant.value}</p>
                        {variant.price && variant.price !== product.price && (
                          <p className="text-[11px] font-semibold tabular-nums text-slate-600">
                            {formatFCFA(variant.price, shop.currency)}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity + Main CTA */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="inline-flex h-12 items-center justify-between rounded-[10px] border border-slate-300 bg-white px-2 sm:w-36">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Diminuer la quantité"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-base font-bold tabular-nums text-slate-900">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                aria-label="Augmenter la quantité"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleBuyClick}
              style={{ backgroundColor: shop.primaryColor }}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[10px] px-6 py-3 text-base font-bold text-white transition-opacity hover:opacity-95"
            >
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              Commander · {formatFCFA(activePrice * quantity, shop.currency)}
            </button>
          </div>

          {whatsappDirectUrl && (
            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <MessageCircle className="h-4 w-4" style={{ color: shop.primaryColor }} aria-hidden="true" />
              Poser une question sur WhatsApp
            </a>
          )}

          {/* 4 Selling Points */}
          <div
            className="grid gap-3 rounded-2xl border border-slate-200 p-4 sm:grid-cols-2"
            style={{ backgroundColor: softTint }}
          >
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" style={{ color: shop.accentColor }} aria-hidden="true" />
              <div>
                <p className="text-xs font-bold text-slate-900">Fabrication</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
                  {product.sellingPoints.fabrication}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: shop.primaryColor }} aria-hidden="true" />
              <div>
                <p className="text-xs font-bold text-slate-900">Matériaux</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
                  {product.sellingPoints.materiaux}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: shop.primaryColor }} aria-hidden="true" />
              <div>
                <p className="text-xs font-bold text-slate-900">Engagement</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
                  {product.sellingPoints.engagement}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" style={{ color: shop.accentColor }} aria-hidden="true" />
              <div>
                <p className="text-xs font-bold text-slate-900">Style</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
                  {product.sellingPoints.style}
                </p>
              </div>
            </div>
          </div>

          {/* Dynamic Delivery & Returns + Payment Trust */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-start gap-2.5 text-sm text-slate-700">
              <Truck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: shop.primaryColor }} aria-hidden="true" />
              <p>
                <strong>Nous livrons en {minDeliveryDays} à {maxDeliveryDays} jours.</strong>{' '}
                Retours sous {shop.returnDays} jours. Contact :{' '}
                {shop.whatsappNumber ? (
                  <a
                    href={`https://wa.me/${shop.whatsappNumber.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline"
                    style={{ color: shop.primaryColor }}
                  >
                    WhatsApp ({shop.whatsappNumber})
                  </a>
                ) : (
                  'WhatsApp boutique'
                )}
                .
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-700">
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Moyens acceptés :</span>
              <span
                className="rounded-md px-2.5 py-1 text-xs font-bold text-slate-900"
                style={{ backgroundColor: softAccentTint }}
              >
                Wave
              </span>
              <span
                className="rounded-md px-2.5 py-1 text-xs font-bold text-slate-900"
                style={{ backgroundColor: softAccentTint }}
              >
                Orange Money
              </span>
              <span
                className="rounded-md px-2.5 py-1 text-xs font-bold text-slate-900"
                style={{ backgroundColor: softAccentTint }}
              >
                Paiement à la livraison
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

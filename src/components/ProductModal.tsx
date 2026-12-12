import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Lock, Plus, Trash2, X } from 'lucide-react';
import { compressImageToDataUrl } from '../lib/imageUtils.ts';
import type { CollectionRecord, ProductRecord } from '../lib/offlineStore.ts';
import {
  DEFAULT_SELLING_POINTS,
  type ProductType,
  type SellingPoints,
} from '../lib/shopDefaults.ts';

interface VariantDraft {
  name: string;
  value: string;
  priceInput: string;
  imageUrl: string;
  isAvailable: boolean;
}

export interface ProductSavePayload {
  name: string;
  description: string | null;
  price: number;
  imageUrl: string;
  images: string[];
  collectionId: string | null;
  productType: ProductType;
  trackStock: boolean;
  stockQty: number | null;
  isAvailable: boolean;
  isPublished: boolean;
  sellingPoints: SellingPoints;
  supplierName: string | null;
  supplierUrl: string | null;
  supplierPrice: number | null;
  supplierDeliveryDays: number;
  variants: Array<{
    name: string;
    value: string;
    price: number | null;
    imageUrl: string;
    isAvailable: boolean;
  }>;
}

interface ProductModalProps {
  open: boolean;
  editingProduct: ProductRecord | null;
  collections: CollectionRecord[];
  onClose: () => void;
  onSave: (input: ProductSavePayload) => Promise<void>;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  open,
  editingProduct,
  collections,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [description, setDescription] = useState('');
  const [collectionId, setCollectionId] = useState<string>('');
  const [images, setImages] = useState<string[]>([]);
  const [productType, setProductType] = useState<ProductType>('stock');
  const [trackStock, setTrackStock] = useState(false);
  const [stockQtyInput, setStockQtyInput] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [isPublished, setIsPublished] = useState(false);

  const [supplierName, setSupplierName] = useState('');
  const [supplierUrl, setSupplierUrl] = useState('');
  const [supplierPriceInput, setSupplierPriceInput] = useState('');
  const [supplierDeliveryDaysInput, setSupplierDeliveryDaysInput] = useState('10');

  const [sellingPoints, setSellingPoints] = useState<SellingPoints>({
    ...DEFAULT_SELLING_POINTS,
  });
  const [variants, setVariants] = useState<VariantDraft[]>([]);

  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const variantFileInputRef = useRef<HTMLInputElement>(null);
  const activeVariantIdxRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setPriceInput(String(editingProduct.price));
      setDescription(editingProduct.description ?? '');
      setCollectionId(editingProduct.collectionId ?? '');
      const imgs =
        editingProduct.images && editingProduct.images.length > 0
          ? editingProduct.images
          : editingProduct.imageUrl
            ? [editingProduct.imageUrl]
            : [];
      setImages(imgs);
      setProductType(editingProduct.productType ?? 'stock');
      setTrackStock(Boolean(editingProduct.trackStock));
      setStockQtyInput(
        editingProduct.stockQty != null ? String(editingProduct.stockQty) : '',
      );
      setIsAvailable(editingProduct.isAvailable);
      setIsPublished(Boolean(editingProduct.isPublished));
      setSupplierName(editingProduct.supplierName ?? '');
      setSupplierUrl(editingProduct.supplierUrl ?? '');
      setSupplierPriceInput(
        editingProduct.supplierPrice != null ? String(editingProduct.supplierPrice) : '',
      );
      setSupplierDeliveryDaysInput(
        String(
          editingProduct.supplierDeliveryDays ??
            (editingProduct.productType === 'dropshipping' ? 10 : 0),
        ),
      );
      setSellingPoints(
        editingProduct.sellingPoints ?? { ...DEFAULT_SELLING_POINTS },
      );
      setVariants(
        (editingProduct.variants ?? []).map((v) => ({
          name: v.name,
          value: v.value,
          priceInput: v.price != null ? String(v.price) : '',
          imageUrl: v.imageUrl,
          isAvailable: v.isAvailable,
        })),
      );
    } else {
      setName('');
      setPriceInput('');
      setDescription('');
      setCollectionId(collections[0]?.id ?? '');
      setImages([]);
      setProductType('stock');
      setTrackStock(false);
      setStockQtyInput('');
      setIsAvailable(true);
      setIsPublished(false);
      setSupplierName('');
      setSupplierUrl('');
      setSupplierPriceInput('');
      setSupplierDeliveryDaysInput('0');
      setSellingPoints({ ...DEFAULT_SELLING_POINTS });
      setVariants([]);
    }
    setError(null);
  }, [open, editingProduct, collections]);

  if (!open) return null;

  const handleGalleryImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxDimension: 800,
        quality: 0.78,
        maxDataUrlChars: 350_000,
      });
      setImages((prev) => [...prev.slice(0, 5), compressed]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du traitement de la photo.');
    } finally {
      setCompressing(false);
    }
  };

  const handleVariantImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetIdx = activeVariantIdxRef.current;
    e.target.value = '';
    if (!file || targetIdx === null) return;

    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxDimension: 720,
        quality: 0.78,
        maxDataUrlChars: 300_000,
      });
      setVariants((prev) =>
        prev.map((v, idx) => (idx === targetIdx ? { ...v, imageUrl: compressed } : v)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du traitement de la photo.');
    } finally {
      setCompressing(false);
    }
  };

  const handleAddVariant = () => {
    setVariants((prev) => [
      ...prev,
      {
        name: 'Couleur / Taille',
        value: '',
        priceInput: '',
        imageUrl: images[0] || '',
        isAvailable: true,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Veuillez saisir le nom du produit.');
      return;
    }

    if (images.length === 0) {
      setError('Ajoutez au moins une photo pour ce produit.');
      return;
    }

    const parsedPrice = Number.parseInt(priceInput.replace(/\s+/g, ''), 10);
    if (!Number.isInteger(parsedPrice) || parsedPrice <= 0) {
      setError('Veuillez saisir un prix de vente valide en FCFA.');
      return;
    }

    for (const v of variants) {
      if (!v.value.trim()) {
        setError('Indiquez le libellé de chaque variante (ou supprimez les lignes vides).');
        return;
      }
      if (!v.imageUrl.trim()) {
        setError(`La variante « ${v.value} » doit obligatoirement avoir une image.`);
        return;
      }
    }

    const parsedSupplierPrice = supplierPriceInput.trim()
      ? Number.parseInt(supplierPriceInput.replace(/\s+/g, ''), 10)
      : null;

    setError(null);
    setSaving(true);
    try {
      await onSave({
        name: trimmedName,
        description: description.trim() ? description.trim() : null,
        price: parsedPrice,
        imageUrl: images[0],
        images,
        collectionId: collectionId || null,
        productType,
        trackStock,
        stockQty:
          trackStock && stockQtyInput.trim()
            ? Math.max(0, Number.parseInt(stockQtyInput, 10) || 0)
            : null,
        isAvailable,
        isPublished,
        sellingPoints,
        supplierName: supplierName.trim() || null,
        supplierUrl: supplierUrl.trim() || null,
        supplierPrice:
          parsedSupplierPrice != null && !Number.isNaN(parsedSupplierPrice)
            ? parsedSupplierPrice
            : null,
        supplierDeliveryDays: Math.max(
          0,
          Number.parseInt(supplierDeliveryDaysInput || '0', 10) || 0,
        ),
        variants: variants.map((v) => ({
          name: v.name.trim() || 'Modèle',
          value: v.value.trim(),
          price:
            v.priceInput.trim() && Number.parseInt(v.priceInput, 10) > 0
              ? Number.parseInt(v.priceInput, 10)
              : null,
          imageUrl: v.imageUrl,
          isAvailable: v.isAvailable,
        })),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer ce produit.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="max-h-[94vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 sm:max-w-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <h2 id="product-modal-title" className="text-lg font-bold text-slate-900">
            {editingProduct ? 'Modifier le produit' : 'Nouveau produit'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Images Gallery (at least 1 required; 2nd image appears on hover) */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800">
                Photos du produit * (1re = principale, 2e = aperçu au survol)
              </span>
              <span className="text-xs text-slate-500">{images.length}/6</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleGalleryImagePick}
              className="hidden"
            />
            <input
              ref={variantFileInputRef}
              type="file"
              accept="image/*"
              onChange={handleVariantImagePick}
              className="hidden"
            />

            <div className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {images.map((img, idx) => (
                <div
                  key={idx}
                  className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  <img src={img} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setImages((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="Supprimer cette photo"
                    className="absolute top-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 text-red-600 shadow-sm hover:bg-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  {idx === 0 && (
                    <span className="absolute bottom-1 left-1 rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      Principale
                    </span>
                  )}
                </div>
              ))}

              {images.length < 6 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={compressing}
                  className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-2 text-center text-xs font-medium text-slate-600 hover:border-emerald-500 hover:bg-emerald-50/40"
                >
                  {compressing ? (
                    <Loader2 className="h-5 w-5 animate-spin text-emerald-600" aria-hidden="true" />
                  ) : (
                    <>
                      <ImagePlus className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                      <span>Ajouter photo</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="product-name" className="block text-sm font-semibold text-slate-800">
                Nom du produit *
              </label>
              <input
                id="product-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex : Kaftan Émeraude Brodé Or"
                maxLength={100}
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="product-price" className="block text-sm font-semibold text-slate-800">
                Prix de vente (FCFA) *
              </label>
              <input
                id="product-price"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="Ex : 38000"
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="product-collection" className="block text-sm font-semibold text-slate-800">
                Collection
              </label>
              <select
                id="product-collection"
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                <option value="">Aucune collection</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="product-desc" className="block text-sm font-semibold text-slate-800">
              Description SEO (affichée sous le titre)
            </label>
            <textarea
              id="product-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Matière, coupe, occasion, conseils d'entretien..."
              maxLength={1200}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {/* Type: Stock vs Dropshipping & Private Supplier Fields */}
          <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Lock className="h-4 w-4 text-amber-700" aria-hidden="true" />
                Approvisionnement & Fournisseur (privé)
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Jamais affiché aux clients
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setProductType('stock');
                  setSupplierDeliveryDaysInput('0');
                }}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold ${
                  productType === 'stock'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                En stock (local)
              </button>
              <button
                type="button"
                onClick={() => {
                  setProductType('dropshipping');
                  if (supplierDeliveryDaysInput === '0') {
                    setSupplierDeliveryDaysInput('10');
                  }
                }}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold ${
                  productType === 'dropshipping'
                    ? 'border-amber-600 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Dropshipping (fournisseur)
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nom du fournisseur
                </label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Ex : Atelier Médina / Fournisseur Import"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Coût d’achat fournisseur (FCFA)
                </label>
                <input
                  type="number"
                  min={0}
                  value={supplierPriceInput}
                  onChange={(e) => setSupplierPriceInput(e.target.value)}
                  placeholder="Ex : 20000"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs tabular-nums text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Lien fournisseur (https://...)
                </label>
                <input
                  type="url"
                  value={supplierUrl}
                  onChange={(e) => setSupplierUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Délai fournisseur ajouté (jours)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={supplierDeliveryDaysInput}
                  onChange={(e) => setSupplierDeliveryDaysInput(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs tabular-nums text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Variants (1 image per variant) */}
          <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">Variantes (1 photo par variante)</p>
                <p className="text-xs text-slate-500">
                  Couleurs, finitions ou tailles avec miniature dédiée sur la fiche produit.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddVariant}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Variante
              </button>
            </div>

            {variants.length > 0 && (
              <div className="space-y-2.5">
                {variants.map((variant, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        activeVariantIdxRef.current = idx;
                        variantFileInputRef.current?.click();
                      }}
                      title="Changer l'image de cette variante"
                      className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-white"
                    >
                      {variant.imageUrl ? (
                        <img
                          src={variant.imageUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImagePlus className="mx-auto h-4 w-4 text-slate-400" aria-hidden="true" />
                      )}
                    </button>

                    <input
                      type="text"
                      value={variant.name}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder="Option (ex: Couleur)"
                      className="min-h-[38px] w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      value={variant.value}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, value: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder="Valeur (ex: Émeraude - M)"
                      className="min-h-[38px] min-w-[130px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                    />
                    <input
                      type="number"
                      min={1}
                      value={variant.priceInput}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, priceInput: e.target.value } : item,
                          ),
                        )
                      }
                      placeholder="Prix (optionnel)"
                      className="min-h-[38px] w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVariants((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Retirer cette variante"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4 Selling points */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 p-4">
            <p className="text-sm font-bold text-slate-900">4 arguments clés (fiche produit)</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Fabrication</label>
                <input
                  type="text"
                  value={sellingPoints.fabrication}
                  onChange={(e) =>
                    setSellingPoints((prev) => ({ ...prev, fabrication: e.target.value }))
                  }
                  className="mt-1 min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Matériaux</label>
                <input
                  type="text"
                  value={sellingPoints.materiaux}
                  onChange={(e) =>
                    setSellingPoints((prev) => ({ ...prev, materiaux: e.target.value }))
                  }
                  className="mt-1 min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Engagement</label>
                <input
                  type="text"
                  value={sellingPoints.engagement}
                  onChange={(e) =>
                    setSellingPoints((prev) => ({ ...prev, engagement: e.target.value }))
                  }
                  className="mt-1 min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Style</label>
                <input
                  type="text"
                  value={sellingPoints.style}
                  onChange={(e) =>
                    setSellingPoints((prev) => ({ ...prev, style: e.target.value }))
                  }
                  className="mt-1 min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Toggles: Available, Published, Track stock (off by default) */}
          <div className="grid gap-2.5 sm:grid-cols-3">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span className="text-xs font-semibold text-slate-800">Actif / En vente</span>
            </label>

            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span className="text-xs font-semibold text-slate-800">Publié en vitrine</span>
            </label>

            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2">
              <input
                type="checkbox"
                checked={trackStock}
                onChange={(e) => setTrackStock(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span className="text-xs font-semibold text-slate-800">Suivre le stock</span>
            </label>
          </div>

          {trackStock && (
            <div>
              <label htmlFor="product-stock-qty" className="block text-xs font-semibold text-slate-700">
                Quantité en stock
              </label>
              <input
                id="product-stock-qty"
                type="number"
                min={0}
                value={stockQtyInput}
                onChange={(e) => setStockQtyInput(e.target.value)}
                placeholder="Ex : 10"
                className="mt-1 min-h-[42px] w-40 rounded-xl border border-slate-300 px-3 text-sm tabular-nums text-slate-900"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving || compressing}
              className="min-h-[48px] rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? 'Enregistrement...' : editingProduct ? 'Enregistrer' : 'Ajouter le produit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  FolderPlus,
  Globe,
  Package,
  Pencil,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  buildWhatsAppShopShareUrl,
  formatFCFA,
  getPublicShopUrl,
} from '../lib/format.ts';
import type {
  CollectionRecord,
  DeliveryZoneRecord,
  DiscountCodeRecord,
  ProductRecord,
  ShopIdentitySettings,
  ShopOrderRecord,
} from '../lib/offlineStore.ts';
import type { OrderStatus } from '../lib/shopDefaults.ts';
import { ProductModal, type ProductSavePayload } from './ProductModal.tsx';
import { DeliveryPromosPanel } from './shop/DeliveryPromosPanel.tsx';
import { IdentityPoliciesPanel } from './shop/IdentityPoliciesPanel.tsx';
import { ShopOrdersPanel } from './shop/ShopOrdersPanel.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';

interface ProductsViewProps {
  shopName: string;
  shopSlug: string | null | undefined;
  shopWhatsapp: string | null | undefined;
  isOnline: boolean;
  onGoToSettings: () => void;
  onOrderConverted: () => void;
  onOpenSimulation?: () => void;
}

type ShopAdminSubTab = 'products' | 'orders' | 'delivery' | 'identity';

export const ProductsView: React.FC<ProductsViewProps> = ({
  shopName,
  shopSlug,
  shopWhatsapp,
  isOnline,
  onGoToSettings,
  onOrderConverted,
  onOpenSimulation,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<ShopAdminSubTab>('products');
  const [collections, setCollections] = useState<CollectionRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [orders, setOrders] = useState<ShopOrderRecord[]>([]);
  const [zones, setZones] = useState<DeliveryZoneRecord[]>([]);
  const [codes, setCodes] = useState<DiscountCodeRecord[]>([]);
  const [shopProfile, setShopProfile] = useState<ShopIdentitySettings | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterCollectionId, setFilterCollectionId] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductRecord | null>(null);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);

  const [newCollectionTitle, setNewCollectionTitle] = useState('');
  const [addingCollection, setAddingCollection] = useState(false);
  const [seedingStarter, setSeedingStarter] = useState(false);

  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadShopData = useCallback(async () => {
    if (!isOnline) {
      setLoading(false);
      setError('Connexion internet requise pour gérer votre boutique en ligne.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [colRes, prodRes, ordRes, zoneRes, codeRes, profRes] = await Promise.all([
        authFetch('/api/collections'),
        authFetch('/api/products'),
        authFetch('/api/orders'),
        authFetch('/api/delivery-zones'),
        authFetch('/api/discount-codes'),
        authFetch('/api/shop/profile'),
      ]);

      if (!prodRes.ok || !ordRes.ok || !colRes.ok) {
        throw new Error('Impossible de charger les données de la boutique.');
      }

      const [colData, prodData, ordData, zoneData, codeData, profData] = await Promise.all([
        colRes.json() as Promise<{ collections: CollectionRecord[] }>,
        prodRes.json() as Promise<{ products: ProductRecord[] }>,
        ordRes.json() as Promise<{ orders: ShopOrderRecord[] }>,
        zoneRes.ok
          ? (zoneRes.json() as Promise<{ zones: DeliveryZoneRecord[] }>)
          : Promise.resolve({ zones: [] }),
        codeRes.ok
          ? (codeRes.json() as Promise<{ codes: DiscountCodeRecord[] }>)
          : Promise.resolve({ codes: [] }),
        profRes.ok
          ? (profRes.json() as Promise<ShopIdentitySettings>)
          : Promise.resolve(null),
      ]);

      setCollections(colData.collections);
      setProducts(prodData.products);
      setOrders(ordData.orders);
      setZones(zoneData.zones);
      setCodes(codeData.codes);
      setShopProfile(profData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger votre boutique.');
    } finally {
      setLoading(false);
    }
  }, [isOnline]);

  useEffect(() => {
    void loadShopData();
  }, [loadShopData]);

  const collectionMap = useMemo(() => {
    const map = new Map<string, CollectionRecord>();
    for (const c of collections) {
      map.set(c.id, c);
    }
    return map;
  }, [collections]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filterCollectionId !== 'all' && p.collectionId !== filterCollectionId) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
      );
    });
  }, [products, filterCollectionId, search]);

  const unpublishedCount = useMemo(() => {
    const unpubProds = products.filter((p) => p.isAvailable && !p.isPublished).length;
    const unpubCols = collections.filter((c) => !c.isPublished).length;
    return unpubProds + unpubCols;
  }, [products, collections]);

  const newOrdersCount = useMemo(
    () =>
      orders.filter((o) => o.status === 'nouvelle' || o.status === 'pending').length,
    [orders],
  );

  const shopUrl = shopSlug ? getPublicShopUrl(shopSlug) : null;

  const handleCopyShopLink = async () => {
    if (!shopUrl) return;
    try {
      await navigator.clipboard.writeText(shopUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Clipboard fallback ignored gracefully
    }
  };

  const handleInitializeStarter = async () => {
    setSeedingStarter(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch('/api/shop/initialize-starter', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Impossible d’initialiser le catalogue.');
      }
      await loadShopData();
      setNotice(
        data.createdProducts > 0
          ? `${data.createdProducts} exemples Mode & Accessoires, zones Dakar/Ziguinchor/Régions et code WELCOME10 ajoutés en brouillon. Relisez les prix puis cliquez sur « Publier tout sur ma boutique ».`
          : 'Zones de livraison, code WELCOME10 et modèles vérifiés sans écraser vos produits existants.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’initialisation.');
    } finally {
      setSeedingStarter(false);
    }
  };

  const handlePublishAll = async () => {
    setError(null);
    setNotice(null);
    const res = await authFetch('/api/shop/publish-all', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Impossible de publier le catalogue.');
      return;
    }
    setCollections((prev) => prev.map((c) => ({ ...c, isPublished: true })));
    setProducts((prev) =>
      prev.map((p) => (p.isAvailable ? { ...p, isPublished: true } : p)),
    );
    setNotice('Toutes vos collections et tous vos produits actifs sont maintenant visibles sur votre boutique.');
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionTitle.trim()) return;
    setAddingCollection(true);
    setError(null);
    try {
      const res = await authFetch('/api/collections', {
        method: 'POST',
        body: JSON.stringify({
          title: newCollectionTitle.trim(),
          isPublished: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de créer cette collection.');
      }
      setCollections((prev) => [...prev, data.collection as CollectionRecord]);
      setNewCollectionTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur création collection.');
    } finally {
      setAddingCollection(false);
    }
  };

  const handleSaveProduct = async (input: ProductSavePayload) => {
    if (editingProduct) {
      const res = await authFetch(`/api/products/${editingProduct.id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de modifier ce produit.');
      }
      setProducts((prev) =>
        prev.map((p) => (p.id === editingProduct.id ? (data.product as ProductRecord) : p)),
      );
      return;
    }

    const res = await authFetch('/api/products', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Impossible d’ajouter ce produit.');
    }
    setProducts((prev) => [data.product as ProductRecord, ...prev]);
  };

  const handleToggleAvailability = async (product: ProductRecord) => {
    setBusyProductId(product.id);
    setError(null);
    try {
      const res = await authFetch(`/api/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !product.isAvailable }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de mettre à jour.');
      }
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? (data.product as ProductRecord) : p)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleTogglePublishProduct = async (product: ProductRecord) => {
    setBusyProductId(product.id);
    setError(null);
    try {
      const res = await authFetch(`/api/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !product.isPublished }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de publier ce produit.');
      }
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? (data.product as ProductRecord) : p)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la publication.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setBusyProductId(productId);
    setError(null);
    try {
      const res = await authFetch(`/api/products/${productId}`, { method: 'DELETE' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Impossible de supprimer ce produit.');
      }
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    setBusyOrderId(orderId);
    setError(null);
    try {
      const res = await authFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de changer le statut.');
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? (data.order as ShopOrderRecord) : o)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur mise à jour statut.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleConvertOrder = async (
    order: ShopOrderRecord,
    action: 'debt' | 'payment' | 'dismiss',
  ) => {
    setBusyOrderId(order.id);
    setError(null);
    setNotice(null);
    try {
      const res = await authFetch(`/api/orders/${order.id}/convert`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de traiter cette commande.');
      }
      await loadShopData();
      if (action === 'debt') {
        setNotice(`Commande de ${order.customerName} ajoutée comme dette dans le carnet.`);
        onOrderConverted();
      } else if (action === 'payment') {
        setNotice(`Commande de ${order.customerName} encaissée dans le carnet.`);
        onOrderConverted();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la conversion.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleSaveShopSettingsPatch = async (patch: Partial<ShopIdentitySettings>) => {
    const res = await authFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Impossible d’enregistrer les réglages.');
    }
    setShopProfile(data as ShopIdentitySettings);
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Boutique en ligne & Dropshipping
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Catalogue Mode & Accessoires, variantes, livraison Sénégal, codes promo et marges.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {onOpenSimulation && (
            <button
              type="button"
              onClick={onOpenSimulation}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Film className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Simulation & Vidéo
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleInitializeStarter()}
            disabled={!isOnline || seedingStarter}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />
            {seedingStarter ? 'Initialisation...' : 'Initialiser exemples Mode'}
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setModalOpen(true);
            }}
            disabled={!isOnline}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Ajouter un produit
          </button>
        </div>
      </div>

      {/* Share Banner */}
      {shopUrl && shopWhatsapp ? (
        <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Vitrine publique active
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-slate-900">{shopUrl}</p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleCopyShopLink}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    Lien copié !
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-slate-600" aria-hidden="true" />
                    Copier le lien
                  </>
                )}
              </button>

              <a
                href={buildWhatsAppShopShareUrl(shopName, shopUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Partager sur WhatsApp
              </a>

              <a
                href={shopUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Voir ma vitrine
              </a>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-amber-900">
                Activez votre lien de boutique public
              </p>
              <p className="mt-0.5 text-sm text-amber-800">
                Définissez votre lien court (slug) et votre numéro WhatsApp dans Paramètres pour
                ouvrir votre vitrine publique.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToSettings}
              className="min-h-[44px] rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
            >
              Configurer dans Paramètres
            </button>
          </div>
        </section>
      )}

      {/* Unpublished Warning Banner + Publish All CTA */}
      {!loading && unpublishedCount > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                {unpublishedCount} élément{unpublishedCount > 1 ? 's' : ''} en brouillon (non publié
                {unpublishedCount > 1 ? 's' : ''} sur la vitrine)
              </p>
              <p className="text-xs text-amber-800">
                Vérifiez vos prix, descriptions et variantes avant de les rendre visibles aux
                acheteurs.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPublishConfirmOpen(true)}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            Publier tout sur ma boutique
          </button>
        </section>
      )}

      {/* Sub-navigation */}
      <div className="flex items-center gap-5 overflow-x-auto border-b border-slate-200 text-sm font-semibold">
        {(
          [
            { id: 'products', label: `Catalogue (${products.length})` },
            { id: 'orders', label: `Commandes (${newOrdersCount})` },
            { id: 'delivery', label: 'Livraison & Promos' },
            { id: 'identity', label: 'Identité & Politiques' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id)}
            className={`min-h-[44px] border-b-2 pb-2.5 whitespace-nowrap transition-colors ${
              activeSubTab === tab.id
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm font-medium text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadShopData()}
            className="min-h-[40px] rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            Réessayer
          </button>
        </div>
      )}

      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          {notice}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
          ))}
        </div>
      ) : activeSubTab === 'products' ? (
        <div className="space-y-5">
          {/* Collections Strip */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilterCollectionId('all')}
                  className={`min-h-[36px] rounded-xl border px-3 text-xs font-bold ${
                    filterCollectionId === 'all'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  Toutes ({products.length})
                </button>
                {collections.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFilterCollectionId(c.id)}
                    className={`min-h-[36px] rounded-xl border px-3 text-xs font-bold ${
                      filterCollectionId === c.id
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {c.title}
                    {!c.isPublished ? ' (brouillon)' : ''}
                  </button>
                ))}
              </div>

              <form onSubmit={handleCreateCollection} className="flex gap-2">
                <input
                  type="text"
                  value={newCollectionTitle}
                  onChange={(e) => setNewCollectionTitle(e.target.value)}
                  placeholder="Nouvelle collection..."
                  className="min-h-[38px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
                />
                <button
                  type="submit"
                  disabled={addingCollection || !newCollectionTitle.trim()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Créer
                </button>
              </form>
            </div>
          </section>

          {products.length > 0 && (
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un produit..."
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none sm:max-w-sm"
              />
            </div>
          )}

          {products.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <Package className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
              <p className="mt-3 text-base font-bold text-slate-900">Aucun produit pour le moment</p>
              <p className="mt-1 text-sm text-slate-600">
                Ajoutez vos articles avec photos et variantes ou chargez le catalogue Mode &
                Accessoires prêt à personnaliser.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleInitializeStarter()}
                  disabled={!isOnline || seedingStarter}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  Charger exemples Mode
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setModalOpen(true);
                  }}
                  disabled={!isOnline}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Ajouter mon premier produit
                </button>
              </div>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-600">
                Aucun produit dans cette sélection.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((product) => {
                const isBusy = busyProductId === product.id;
                const col = product.collectionId ? collectionMap.get(product.collectionId) : null;
                const margin =
                  product.supplierPrice != null ? product.price - product.supplierPrice : null;

                return (
                  <article
                    key={product.id}
                    className={`flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white ${
                      product.isAvailable ? '' : 'opacity-70'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-400">
                          <Package className="h-8 w-8" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-500">
                          {col?.title || 'Sans collection'} ·{' '}
                          {product.productType === 'dropshipping' ? 'Dropshipping' : 'Stock'}
                        </span>
                        <span
                          className={`font-bold ${
                            product.isPublished && product.isAvailable
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {product.isPublished && product.isAvailable ? 'Publié' : 'Brouillon'}
                        </span>
                      </div>

                      <h3 className="mt-1 text-base font-bold text-slate-900">{product.name}</h3>

                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <p className="text-lg font-bold tabular-nums text-emerald-700">
                          {formatFCFA(product.price)}
                        </p>
                        {margin !== null && (
                          <span className="text-xs font-semibold tabular-nums text-slate-500">
                            Marge : {formatFCFA(margin)}
                          </span>
                        )}
                      </div>

                      {product.variants && product.variants.length > 0 && (
                        <p className="mt-1 text-xs text-slate-500">
                          {product.variants.length} variante{product.variants.length > 1 ? 's' : ''}
                        </p>
                      )}

                      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTogglePublishProduct(product)}
                          className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-semibold ${
                            product.isPublished
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-amber-200 bg-amber-50 text-amber-900'
                          }`}
                        >
                          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                          {product.isPublished ? 'Publié' : 'Publier'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleAvailability(product)}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {product.isAvailable ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              Masquer
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Activer
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingProduct(product);
                            setModalOpen(true);
                          }}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Éditer
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setDeleteTarget(product)}
                          aria-label={`Supprimer ${product.name}`}
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : activeSubTab === 'orders' ? (
        <ShopOrdersPanel
          orders={orders}
          busyOrderId={busyOrderId}
          onUpdateStatus={handleUpdateOrderStatus}
          onConvertOrder={handleConvertOrder}
        />
      ) : activeSubTab === 'delivery' ? (
        <DeliveryPromosPanel
          zones={zones}
          codes={codes}
          freeDeliveryThreshold={shopProfile?.freeDeliveryThreshold ?? null}
          expressEnabled={Boolean(shopProfile?.expressEnabled)}
          expressFee={shopProfile?.expressFee ?? 3500}
          expressLabel={shopProfile?.expressLabel ?? 'Livraison express (24h Dakar)'}
          returnDays={shopProfile?.returnDays ?? 7}
          onSaveDeliverySettings={handleSaveShopSettingsPatch}
          onCreateZone={async (input) => {
            const res = await authFetch('/api/delivery-zones', {
              method: 'POST',
              body: JSON.stringify(input),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Erreur ajout zone.');
            setZones((prev) => [...prev, data.zone as DeliveryZoneRecord]);
          }}
          onDeleteZone={async (id) => {
            await authFetch(`/api/delivery-zones/${id}`, { method: 'DELETE' });
            setZones((prev) => prev.filter((z) => z.id !== id));
          }}
          onCreateCode={async (input) => {
            const res = await authFetch('/api/discount-codes', {
              method: 'POST',
              body: JSON.stringify(input),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Erreur création code.');
            setCodes((prev) => [data.code as DiscountCodeRecord, ...prev]);
          }}
          onToggleCode={async (id, isActive) => {
            const res = await authFetch(`/api/discount-codes/${id}`, {
              method: 'PATCH',
              body: JSON.stringify({ isActive }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
              setCodes((prev) =>
                prev.map((c) => (c.id === id ? (data.code as DiscountCodeRecord) : c)),
              );
            }
          }}
          onDeleteCode={async (id) => {
            await authFetch(`/api/discount-codes/${id}`, { method: 'DELETE' });
            setCodes((prev) => prev.filter((c) => c.id !== id));
          }}
        />
      ) : shopProfile ? (
        <IdentityPoliciesPanel
          profile={shopProfile}
          onSaveProfile={handleSaveShopSettingsPatch}
        />
      ) : null}

      <ProductModal
        open={modalOpen}
        editingProduct={editingProduct}
        collections={collections}
        onClose={() => {
          setModalOpen(false);
          setEditingProduct(null);
        }}
        onSave={handleSaveProduct}
      />

      <ConfirmDialog
        open={publishConfirmOpen}
        title="Publier tout sur ma boutique ?"
        description="Toutes vos collections et tous vos produits actifs deviendront immédiatement visibles par vos clients sur votre lien public."
        confirmLabel="Oui, tout publier"
        destructive={false}
        onCancel={() => setPublishConfirmOpen(false)}
        onConfirm={handlePublishAll}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Supprimer ce produit ?"
        description={`Le produit « ${deleteTarget?.name ?? ''} » et ses variantes seront supprimés de votre catalogue.`}
        confirmLabel="Supprimer"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() =>
          deleteTarget ? handleDeleteProduct(deleteTarget.id) : Promise.resolve()
        }
      />
    </div>
  );
};

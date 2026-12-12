import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  MapPin,
  MessageCircle,
  Package,
  Search,
  Share2,
  ShoppingBag,
  Store,
} from 'lucide-react';
import {
  buildWhatsAppShopShareUrl,
  formatFCFA,
  getPublicShopUrl,
  hexWithAlpha,
} from '../lib/format.ts';
import { POLICY_LABELS, type ShopPolicies } from '../lib/shopDefaults.ts';
import { CartDrawer } from './storefront/CartDrawer.tsx';
import { CheckoutModal } from './storefront/CheckoutModal.tsx';
import { ProductDetailView } from './storefront/ProductDetailView.tsx';
import type {
  CartItem,
  PublicCollection,
  PublicProduct,
  PublicShop,
  PublicVariant,
} from './storefront/types.ts';

type StorefrontPage = 'home' | 'collection' | 'product' | 'policies' | 'contact';

interface PublicShopViewProps {
  slug: string;
}

export const PublicShopView: React.FC<PublicShopViewProps> = ({ slug }) => {
  const [shop, setShop] = useState<PublicShop | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState<StorefrontPage>('home');
  const [activeCollectionSlug, setActiveCollectionSlug] = useState<string>('all');
  const [selectedProduct, setSelectedProduct] = useState<PublicProduct | null>(null);
  const [activePolicyKey, setActivePolicyKey] = useState<keyof ShopPolicies>('cgv');

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'price_asc' | 'price_desc'>('recent');
  const [copiedLink, setCopiedLink] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(`kayma_cart_${slug}`);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const featuredSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(`kayma_cart_${slug}`, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart, slug]);

  const loadShop = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const res = await fetch(`/api/public/shops/${encodeURIComponent(slug)}`);
      if (res.status === 404) {
        setNotFound(true);
        setShop(null);
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Impossible de charger cette boutique.');
      }
      const data = (await res.json()) as PublicShop;
      setShop(data);

      // Handle deep-linking query params (?collection=... or ?produit=...)
      const params = new URLSearchParams(window.location.search);
      const prodParam = params.get('produit');
      const colParam = params.get('collection');
      if (prodParam) {
        const match = data.products.find((p) => p.slug === prodParam || p.id === prodParam);
        if (match) {
          setSelectedProduct(match);
          setPage('product');
        }
      } else if (colParam) {
        setActiveCollectionSlug(colParam);
        setPage('collection');
      }
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Connexion internet instable. Vérifiez votre réseau et réessayez.'
          : err instanceof Error
            ? err.message
            : 'Erreur lors du chargement de la boutique.',
      );
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadShop();
  }, [loadShop]);

  useEffect(() => {
    if (!shop) return;
    document.title = selectedProduct
      ? `${selectedProduct.name} — ${shop.shopName}`
      : `${shop.shopName} — Boutique en ligne | Kayma`;
    const desc =
      selectedProduct?.description?.slice(0, 155) ||
      `Découvrez ${shop.products.length} article${shop.products.length > 1 ? 's' : ''} chez ${shop.shopName} (${shop.city}).`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', desc);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', document.title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', desc);

    if (shop.faviconUrl) {
      const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (iconLink) {
        iconLink.href = shop.faviconUrl;
      }
    }
  }, [shop, selectedProduct]);

  const collectionMap = useMemo(() => {
    const map = new Map<string, PublicCollection>();
    for (const c of shop?.collections ?? []) {
      map.set(c.id, c);
    }
    return map;
  }, [shop]);

  const filteredProducts = useMemo(() => {
    if (!shop) return [];
    let list = [...shop.products];

    if (activeCollectionSlug !== 'all') {
      const targetCol = shop.collections.find((c) => c.slug === activeCollectionSlug);
      if (targetCol) {
        list = list.filter((p) => p.collectionId === targetCol.id);
      }
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q)),
      );
    }

    if (sortBy === 'price_asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_desc') {
      list.sort((a, b) => b.price - a.price);
    }
    return list;
  }, [shop, activeCollectionSlug, search, sortBy]);

  const featuredProducts = useMemo(() => {
    if (!shop) return [];
    return shop.products.slice(0, 6);
  }, [shop]);

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const openProduct = (product: PublicProduct) => {
    setSelectedProduct(product);
    setPage('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCollection = (colSlug: string) => {
    setSelectedProduct(null);
    setActiveCollectionSlug(colSlug);
    setPage('collection');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateHome = () => {
    setSelectedProduct(null);
    setPage('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPolicy = (key: keyof ShopPolicies = 'cgv') => {
    setSelectedProduct(null);
    setActivePolicyKey(key);
    setPage('policies');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = ({
    product,
    variant,
    quantity,
  }: {
    product: PublicProduct;
    variant: PublicVariant | null;
    quantity: number;
  }) => {
    const key = `${product.id}_${variant?.id || 'default'}`;
    const unitPrice = variant?.price && variant.price > 0 ? variant.price : product.price;
    const variantLabel = variant ? `${variant.name} : ${variant.value}` : null;
    const imageUrl = variant?.imageUrl || product.images[0] || product.imageUrl;

    setCart((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, quantity: Math.min(99, i.quantity + quantity) } : i,
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          variantId: variant?.id ?? null,
          productName: product.name,
          variantLabel,
          unitPrice,
          imageUrl,
          quantity,
          productType: product.productType,
          supplierDeliveryDays: product.supplierDeliveryDays,
        },
      ];
    });
    setCartOpen(true);
  };

  const handleUpdateCartQty = (key: string, quantity: number) => {
    setCart((prev) => prev.map((i) => (i.key === key ? { ...i, quantity } : i)));
  };

  const handleRemoveCartItem = (key: string) => {
    setCart((prev) => prev.filter((i) => i.key !== key));
  };

  const shopUrl = getPublicShopUrl(shop?.slug ?? slug);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shopUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white">
        <div className="h-9 bg-slate-900" />
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
          <div className="mt-6 h-72 animate-pulse rounded-2xl bg-slate-100" />
          <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div key={idx} className="h-64 animate-pulse rounded-2xl bg-slate-100" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-4 text-center">
        <Store className="h-12 w-12 text-slate-300" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">Boutique introuvable</h1>
        <p className="mt-2 max-w-sm text-sm text-slate-600">
          Le lien demandé ne correspond à aucune boutique active sur Kayma.
        </p>
        <a
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Aller à l’accueil Kayma
        </a>
      </div>
    );
  }

  if (error || !shop) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-4 text-center">
        <p className="max-w-sm text-sm font-medium text-red-700">
          {error || 'Impossible d’afficher cette boutique.'}
        </p>
        <button
          type="button"
          onClick={() => void loadShop()}
          className="mt-4 min-h-[44px] rounded-[10px] bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          Réessayer
        </button>
      </div>
    );
  }

  const softSurface = hexWithAlpha(shop.primaryColor, 0.08);
  const softStorySurface = hexWithAlpha(shop.accentColor, 0.12);
  const headingStyle = { fontFamily: `"${shop.headingFont}", Georgia, serif` };
  const bodyStyle = { fontFamily: `"${shop.bodyFont}", sans-serif` };

  const renderProductCard = (product: PublicProduct) => {
    const primaryImg = product.images[0] || product.imageUrl;
    const hoverImg = product.images[1] || null;
    const col = product.collectionId ? collectionMap.get(product.collectionId) : null;

    return (
      <button
        key={product.id}
        type="button"
        onClick={() => openProduct(product)}
        className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition-colors hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
          {primaryImg ? (
            <>
              <img
                src={primaryImg}
                alt={product.name}
                loading="lazy"
                className={`h-full w-full object-cover transition-opacity duration-300 ${
                  hoverImg ? 'group-hover:opacity-0' : 'group-hover:scale-[1.03]'
                }`}
              />
              {hoverImg && (
                <img
                  src={hoverImg}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                />
              )}
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-300">
              <Package className="h-9 w-9" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-3.5 sm:p-4">
          {col && (
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {col.title}
            </p>
          )}
          <h3 className="mt-0.5 line-clamp-2 text-sm font-bold text-slate-900 sm:text-base">
            {product.name}
          </h3>
          {product.variants.length > 0 && (
            <div className="mt-2 flex items-center gap-1.5">
              {product.variants.slice(0, 4).map((v) => (
                <img
                  key={v.id}
                  src={v.imageUrl}
                  alt={v.value}
                  className="h-5 w-5 rounded-full border border-slate-200 object-cover"
                />
              ))}
              {product.variants.length > 4 && (
                <span className="text-[11px] text-slate-500">+{product.variants.length - 4}</span>
              )}
            </div>
          )}
          <p
            className="mt-auto pt-2.5 text-base font-bold tabular-nums sm:text-lg"
            style={{ color: shop.primaryColor }}
          >
            {formatFCFA(product.price, shop.currency)}
          </p>
        </div>
      </button>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900" style={bodyStyle}>
      {/* Slim Announcement Bar */}
      <div
        className="px-4 py-2 text-center text-xs font-semibold text-white sm:text-sm"
        style={{ backgroundColor: shop.primaryColor }}
      >
        {shop.announcementText}
      </div>

      {/* 3-Zone Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={navigateHome}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            {shop.logoUrl ? (
              <img
                src={shop.logoUrl}
                alt={`Logo ${shop.shopName}`}
                className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: shop.primaryColor }}
              >
                <Store className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <span
                className="block truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl"
                style={headingStyle}
              >
                {shop.shopName}
              </span>
              <span className="block truncate text-[11px] font-medium text-slate-500">
                {shop.city}
              </span>
            </div>
          </button>

          {/* Zone 2: Desktop Navigation */}
          <nav
            aria-label="Navigation boutique"
            className="hidden items-center gap-5 text-sm font-semibold md:flex"
          >
            <button
              type="button"
              onClick={navigateHome}
              className={`whitespace-nowrap transition-colors ${
                page === 'home' ? 'text-slate-900 underline underline-offset-4' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Accueil
            </button>
            {shop.collections.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => openCollection(col.slug)}
                className={`whitespace-nowrap transition-colors ${
                  page === 'collection' && activeCollectionSlug === col.slug
                    ? 'text-slate-900 underline underline-offset-4'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {col.title}
              </button>
            ))}
            <button
              type="button"
              onClick={() => openCollection('all')}
              className={`whitespace-nowrap transition-colors ${
                page === 'collection' && activeCollectionSlug === 'all'
                  ? 'text-slate-900 underline underline-offset-4'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Catalogue
            </button>
            <button
              type="button"
              onClick={() => openPolicy('cgv')}
              className={`whitespace-nowrap transition-colors ${
                page === 'policies'
                  ? 'text-slate-900 underline underline-offset-4'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Politiques
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedProduct(null);
                setPage('contact');
              }}
              className={`whitespace-nowrap transition-colors ${
                page === 'contact'
                  ? 'text-slate-900 underline underline-offset-4'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Contact
            </button>
          </nav>

          {/* Zone 3: Share & Cart */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              aria-label="Copier le lien de la boutique"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {copiedLink ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span className="hidden sm:inline">Copié</span>
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  <span className="hidden sm:inline">Partager</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              style={{ backgroundColor: shop.primaryColor }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] px-3.5 text-xs font-bold text-white hover:opacity-95"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>Panier</span>
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-white/20 px-1.5 text-[11px] font-bold tabular-nums">
                {totalCartItems}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Secondary Scrollable Menu */}
        <div className="flex items-center gap-4 overflow-x-auto border-t border-slate-100 px-4 py-2 text-xs font-semibold md:hidden">
          <button
            type="button"
            onClick={navigateHome}
            className="whitespace-nowrap text-slate-700"
          >
            Accueil
          </button>
          <button
            type="button"
            onClick={() => openCollection('all')}
            className="whitespace-nowrap text-slate-700"
          >
            Catalogue
          </button>
          {shop.collections.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => openCollection(col.slug)}
              className="whitespace-nowrap text-slate-700"
            >
              {col.title}
            </button>
          ))}
          <button
            type="button"
            onClick={() => openPolicy('cgv')}
            className="whitespace-nowrap text-slate-700"
          >
            Politiques
          </button>
          <button
            type="button"
            onClick={() => setPage('contact')}
            className="whitespace-nowrap text-slate-700"
          >
            Contact
          </button>
        </div>
      </header>

      <main className="flex-1">
        {page === 'product' && selectedProduct ? (
          <ProductDetailView
            shop={shop}
            product={selectedProduct}
            collectionTitle={
              selectedProduct.collectionId
                ? collectionMap.get(selectedProduct.collectionId)?.title ?? null
                : null
            }
            onBack={() => setPage('collection')}
            onAddToCart={handleAddToCart}
          />
        ) : page === 'collection' ? (
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={headingStyle}>
                  {activeCollectionSlug === 'all'
                    ? 'Toutes nos pièces'
                    : shop.collections.find((c) => c.slug === activeCollectionSlug)?.title ??
                      'Catalogue'}
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  {filteredProducts.length} article{filteredProducts.length > 1 ? 's' : ''}{' '}
                  disponible{filteredProducts.length > 1 ? 's' : ''}
                </p>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Rechercher..."
                    className="min-h-[44px] w-full rounded-[10px] border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900 focus:border-slate-900 focus:outline-none sm:w-56"
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'recent' | 'price_asc' | 'price_desc')}
                  className="min-h-[44px] rounded-[10px] border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
                >
                  <option value="recent">Nouveautés</option>
                  <option value="price_asc">Prix croissant</option>
                  <option value="price_desc">Prix décroissant</option>
                </select>
              </div>
            </div>

            {shop.collections.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveCollectionSlug('all')}
                  style={
                    activeCollectionSlug === 'all'
                      ? { backgroundColor: shop.primaryColor, borderColor: shop.primaryColor }
                      : undefined
                  }
                  className={`min-h-[38px] rounded-[10px] border px-3.5 text-xs font-bold ${
                    activeCollectionSlug === 'all'
                      ? 'text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Tout voir
                </button>
                {shop.collections.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setActiveCollectionSlug(col.slug)}
                    style={
                      activeCollectionSlug === col.slug
                        ? { backgroundColor: shop.primaryColor, borderColor: shop.primaryColor }
                        : undefined
                    }
                    className={`min-h-[38px] rounded-[10px] border px-3.5 text-xs font-bold ${
                      activeCollectionSlug === col.slug
                        ? 'text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {col.title}
                  </button>
                ))}
              </div>
            )}

            {filteredProducts.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-10 text-center">
                <ShoppingBag className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
                <p className="mt-3 text-base font-bold text-slate-900">
                  Aucun article trouvé
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Essayez un autre mot-clé ou parcourez toutes nos collections.
                </p>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-3.5 sm:gap-6 md:grid-cols-3">
                {filteredProducts.map(renderProductCard)}
              </div>
            )}
          </div>
        ) : page === 'policies' ? (
          <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={headingStyle}>
              Informations & Politiques de la boutique
            </h1>
            <div className="mt-5 flex flex-wrap gap-2">
              {POLICY_LABELS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActivePolicyKey(item.key)}
                  style={
                    activePolicyKey === item.key
                      ? { backgroundColor: shop.primaryColor, borderColor: shop.primaryColor }
                      : undefined
                  }
                  className={`min-h-[40px] rounded-[10px] border px-3.5 text-xs font-bold ${
                    activePolicyKey === item.key
                      ? 'text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.title}
                </button>
              ))}
            </div>

            <article className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900" style={headingStyle}>
                {POLICY_LABELS.find((p) => p.key === activePolicyKey)?.title}
              </h2>
              <div className="mt-4 space-y-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {shop.policies[activePolicyKey]}
              </div>
            </article>
          </div>
        ) : page === 'contact' ? (
          <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
            <div
              className="rounded-2xl border border-slate-200 p-6 sm:p-8"
              style={{ backgroundColor: softSurface }}
            >
              <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={headingStyle}>
                Contacter {shop.shopName}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{shop.openingMessage}</p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <MapPin className="h-4 w-4" style={{ color: shop.primaryColor }} aria-hidden="true" />
                    Boutique & Livraison
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {shop.address ? `${shop.address}, ` : ''}
                    {shop.city}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <MessageCircle
                      className="h-4 w-4"
                      style={{ color: shop.primaryColor }}
                      aria-hidden="true"
                    />
                    Service client WhatsApp
                  </p>
                  {shop.whatsappNumber ? (
                    <a
                      href={`https://wa.me/${shop.whatsappNumber.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex min-h-[40px] items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-bold text-white"
                      style={{ backgroundColor: shop.primaryColor }}
                    >
                      Écrire sur WhatsApp ({shop.whatsappNumber})
                    </a>
                  ) : (
                    <p className="mt-2 text-sm text-slate-600">Numéro WhatsApp non renseigné.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* HOMEPAGE */
          <div>
            {/* Hero Banner */}
            <section className="relative overflow-hidden bg-slate-950">
              {shop.heroImageUrl && (
                <img
                  src={shop.heroImageUrl}
                  alt={shop.heroTitle}
                  className="absolute inset-0 h-full w-full object-cover opacity-75"
                />
              )}
              <div className="relative mx-auto flex min-h-[380px] max-w-6xl flex-col justify-end bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent px-4 py-12 sm:min-h-[460px] sm:px-6 lg:py-16">
                <div className="max-w-xl">
                  <p
                    className="text-xs font-bold uppercase tracking-widest"
                    style={{ color: shop.accentColor }}
                  >
                    {shop.shopName} · {shop.city}
                  </p>
                  <h1
                    className="mt-2 text-3xl font-bold leading-tight text-white sm:text-5xl"
                    style={headingStyle}
                  >
                    {shop.heroTitle}
                  </h1>
                  <p className="mt-3 text-sm leading-relaxed text-slate-100 sm:text-base">
                    {shop.heroSubtitle}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        featuredSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                      }
                      style={{ backgroundColor: shop.primaryColor }}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] px-6 py-3 text-sm font-bold text-white hover:opacity-95"
                    >
                      Découvrir
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openCollection('all')}
                      className="inline-flex min-h-[48px] items-center rounded-[10px] border border-white/40 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/20"
                    >
                      Tout le catalogue
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Featured Products (up to 6) */}
            <section
              ref={featuredSectionRef}
              className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14"
            >
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{ color: shop.accentColor }}
                  >
                    Sélection du moment
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl" style={headingStyle}>
                    Pièces phares
                  </h2>
                </div>
                {shop.products.length > 6 && (
                  <button
                    type="button"
                    onClick={() => openCollection('all')}
                    className="text-sm font-bold hover:underline"
                    style={{ color: shop.primaryColor }}
                  >
                    Voir tout ({shop.products.length})
                  </button>
                )}
              </div>

              {featuredProducts.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-10 text-center">
                  <ShoppingBag className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
                  <p className="mt-3 text-base font-bold text-slate-900">
                    Catalogue en cours de préparation
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    Revenez très vite pour découvrir les nouveautés de {shop.shopName}.
                  </p>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-2 gap-3.5 sm:gap-6 md:grid-cols-3">
                  {featuredProducts.map(renderProductCard)}
                </div>
              )}
            </section>

            {/* Brand Story */}
            <section style={{ backgroundColor: softStorySurface }} className="py-12 lg:py-16">
              <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12">
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-6">
                  {shop.aboutImageUrl ? (
                    <img
                      src={shop.aboutImageUrl}
                      alt={shop.aboutTitle}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center bg-slate-100 text-slate-400">
                      <Store className="h-12 w-12" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="lg:col-span-6">
                  <p
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{ color: shop.accentColor }}
                  >
                    À propos
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl" style={headingStyle}>
                    {shop.aboutTitle}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base">
                    {shop.aboutText}
                  </p>
                  <p className="mt-3 text-xs font-medium text-slate-600">{shop.openingMessage}</p>
                  <button
                    type="button"
                    onClick={() => openCollection('all')}
                    style={{ backgroundColor: shop.primaryColor }}
                    className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-[10px] px-5 py-2.5 text-sm font-bold text-white hover:opacity-95"
                  >
                    Explorer la boutique
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </section>

            {/* Collections List */}
            {shop.collections.length > 0 && (
              <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
                <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl" style={headingStyle}>
                  Nos collections
                </h2>
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  {shop.collections.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => openCollection(col.slug)}
                      className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition-colors hover:border-slate-400"
                    >
                      <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                        {col.imageUrl ? (
                          <img
                            src={col.imageUrl}
                            alt={col.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-slate-300">
                            <Package className="h-9 w-9" aria-hidden="true" />
                          </div>
                        )}
                      </div>
                      <div className="p-4">
                        <h3 className="text-base font-bold text-slate-900">{col.title}</h3>
                        {col.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                            {col.description}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Structured Footer */}
      <footer className="border-t border-slate-200 bg-slate-950 text-slate-300">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-4">
          <div className="md:col-span-1">
            <p className="text-lg font-bold text-white" style={headingStyle}>
              {shop.shopName}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">{shop.openingMessage}</p>
            <p className="mt-2 text-xs text-slate-400">
              {shop.address ? `${shop.address}, ` : ''}
              {shop.city}
            </p>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-white">Collections</p>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => openCollection('all')}
                  className="hover:text-white"
                >
                  Tous les articles
                </button>
              </li>
              {shop.collections.map((col) => (
                <li key={col.id}>
                  <button
                    type="button"
                    onClick={() => openCollection(col.slug)}
                    className="hover:text-white"
                  >
                    {col.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-white">Informations</p>
            <ul className="mt-3 space-y-2 text-xs">
              {POLICY_LABELS.map((pol) => (
                <li key={pol.key}>
                  <button
                    type="button"
                    onClick={() => openPolicy(pol.key)}
                    className="hover:text-white"
                  >
                    {pol.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-white">Suivez-nous</p>
            <ul className="mt-3 space-y-2 text-xs">
              {shop.whatsappNumber && (
                <li>
                  <a
                    href={`https://wa.me/${shop.whatsappNumber.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white"
                  >
                    WhatsApp ({shop.whatsappNumber})
                  </a>
                </li>
              )}
              <li>
                <a
                  href={buildWhatsAppShopShareUrl(shop.shopName, shopUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  Partager la boutique
                </a>
              </li>
              {shop.instagramUrl && (
                <li>
                  <a
                    href={shop.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white"
                  >
                    Instagram
                  </a>
                </li>
              )}
              {shop.facebookUrl && (
                <li>
                  <a
                    href={shop.facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white"
                  >
                    Facebook
                  </a>
                </li>
              )}
              {shop.tiktokUrl && (
                <li>
                  <a
                    href={shop.tiktokUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white"
                  >
                    TikTok
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800 px-4 py-4 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} {shop.shopName} · Propulsé par Kayma
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        items={cart}
        currency={shop.currency}
        primaryColor={shop.primaryColor}
        freeDeliveryThreshold={shop.freeDeliveryThreshold}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        shop={shop}
        items={cart}
        onClose={() => setCheckoutOpen(false)}
        onOrderConfirmed={() => setCart([])}
        onOpenPrivacyPolicy={() => {
          setCheckoutOpen(false);
          openPolicy('confidentialite');
        }}
      />
    </div>
  );
};

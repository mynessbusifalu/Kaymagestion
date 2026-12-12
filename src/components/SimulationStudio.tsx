import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Film,
  Globe,
  Home,
  Lock,
  MessageCircle,
  MousePointer2,
  Package,
  Pause,
  Play,
  Plus,
  Receipt,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  StepForward,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { formatFCFA } from '../lib/format.ts';

interface SimulationStudioProps {
  onClose?: () => void;
  initialTab?: 'interactive' | 'video';
  isRecordingMode?: boolean;
}

interface SimProduct {
  id: string;
  name: string;
  collection: string;
  price: number;
  imageUrl: string;
  productType: 'stock' | 'dropshipping';
  supplierName: string;
  supplierPrice: number;
  isPublished: boolean;
  variants: { label: string; imageUrl: string }[];
}

interface SimOrder {
  id: string;
  customerName: string;
  customerWhatsapp: string;
  city: string;
  quartier: string;
  zoneName: string;
  deliveryFee: number;
  productName: string;
  variantLabel: string;
  qty: number;
  unitPrice: number;
  discountCode: string | null;
  discountAmount: number;
  totalAmount: number;
  supplierCost: number;
  netProfit: number;
  paymentMethod: 'wave' | 'orange_money' | 'paiement_livraison';
  status: 'nouvelle' | 'confirmée' | 'expédiée' | 'livrée';
  convertedToLedger: boolean;
}

interface SimStepMeta {
  id: number;
  shortTitle: string;
  caption: string;
  detail: string;
}

const SIM_STEPS: SimStepMeta[] = [
  {
    id: 0,
    shortTitle: '01. Initialiser',
    caption: 'Étape 1 · Initialiser la boutique Mode & les zones Sénégal',
    detail:
      'Dans « Mes produits », cliquez sur « Initialiser exemples Mode » pour charger vos collections, zones Dakar/régions et le code WELCOME10 sans toucher vos anciens clients.',
  },
  {
    id: 1,
    shortTitle: '02. Produit & fournisseur',
    caption: 'Étape 2 · Créer un article Dropshipping avec marge privée',
    detail:
      'Ajoutez le titre, le prix public (32 000 FCFA), le fournisseur privé (Atelier Médina · 17 000 FCFA, masqué aux clients) et au moins une photo.',
  },
  {
    id: 2,
    shortTitle: '03. Publier la vitrine',
    caption: 'Étape 3 · Publier tout le catalogue en un clic',
    detail:
      'Publiez vos articles puis ouvrez ou partagez votre lien vitrine /boutique/atelier-emeraude sur WhatsApp, Instagram ou TikTok.',
  },
  {
    id: 3,
    shortTitle: '04. Parcours client',
    caption: 'Étape 4 · Le client choisit son article et l’ajoute au panier',
    detail:
      'Sur la vitrine publique, le client sélectionne sa variante illustrée, ajoute au panier et ouvre le panier coulissant.',
  },
  {
    id: 4,
    shortTitle: '05. Promo & commande',
    caption: 'Étape 5 · Application de WELCOME10 (-10 %) & livraison Dakar',
    detail:
      'Le client saisit son numéro WhatsApp, son quartier à Dakar (1 500 FCFA), applique WELCOME10, paie via Wave ou à la livraison et confirme.',
  },
  {
    id: 5,
    shortTitle: '06. Encaissement caisse',
    caption: 'Étape 6 · Validation vendeur, marge nette & mise à jour du carnet',
    detail:
      'Côté vendeur, confirmez la commande, vérifiez votre bénéfice net privé et encaissez en 1 clic dans le chiffre d’affaires du mois.',
  },
];

const STARTER_PRODUCTS: SimProduct[] = [
  {
    id: 'sim-kaftan',
    name: 'Kaftan Émeraude Brodé',
    collection: 'Robes & Kaftans',
    price: 28000,
    imageUrl: '/shop-assets/kaftan-emeraude.jpg',
    productType: 'stock',
    supplierName: 'Atelier Sandaga',
    supplierPrice: 15000,
    isPublished: false,
    variants: [
      { label: 'Émeraude · Taille M', imageUrl: '/shop-assets/kaftan-emeraude.jpg' },
      { label: 'Or Doré · Taille L', imageUrl: '/shop-assets/parure-or.jpg' },
    ],
  },
  {
    id: 'sim-sac',
    name: 'Sac Cabas Raphia & Cuir',
    collection: 'Sacs & Maroquinerie',
    price: 18500,
    imageUrl: '/shop-assets/sac-raphia.jpg',
    productType: 'dropshipping',
    supplierName: 'Coopérative Thiès',
    supplierPrice: 9500,
    isPublished: false,
    variants: [
      { label: 'Naturel · Unique', imageUrl: '/shop-assets/sac-raphia.jpg' },
    ],
  },
  {
    id: 'sim-parure',
    name: 'Parure Dorée Soleil',
    collection: 'Bijoux & Foulards',
    price: 14000,
    imageUrl: '/shop-assets/parure-or.jpg',
    productType: 'dropshipping',
    supplierName: 'Grossiste Touba-Dakar',
    supplierPrice: 6500,
    isPublished: false,
    variants: [
      { label: 'Or 18K Plaqué', imageUrl: '/shop-assets/parure-or.jpg' },
    ],
  },
];

const VIDEO_CHAPTERS = [
  { label: '01. Initialiser le catalogue Mode', seconds: 0 },
  { label: '02. Ajouter un produit & fournisseur privé', seconds: 7 },
  { label: '03. Publier la vitrine publique', seconds: 14 },
  { label: '04. Choix variante & panier client', seconds: 20 },
  { label: '05. Code promo WELCOME10 & validation', seconds: 27 },
  { label: '06. Encaissement & chiffre d’affaires', seconds: 38 },
];

export const SimulationStudio: React.FC<SimulationStudioProps> = ({
  onClose,
  initialTab = 'interactive',
  isRecordingMode = false,
}) => {
  const [studioTab, setStudioTab] = useState<'interactive' | 'video'>(initialTab);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);

  // Simulated Workspace state
  const [viewMode, setViewMode] = useState<'admin' | 'storefront'>('admin');
  const [adminNav, setAdminNav] = useState<'home' | 'products'>('products');
  const [productsSubTab, setProductsSubTab] = useState<'catalog' | 'orders'>('catalog');

  const [initialized, setInitialized] = useState<boolean>(false);
  const [products, setProducts] = useState<SimProduct[]>([]);
  const [orders, setOrders] = useState<SimOrder[]>([]);
  const [monthlyRevenue, setMonthlyRevenue] = useState<number>(145000);
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Product modal simulation state
  const [productModalOpen, setProductModalOpen] = useState<boolean>(false);
  const [newProdName, setNewProdName] = useState<string>('');
  const [newProdPrice, setNewProdPrice] = useState<string>('');
  const [newProdType, setNewProdType] = useState<'stock' | 'dropshipping'>('dropshipping');
  const [newProdSupplier, setNewProdSupplier] = useState<string>('');
  const [newProdCost, setNewProdCost] = useState<string>('');

  // Storefront simulation state
  const [selectedStoreProductId, setSelectedStoreProductId] = useState<string | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState<number>(0);
  const [cartQty, setCartQty] = useState<number>(0);
  const [cartProductId, setCartProductId] = useState<string | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState<boolean>(false);
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);

  // Checkout fields
  const [custName, setCustName] = useState<string>('Aminata Diop');
  const [custPhone, setCustPhone] = useState<string>('+221 77 450 22 10');
  const [custQuartier, setCustQuartier] = useState<string>('Mermoz, Dakar');
  const [zoneFee, setZoneFee] = useState<number>(1500);
  const [promoInput, setPromoInput] = useState<string>('');
  const [promoApplied, setPromoApplied] = useState<boolean>(false);
  const [payMethod, setPayMethod] = useState<'wave' | 'orange_money' | 'paiement_livraison'>(
    'wave',
  );
  const [orderJustConfirmed, setOrderJustConfirmed] = useState<SimOrder | null>(null);

  // Cursor overlay state for auto-demo
  const workspaceRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 80,
    y: 80,
    visible: false,
  });
  const [activeTargetId, setActiveTargetId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
  }, []);

  useEffect(() => {
    if (!actionToast) return;
    const t = setTimeout(() => setActionToast(null), 3200);
    return () => clearTimeout(t);
  }, [actionToast]);

  const moveCursorTo = useCallback((targetId: string) => {
    setActiveTargetId(targetId);
    const root = workspaceRef.current;
    if (!root) return;
    const el = root.querySelector(`[data-sim-id="${targetId}"]`) as HTMLElement | null;
    if (!el) return;
    const rootRect = root.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    setCursorPos({
      x: elRect.left - rootRect.left + elRect.width * 0.55,
      y: elRect.top - rootRect.top + elRect.height * 0.55,
      visible: true,
    });
  }, []);

  const resetSimulation = useCallback(() => {
    setAutoPlay(false);
    setCurrentStep(0);
    setViewMode('admin');
    setAdminNav('products');
    setProductsSubTab('catalog');
    setInitialized(false);
    setProducts([]);
    setOrders([]);
    setMonthlyRevenue(145000);
    setProductModalOpen(false);
    setNewProdName('');
    setNewProdPrice('');
    setNewProdSupplier('');
    setNewProdCost('');
    setSelectedStoreProductId(null);
    setSelectedVariantIdx(0);
    setCartQty(0);
    setCartProductId(null);
    setCartDrawerOpen(false);
    setCheckoutOpen(false);
    setPromoInput('');
    setPromoApplied(false);
    setOrderJustConfirmed(null);
    setActiveTargetId(null);
    setCursorPos((p) => ({ ...p, visible: false }));
    setActionToast(null);
  }, []);

  // Real interactive handlers
  const handleInitStarter = useCallback(() => {
    setInitialized(true);
    setProducts(STARTER_PRODUCTS);
    setCurrentStep(1);
    showToast('3 produits Mode, zones Sénégal et code WELCOME10 ajoutés.');
  }, [showToast]);

  const handleOpenProductModal = useCallback(() => {
    if (!initialized) {
      setInitialized(true);
      setProducts(STARTER_PRODUCTS);
    }
    setNewProdName('Ensemble Bazin Royal');
    setNewProdPrice('32000');
    setNewProdType('dropshipping');
    setNewProdSupplier('Atelier Médina');
    setNewProdCost('17000');
    setProductModalOpen(true);
  }, [initialized]);

  const handleSaveNewProduct = useCallback(() => {
    const title = newProdName.trim() || 'Ensemble Bazin Royal';
    const price = Math.max(1000, Number(newProdPrice) || 32000);
    const cost = Math.max(0, Number(newProdCost) || 17000);
    const newProd: SimProduct = {
      id: 'sim-bazin-' + Date.now(),
      name: title,
      collection: 'Robes & Kaftans',
      price,
      imageUrl: '/shop-assets/foulard-soie.jpg',
      productType: newProdType,
      supplierName: newProdSupplier.trim() || 'Atelier Médina',
      supplierPrice: cost,
      isPublished: false,
      variants: [
        { label: 'Émeraude & Or · Taille M', imageUrl: '/shop-assets/foulard-soie.jpg' },
        { label: 'Classique · Taille L', imageUrl: '/shop-assets/kaftan-emeraude.jpg' },
      ],
    };
    setProducts((prev) => [newProd, ...prev.filter((p) => !p.id.startsWith('sim-bazin-'))]);
    setProductModalOpen(false);
    setCurrentStep(2);
    showToast(`Produit « ${title} » créé (fournisseur privé masqué).`);
  }, [newProdName, newProdPrice, newProdType, newProdSupplier, newProdCost, showToast]);

  const handlePublishAll = useCallback(() => {
    setProducts((prev) =>
      (prev.length > 0 ? prev : STARTER_PRODUCTS).map((p) => ({ ...p, isPublished: true })),
    );
    setInitialized(true);
    setCurrentStep(3);
    showToast('Toute la boutique est publiée sur /boutique/atelier-emeraude.');
  }, [showToast]);

  const handleOpenStorefront = useCallback(() => {
    setProducts((prev) =>
      (prev.length > 0 ? prev : STARTER_PRODUCTS).map((p) => ({ ...p, isPublished: true })),
    );
    setInitialized(true);
    setViewMode('storefront');
    setSelectedStoreProductId(null);
    setOrderJustConfirmed(null);
    setCurrentStep(3);
  }, []);

  const handleSelectStoreProduct = useCallback((prodId: string) => {
    setSelectedStoreProductId(prodId);
    setSelectedVariantIdx(0);
  }, []);

  const handleAddToCart = useCallback(
    (prodId: string) => {
      setCartProductId(prodId);
      setCartQty((q) => Math.max(1, q));
      setCartDrawerOpen(true);
      setCurrentStep(4);
      showToast('Article ajouté au panier client.');
    },
    [showToast],
  );

  const handleApplyPromo = useCallback(() => {
    if (promoInput.trim().toUpperCase() === 'WELCOME10') {
      setPromoApplied(true);
      showToast('Code WELCOME10 appliqué (-10 % sur le sous-total).');
    } else {
      setPromoApplied(false);
      showToast('Essayez le code WELCOME10 pour -10 %.');
    }
  }, [promoInput, showToast]);

  const cartProduct = useMemo(() => {
    return products.find((p) => p.id === cartProductId) ?? products[0] ?? STARTER_PRODUCTS[0];
  }, [products, cartProductId]);

  const subtotal = (cartProduct?.price ?? 28000) * Math.max(1, cartQty || 1);
  const discountAmount = promoApplied ? Math.round(subtotal * 0.1) : 0;
  const grandTotal = Math.max(0, subtotal - discountAmount + zoneFee);

  const handleConfirmOrder = useCallback(() => {
    const prod = cartProduct;
    const qty = Math.max(1, cartQty || 1);
    const sub = prod.price * qty;
    const disc = promoApplied ? Math.round(sub * 0.1) : 0;
    const total = Math.max(0, sub - disc + zoneFee);
    const supCost = prod.supplierPrice * qty;
    const netProfit = Math.max(0, sub - disc - supCost);

    const created: SimOrder = {
      id: 'CMD-' + String(Math.floor(1000 + Math.random() * 9000)),
      customerName: custName.trim() || 'Aminata Diop',
      customerWhatsapp: custPhone.trim() || '+221 77 450 22 10',
      city: 'Dakar',
      quartier: custQuartier.trim() || 'Mermoz, Dakar',
      zoneName: zoneFee === 1500 ? 'Dakar & Banlieue' : 'Ziguinchor',
      deliveryFee: zoneFee,
      productName: prod.name,
      variantLabel: prod.variants[selectedVariantIdx]?.label ?? 'Standard',
      qty,
      unitPrice: prod.price,
      discountCode: promoApplied ? 'WELCOME10' : null,
      discountAmount: disc,
      totalAmount: total,
      supplierCost: supCost,
      netProfit,
      paymentMethod: payMethod,
      status: 'nouvelle',
      convertedToLedger: false,
    };

    setOrders((prev) => [created, ...prev]);
    setOrderJustConfirmed(created);
    setCheckoutOpen(false);
    setCartDrawerOpen(false);
    setCurrentStep(5);
    showToast('Commande enregistrée ! Passez côté vendeur pour l’encaisser.');
  }, [
    cartProduct,
    cartQty,
    promoApplied,
    zoneFee,
    custName,
    custPhone,
    custQuartier,
    selectedVariantIdx,
    payMethod,
    showToast,
  ]);

  const handleBackToVendorOrders = useCallback(() => {
    setViewMode('admin');
    setAdminNav('products');
    setProductsSubTab('orders');
    setOrderJustConfirmed(null);
  }, []);

  const handleConfirmAndCashOrder = useCallback(
    (orderId: string) => {
      setOrders((prev) =>
        prev.map((o) => {
          if (o.id !== orderId || o.convertedToLedger) return o;
          setMonthlyRevenue((rev) => rev + o.totalAmount);
          return { ...o, status: 'confirmée', convertedToLedger: true };
        }),
      );
      showToast('Commande encaissée ! Chiffre d’affaires mis à jour dans votre carnet.');
    },
    [showToast],
  );

  // Step-by-step automated simulation sequence when autoPlay === true
  const runStepScript = useCallback(
    (stepIndex: number) => {
      const timers: ReturnType<typeof setTimeout>[] = [];
      const schedule = (ms: number, fn: () => void) => {
        timers.push(setTimeout(fn, ms));
      };

      if (stepIndex === 0) {
        setViewMode('admin');
        setAdminNav('products');
        setProductsSubTab('catalog');
        setProductModalOpen(false);
        schedule(350, () => moveCursorTo('btn-init-starter'));
        schedule(1100, () => handleInitStarter());
        schedule(2400, () => {
          if (autoPlay) setCurrentStep(1);
        });
      } else if (stepIndex === 1) {
        setViewMode('admin');
        setAdminNav('products');
        setProductsSubTab('catalog');
        schedule(300, () => moveCursorTo('btn-new-product'));
        schedule(950, () => handleOpenProductModal());
        schedule(1900, () => moveCursorTo('btn-save-product'));
        schedule(2600, () => handleSaveNewProduct());
        schedule(3700, () => {
          if (autoPlay) setCurrentStep(2);
        });
      } else if (stepIndex === 2) {
        setViewMode('admin');
        setAdminNav('products');
        setProductsSubTab('catalog');
        schedule(350, () => moveCursorTo('btn-publish-all'));
        schedule(1050, () => handlePublishAll());
        schedule(1950, () => moveCursorTo('btn-open-storefront'));
        schedule(2700, () => handleOpenStorefront());
      } else if (stepIndex === 3) {
        handleOpenStorefront();
        schedule(400, () => moveCursorTo('store-product-0'));
        schedule(1150, () => handleSelectStoreProduct((products[0] ?? STARTER_PRODUCTS[0]).id));
        schedule(1900, () => moveCursorTo('btn-add-to-cart'));
        schedule(2600, () => handleAddToCart((products[0] ?? STARTER_PRODUCTS[0]).id));
      } else if (stepIndex === 4) {
        setViewMode('storefront');
        setCartDrawerOpen(true);
        schedule(350, () => moveCursorTo('btn-open-checkout'));
        schedule(1000, () => {
          setCartDrawerOpen(false);
          setCheckoutOpen(true);
          setPromoInput('WELCOME10');
        });
        schedule(1800, () => moveCursorTo('btn-apply-promo'));
        schedule(2400, () => {
          setPromoApplied(true);
          showToast('Code WELCOME10 appliqué (-10 %).');
        });
        schedule(3100, () => moveCursorTo('btn-submit-order'));
        schedule(3800, () => handleConfirmOrder());
      } else if (stepIndex === 5) {
        schedule(400, () => moveCursorTo('btn-back-vendor'));
        schedule(1100, () => handleBackToVendorOrders());
        schedule(1900, () => moveCursorTo('btn-cash-order-0'));
        schedule(2700, () => {
          setOrders((prev) => {
            const first = prev[0];
            if (first && !first.convertedToLedger) {
              setMonthlyRevenue((r) => r + first.totalAmount);
              return prev.map((o, i) =>
                i === 0 ? { ...o, status: 'confirmée', convertedToLedger: true } : o,
              );
            }
            return prev;
          });
          showToast('Commande encaissée en vente comptant !');
        });
        schedule(3600, () => moveCursorTo('nav-admin-home'));
        schedule(4300, () => {
          setAdminNav('home');
          setAutoPlay(false);
          setCursorPos((p) => ({ ...p, visible: false }));
          setActiveTargetId(null);
        });
      }

      return () => {
        timers.forEach(clearTimeout);
      };
    },
    [
      autoPlay,
      handleAddToCart,
      handleBackToVendorOrders,
      handleConfirmOrder,
      handleInitStarter,
      handleOpenProductModal,
      handleOpenStorefront,
      handlePublishAll,
      handleSaveNewProduct,
      handleSelectStoreProduct,
      moveCursorTo,
      products,
      showToast,
    ],
  );

  useEffect(() => {
    if (!autoPlay) return;
    return runStepScript(currentStep);
  }, [autoPlay, currentStep, runStepScript]);

  const selectedStoreProduct = useMemo(
    () => products.find((p) => p.id === selectedStoreProductId) ?? null,
    [products, selectedStoreProductId],
  );

  const stepMeta = SIM_STEPS[Math.min(currentStep, SIM_STEPS.length - 1)];

  const jumpToVideoChapter = (seconds: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = seconds;
    void videoRef.current.play().catch(() => undefined);
  };

  return (
    <div
      className={`min-h-screen bg-slate-50 text-slate-900 ${
        isRecordingMode ? 'p-3 sm:p-4' : 'px-4 py-5 sm:px-6 lg:px-8'
      }`}
    >
      <div className="mx-auto max-w-6xl space-y-4">
        {/* Top Studio Bar (hidden during headless video capture for clean screen) */}
        {!isRecordingMode && (
          <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-3.5">
            <div className="flex items-center gap-3">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Retour
                </button>
              )}
              <div>
                <h1 className="text-base font-bold text-slate-900">
                  Kayma · Simulation directe & Vidéo guide
                </h1>
                <p className="text-xs text-slate-500">
                  Testez le parcours complet sans modifier vos données réelles ou regardez la
                  démonstration pas à pas.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-[10px] bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setStudioTab('interactive')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  studioTab === 'interactive'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MousePointer2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Simulation directe
              </button>
              <button
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setStudioTab('video');
                }}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  studioTab === 'video'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Film className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Vidéo tutorielle (MP4)
              </button>
            </div>
          </header>
        )}

        {studioTab === 'video' && !isRecordingMode ? (
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-8">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                <video
                  ref={videoRef}
                  src="/shop-assets/kayma-simulation-guide.mp4"
                  poster="/shop-assets/hero-mode.jpg"
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-video w-full"
                >
                  Votre navigateur ne prend pas en charge la lecture vidéo HTML5.
                </video>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Démonstration complète : de la création produit à l’encaissement
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Enregistrée directement sur l’interface Kayma · Format MP4 léger pour WhatsApp et
                    mobile.
                  </p>
                </div>
                <a
                  href="/shop-assets/kayma-simulation-guide.mp4"
                  download="kayma-guide-boutique.mp4"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Télécharger la vidéo (MP4)
                </a>
              </div>
            </div>

            <aside className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-4">
              <h3 className="text-sm font-bold text-slate-900">Chapitres de la vidéo</h3>
              <p className="mt-1 text-xs text-slate-500">
                Cliquez sur une étape pour accéder directement au passage correspondant.
              </p>

              <div className="mt-4 divide-y divide-slate-100">
                {VIDEO_CHAPTERS.map((chap) => (
                  <button
                    key={chap.label}
                    type="button"
                    onClick={() => jumpToVideoChapter(chap.seconds)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left text-xs font-medium text-slate-700 transition-colors hover:text-emerald-700"
                  >
                    <span>{chap.label}</span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      00:{String(chap.seconds).padStart(2, '0')}
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    resetSimulation();
                    setStudioTab('interactive');
                    setAutoPlay(true);
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Lancer la simulation interactive
                </button>
              </div>
            </aside>
          </section>
        ) : (
          <div className="space-y-4">
            {/* Step Explainer & Playback Controls */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-emerald-800">{stepMeta.caption}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{stepMeta.detail}</p>
                </div>

                {!isRecordingMode && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!autoPlay && currentStep >= 5 && orders.some((o) => o.convertedToLedger)) {
                          resetSimulation();
                          setTimeout(() => setAutoPlay(true), 60);
                        } else {
                          setAutoPlay((p) => !p);
                        }
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                    >
                      {autoPlay ? (
                        <>
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Lancer la démo auto
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAutoPlay(false);
                        const next = Math.min(SIM_STEPS.length - 1, currentStep + 1);
                        setCurrentStep(next);
                        if (next === 1 && !initialized) handleInitStarter();
                        if (next === 3) handleOpenStorefront();
                        if (next === 5) handleBackToVendorOrders();
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
                      Étape suiv.
                    </button>

                    <button
                      type="button"
                      onClick={resetSimulation}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Recommencer
                    </button>
                  </div>
                )}
              </div>

              {/* 6-step Interactive Progress Ribbon */}
              <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
                {SIM_STEPS.map((st) => {
                  const isCurrent = st.id === currentStep;
                  const isDone = st.id < currentStep;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setAutoPlay(false);
                        setCurrentStep(st.id);
                        if (st.id <= 2) {
                          setViewMode('admin');
                          setAdminNav('products');
                          setProductsSubTab('catalog');
                        } else if (st.id === 3 || st.id === 4) {
                          handleOpenStorefront();
                        } else if (st.id === 5) {
                          handleBackToVendorOrders();
                        }
                      }}
                      className={`rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition-colors truncate ${
                        isCurrent
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : isDone
                            ? 'border-slate-200 bg-slate-50 text-emerald-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {st.shortTitle}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Simulated Workspace */}
            <div
              ref={workspaceRef}
              className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              {/* Simulated Browser Address Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-100/80 px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    {viewMode === 'admin' ? 'Tableau de bord Kayma' : 'Vitrine publique client'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {viewMode === 'admin'
                      ? 'kayma.app/mes-produits'
                      : 'kayma.app/boutique/atelier-emeraude'}
                  </span>
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5">
                  <button
                    type="button"
                    data-sim-id="switch-admin"
                    onClick={() => setViewMode('admin')}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      viewMode === 'admin'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Vue Commerçant
                  </button>
                  <button
                    type="button"
                    data-sim-id="btn-open-storefront"
                    onClick={handleOpenStorefront}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      viewMode === 'storefront'
                        ? 'bg-white text-emerald-800 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    } ${activeTargetId === 'btn-open-storefront' ? 'ring-2 ring-emerald-500' : ''}`}
                  >
                    Vue Client (/boutique)
                  </button>
                </div>
              </div>

              {/* Action Feedback Banner */}
              {actionToast && (
                <div className="flex items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{actionToast}</span>
                </div>
              )}

              {/* WORKSPACE VIEW 1: VENDOR ADMIN DASHBOARD */}
              {viewMode === 'admin' ? (
                <div className="grid min-h-[500px] md:grid-cols-12">
                  {/* Simulated Sidebar */}
                  <aside className="border-b border-slate-200 bg-white p-4 md:col-span-3 md:border-r md:border-b-0">
                    <div className="flex items-center gap-2 pb-4">
                      <img src="/icon.svg" alt="Kayma" className="h-7 w-7 rounded-lg" />
                      <div>
                        <p className="text-sm font-bold text-slate-900">Kayma</p>
                        <p className="text-[11px] text-slate-500">Atelier Émeraude · Dakar</p>
                      </div>
                    </div>

                    <nav className="space-y-1">
                      <button
                        type="button"
                        data-sim-id="nav-admin-home"
                        onClick={() => setAdminNav('home')}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                          adminNav === 'home'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'text-slate-600 hover:bg-slate-50'
                        } ${activeTargetId === 'nav-admin-home' ? 'ring-2 ring-emerald-500' : ''}`}
                      >
                        <Home className="h-4 w-4" aria-hidden="true" />
                        Accueil
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminNav('products')}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                          adminNav === 'products'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                          Mes produits
                        </span>
                        {orders.length > 0 && (
                          <span className="font-mono text-[11px] text-emerald-700 tabular-nums">
                            {orders.length}
                          </span>
                        )}
                      </button>
                      <div className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-400">
                        <Users className="h-4 w-4" aria-hidden="true" />
                        Clients
                      </div>
                      <div className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-400">
                        <Receipt className="h-4 w-4" aria-hidden="true" />
                        Transactions
                      </div>
                    </nav>
                  </aside>

                  {/* Simulated Main Admin Content */}
                  <div className="p-5 md:col-span-9">
                    {adminNav === 'home' ? (
                      <div className="space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h2 className="text-lg font-bold text-slate-900">
                              Tableau de bord · Atelier Émeraude
                            </h2>
                            <p className="text-xs text-slate-500">
                              Les commandes encaissées s’ajoutent automatiquement à votre caisse.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAdminNav('products')}
                            className="rounded-[10px] border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Retour à Mes produits
                          </button>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-3">
                          <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">
                              Chiffre d’affaires du mois
                            </p>
                            <p className="mt-1.5 text-xl font-bold text-emerald-700 tabular-nums">
                              {formatFCFA(monthlyRevenue)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">
                              Produits publiés en ligne
                            </p>
                            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
                              {products.filter((p) => p.isPublished).length}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">
                              Commandes boutique
                            </p>
                            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
                              {orders.length}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 p-4">
                          <h3 className="text-sm font-bold text-slate-900">
                            Dernières écritures du carnet
                          </h3>
                          <div className="mt-3 divide-y divide-slate-100 text-xs">
                            {orders
                              .filter((o) => o.convertedToLedger)
                              .map((o) => (
                                <div
                                  key={o.id}
                                  className="flex items-center justify-between py-2.5"
                                >
                                  <div>
                                    <p className="font-semibold text-slate-900">
                                      Vente boutique · {o.customerName}
                                    </p>
                                    <p className="text-slate-500">
                                      {o.productName} · {o.paymentMethod.replace('_', ' ')}
                                    </p>
                                  </div>
                                  <span className="font-semibold text-emerald-700 tabular-nums">
                                    +{formatFCFA(o.totalAmount)}
                                  </span>
                                </div>
                              ))}
                            <div className="flex items-center justify-between py-2.5">
                              <div>
                                <p className="font-semibold text-slate-900">
                                  Vente comptant · Fatou Ndiaye
                                </p>
                                <p className="text-slate-500">Boubou brodé · Wave</p>
                              </div>
                              <span className="font-semibold text-slate-800 tabular-nums">
                                +145 000 FCFA
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Mes produits Header */}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h2 className="text-lg font-bold text-slate-900">Mes produits</h2>
                            <p className="text-xs text-slate-500">
                              Lien boutique : /boutique/atelier-emeraude
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              data-sim-id="btn-init-starter"
                              onClick={handleInitStarter}
                              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap ${
                                activeTargetId === 'btn-init-starter'
                                  ? 'ring-2 ring-emerald-500'
                                  : ''
                              }`}
                            >
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              Initialiser exemples Mode
                            </button>
                            <button
                              type="button"
                              data-sim-id="btn-publish-all"
                              onClick={handlePublishAll}
                              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap ${
                                activeTargetId === 'btn-publish-all'
                                  ? 'ring-2 ring-emerald-500'
                                  : ''
                              }`}
                            >
                              <Globe className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                              Publier tout sur ma boutique
                            </button>
                            <button
                              type="button"
                              data-sim-id="btn-new-product"
                              onClick={handleOpenProductModal}
                              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap ${
                                activeTargetId === 'btn-new-product'
                                  ? 'ring-2 ring-emerald-500 ring-offset-2'
                                  : ''
                              }`}
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Nouveau produit
                            </button>
                          </div>
                        </div>

                        {/* Subtabs: Catalogue / Commandes */}
                        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                          <button
                            type="button"
                            onClick={() => setProductsSubTab('catalog')}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                              productsSubTab === 'catalog'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            Catalogue ({products.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setProductsSubTab('orders')}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                              productsSubTab === 'orders'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            Commandes ({orders.length})
                          </button>
                        </div>

                        {productsSubTab === 'catalog' ? (
                          products.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                              <Package
                                className="mx-auto h-8 w-8 text-slate-400"
                                aria-hidden="true"
                              />
                              <p className="mt-2 text-sm font-semibold text-slate-800">
                                Aucun article dans cette simulation
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                Cliquez sur « Initialiser exemples Mode » ci-dessus pour charger vos
                                premiers produits en 1 seconde.
                              </p>
                            </div>
                          ) : (
                            <div className="grid gap-3 sm:grid-cols-2">
                              {products.map((prod) => (
                                <div
                                  key={prod.id}
                                  className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3"
                                >
                                  <img
                                    src={prod.imageUrl}
                                    alt={prod.name}
                                    className="h-20 w-20 shrink-0 rounded-lg object-cover"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-bold text-slate-900">
                                      {prod.name}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                      {prod.collection} ·{' '}
                                      {prod.isPublished ? (
                                        <span className="font-semibold text-emerald-700">
                                          Publié
                                        </span>
                                      ) : (
                                        <span className="font-semibold text-amber-700">
                                          Brouillon
                                        </span>
                                      )}
                                    </p>
                                    <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                                      {formatFCFA(prod.price)}
                                    </p>
                                    <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                                      <Lock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                      Privé : {prod.supplierName} ·{' '}
                                      <span className="tabular-nums">
                                        {formatFCFA(prod.supplierPrice)}
                                      </span>
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )
                        ) : orders.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                            <ShoppingCart
                              className="mx-auto h-8 w-8 text-slate-400"
                              aria-hidden="true"
                            />
                            <p className="mt-2 text-sm font-semibold text-slate-800">
                              Aucune commande simulée pour le moment
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Passez sur « Vue Client (/boutique) » pour simuler un achat complet.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {orders.map((ord, idx) => (
                              <div
                                key={ord.id}
                                className="rounded-xl border border-slate-200 bg-white p-4"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div>
                                    <p className="text-sm font-bold text-slate-900">
                                      {ord.customerName} · {ord.customerWhatsapp}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                      {ord.productName} ({ord.variantLabel}) × {ord.qty} ·{' '}
                                      {ord.quartier} ({ord.zoneName})
                                    </p>
                                    <p className="mt-1 text-xs text-slate-600">
                                      Statut :{' '}
                                      <span className="font-semibold text-emerald-700">
                                        {ord.status}
                                      </span>
                                      {ord.discountCode && (
                                        <span> · Promo {ord.discountCode} (-10 %)</span>
                                      )}
                                    </p>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-base font-bold text-slate-900 tabular-nums">
                                      {formatFCFA(ord.totalAmount)}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-emerald-700 tabular-nums">
                                      Marge nette privée : +{formatFCFA(ord.netProfit)}
                                    </p>
                                  </div>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                                  {ord.convertedToLedger ? (
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                                      <Check className="h-4 w-4" aria-hidden="true" />
                                      Encaissée dans le carnet de caisse
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      data-sim-id={`btn-cash-order-${idx}`}
                                      onClick={() => handleConfirmAndCashOrder(ord.id)}
                                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 ${
                                        activeTargetId === `btn-cash-order-${idx}`
                                          ? 'ring-2 ring-emerald-500 ring-offset-2'
                                          : ''
                                      }`}
                                    >
                                      <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                                      Encaisser (Vente comptant)
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Simulated New Product Modal */}
                    {productModalOpen && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
                        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
                          <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-slate-900">
                              Ajouter un produit · Mode
                            </h3>
                            <button
                              type="button"
                              onClick={() => setProductModalOpen(false)}
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                              aria-label="Fermer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-4 space-y-3 text-xs">
                            <div>
                              <label className="block font-semibold text-slate-700">
                                Titre du produit
                              </label>
                              <input
                                type="text"
                                value={newProdName}
                                onChange={(e) => setNewProdName(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block font-semibold text-slate-700">
                                  Prix public (FCFA)
                                </label>
                                <input
                                  type="number"
                                  value={newProdPrice}
                                  onChange={(e) => setNewProdPrice(e.target.value)}
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-slate-700">Type</label>
                                <select
                                  value={newProdType}
                                  onChange={(e) =>
                                    setNewProdType(e.target.value as 'stock' | 'dropshipping')
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                  <option value="dropshipping">Dropshipping</option>
                                  <option value="stock">En stock</option>
                                </select>
                              </div>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                              <p className="flex items-center gap-1.5 font-semibold text-slate-700">
                                <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                                Champs fournisseur privés (jamais affichés aux clients)
                              </p>
                              <div className="mt-2 grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={newProdSupplier}
                                  onChange={(e) => setNewProdSupplier(e.target.value)}
                                  placeholder="Fournisseur"
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                />
                                <input
                                  type="number"
                                  value={newProdCost}
                                  onChange={(e) => setNewProdCost(e.target.value)}
                                  placeholder="Prix achat FCFA"
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="mt-5 flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setProductModalOpen(false)}
                              className="rounded-[10px] border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              data-sim-id="btn-save-product"
                              onClick={handleSaveNewProduct}
                              className={`rounded-[10px] bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 ${
                                activeTargetId === 'btn-save-product'
                                  ? 'ring-2 ring-emerald-500 ring-offset-2'
                                  : ''
                              }`}
                            >
                              Enregistrer le produit
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* WORKSPACE VIEW 2: PUBLIC STOREFRONT SIMULATION */
                <div className="min-h-[500px] bg-white">
                  {/* Announcement Bar */}
                  <div className="bg-[#111827] px-4 py-2 text-center text-xs font-medium text-white">
                    Livraison rapide à Dakar et dans toutes les régions · Code bienvenue :{' '}
                    <span className="font-semibold text-[#C59B27]">WELCOME10 (-10 %)</span>
                  </div>

                  {/* Storefront Header */}
                  <div className="flex items-center justify-between gap-6 border-b border-slate-200 px-6 py-3.5">
                    <button
                      type="button"
                      onClick={() => setSelectedStoreProductId(null)}
                      className="font-display text-xl font-bold text-[#111827] whitespace-nowrap"
                    >
                      Atelier Émeraude
                    </button>
                    <nav className="hidden items-center gap-6 text-xs font-medium text-slate-600 sm:flex">
                      <span>Accueil</span>
                      <span>Robes & Kaftans</span>
                      <span>Sacs & Bijoux</span>
                      <span>Politiques</span>
                    </nav>
                    <button
                      type="button"
                      onClick={() => setCartDrawerOpen(true)}
                      className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] bg-[#059669] px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      Panier ({cartQty})
                    </button>
                  </div>

                  {/* Confirmation Screen after placing order */}
                  {orderJustConfirmed ? (
                    <div className="mx-auto max-w-lg p-8 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <Check className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <h3 className="font-display mt-4 text-2xl font-bold text-slate-900">
                        Merci {orderJustConfirmed.customerName} !
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">
                        Commande {orderJustConfirmed.id} enregistrée pour{' '}
                        {orderJustConfirmed.quartier}.
                      </p>
                      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs">
                        <div className="flex justify-between">
                          <span>Article :</span>
                          <span className="font-semibold">
                            {orderJustConfirmed.productName} ({orderJustConfirmed.variantLabel})
                          </span>
                        </div>
                        {orderJustConfirmed.discountAmount > 0 && (
                          <div className="mt-1 flex justify-between text-emerald-700">
                            <span>Remise WELCOME10 :</span>
                            <span className="tabular-nums">
                              -{formatFCFA(orderJustConfirmed.discountAmount)}
                            </span>
                          </div>
                        )}
                        <div className="mt-1 flex justify-between">
                          <span>Livraison ({orderJustConfirmed.zoneName}) :</span>
                          <span className="tabular-nums">
                            {formatFCFA(orderJustConfirmed.deliveryFee)}
                          </span>
                        </div>
                        <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                          <span>Total à payer :</span>
                          <span className="tabular-nums">
                            {formatFCFA(orderJustConfirmed.totalAmount)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                        <span className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          Confirmation prête sur WhatsApp
                        </span>
                        <button
                          type="button"
                          data-sim-id="btn-back-vendor"
                          onClick={handleBackToVendorOrders}
                          className={`inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 ${
                            activeTargetId === 'btn-back-vendor'
                              ? 'ring-2 ring-emerald-500 ring-offset-2'
                              : ''
                          }`}
                        >
                          Voir côté vendeur & encaisser
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : selectedStoreProduct ? (
                    /* Storefront Product Detail */
                    <div className="mx-auto grid max-w-4xl gap-6 p-6 md:grid-cols-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => setSelectedStoreProductId(null)}
                          className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          Retour au catalogue
                        </button>
                        <img
                          src={
                            selectedStoreProduct.variants[selectedVariantIdx]?.imageUrl ??
                            selectedStoreProduct.imageUrl
                          }
                          alt={selectedStoreProduct.name}
                          className="aspect-[4/3] w-full rounded-xl object-cover"
                        />
                      </div>

                      <div className="flex flex-col justify-center">
                        <p className="text-xs font-medium text-slate-500">
                          {selectedStoreProduct.collection}
                        </p>
                        <h3 className="font-display mt-1 text-2xl font-bold text-[#111827]">
                          {selectedStoreProduct.name}
                        </h3>
                        <p className="mt-2 text-xl font-bold text-[#059669] tabular-nums">
                          {formatFCFA(selectedStoreProduct.price)}
                        </p>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                          Confection soignée pour vos cérémonies et tenues de ville. Livraison rapide
                          à Dakar sous 24–48 h ou partout au Sénégal.
                        </p>

                        <div className="mt-4">
                          <p className="text-xs font-semibold text-slate-700">
                            Variante :{' '}
                            {selectedStoreProduct.variants[selectedVariantIdx]?.label ?? 'Standard'}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {selectedStoreProduct.variants.map((v, idx) => (
                              <button
                                key={v.label}
                                type="button"
                                onClick={() => setSelectedVariantIdx(idx)}
                                className={`flex items-center gap-2 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium ${
                                  selectedVariantIdx === idx
                                    ? 'border-[#059669] bg-emerald-50 text-emerald-900'
                                    : 'border-slate-200 text-slate-700'
                                }`}
                              >
                                <img
                                  src={v.imageUrl}
                                  alt={v.label}
                                  className="h-6 w-6 rounded object-cover"
                                />
                                {v.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          data-sim-id="btn-add-to-cart"
                          onClick={() => handleAddToCart(selectedStoreProduct.id)}
                          className={`mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 ${
                            activeTargetId === 'btn-add-to-cart'
                              ? 'ring-2 ring-emerald-500 ring-offset-2'
                              : ''
                          }`}
                        >
                          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                          Ajouter au panier
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Storefront Grid */
                    <div className="p-6">
                      <div className="mb-4 flex items-center justify-between">
                        <h3 className="font-display text-xl font-bold text-[#111827]">
                          Collection Mode & Accessoires
                        </h3>
                        <span className="text-xs text-slate-500">
                          Cliquez sur un article pour commander
                        </span>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-3">
                        {products.map((prod, idx) => (
                          <button
                            key={prod.id}
                            type="button"
                            data-sim-id={`store-product-${idx}`}
                            onClick={() => handleSelectStoreProduct(prod.id)}
                            className={`group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-all hover:border-emerald-300 ${
                              activeTargetId === `store-product-${idx}`
                                ? 'ring-2 ring-emerald-500'
                                : ''
                            }`}
                          >
                            <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            </div>
                            <div className="p-3.5">
                              <p className="text-[11px] text-slate-500">{prod.collection}</p>
                              <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                                {prod.name}
                              </p>
                              <p className="mt-1 text-sm font-bold text-[#059669] tabular-nums">
                                {formatFCFA(prod.price)}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Slide-Over Cart Drawer */}
                  {cartDrawerOpen && (
                    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
                      <div className="flex h-full w-full max-w-sm flex-col bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                          <h4 className="text-base font-bold text-slate-900">Votre panier</h4>
                          <button
                            type="button"
                            onClick={() => setCartDrawerOpen(false)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                            aria-label="Fermer le panier"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="flex-1 py-4">
                          <div className="flex gap-3 rounded-xl border border-slate-200 p-3">
                            <img
                              src={cartProduct.imageUrl}
                              alt={cartProduct.name}
                              className="h-16 w-16 rounded-lg object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold text-slate-900">
                                {cartProduct.name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {cartProduct.variants[selectedVariantIdx]?.label}
                              </p>
                              <p className="mt-1 text-xs font-bold text-[#059669] tabular-nums">
                                {formatFCFA(cartProduct.price)} × {Math.max(1, cartQty)}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="border-t border-slate-200 pt-4">
                          <div className="flex justify-between text-sm font-bold text-slate-900">
                            <span>Sous-total</span>
                            <span className="tabular-nums">{formatFCFA(subtotal)}</span>
                          </div>
                          <button
                            type="button"
                            data-sim-id="btn-open-checkout"
                            onClick={() => {
                              setCartDrawerOpen(false);
                              setCheckoutOpen(true);
                            }}
                            className={`mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 ${
                              activeTargetId === 'btn-open-checkout'
                                ? 'ring-2 ring-emerald-500 ring-offset-2'
                                : ''
                            }`}
                          >
                            Passer à la commande
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Checkout Modal */}
                  {checkoutOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
                      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                          <h4 className="text-base font-bold text-slate-900">
                            Finaliser la commande
                          </h4>
                          <button
                            type="button"
                            onClick={() => setCheckoutOpen(false)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-4 space-y-3 text-xs">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={custName}
                              onChange={(e) => setCustName(e.target.value)}
                              placeholder="Nom complet"
                              className="rounded-lg border border-slate-300 px-3 py-2"
                            />
                            <input
                              type="text"
                              value={custPhone}
                              onChange={(e) => setCustPhone(e.target.value)}
                              placeholder="WhatsApp +221..."
                              className="rounded-lg border border-slate-300 px-3 py-2"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={custQuartier}
                              onChange={(e) => setCustQuartier(e.target.value)}
                              placeholder="Quartier"
                              className="rounded-lg border border-slate-300 px-3 py-2"
                            />
                            <select
                              value={zoneFee}
                              onChange={(e) => setZoneFee(Number(e.target.value))}
                              className="rounded-lg border border-slate-300 px-3 py-2"
                            >
                              <option value={1500}>Dakar & Banlieue (1 500 FCFA)</option>
                              <option value={3500}>Ziguinchor (3 500 FCFA)</option>
                            </select>
                          </div>

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={promoInput}
                              onChange={(e) => setPromoInput(e.target.value)}
                              placeholder="Code promo (ex: WELCOME10)"
                              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 uppercase"
                            />
                            <button
                              type="button"
                              data-sim-id="btn-apply-promo"
                              onClick={handleApplyPromo}
                              className={`inline-flex items-center gap-1 rounded-[10px] border border-slate-300 bg-slate-50 px-3 py-2 font-semibold text-slate-800 hover:bg-slate-100 ${
                                activeTargetId === 'btn-apply-promo'
                                  ? 'ring-2 ring-emerald-500'
                                  : ''
                              }`}
                            >
                              <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                              Appliquer
                            </button>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                ['wave', 'Wave'],
                                ['orange_money', 'Orange Money'],
                                ['paiement_livraison', 'À la livraison'],
                              ] as const
                            ).map(([id, label]) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setPayMethod(id)}
                                className={`rounded-lg border px-2 py-2 font-semibold ${
                                  payMethod === id
                                    ? 'border-[#059669] bg-emerald-50 text-emerald-900'
                                    : 'border-slate-200 text-slate-600'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>

                          <div className="rounded-xl bg-slate-50 p-3">
                            <div className="flex justify-between text-slate-600">
                              <span>Sous-total</span>
                              <span className="tabular-nums">{formatFCFA(subtotal)}</span>
                            </div>
                            {promoApplied && (
                              <div className="mt-1 flex justify-between font-semibold text-emerald-700">
                                <span>Remise WELCOME10 (-10 %)</span>
                                <span className="tabular-nums">-{formatFCFA(discountAmount)}</span>
                              </div>
                            )}
                            <div className="mt-1 flex justify-between text-slate-600">
                              <span>Livraison</span>
                              <span className="tabular-nums">{formatFCFA(zoneFee)}</span>
                            </div>
                            <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                              <span>Total</span>
                              <span className="tabular-nums">{formatFCFA(grandTotal)}</span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          data-sim-id="btn-submit-order"
                          onClick={handleConfirmOrder}
                          className={`mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 ${
                            activeTargetId === 'btn-submit-order'
                              ? 'ring-2 ring-emerald-500 ring-offset-2'
                              : ''
                          }`}
                        >
                          Confirmer la commande
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Animated Virtual Pointer during Auto-Demo */}
              {cursorPos.visible && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 z-50 transition-transform duration-500 ease-out"
                  style={{
                    transform: `translate3d(${cursorPos.x}px, ${cursorPos.y}px, 0)`,
                  }}
                >
                  <div className="flex h-8 w-8 -translate-x-1 -translate-y-1 items-center justify-center rounded-full bg-emerald-600/20">
                    <MousePointer2 className="h-5 w-5 fill-slate-900 text-white drop-shadow" />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

import 'dotenv/config';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  applySyncBatch,
  createCustomer,
  createTransaction,
  deleteCustomer,
  deleteTransaction,
  getLedgerSnapshot,
  getReportingData,
  updateCustomer,
  updateTransaction,
  ValidationError,
  type SyncOperation,
} from './src/db/ledger.ts';
import {
  ConflictError,
  convertShopOrder,
  createCollection,
  createDeliveryZone,
  createDiscountCode,
  createProduct,
  createPublicShopOrder,
  deleteCollection,
  deleteDeliveryZone,
  deleteDiscountCode,
  deleteProduct,
  getOwnerShopProfile,
  getPublicShopBySlug,
  initializeStarterCatalog,
  listDeliveryZones,
  listDiscountCodes,
  listOwnerCollections,
  listOwnerOrders,
  listOwnerProducts,
  publishAllCatalog,
  toggleDiscountCode,
  updateCollection,
  updateDeliveryZone,
  updateProduct,
  updateShopOrderStatus,
  updateShopProfile,
  validatePublicPromoCode,
} from './src/db/shop.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getRequestOrigin(req: express.Request): string {
  const host = req.get('host');
  if (host) {
    return `${req.protocol}://${host}`;
  }
  return process.env.APP_URL?.replace(/\/$/, '') || `http://localhost:${PORT}`;
}

function injectShopSeoHtml(
  html: string,
  meta: {
    title: string;
    description: string;
    imageUrl: string;
    pageUrl: string;
    jsonLd?: Record<string, unknown>;
  },
): string {
  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.description);
  const safeImage = escapeHtml(meta.imageUrl);
  const safeUrl = escapeHtml(meta.pageUrl);

  let next = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeImage}" />`,
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${safeUrl}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeImage}" />`,
    );

  const extraHead: string[] = [`<link rel="canonical" href="${safeUrl}" />`];
  if (meta.jsonLd) {
    const safeJson = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');
    extraHead.push(`<script type="application/ld+json">${safeJson}</script>`);
  }

  return next.replace('</head>', `    ${extraHead.join('\n    ')}\n  </head>`);
}

async function buildShopHtmlMeta(req: express.Request, slug: string) {
  const origin = getRequestOrigin(req);
  const pageUrl = `${origin}/boutique/${encodeURIComponent(slug)}`;
  const shop = await getPublicShopBySlug(slug);

  if (!shop) {
    return {
      title: 'Boutique introuvable — Kayma',
      description: 'Cette boutique n’est pas disponible ou le lien a changé.',
      imageUrl: `${origin}/pwa-512x512.png`,
      pageUrl,
    };
  }

  const prodSlugOrId = typeof req.query.produit === 'string' ? req.query.produit : null;
  const colSlug = typeof req.query.collection === 'string' ? req.query.collection : null;

  if (prodSlugOrId) {
    const found = shop.products.find(
      (p) => p.slug === prodSlugOrId || p.id === prodSlugOrId,
    );
    if (found) {
      const img =
        found.imageUrl && found.imageUrl.startsWith('/')
          ? `${origin}${found.imageUrl}`
          : `${origin}/api/public/shops/${encodeURIComponent(shop.slug)}/og-image`;
      return {
        title: `${found.name} — ${shop.shopName}`,
        description:
          found.description?.slice(0, 155) ||
          `${found.name} à ${found.price} ${shop.currency}. Commandez en ligne chez ${shop.shopName}.`,
        imageUrl: img,
        pageUrl: `${pageUrl}?produit=${encodeURIComponent(prodSlugOrId)}`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: found.name,
          description: found.description || found.name,
          image: img,
          offers: {
            '@type': 'Offer',
            priceCurrency: 'XOF',
            price: found.price,
            availability: 'https://schema.org/InStock',
          },
        },
      };
    }
  }

  if (colSlug) {
    const col = shop.collections.find((c) => c.slug === colSlug);
    if (col) {
      return {
        title: `${col.title} — ${shop.shopName}`,
        description:
          col.description?.slice(0, 155) ||
          `Découvrez la collection ${col.title} chez ${shop.shopName}.`,
        imageUrl: `${origin}/api/public/shops/${encodeURIComponent(shop.slug)}/og-image`,
        pageUrl: `${pageUrl}?collection=${encodeURIComponent(colSlug)}`,
      };
    }
  }

  const count = shop.products.length;
  const description =
    count > 0
      ? `Découvrez ${count} article${count > 1 ? 's' : ''} chez ${shop.shopName} (${shop.city}) — Mode et accessoires livrés au Sénégal.`
      : `Découvrez la boutique ${shop.shopName} (${shop.city}) et commandez directement en ligne.`;

  return {
    title: `${shop.shopName} — Boutique en ligne | Kayma`,
    description,
    imageUrl: `${origin}/api/public/shops/${encodeURIComponent(shop.slug)}/og-image`,
    pageUrl,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Store',
      name: shop.shopName,
      url: pageUrl,
      image: `${origin}/api/public/shops/${encodeURIComponent(shop.slug)}/og-image`,
      ...(shop.whatsappNumber ? { telephone: shop.whatsappNumber } : {}),
    },
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));
  app.use('/shop-assets', express.static(path.resolve(__dirname, 'public/shop-assets')));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/ledger', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await getLedgerSnapshot(req.user!.uid, req.user!.email ?? '');
      res.json(snapshot);
    } catch (error) {
      handleApiError(res, error, 'Erreur lors du chargement du carnet.');
    }
  });

  app.get('/api/shop/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOwnerShopProfile(req.user!.uid, req.user!.email ?? '');
      res.json(profile);
    } catch (error) {
      handleApiError(res, error, 'Erreur lors du chargement du profil boutique.');
    }
  });

  app.patch('/api/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const profile = await updateShopProfile(req.user!.uid, req.user!.email ?? '', {
        ...(body.shopName !== undefined ? { shopName: String(body.shopName) } : {}),
        ...(body.shopSlug !== undefined
          ? { shopSlug: body.shopSlug === null ? null : String(body.shopSlug) }
          : {}),
        ...(body.shopWhatsapp !== undefined
          ? { shopWhatsapp: body.shopWhatsapp === null ? null : String(body.shopWhatsapp) }
          : {}),
        ...(body.shopLogoUrl !== undefined
          ? { shopLogoUrl: body.shopLogoUrl === null ? null : String(body.shopLogoUrl) }
          : {}),
        ...(body.faviconUrl !== undefined
          ? { faviconUrl: body.faviconUrl === null ? null : String(body.faviconUrl) }
          : {}),
        ...(body.shopAddress !== undefined
          ? { shopAddress: body.shopAddress === null ? null : String(body.shopAddress) }
          : {}),
        ...(typeof body.shopCity === 'string' ? { shopCity: body.shopCity } : {}),
        ...(typeof body.timezone === 'string' ? { timezone: body.timezone } : {}),
        ...(typeof body.shopLanguage === 'string' ? { shopLanguage: body.shopLanguage } : {}),
        ...(typeof body.primaryColor === 'string' ? { primaryColor: body.primaryColor } : {}),
        ...(typeof body.accentColor === 'string' ? { accentColor: body.accentColor } : {}),
        ...(typeof body.headingFont === 'string' ? { headingFont: body.headingFont } : {}),
        ...(typeof body.bodyFont === 'string' ? { bodyFont: body.bodyFont } : {}),
        ...(typeof body.announcementText === 'string'
          ? { announcementText: body.announcementText }
          : {}),
        ...(typeof body.openingMessage === 'string'
          ? { openingMessage: body.openingMessage }
          : {}),
        ...(typeof body.heroTitle === 'string' ? { heroTitle: body.heroTitle } : {}),
        ...(typeof body.heroSubtitle === 'string' ? { heroSubtitle: body.heroSubtitle } : {}),
        ...(body.heroImageUrl !== undefined
          ? { heroImageUrl: body.heroImageUrl === null ? null : String(body.heroImageUrl) }
          : {}),
        ...(typeof body.aboutTitle === 'string' ? { aboutTitle: body.aboutTitle } : {}),
        ...(typeof body.aboutText === 'string' ? { aboutText: body.aboutText } : {}),
        ...(body.aboutImageUrl !== undefined
          ? { aboutImageUrl: body.aboutImageUrl === null ? null : String(body.aboutImageUrl) }
          : {}),
        ...(body.instagramUrl !== undefined
          ? { instagramUrl: body.instagramUrl === null ? null : String(body.instagramUrl) }
          : {}),
        ...(body.facebookUrl !== undefined
          ? { facebookUrl: body.facebookUrl === null ? null : String(body.facebookUrl) }
          : {}),
        ...(body.tiktokUrl !== undefined
          ? { tiktokUrl: body.tiktokUrl === null ? null : String(body.tiktokUrl) }
          : {}),
        ...(body.freeDeliveryThreshold !== undefined
          ? {
              freeDeliveryThreshold:
                body.freeDeliveryThreshold === null || body.freeDeliveryThreshold === ''
                  ? null
                  : Number(body.freeDeliveryThreshold),
            }
          : {}),
        ...(body.expressEnabled !== undefined
          ? { expressEnabled: Boolean(body.expressEnabled) }
          : {}),
        ...(body.expressFee !== undefined ? { expressFee: Number(body.expressFee) } : {}),
        ...(typeof body.expressLabel === 'string' ? { expressLabel: body.expressLabel } : {}),
        ...(body.returnDays !== undefined ? { returnDays: Number(body.returnDays) } : {}),
        ...(body.policies !== undefined && typeof body.policies === 'object'
          ? { policies: body.policies }
          : {}),
        ...(typeof body.currency === 'string' ? { currency: body.currency } : {}),
        ...(typeof body.whatsappTemplate === 'string'
          ? { whatsappTemplate: body.whatsappTemplate }
          : {}),
      });
      res.json(profile);
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la mise à jour des paramètres.');
    }
  });

  app.get('/api/backup', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const [snapshot, collections, products, orders, zones, promoCodes] = await Promise.all([
        getLedgerSnapshot(uid, email),
        listOwnerCollections(uid, email),
        listOwnerProducts(uid, email),
        listOwnerOrders(uid, email),
        listDeliveryZones(uid, email),
        listDiscountCodes(uid, email),
      ]);
      res.json({
        exportedAt: new Date().toISOString(),
        ...snapshot,
        collections,
        products,
        orders,
        deliveryZones: zones,
        discountCodes: promoCodes,
      });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la création de la sauvegarde.');
    }
  });

  // Collections
  app.get('/api/collections', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await listOwnerCollections(req.user!.uid, req.user!.email ?? '');
      res.json({ collections: items });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors du chargement des collections.');
    }
  });

  app.post('/api/collections', requireAuth, async (req: AuthRequest, res) => {
    try {
      const collection = await createCollection(req.user!.uid, req.user!.email ?? '', {
        title: String(req.body?.title ?? ''),
        slug: typeof req.body?.slug === 'string' ? req.body.slug : undefined,
        description: req.body?.description != null ? String(req.body.description) : null,
        imageUrl: req.body?.imageUrl != null ? String(req.body.imageUrl) : null,
        sortOrder: req.body?.sortOrder != null ? Number(req.body.sortOrder) : 0,
        isPublished: req.body?.isPublished !== undefined ? Boolean(req.body.isPublished) : false,
      });
      res.status(201).json({ collection });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la création de la collection.');
    }
  });

  app.patch('/api/collections/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      const collection = await updateCollection(req.user!.uid, req.user!.email ?? '', id, {
        ...(req.body?.title !== undefined ? { title: String(req.body.title) } : {}),
        ...(req.body?.slug !== undefined ? { slug: String(req.body.slug) } : {}),
        ...(req.body?.description !== undefined
          ? { description: req.body.description != null ? String(req.body.description) : null }
          : {}),
        ...(req.body?.imageUrl !== undefined
          ? { imageUrl: req.body.imageUrl != null ? String(req.body.imageUrl) : null }
          : {}),
        ...(req.body?.sortOrder !== undefined ? { sortOrder: Number(req.body.sortOrder) } : {}),
        ...(req.body?.isPublished !== undefined
          ? { isPublished: Boolean(req.body.isPublished) }
          : {}),
      });
      res.json({ collection });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la modification de la collection.');
    }
  });

  app.delete('/api/collections/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await deleteCollection(req.user!.uid, req.user!.email ?? '', String(req.params.id ?? ''));
      res.json({ ok: true });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la suppression de la collection.');
    }
  });

  // Products & Variants
  app.get('/api/products', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await listOwnerProducts(req.user!.uid, req.user!.email ?? '');
      res.json({ products: items });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors du chargement des produits.');
    }
  });

  app.post('/api/products', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const product = await createProduct(req.user!.uid, req.user!.email ?? '', {
        name: String(body.name ?? ''),
        description: body.description != null ? String(body.description) : null,
        price: Number(body.price),
        imageUrl: body.imageUrl != null ? String(body.imageUrl) : null,
        images: Array.isArray(body.images) ? body.images : undefined,
        collectionId: body.collectionId != null ? String(body.collectionId) : null,
        productType: body.productType === 'dropshipping' ? 'dropshipping' : 'stock',
        trackStock: body.trackStock !== undefined ? Boolean(body.trackStock) : false,
        stockQty: body.stockQty != null ? Number(body.stockQty) : null,
        isAvailable: body.isAvailable !== undefined ? Boolean(body.isAvailable) : true,
        isPublished: body.isPublished !== undefined ? Boolean(body.isPublished) : false,
        sellingPoints: body.sellingPoints,
        supplierName: body.supplierName != null ? String(body.supplierName) : null,
        supplierUrl: body.supplierUrl != null ? String(body.supplierUrl) : null,
        supplierPrice: body.supplierPrice != null ? Number(body.supplierPrice) : null,
        supplierDeliveryDays:
          body.supplierDeliveryDays != null ? Number(body.supplierDeliveryDays) : undefined,
        variants: Array.isArray(body.variants) ? body.variants : undefined,
      });
      res.status(201).json({ product });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de l’ajout du produit.');
    }
  });

  app.patch('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      const body = req.body ?? {};
      const product = await updateProduct(req.user!.uid, req.user!.email ?? '', id, {
        ...(body.name !== undefined ? { name: String(body.name) } : {}),
        ...(body.description !== undefined
          ? { description: body.description != null ? String(body.description) : null }
          : {}),
        ...(body.price !== undefined ? { price: Number(body.price) } : {}),
        ...(body.imageUrl !== undefined
          ? { imageUrl: body.imageUrl != null ? String(body.imageUrl) : null }
          : {}),
        ...(Array.isArray(body.images) ? { images: body.images } : {}),
        ...(body.collectionId !== undefined
          ? { collectionId: body.collectionId != null ? String(body.collectionId) : null }
          : {}),
        ...(body.productType !== undefined
          ? { productType: body.productType === 'dropshipping' ? 'dropshipping' : 'stock' }
          : {}),
        ...(body.trackStock !== undefined ? { trackStock: Boolean(body.trackStock) } : {}),
        ...(body.stockQty !== undefined
          ? { stockQty: body.stockQty != null ? Number(body.stockQty) : null }
          : {}),
        ...(body.isAvailable !== undefined ? { isAvailable: Boolean(body.isAvailable) } : {}),
        ...(body.isPublished !== undefined ? { isPublished: Boolean(body.isPublished) } : {}),
        ...(body.sellingPoints !== undefined ? { sellingPoints: body.sellingPoints } : {}),
        ...(body.supplierName !== undefined
          ? { supplierName: body.supplierName != null ? String(body.supplierName) : null }
          : {}),
        ...(body.supplierUrl !== undefined
          ? { supplierUrl: body.supplierUrl != null ? String(body.supplierUrl) : null }
          : {}),
        ...(body.supplierPrice !== undefined
          ? { supplierPrice: body.supplierPrice != null ? Number(body.supplierPrice) : null }
          : {}),
        ...(body.supplierDeliveryDays !== undefined
          ? { supplierDeliveryDays: Number(body.supplierDeliveryDays) }
          : {}),
        ...(Array.isArray(body.variants) ? { variants: body.variants } : {}),
      });
      res.json({ product });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la modification du produit.');
    }
  });

  app.delete('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      await deleteProduct(req.user!.uid, req.user!.email ?? '', id);
      res.json({ ok: true });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la suppression du produit.');
    }
  });

  app.post('/api/shop/publish-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      const result = await publishAllCatalog(req.user!.uid, req.user!.email ?? '');
      res.json(result);
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la publication du catalogue.');
    }
  });

  app.post('/api/shop/initialize-starter', requireAuth, async (req: AuthRequest, res) => {
    try {
      const result = await initializeStarterCatalog(req.user!.uid, req.user!.email ?? '');
      res.json(result);
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de l’initialisation des exemples.');
    }
  });

  // Delivery Zones
  app.get('/api/delivery-zones', requireAuth, async (req: AuthRequest, res) => {
    try {
      const zones = await listDeliveryZones(req.user!.uid, req.user!.email ?? '');
      res.json({ zones });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors du chargement des zones de livraison.');
    }
  });

  app.post('/api/delivery-zones', requireAuth, async (req: AuthRequest, res) => {
    try {
      const zone = await createDeliveryZone(req.user!.uid, req.user!.email ?? '', {
        name: String(req.body?.name ?? ''),
        fee: Number(req.body?.fee ?? 0),
        minDays: Number(req.body?.minDays ?? 1),
        maxDays: Number(req.body?.maxDays ?? 3),
        isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : true,
      });
      res.status(201).json({ zone });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la création de la zone.');
    }
  });

  app.patch('/api/delivery-zones/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const zone = await updateDeliveryZone(
        req.user!.uid,
        req.user!.email ?? '',
        String(req.params.id ?? ''),
        req.body ?? {},
      );
      res.json({ zone });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la modification de la zone.');
    }
  });

  app.delete('/api/delivery-zones/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await deleteDeliveryZone(req.user!.uid, req.user!.email ?? '', String(req.params.id ?? ''));
      res.json({ ok: true });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la suppression de la zone.');
    }
  });

  // Discount Codes
  app.get('/api/discount-codes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const codes = await listDiscountCodes(req.user!.uid, req.user!.email ?? '');
      res.json({ codes });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors du chargement des codes promo.');
    }
  });

  app.post('/api/discount-codes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const code = await createDiscountCode(req.user!.uid, req.user!.email ?? '', {
        code: String(req.body?.code ?? ''),
        discountType: req.body?.discountType === 'fixed' ? 'fixed' : 'percentage',
        value: Number(req.body?.value ?? 0),
        startsAt: typeof req.body?.startsAt === 'string' ? req.body.startsAt : undefined,
        expiresAt: req.body?.expiresAt ? String(req.body.expiresAt) : null,
        maxUses: req.body?.maxUses != null ? Number(req.body.maxUses) : null,
        isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : true,
      });
      res.status(201).json({ code });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la création du code promo.');
    }
  });

  app.patch('/api/discount-codes/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const code = await toggleDiscountCode(
        req.user!.uid,
        req.user!.email ?? '',
        String(req.params.id ?? ''),
        Boolean(req.body?.isActive),
      );
      res.json({ code });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la mise à jour du code promo.');
    }
  });

  app.delete('/api/discount-codes/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await deleteDiscountCode(req.user!.uid, req.user!.email ?? '', String(req.params.id ?? ''));
      res.json({ ok: true });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la suppression du code promo.');
    }
  });

  // Orders
  app.get('/api/orders', requireAuth, async (req: AuthRequest, res) => {
    try {
      const orders = await listOwnerOrders(req.user!.uid, req.user!.email ?? '');
      res.json({ orders });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors du chargement des commandes.');
    }
  });

  app.patch('/api/orders/:id/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const order = await updateShopOrderStatus(
        req.user!.uid,
        req.user!.email ?? '',
        String(req.params.id ?? ''),
        String(req.body?.status ?? ''),
      );
      res.json({ order });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la mise à jour du statut.');
    }
  });

  app.post('/api/orders/:id/convert', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      const action = String(req.body?.action ?? '') as 'debt' | 'payment' | 'dismiss';
      const result = await convertShopOrder(req.user!.uid, req.user!.email ?? '', id, action);
      res.json(result);
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la conversion de la commande.');
    }
  });

  // Public storefront endpoints (no login required, strictly zero supplier data)
  app.get('/api/public/shops/:slug', async (req, res) => {
    try {
      const slug = String(req.params.slug ?? '');
      const shop = await getPublicShopBySlug(slug);
      if (!shop) {
        res.status(404).json({ error: 'Boutique introuvable.' });
        return;
      }
      res.json(shop);
    } catch (error) {
      handleApiError(res, error, 'Erreur lors du chargement de la boutique.');
    }
  });

  app.get('/api/public/shops/:slug/og-image', async (req, res) => {
    try {
      const slug = String(req.params.slug ?? '');
      const shop = await getPublicShopBySlug(slug);
      const candidate =
        shop?.logoUrl ||
        shop?.heroImageUrl ||
        shop?.products.find((p) => Boolean(p.imageUrl))?.imageUrl ||
        null;

      if (candidate) {
        const match = candidate.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
        if (match) {
          const subtype = match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase();
          const buffer = Buffer.from(match[2], 'base64');
          res.setHeader('Content-Type', `image/${subtype}`);
          res.setHeader('Cache-Control', 'public, max-age=300');
          res.send(buffer);
          return;
        }
        if (/^\/shop-assets\/[a-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(candidate)) {
          res.setHeader('Cache-Control', 'public, max-age=300');
          res.sendFile(path.resolve(__dirname, 'public', candidate.replace(/^\//, '')));
          return;
        }
        if (/^https:\/\//i.test(candidate)) {
          res.redirect(302, candidate);
          return;
        }
      }

      const fallbackPath = path.resolve(__dirname, 'public/pwa-512x512.png');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.sendFile(fallbackPath);
    } catch (error) {
      console.error('OG image failed:', error);
      const fallbackPath = path.resolve(__dirname, 'public/pwa-512x512.png');
      res.sendFile(fallbackPath);
    }
  });

  app.post('/api/public/shops/:slug/validate-promo', async (req, res) => {
    try {
      const slug = String(req.params.slug ?? '');
      const result = await validatePublicPromoCode(
        slug,
        String(req.body?.code ?? ''),
        Number(req.body?.subtotal ?? 0),
      );
      res.json(result);
    } catch (error) {
      handleApiError(res, error, 'Code promo invalide.');
    }
  });

  app.post('/api/public/shops/:slug/orders', async (req, res) => {
    try {
      const slug = String(req.params.slug ?? '');
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      const order = await createPublicShopOrder(
        slug,
        {
          items: Array.isArray(req.body?.items) ? req.body.items : undefined,
          productId: typeof req.body?.productId === 'string' ? req.body.productId : undefined,
          quantity: req.body?.quantity != null ? Number(req.body.quantity) : undefined,
          customerName: String(req.body?.customerName ?? ''),
          customerWhatsapp: String(req.body?.customerWhatsapp ?? ''),
          customerCity:
            typeof req.body?.customerCity === 'string' ? req.body.customerCity : undefined,
          customerQuartier:
            typeof req.body?.customerQuartier === 'string' ? req.body.customerQuartier : undefined,
          customerAddress:
            typeof req.body?.customerAddress === 'string' ? req.body.customerAddress : undefined,
          deliveryZoneId:
            typeof req.body?.deliveryZoneId === 'string' ? req.body.deliveryZoneId : null,
          isExpress: Boolean(req.body?.isExpress),
          paymentMethod:
            typeof req.body?.paymentMethod === 'string'
              ? req.body.paymentMethod
              : 'paiement_livraison',
          discountCode:
            typeof req.body?.discountCode === 'string' ? req.body.discountCode : null,
          privacyAccepted: Boolean(req.body?.privacyAccepted),
          notes: typeof req.body?.notes === 'string' ? req.body.notes : null,
          honeypot: typeof req.body?.honeypot === 'string' ? req.body.honeypot : undefined,
          website: typeof req.body?.website === 'string' ? req.body.website : undefined,
        },
        clientIp,
      );
      res.status(201).json({ order });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de l’envoi de la commande.');
    }
  });

  app.post('/api/customers', requireAuth, async (req: AuthRequest, res) => {
    try {
      const customer = await createCustomer(req.user!.uid, req.user!.email ?? '', {
        id: typeof req.body?.id === 'string' ? req.body.id : undefined,
        name: String(req.body?.name ?? ''),
        whatsappNumber: String(req.body?.whatsappNumber ?? ''),
        address: req.body?.address != null ? String(req.body.address) : null,
        note: req.body?.note != null ? String(req.body.note) : null,
        createdAt: typeof req.body?.createdAt === 'string' ? req.body.createdAt : undefined,
      });
      res.status(201).json({ customer });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la création du client.');
    }
  });

  app.patch('/api/customers/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      const customer = await updateCustomer(req.user!.uid, req.user!.email ?? '', id, {
        name: String(req.body?.name ?? ''),
        whatsappNumber: String(req.body?.whatsappNumber ?? ''),
        address: req.body?.address != null ? String(req.body.address) : null,
        note: req.body?.note != null ? String(req.body.note) : null,
      });
      res.json({ customer });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la modification du client.');
    }
  });

  app.delete('/api/customers/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      await deleteCustomer(req.user!.uid, req.user!.email ?? '', id);
      res.json({ ok: true });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la suppression du client.');
    }
  });

  app.post('/api/transactions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const transaction = await createTransaction(req.user!.uid, req.user!.email ?? '', {
        id: typeof req.body?.id === 'string' ? req.body.id : undefined,
        customerId: typeof req.body?.customerId === 'string' ? req.body.customerId : null,
        type: String(req.body?.type ?? ''),
        paymentMethod:
          typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod : 'especes',
        amount: Number(req.body?.amount),
        note: req.body?.note != null ? String(req.body.note) : null,
        transactionDate:
          typeof req.body?.transactionDate === 'string' ? req.body.transactionDate : undefined,
        createdAt: typeof req.body?.createdAt === 'string' ? req.body.createdAt : undefined,
      });
      res.status(201).json({ transaction });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de l’enregistrement de l’opération.');
    }
  });

  app.patch('/api/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      const transaction = await updateTransaction(req.user!.uid, req.user!.email ?? '', id, {
        customerId: typeof req.body?.customerId === 'string' ? req.body.customerId : null,
        type: String(req.body?.type ?? ''),
        paymentMethod:
          typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod : 'especes',
        amount: Number(req.body?.amount),
        note: req.body?.note != null ? String(req.body.note) : null,
        transactionDate:
          typeof req.body?.transactionDate === 'string' ? req.body.transactionDate : undefined,
      });
      res.json({ transaction });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la modification de l’opération.');
    }
  });

  app.delete('/api/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id ?? '');
      await deleteTransaction(req.user!.uid, req.user!.email ?? '', id);
      res.json({ ok: true });
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la suppression de l’opération.');
    }
  });

  app.post('/api/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const operations = Array.isArray(req.body?.operations)
        ? (req.body.operations as SyncOperation[])
        : [];
      const snapshot = await applySyncBatch(
        req.user!.uid,
        req.user!.email ?? '',
        operations,
      );
      res.json(snapshot);
    } catch (error) {
      handleApiError(res, error, 'Erreur lors de la synchronisation hors-ligne.');
    }
  });

  app.get('/api/reports', requireAuth, async (req: AuthRequest, res) => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const thirtyDaysAgo = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
      const startDate =
        typeof req.query.startDate === 'string' && req.query.startDate
          ? req.query.startDate
          : thirtyDaysAgo;
      const endDate =
        typeof req.query.endDate === 'string' && req.query.endDate
          ? req.query.endDate
          : today;

      const report = await getReportingData(req.user!.uid, req.user!.email ?? '', {
        startDate,
        endDate,
      });
      res.json(report);
    } catch (error) {
      handleApiError(res, error, 'Erreur lors du chargement des rapports.');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // HMR is disabled in this environment; serve a no-op /@vite/client so Vite does not
    // attempt a WebSocket connection to port 24678 behind the Cloud Run proxy.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript; charset=utf-8').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) {
  return url;
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    decline: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export class ErrorOverlay {}
`);
    });

    // Inject shop-specific Open Graph metadata on public /boutique/:slug pages
    app.get('/boutique/:slug', async (req, res, next) => {
      try {
        const slug = String(req.params.slug ?? '');
        const rawHtml = await fs.readFile(path.resolve(__dirname, 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const meta = await buildShopHtmlMeta(req, slug);
        const finalHtml = injectShopSeoHtml(transformed, meta);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(finalHtml);
      } catch (error) {
        next(error);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));

    app.get('/boutique/:slug', async (req, res) => {
      try {
        const slug = String(req.params.slug ?? '');
        const rawHtml = await fs.readFile(path.join(distDir, 'index.html'), 'utf-8');
        const meta = await buildShopHtmlMeta(req, slug);
        const finalHtml = injectShopSeoHtml(rawHtml, meta);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(finalHtml);
      } catch {
        res.sendFile(path.join(distDir, 'index.html'));
      }
    });

    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kayma server listening on http://0.0.0.0:${PORT}`);
  });
}

function handleApiError(res: express.Response, error: unknown, fallbackMessage: string) {
  if (error instanceof ConflictError) {
    res.status(409).json({ error: error.message });
    return;
  }
  if (error instanceof ValidationError) {
    res.status(400).json({ error: error.message });
    return;
  }
  console.error(fallbackMessage, error);
  const message = error instanceof Error ? error.message : fallbackMessage;
  res.status(500).json({ error: message });
}

startServer().catch((error) => {
  console.error('Fatal server startup error:', error);
  process.exit(1);
});

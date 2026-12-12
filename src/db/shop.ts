import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  DEFAULT_DELIVERY_ZONES,
  DEFAULT_SELLING_POINTS,
  getDefaultPolicies,
  STARTER_COLLECTIONS,
  STARTER_PRODUCTS,
  STOREFRONT_ORDER_STATUSES,
  type OrderStatus,
  type ProductType,
  type SellingPoints,
  type ShopPolicies,
} from '../lib/shopDefaults.ts';
import { db } from './index.ts';
import {
  getOrCreateUser,
  ValidationError,
  validateCustomerName,
  validatePhoneNumber,
  validateShopName,
} from './ledger.ts';
import {
  collections,
  customers,
  deliveryZones,
  discountCodes,
  products,
  productVariants,
  shopOrderItems,
  shopOrders,
  transactions,
  users,
} from './schema.ts';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const RESERVED_SLUGS = new Set([
  'api',
  'boutique',
  'admin',
  'login',
  'auth',
  'settings',
  'parametres',
  'rapports',
  'clients',
  'produits',
  'kayma',
]);

// Simple in-memory per-IP rate limiter for public order creation (10 req / 10 min)
const orderRateBucket = new Map<string, number[]>();
const ORDER_RATE_WINDOW_MS = 10 * 60 * 1000;
const ORDER_RATE_MAX = 10;

function checkOrderRateLimit(ipKey: string) {
  const now = Date.now();
  const timestamps = (orderRateBucket.get(ipKey) ?? []).filter(
    (ts) => now - ts < ORDER_RATE_WINDOW_MS,
  );
  if (timestamps.length >= ORDER_RATE_MAX) {
    throw new ValidationError(
      'Trop de tentatives récentes. Veuillez patienter quelques minutes avant de recommander.',
    );
  }
  timestamps.push(now);
  orderRateBucket.set(ipKey, timestamps);
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export function normalizeSlugInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function validateShopSlug(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  const normalized = normalizeSlugInput(trimmed);
  if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(normalized)) {
    throw new ValidationError(
      'Le lien de boutique doit contenir entre 3 et 50 caractères (lettres minuscules, chiffres et tirets).',
    );
  }
  if (RESERVED_SLUGS.has(normalized)) {
    throw new ValidationError('Ce lien est réservé. Veuillez choisir un autre nom.');
  }
  return normalized;
}

export function validateImageUrl(raw: string | null | undefined, maxChars = 600_000): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.length > maxChars) {
    throw new ValidationError('L’image est trop lourde. Veuillez choisir une photo plus légère.');
  }

  const isAllowedDataUrl =
    /^data:image\/(jpeg|jpg|png|webp|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/i.test(
      trimmed,
    );
  const isHttpsUrl = /^https:\/\/[^\s]+$/i.test(trimmed);
  const isLocalShopAsset = /^\/shop-assets\/[a-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(trimmed);

  if (!isAllowedDataUrl && !isHttpsUrl && !isLocalShopAsset) {
    throw new ValidationError('Format d’image non pris en charge (JPG, PNG ou WebP uniquement).');
  }

  return trimmed;
}

function validateHexColor(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!/^#[0-9a-f]{6}$/i.test(trimmed)) {
    throw new ValidationError('Couleur hexadécimale invalide (exemple : #059669).');
  }
  return trimmed;
}

function validateOptionalHttpsUrl(raw: string | null | undefined, label = 'Lien'): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    throw new ValidationError(`${label} invalide (doit commencer par https://).`);
  }
  return trimmed.slice(0, 300);
}

function parseImagesJson(imagesJson: string | null | undefined, fallbackImage: string | null): string[] {
  const out: string[] = [];
  if (imagesJson) {
    try {
      const parsed = JSON.parse(imagesJson);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string' && item.trim()) {
            out.push(item.trim());
          }
        }
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  if (fallbackImage && !out.includes(fallbackImage)) {
    out.unshift(fallbackImage);
  }
  return out;
}

function parseSellingPoints(raw: string | null | undefined): SellingPoints {
  if (!raw) return { ...DEFAULT_SELLING_POINTS };
  try {
    const parsed = JSON.parse(raw) as Partial<SellingPoints>;
    return {
      fabrication: parsed.fabrication?.trim() || DEFAULT_SELLING_POINTS.fabrication,
      materiaux: parsed.materiaux?.trim() || DEFAULT_SELLING_POINTS.materiaux,
      engagement: parsed.engagement?.trim() || DEFAULT_SELLING_POINTS.engagement,
      style: parsed.style?.trim() || DEFAULT_SELLING_POINTS.style,
    };
  } catch {
    return { ...DEFAULT_SELLING_POINTS };
  }
}

function parsePolicies(
  raw: string | null | undefined,
  owner: {
    shopName: string;
    shopCity?: string | null;
    shopAddress?: string | null;
    shopWhatsapp?: string | null;
    returnDays?: number | null;
  },
): ShopPolicies {
  const defaults = getDefaultPolicies({
    shopName: owner.shopName,
    city: owner.shopCity,
    address: owner.shopAddress,
    whatsapp: owner.shopWhatsapp,
    returnDays: owner.returnDays,
  });
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<ShopPolicies>;
    return {
      cgv: parsed.cgv?.trim() || defaults.cgv,
      mentions_legales: parsed.mentions_legales?.trim() || defaults.mentions_legales,
      confidentialite: parsed.confidentialite?.trim() || defaults.confidentialite,
      livraison: parsed.livraison?.trim() || defaults.livraison,
      retours: parsed.retours?.trim() || defaults.retours,
    };
  } catch {
    return defaults;
  }
}

export async function getOwnerShopProfile(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  return {
    shopName: user.shopName,
    shopSlug: user.shopSlug,
    shopWhatsapp: user.shopWhatsapp,
    shopLogoUrl: user.shopLogoUrl,
    shopAddress: user.shopAddress,
    shopCity: user.shopCity,
    timezone: user.timezone,
    shopLanguage: user.shopLanguage,
    faviconUrl: user.faviconUrl,
    primaryColor: user.primaryColor,
    accentColor: user.accentColor,
    headingFont: user.headingFont,
    bodyFont: user.bodyFont,
    announcementText: user.announcementText,
    openingMessage: user.openingMessage,
    heroTitle: user.heroTitle,
    heroSubtitle: user.heroSubtitle,
    heroImageUrl: user.heroImageUrl || '/shop-assets/hero-mode.jpg',
    aboutTitle: user.aboutTitle,
    aboutText: user.aboutText,
    aboutImageUrl: user.aboutImageUrl || '/shop-assets/atelier-dakar.jpg',
    instagramUrl: user.instagramUrl,
    facebookUrl: user.facebookUrl,
    tiktokUrl: user.tiktokUrl,
    freeDeliveryThreshold: user.freeDeliveryThreshold,
    expressEnabled: user.expressEnabled,
    expressFee: user.expressFee,
    expressLabel: user.expressLabel,
    returnDays: user.returnDays,
    policies: parsePolicies(user.policiesJson, user),
    currency: user.currency,
    whatsappTemplate: user.whatsappTemplate,
  };
}

export async function updateShopProfile(
  uid: string,
  email: string,
  input: {
    shopName?: string;
    shopSlug?: string | null;
    shopWhatsapp?: string | null;
    shopLogoUrl?: string | null;
    shopAddress?: string | null;
    shopCity?: string;
    timezone?: string;
    shopLanguage?: string;
    faviconUrl?: string | null;
    primaryColor?: string;
    accentColor?: string;
    headingFont?: string;
    bodyFont?: string;
    announcementText?: string;
    openingMessage?: string;
    heroTitle?: string;
    heroSubtitle?: string;
    heroImageUrl?: string | null;
    aboutTitle?: string;
    aboutText?: string;
    aboutImageUrl?: string | null;
    instagramUrl?: string | null;
    facebookUrl?: string | null;
    tiktokUrl?: string | null;
    freeDeliveryThreshold?: number | null;
    expressEnabled?: boolean;
    expressFee?: number;
    expressLabel?: string;
    returnDays?: number;
    policies?: Partial<ShopPolicies>;
    currency?: string;
    whatsappTemplate?: string;
  },
) {
  const user = await getOrCreateUser(uid, email);
  const shopName =
    input.shopName !== undefined ? validateShopName(input.shopName) : user.shopName;

  const nextSlug =
    input.shopSlug !== undefined ? validateShopSlug(input.shopSlug) : user.shopSlug;

  let nextWhatsapp = user.shopWhatsapp;
  if (input.shopWhatsapp !== undefined) {
    const rawWa = input.shopWhatsapp ? input.shopWhatsapp.trim() : '';
    nextWhatsapp = rawWa ? validatePhoneNumber(rawWa) : null;
  }

  const nextLogoUrl =
    input.shopLogoUrl !== undefined
      ? validateImageUrl(input.shopLogoUrl, 300_000)
      : user.shopLogoUrl;

  const nextFaviconUrl =
    input.faviconUrl !== undefined
      ? validateImageUrl(input.faviconUrl, 150_000)
      : user.faviconUrl;

  const nextHeroImageUrl =
    input.heroImageUrl !== undefined
      ? validateImageUrl(input.heroImageUrl, 450_000)
      : user.heroImageUrl;

  const nextAboutImageUrl =
    input.aboutImageUrl !== undefined
      ? validateImageUrl(input.aboutImageUrl, 450_000)
      : user.aboutImageUrl;

  const nextAddress =
    input.shopAddress !== undefined
      ? input.shopAddress?.trim()
        ? input.shopAddress.trim().slice(0, 180)
        : null
      : user.shopAddress;

  const nextCity =
    input.shopCity !== undefined
      ? input.shopCity.trim().slice(0, 80) || 'Dakar'
      : user.shopCity;

  const nextCurrency =
    input.currency !== undefined
      ? input.currency.trim().slice(0, 10) || 'FCFA'
      : user.currency;

  const nextTemplate =
    input.whatsappTemplate !== undefined
      ? input.whatsappTemplate.trim().slice(0, 400) ||
        'Bonjour [Nom], petit rappel : vous avez un solde de [Montant] chez [Boutique]. Merci !'
      : user.whatsappTemplate;

  const nextPrimaryColor =
    input.primaryColor !== undefined
      ? validateHexColor(input.primaryColor, '#059669')
      : user.primaryColor;

  const nextAccentColor =
    input.accentColor !== undefined
      ? validateHexColor(input.accentColor, '#C59B27')
      : user.accentColor;

  const allowedHeadings = ['Playfair Display', 'Cormorant Garamond', 'Plus Jakarta Sans'];
  const nextHeadingFont =
    input.headingFont !== undefined && allowedHeadings.includes(input.headingFont)
      ? input.headingFont
      : user.headingFont;

  const allowedBodies = ['Plus Jakarta Sans', 'DM Sans'];
  const nextBodyFont =
    input.bodyFont !== undefined && allowedBodies.includes(input.bodyFont)
      ? input.bodyFont
      : user.bodyFont;

  const nextFreeThreshold =
    input.freeDeliveryThreshold !== undefined
      ? input.freeDeliveryThreshold === null || input.freeDeliveryThreshold <= 0
        ? null
        : Math.round(Number(input.freeDeliveryThreshold))
      : user.freeDeliveryThreshold;

  const nextExpressEnabled =
    input.expressEnabled !== undefined ? Boolean(input.expressEnabled) : user.expressEnabled;

  const nextExpressFee =
    input.expressFee !== undefined
      ? Math.max(0, Math.round(Number(input.expressFee) || 0))
      : user.expressFee;

  const nextReturnDays =
    input.returnDays !== undefined
      ? Math.min(90, Math.max(1, Math.round(Number(input.returnDays) || 7)))
      : user.returnDays;

  let nextPoliciesJson = user.policiesJson;
  if (input.policies !== undefined) {
    const currentPolicies = parsePolicies(user.policiesJson, {
      shopName,
      shopCity: nextCity,
      shopAddress: nextAddress,
      shopWhatsapp: nextWhatsapp,
      returnDays: nextReturnDays,
    });
    const mergedPolicies: ShopPolicies = {
      cgv: input.policies.cgv?.trim().slice(0, 6000) || currentPolicies.cgv,
      mentions_legales:
        input.policies.mentions_legales?.trim().slice(0, 6000) ||
        currentPolicies.mentions_legales,
      confidentialite:
        input.policies.confidentialite?.trim().slice(0, 6000) ||
        currentPolicies.confidentialite,
      livraison:
        input.policies.livraison?.trim().slice(0, 6000) || currentPolicies.livraison,
      retours: input.policies.retours?.trim().slice(0, 6000) || currentPolicies.retours,
    };
    nextPoliciesJson = JSON.stringify(mergedPolicies);
  }

  if (nextSlug) {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.shopSlug, nextSlug));
    if (existing.some((row) => row.id !== user.id)) {
      throw new ConflictError('Ce lien de boutique est déjà utilisé. Choisissez-en un autre.');
    }
  }

  try {
    await db
      .update(users)
      .set({
        shopName,
        shopSlug: nextSlug,
        shopWhatsapp: nextWhatsapp,
        shopLogoUrl: nextLogoUrl,
        faviconUrl: nextFaviconUrl,
        shopAddress: nextAddress,
        shopCity: nextCity,
        timezone:
          input.timezone !== undefined
            ? input.timezone.trim().slice(0, 60) || 'Africa/Dakar'
            : user.timezone,
        shopLanguage:
          input.shopLanguage !== undefined
            ? input.shopLanguage.trim().slice(0, 10) || 'fr'
            : user.shopLanguage,
        primaryColor: nextPrimaryColor,
        accentColor: nextAccentColor,
        headingFont: nextHeadingFont,
        bodyFont: nextBodyFont,
        announcementText:
          input.announcementText !== undefined
            ? input.announcementText.trim().slice(0, 140) ||
              'Livraison rapide, paiement à la livraison possible'
            : user.announcementText,
        openingMessage:
          input.openingMessage !== undefined
            ? input.openingMessage.trim().slice(0, 200) || user.openingMessage
            : user.openingMessage,
        heroTitle:
          input.heroTitle !== undefined
            ? input.heroTitle.trim().slice(0, 120) || user.heroTitle
            : user.heroTitle,
        heroSubtitle:
          input.heroSubtitle !== undefined
            ? input.heroSubtitle.trim().slice(0, 240) || user.heroSubtitle
            : user.heroSubtitle,
        heroImageUrl: nextHeroImageUrl,
        aboutTitle:
          input.aboutTitle !== undefined
            ? input.aboutTitle.trim().slice(0, 100) || user.aboutTitle
            : user.aboutTitle,
        aboutText:
          input.aboutText !== undefined
            ? input.aboutText.trim().slice(0, 1000) || user.aboutText
            : user.aboutText,
        aboutImageUrl: nextAboutImageUrl,
        instagramUrl:
          input.instagramUrl !== undefined
            ? validateOptionalHttpsUrl(input.instagramUrl, 'Lien Instagram')
            : user.instagramUrl,
        facebookUrl:
          input.facebookUrl !== undefined
            ? validateOptionalHttpsUrl(input.facebookUrl, 'Lien Facebook')
            : user.facebookUrl,
        tiktokUrl:
          input.tiktokUrl !== undefined
            ? validateOptionalHttpsUrl(input.tiktokUrl, 'Lien TikTok')
            : user.tiktokUrl,
        freeDeliveryThreshold: nextFreeThreshold,
        expressEnabled: nextExpressEnabled,
        expressFee: nextExpressFee,
        expressLabel:
          input.expressLabel !== undefined
            ? input.expressLabel.trim().slice(0, 100) || user.expressLabel
            : user.expressLabel,
        returnDays: nextReturnDays,
        policiesJson: nextPoliciesJson,
        currency: nextCurrency,
        whatsappTemplate: nextTemplate,
      })
      .where(eq(users.id, user.id));

    return getOwnerShopProfile(uid, email);
  } catch (error) {
    if (error instanceof ConflictError || error instanceof ValidationError) throw error;
    const code = (error as { code?: string })?.code;
    if (code === '23505') {
      throw new ConflictError('Ce lien de boutique est déjà utilisé. Choisissez-en un autre.');
    }
    console.error('Shop profile update failed:', error);
    throw new Error('Impossible d’enregistrer les paramètres de la boutique.', { cause: error });
  }
}

// ---------- COLLECTIONS ----------

export async function listOwnerCollections(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  return db
    .select({
      id: collections.id,
      title: collections.title,
      slug: collections.slug,
      description: collections.description,
      imageUrl: collections.imageUrl,
      sortOrder: collections.sortOrder,
      isPublished: collections.isPublished,
      createdAt: collections.createdAt,
    })
    .from(collections)
    .where(eq(collections.userId, user.id))
    .orderBy(asc(collections.sortOrder), desc(collections.createdAt));
}

export async function createCollection(
  uid: string,
  email: string,
  input: {
    title: string;
    slug?: string;
    description?: string | null;
    imageUrl?: string | null;
    sortOrder?: number;
    isPublished?: boolean;
  },
) {
  const user = await getOrCreateUser(uid, email);
  const title = String(input.title ?? '').trim();
  if (title.length < 2 || title.length > 80) {
    throw new ValidationError('Le nom de la collection doit contenir entre 2 et 80 caractères.');
  }

  const slug = normalizeSlugInput(input.slug?.trim() || title);
  if (slug.length < 2) {
    throw new ValidationError('Le slug de la collection est invalide.');
  }

  const existing = await db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.userId, user.id), eq(collections.slug, slug)));
  if (existing.length > 0) {
    throw new ConflictError('Une collection avec ce nom ou slug existe déjà.');
  }

  const imageUrl = validateImageUrl(input.imageUrl, 450_000);
  const description = input.description?.trim() ? input.description.trim().slice(0, 400) : null;
  const sortOrder = Number.isInteger(Number(input.sortOrder)) ? Number(input.sortOrder) : 0;
  const isPublished = input.isPublished !== undefined ? Boolean(input.isPublished) : false;

  const inserted = await db
    .insert(collections)
    .values({
      userId: user.id,
      title,
      slug,
      description,
      imageUrl,
      sortOrder,
      isPublished,
    })
    .returning();

  return inserted[0];
}

export async function updateCollection(
  uid: string,
  email: string,
  collectionId: string,
  input: {
    title?: string;
    slug?: string;
    description?: string | null;
    imageUrl?: string | null;
    sortOrder?: number;
    isPublished?: boolean;
  },
) {
  if (!UUID_REGEX.test(collectionId)) {
    throw new ValidationError('Identifiant de collection invalide.');
  }
  const user = await getOrCreateUser(uid, email);
  const rows = await db
    .select()
    .from(collections)
    .where(and(eq(collections.id, collectionId), eq(collections.userId, user.id)));

  if (rows.length === 0) {
    throw new ValidationError('Collection introuvable.');
  }
  const existing = rows[0];

  const title = input.title !== undefined ? String(input.title).trim() : existing.title;
  if (title.length < 2 || title.length > 80) {
    throw new ValidationError('Le nom de la collection doit contenir entre 2 et 80 caractères.');
  }
  const slug =
    input.slug !== undefined ? normalizeSlugInput(input.slug) || existing.slug : existing.slug;

  const conflict = await db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.userId, user.id), eq(collections.slug, slug)));
  if (conflict.some((row) => row.id !== collectionId)) {
    throw new ConflictError('Une autre collection utilise déjà ce slug.');
  }

  const updated = await db
    .update(collections)
    .set({
      title,
      slug,
      description:
        input.description !== undefined
          ? input.description?.trim()
            ? input.description.trim().slice(0, 400)
            : null
          : existing.description,
      imageUrl:
        input.imageUrl !== undefined
          ? validateImageUrl(input.imageUrl, 450_000)
          : existing.imageUrl,
      sortOrder:
        input.sortOrder !== undefined ? Math.round(Number(input.sortOrder) || 0) : existing.sortOrder,
      isPublished:
        input.isPublished !== undefined ? Boolean(input.isPublished) : existing.isPublished,
    })
    .where(and(eq(collections.id, collectionId), eq(collections.userId, user.id)))
    .returning();

  return updated[0];
}

export async function deleteCollection(uid: string, email: string, collectionId: string) {
  if (!UUID_REGEX.test(collectionId)) {
    throw new ValidationError('Identifiant de collection invalide.');
  }
  const user = await getOrCreateUser(uid, email);
  await db
    .delete(collections)
    .where(and(eq(collections.id, collectionId), eq(collections.userId, user.id)));
}

// ---------- PRODUCTS & VARIANTS ----------

interface VariantInput {
  id?: string;
  name?: string;
  value: string;
  price?: number | null;
  imageUrl: string;
  stockQty?: number | null;
  isAvailable?: boolean;
}

export function validateProductInput(input: {
  name: string;
  description?: string | null;
  price: number;
  imageUrl?: string | null;
  images?: string[];
  collectionId?: string | null;
  productType?: ProductType;
  trackStock?: boolean;
  stockQty?: number | null;
  isAvailable?: boolean;
  isPublished?: boolean;
  sellingPoints?: Partial<SellingPoints> | null;
  supplierName?: string | null;
  supplierUrl?: string | null;
  supplierPrice?: number | null;
  supplierDeliveryDays?: number | null;
  variants?: VariantInput[];
}) {
  const name = String(input.name ?? '').trim();
  if (name.length < 1 || name.length > 100) {
    throw new ValidationError('Le nom du produit doit contenir entre 1 et 100 caractères.');
  }

  const descriptionRaw = input.description != null ? String(input.description).trim() : '';
  const description = descriptionRaw ? descriptionRaw.slice(0, 1200) : null;

  const price = Number(input.price);
  if (!Number.isInteger(price) || price <= 0 || price > 500_000_000) {
    throw new ValidationError('Le prix doit être un nombre entier positif en FCFA.');
  }

  const cleanImages: string[] = [];
  if (Array.isArray(input.images)) {
    for (const rawImg of input.images.slice(0, 6)) {
      const validImg = validateImageUrl(rawImg, 450_000);
      if (validImg && !cleanImages.includes(validImg)) {
        cleanImages.push(validImg);
      }
    }
  }
  const singleImg = validateImageUrl(input.imageUrl, 450_000);
  if (singleImg && !cleanImages.includes(singleImg)) {
    cleanImages.unshift(singleImg);
  }

  // Enforce: never create/keep a product without at least one image
  if (cleanImages.length === 0) {
    throw new ValidationError('Ajoutez au moins une photo pour ce produit.');
  }

  const primaryImageUrl = cleanImages[0];
  const collectionId =
    input.collectionId && UUID_REGEX.test(input.collectionId) ? input.collectionId : null;
  const productType: ProductType =
    input.productType === 'dropshipping' ? 'dropshipping' : 'stock';
  const trackStock = input.trackStock !== undefined ? Boolean(input.trackStock) : false;
  const stockQty =
    trackStock && input.stockQty != null && Number.isFinite(Number(input.stockQty))
      ? Math.max(0, Math.round(Number(input.stockQty)))
      : null;

  const isAvailable = input.isAvailable === undefined ? true : Boolean(input.isAvailable);
  const isPublished = input.isPublished === undefined ? false : Boolean(input.isPublished);

  const sellingPoints: SellingPoints = {
    fabrication:
      input.sellingPoints?.fabrication?.trim().slice(0, 200) ||
      DEFAULT_SELLING_POINTS.fabrication,
    materiaux:
      input.sellingPoints?.materiaux?.trim().slice(0, 200) || DEFAULT_SELLING_POINTS.materiaux,
    engagement:
      input.sellingPoints?.engagement?.trim().slice(0, 200) ||
      DEFAULT_SELLING_POINTS.engagement,
    style: input.sellingPoints?.style?.trim().slice(0, 200) || DEFAULT_SELLING_POINTS.style,
  };

  const supplierName = input.supplierName?.trim()
    ? input.supplierName.trim().slice(0, 120)
    : null;
  const supplierUrl = validateOptionalHttpsUrl(input.supplierUrl, 'Lien fournisseur');
  const supplierPrice =
    input.supplierPrice != null && Number(input.supplierPrice) >= 0
      ? Math.round(Number(input.supplierPrice))
      : null;
  const supplierDeliveryDays =
    input.supplierDeliveryDays != null && Number.isFinite(Number(input.supplierDeliveryDays))
      ? Math.min(60, Math.max(0, Math.round(Number(input.supplierDeliveryDays))))
      : productType === 'dropshipping'
        ? 10
        : 0;

  const cleanVariants: Array<{
    name: string;
    value: string;
    price: number | null;
    imageUrl: string;
    stockQty: number | null;
    isAvailable: boolean;
    sortOrder: number;
  }> = [];

  if (Array.isArray(input.variants)) {
    input.variants.slice(0, 20).forEach((v, idx) => {
      const value = String(v.value ?? '').trim();
      if (!value) return;
      const vImg = validateImageUrl(v.imageUrl, 450_000);
      if (!vImg) {
        throw new ValidationError(
          `La variante « ${value} » doit obligatoirement avoir une photo associée.`,
        );
      }
      const vPrice =
        v.price != null && Number(v.price) > 0 ? Math.round(Number(v.price)) : null;
      cleanVariants.push({
        name: (v.name?.trim() || 'Modèle').slice(0, 40),
        value: value.slice(0, 60),
        price: vPrice,
        imageUrl: vImg,
        stockQty:
          trackStock && v.stockQty != null ? Math.max(0, Math.round(Number(v.stockQty))) : null,
        isAvailable: v.isAvailable !== undefined ? Boolean(v.isAvailable) : true,
        sortOrder: idx,
      });
    });
  }

  return {
    name,
    slug: normalizeSlugInput(name) || `produit-${Date.now()}`,
    description,
    price,
    imageUrl: primaryImageUrl,
    images: cleanImages,
    collectionId,
    productType,
    trackStock,
    stockQty,
    isAvailable,
    isPublished,
    sellingPoints,
    supplierName,
    supplierUrl,
    supplierPrice,
    supplierDeliveryDays,
    variants: cleanVariants,
  };
}

export async function listOwnerProducts(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [rows, variantRows] = await Promise.all([
      db
        .select()
        .from(products)
        .where(eq(products.userId, user.id))
        .orderBy(desc(products.createdAt)),
      db
        .select()
        .from(productVariants)
        .where(eq(productVariants.userId, user.id))
        .orderBy(asc(productVariants.sortOrder), asc(productVariants.createdAt)),
    ]);

    const variantsByProduct = new Map<string, typeof variantRows>();
    for (const v of variantRows) {
      const list = variantsByProduct.get(v.productId) ?? [];
      list.push(v);
      variantsByProduct.set(v.productId, list);
    }

    return rows.map((p) => ({
      id: p.id,
      collectionId: p.collectionId,
      slug: p.slug,
      name: p.name,
      description: p.description,
      price: p.price,
      imageUrl: p.imageUrl,
      images: parseImagesJson(p.imagesJson, p.imageUrl),
      sellingPoints: parseSellingPoints(p.sellingPointsJson),
      productType: (p.productType === 'dropshipping' ? 'dropshipping' : 'stock') as ProductType,
      trackStock: p.trackStock,
      stockQty: p.stockQty,
      isAvailable: p.isAvailable,
      isPublished: p.isPublished,
      supplierName: p.supplierName,
      supplierUrl: p.supplierUrl,
      supplierPrice: p.supplierPrice,
      supplierDeliveryDays: p.supplierDeliveryDays,
      variants: (variantsByProduct.get(p.id) ?? []).map((v) => ({
        id: v.id,
        productId: v.productId,
        name: v.name,
        value: v.value,
        price: v.price,
        imageUrl: v.imageUrl,
        stockQty: v.stockQty,
        isAvailable: v.isAvailable,
        sortOrder: v.sortOrder,
      })),
      createdAt: p.createdAt,
    }));
  } catch (error) {
    console.error('Product list failed:', error);
    throw new Error('Impossible de charger vos produits.', { cause: error });
  }
}

export async function createProduct(
  uid: string,
  email: string,
  input: Parameters<typeof validateProductInput>[0],
) {
  const valid = validateProductInput(input);
  const user = await getOrCreateUser(uid, email);

  // Prevent duplicates by name (case-insensitive)
  const existingSame = await db
    .select({ id: products.id, name: products.name })
    .from(products)
    .where(eq(products.userId, user.id));
  if (
    existingSame.some(
      (row) => row.name.trim().toLowerCase() === valid.name.trim().toLowerCase(),
    )
  ) {
    throw new ConflictError('Un produit avec ce nom existe déjà dans votre catalogue.');
  }

  try {
    const productId = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(products)
        .values({
          userId: user.id,
          collectionId: valid.collectionId,
          slug: valid.slug,
          name: valid.name,
          description: valid.description,
          price: valid.price,
          imageUrl: valid.imageUrl,
          imagesJson: JSON.stringify(valid.images),
          sellingPointsJson: JSON.stringify(valid.sellingPoints),
          productType: valid.productType,
          trackStock: valid.trackStock,
          stockQty: valid.stockQty,
          isAvailable: valid.isAvailable,
          isPublished: valid.isPublished,
          supplierName: valid.supplierName,
          supplierUrl: valid.supplierUrl,
          supplierPrice: valid.supplierPrice,
          supplierDeliveryDays: valid.supplierDeliveryDays,
        })
        .returning({ id: products.id });

      const newId = inserted[0].id;
      if (valid.variants.length > 0) {
        await tx.insert(productVariants).values(
          valid.variants.map((v) => ({
            userId: user.id,
            productId: newId,
            name: v.name,
            value: v.value,
            price: v.price,
            imageUrl: v.imageUrl,
            stockQty: v.stockQty,
            isAvailable: v.isAvailable,
            sortOrder: v.sortOrder,
          })),
        );
      }
      return newId;
    });

    const list = await listOwnerProducts(uid, email);
    return list.find((p) => p.id === productId)!;
  } catch (error) {
    if (error instanceof ConflictError || error instanceof ValidationError) throw error;
    console.error('Product creation failed:', error);
    throw new Error('Impossible d’ajouter ce produit.', { cause: error });
  }
}

export async function updateProduct(
  uid: string,
  email: string,
  productId: string,
  input: Partial<Parameters<typeof validateProductInput>[0]>,
) {
  if (!UUID_REGEX.test(productId)) {
    throw new ValidationError('Identifiant de produit invalide.');
  }
  const user = await getOrCreateUser(uid, email);

  const existingRows = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.userId, user.id)));

  if (existingRows.length === 0) {
    throw new ValidationError('Produit introuvable.');
  }
  const existing = existingRows[0];

  const existingVariants = await db
    .select()
    .from(productVariants)
    .where(and(eq(productVariants.productId, productId), eq(productVariants.userId, user.id)))
    .orderBy(asc(productVariants.sortOrder));

  const merged = validateProductInput({
    name: input.name !== undefined ? input.name : existing.name,
    description: input.description !== undefined ? input.description : existing.description,
    price: input.price !== undefined ? input.price : existing.price,
    imageUrl: input.imageUrl !== undefined ? input.imageUrl : existing.imageUrl,
    images:
      input.images !== undefined
        ? input.images
        : parseImagesJson(existing.imagesJson, existing.imageUrl),
    collectionId: input.collectionId !== undefined ? input.collectionId : existing.collectionId,
    productType:
      input.productType !== undefined
        ? input.productType
        : ((existing.productType === 'dropshipping' ? 'dropshipping' : 'stock') as ProductType),
    trackStock: input.trackStock !== undefined ? input.trackStock : existing.trackStock,
    stockQty: input.stockQty !== undefined ? input.stockQty : existing.stockQty,
    isAvailable: input.isAvailable !== undefined ? input.isAvailable : existing.isAvailable,
    isPublished: input.isPublished !== undefined ? input.isPublished : existing.isPublished,
    sellingPoints:
      input.sellingPoints !== undefined
        ? input.sellingPoints
        : parseSellingPoints(existing.sellingPointsJson),
    supplierName: input.supplierName !== undefined ? input.supplierName : existing.supplierName,
    supplierUrl: input.supplierUrl !== undefined ? input.supplierUrl : existing.supplierUrl,
    supplierPrice:
      input.supplierPrice !== undefined ? input.supplierPrice : existing.supplierPrice,
    supplierDeliveryDays:
      input.supplierDeliveryDays !== undefined
        ? input.supplierDeliveryDays
        : existing.supplierDeliveryDays,
    variants:
      input.variants !== undefined
        ? input.variants
        : existingVariants.map((v) => ({
            name: v.name,
            value: v.value,
            price: v.price,
            imageUrl: v.imageUrl,
            stockQty: v.stockQty,
            isAvailable: v.isAvailable,
          })),
  });

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(products)
        .set({
          collectionId: merged.collectionId,
          slug: merged.slug,
          name: merged.name,
          description: merged.description,
          price: merged.price,
          imageUrl: merged.imageUrl,
          imagesJson: JSON.stringify(merged.images),
          sellingPointsJson: JSON.stringify(merged.sellingPoints),
          productType: merged.productType,
          trackStock: merged.trackStock,
          stockQty: merged.stockQty,
          isAvailable: merged.isAvailable,
          isPublished: merged.isPublished,
          supplierName: merged.supplierName,
          supplierUrl: merged.supplierUrl,
          supplierPrice: merged.supplierPrice,
          supplierDeliveryDays: merged.supplierDeliveryDays,
        })
        .where(and(eq(products.id, productId), eq(products.userId, user.id)));

      if (input.variants !== undefined) {
        await tx
          .delete(productVariants)
          .where(and(eq(productVariants.productId, productId), eq(productVariants.userId, user.id)));
        if (merged.variants.length > 0) {
          await tx.insert(productVariants).values(
            merged.variants.map((v) => ({
              userId: user.id,
              productId,
              name: v.name,
              value: v.value,
              price: v.price,
              imageUrl: v.imageUrl,
              stockQty: v.stockQty,
              isAvailable: v.isAvailable,
              sortOrder: v.sortOrder,
            })),
          );
        }
      }
    });

    const list = await listOwnerProducts(uid, email);
    return list.find((p) => p.id === productId)!;
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    console.error('Product update failed:', error);
    throw new Error('Impossible de modifier ce produit.', { cause: error });
  }
}

export async function deleteProduct(uid: string, email: string, productId: string) {
  if (!UUID_REGEX.test(productId)) {
    throw new ValidationError('Identifiant de produit invalide.');
  }
  const user = await getOrCreateUser(uid, email);

  try {
    await db
      .delete(products)
      .where(and(eq(products.id, productId), eq(products.userId, user.id)));
  } catch (error) {
    console.error('Product deletion failed:', error);
    throw new Error('Impossible de supprimer ce produit.', { cause: error });
  }
}

export async function publishAllCatalog(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  await db.transaction(async (tx) => {
    await tx
      .update(collections)
      .set({ isPublished: true })
      .where(eq(collections.userId, user.id));
    await tx
      .update(products)
      .set({ isPublished: true })
      .where(and(eq(products.userId, user.id), eq(products.isAvailable, true)));
  });
  return { ok: true };
}

export async function initializeStarterCatalog(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  const today = new Date().toISOString().slice(0, 10);

  return db.transaction(async (tx) => {
    // 1. Ensure default hero/about images if unset (never overwrite existing)
    if (!user.heroImageUrl || !user.aboutImageUrl) {
      await tx
        .update(users)
        .set({
          ...(user.heroImageUrl ? {} : { heroImageUrl: '/shop-assets/hero-mode.jpg' }),
          ...(user.aboutImageUrl ? {} : { aboutImageUrl: '/shop-assets/atelier-dakar.jpg' }),
        })
        .where(eq(users.id, user.id));
    }

    // 2. Delivery zones (additive only if empty)
    const existingZones = await tx
      .select({ id: deliveryZones.id })
      .from(deliveryZones)
      .where(eq(deliveryZones.userId, user.id));
    if (existingZones.length === 0) {
      await tx.insert(deliveryZones).values(
        DEFAULT_DELIVERY_ZONES.map((z) => ({
          userId: user.id,
          name: z.name,
          fee: z.fee,
          minDays: z.minDays,
          maxDays: z.maxDays,
          isActive: true,
        })),
      );
    }

    // 3. Promo WELCOME10 (additive only if absent)
    const existingWelcome = await tx
      .select({ id: discountCodes.id })
      .from(discountCodes)
      .where(and(eq(discountCodes.userId, user.id), eq(discountCodes.code, 'WELCOME10')));
    if (existingWelcome.length === 0) {
      await tx.insert(discountCodes).values({
        userId: user.id,
        code: 'WELCOME10',
        discountType: 'percentage',
        value: 10,
        startsAt: today,
        expiresAt: null,
        maxUses: null,
        usedCount: 0,
        isActive: true,
      });
    }

    // 4. Collections (create missing by slug)
    const existingCols = await tx
      .select()
      .from(collections)
      .where(eq(collections.userId, user.id));
    const colIdBySlug = new Map<string, string>();
    for (const c of existingCols) {
      colIdBySlug.set(c.slug, c.id);
    }

    for (const seedCol of STARTER_COLLECTIONS) {
      if (!colIdBySlug.has(seedCol.slug)) {
        const inserted = await tx
          .insert(collections)
          .values({
            userId: user.id,
            title: seedCol.title,
            slug: seedCol.slug,
            description: seedCol.description,
            imageUrl: seedCol.imageUrl,
            sortOrder: seedCol.sortOrder,
            isPublished: false,
          })
          .returning({ id: collections.id });
        colIdBySlug.set(seedCol.slug, inserted[0].id);
      }
    }

    // 5. Starter products (additive only if product name does not exist yet)
    const existingProds = await tx
      .select({ name: products.name, slug: products.slug })
      .from(products)
      .where(eq(products.userId, user.id));
    const existingNames = new Set(existingProds.map((p) => p.name.trim().toLowerCase()));

    let createdCount = 0;
    for (const seed of STARTER_PRODUCTS) {
      if (existingNames.has(seed.name.trim().toLowerCase())) continue;

      const insertedProd = await tx
        .insert(products)
        .values({
          userId: user.id,
          collectionId: colIdBySlug.get(seed.collectionSlug) ?? null,
          slug: seed.slug,
          name: seed.name,
          description: seed.description,
          price: seed.price,
          imageUrl: seed.images[0],
          imagesJson: JSON.stringify(seed.images),
          sellingPointsJson: JSON.stringify(seed.sellingPoints),
          productType: seed.productType,
          trackStock: false,
          stockQty: null,
          isAvailable: true,
          isPublished: false,
          supplierName: seed.supplierName,
          supplierUrl: seed.supplierUrl,
          supplierPrice: seed.supplierPrice,
          supplierDeliveryDays: seed.supplierDeliveryDays,
        })
        .returning({ id: products.id });

      const newProdId = insertedProd[0].id;
      if (seed.variants.length > 0) {
        await tx.insert(productVariants).values(
          seed.variants.map((v, idx) => ({
            userId: user.id,
            productId: newProdId,
            name: v.name,
            value: v.value,
            price: v.price,
            imageUrl: v.imageUrl,
            stockQty: null,
            isAvailable: true,
            sortOrder: idx,
          })),
        );
      }
      createdCount += 1;
    }

    return { createdProducts: createdCount };
  });
}

// ---------- DELIVERY ZONES ----------

export async function listDeliveryZones(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  return db
    .select()
    .from(deliveryZones)
    .where(eq(deliveryZones.userId, user.id))
    .orderBy(asc(deliveryZones.fee), asc(deliveryZones.name));
}

export async function createDeliveryZone(
  uid: string,
  email: string,
  input: { name: string; fee: number; minDays: number; maxDays: number; isActive?: boolean },
) {
  const user = await getOrCreateUser(uid, email);
  const name = String(input.name ?? '').trim();
  if (name.length < 2 || name.length > 80) {
    throw new ValidationError('Le nom de la zone doit contenir entre 2 et 80 caractères.');
  }
  const fee = Math.max(0, Math.round(Number(input.fee) || 0));
  const minDays = Math.max(0, Math.round(Number(input.minDays) || 1));
  const maxDays = Math.max(minDays, Math.round(Number(input.maxDays) || minDays));

  const inserted = await db
    .insert(deliveryZones)
    .values({
      userId: user.id,
      name,
      fee,
      minDays,
      maxDays,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
    })
    .returning();

  return inserted[0];
}

export async function updateDeliveryZone(
  uid: string,
  email: string,
  zoneId: string,
  input: { name?: string; fee?: number; minDays?: number; maxDays?: number; isActive?: boolean },
) {
  if (!UUID_REGEX.test(zoneId)) {
    throw new ValidationError('Identifiant de zone invalide.');
  }
  const user = await getOrCreateUser(uid, email);
  const existing = await db
    .select()
    .from(deliveryZones)
    .where(and(eq(deliveryZones.id, zoneId), eq(deliveryZones.userId, user.id)));
  if (existing.length === 0) {
    throw new ValidationError('Zone introuvable.');
  }
  const cur = existing[0];
  const minDays =
    input.minDays !== undefined ? Math.max(0, Math.round(Number(input.minDays))) : cur.minDays;
  const maxDays =
    input.maxDays !== undefined
      ? Math.max(minDays, Math.round(Number(input.maxDays)))
      : Math.max(minDays, cur.maxDays);

  const updated = await db
    .update(deliveryZones)
    .set({
      name: input.name !== undefined ? String(input.name).trim().slice(0, 80) || cur.name : cur.name,
      fee: input.fee !== undefined ? Math.max(0, Math.round(Number(input.fee) || 0)) : cur.fee,
      minDays,
      maxDays,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : cur.isActive,
    })
    .where(and(eq(deliveryZones.id, zoneId), eq(deliveryZones.userId, user.id)))
    .returning();

  return updated[0];
}

export async function deleteDeliveryZone(uid: string, email: string, zoneId: string) {
  if (!UUID_REGEX.test(zoneId)) {
    throw new ValidationError('Identifiant de zone invalide.');
  }
  const user = await getOrCreateUser(uid, email);
  await db
    .delete(deliveryZones)
    .where(and(eq(deliveryZones.id, zoneId), eq(deliveryZones.userId, user.id)));
}

// ---------- DISCOUNT CODES ----------

export async function listDiscountCodes(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  return db
    .select()
    .from(discountCodes)
    .where(eq(discountCodes.userId, user.id))
    .orderBy(desc(discountCodes.createdAt));
}

export async function createDiscountCode(
  uid: string,
  email: string,
  input: {
    code: string;
    discountType: 'percentage' | 'fixed';
    value: number;
    startsAt?: string;
    expiresAt?: string | null;
    maxUses?: number | null;
    isActive?: boolean;
  },
) {
  const user = await getOrCreateUser(uid, email);
  const code = String(input.code ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 3 || code.length > 24) {
    throw new ValidationError('Le code promo doit contenir entre 3 et 24 caractères (A-Z, 0-9).');
  }
  const discountType = input.discountType === 'fixed' ? 'fixed' : 'percentage';
  const value = Math.round(Number(input.value));
  if (!Number.isInteger(value) || value <= 0) {
    throw new ValidationError('La valeur de réduction doit être positive.');
  }
  if (discountType === 'percentage' && value > 90) {
    throw new ValidationError('Un pourcentage de réduction ne peut pas dépasser 90 %.');
  }

  const startsAt =
    input.startsAt && /^\d{4}-\d{2}-\d{2}$/.test(input.startsAt)
      ? input.startsAt
      : new Date().toISOString().slice(0, 10);
  const expiresAt =
    input.expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(input.expiresAt) ? input.expiresAt : null;

  const existing = await db
    .select({ id: discountCodes.id })
    .from(discountCodes)
    .where(and(eq(discountCodes.userId, user.id), eq(discountCodes.code, code)));
  if (existing.length > 0) {
    throw new ConflictError('Ce code promo existe déjà.');
  }

  const inserted = await db
    .insert(discountCodes)
    .values({
      userId: user.id,
      code,
      discountType,
      value,
      startsAt,
      expiresAt,
      maxUses:
        input.maxUses != null && Number(input.maxUses) > 0
          ? Math.round(Number(input.maxUses))
          : null,
      usedCount: 0,
      isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
    })
    .returning();

  return inserted[0];
}

export async function toggleDiscountCode(
  uid: string,
  email: string,
  codeId: string,
  isActive: boolean,
) {
  if (!UUID_REGEX.test(codeId)) {
    throw new ValidationError('Identifiant de code promo invalide.');
  }
  const user = await getOrCreateUser(uid, email);
  const updated = await db
    .update(discountCodes)
    .set({ isActive: Boolean(isActive) })
    .where(and(eq(discountCodes.id, codeId), eq(discountCodes.userId, user.id)))
    .returning();
  if (updated.length === 0) {
    throw new ValidationError('Code promo introuvable.');
  }
  return updated[0];
}

export async function deleteDiscountCode(uid: string, email: string, codeId: string) {
  if (!UUID_REGEX.test(codeId)) {
    throw new ValidationError('Identifiant de code promo invalide.');
  }
  const user = await getOrCreateUser(uid, email);
  await db
    .delete(discountCodes)
    .where(and(eq(discountCodes.id, codeId), eq(discountCodes.userId, user.id)));
}

function evaluatePromoCode(
  promo: typeof discountCodes.$inferSelect | undefined,
  subtotal: number,
): { code: string; discountAmount: number; label: string } {
  if (!promo || !promo.isActive) {
    throw new ValidationError('Code promo invalide ou désactivé.');
  }
  const today = new Date().toISOString().slice(0, 10);
  if (promo.startsAt > today) {
    throw new ValidationError('Ce code promo n’est pas encore actif.');
  }
  if (promo.expiresAt && promo.expiresAt < today) {
    throw new ValidationError('Ce code promo a expiré.');
  }
  if (promo.maxUses != null && promo.usedCount >= promo.maxUses) {
    throw new ValidationError('Ce code promo a atteint sa limite d’utilisation.');
  }

  const rawDiscount =
    promo.discountType === 'percentage'
      ? Math.round((subtotal * promo.value) / 100)
      : promo.value;
  const discountAmount = Math.min(subtotal, Math.max(0, rawDiscount));

  const label =
    promo.discountType === 'percentage'
      ? `-${promo.value} %`
      : `-${promo.value} FCFA`;

  return { code: promo.code, discountAmount, label };
}

export async function validatePublicPromoCode(
  slugRaw: string,
  codeRaw: string,
  subtotalInput: number,
) {
  const slug = slugRaw.trim().toLowerCase();
  const ownerRows = await db.select({ id: users.id }).from(users).where(eq(users.shopSlug, slug));
  if (ownerRows.length === 0) {
    throw new ValidationError('Boutique introuvable.');
  }
  const code = String(codeRaw ?? '').trim().toUpperCase();
  if (!code) {
    throw new ValidationError('Veuillez saisir un code promo.');
  }
  const subtotal = Math.max(0, Math.round(Number(subtotalInput) || 0));
  const promoRows = await db
    .select()
    .from(discountCodes)
    .where(and(eq(discountCodes.userId, ownerRows[0].id), eq(discountCodes.code, code)));

  return evaluatePromoCode(promoRows[0], subtotal);
}

// ---------- OWNER ORDERS & CONVERSION ----------

export async function listOwnerOrders(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  try {
    const orderRows = await db
      .select()
      .from(shopOrders)
      .where(eq(shopOrders.userId, user.id))
      .orderBy(desc(shopOrders.createdAt));

    if (orderRows.length === 0) return [];

    const orderIds = orderRows.map((o) => o.id);
    const items = await db
      .select()
      .from(shopOrderItems)
      .where(inArray(shopOrderItems.orderId, orderIds));

    const itemsByOrder = new Map<string, typeof items>();
    for (const item of items) {
      const list = itemsByOrder.get(item.orderId) ?? [];
      list.push(item);
      itemsByOrder.set(item.orderId, list);
    }

    return orderRows.map((o) => ({
      id: o.id,
      productId: o.productId,
      productName: o.productName,
      unitPrice: o.unitPrice,
      quantity: o.quantity,
      subtotalAmount: o.subtotalAmount || o.totalAmount,
      discountCode: o.discountCode,
      discountAmount: o.discountAmount,
      deliveryZoneName: o.deliveryZoneName,
      deliveryFee: o.deliveryFee,
      isExpress: o.isExpress,
      totalAmount: o.totalAmount,
      supplierTotalCost: o.supplierTotalCost,
      profitAmount: o.profitAmount,
      paymentMethod: o.paymentMethod,
      customerName: o.customerName,
      customerWhatsapp: o.customerWhatsapp,
      customerCity: o.customerCity,
      customerQuartier: o.customerQuartier,
      customerAddress: o.customerAddress,
      privacyAccepted: o.privacyAccepted,
      notes: o.notes,
      status: o.status as OrderStatus,
      convertedTransactionId: o.convertedTransactionId,
      items: itemsByOrder.get(o.id) ?? [],
      createdAt: o.createdAt,
    }));
  } catch (error) {
    console.error('Orders list failed:', error);
    throw new Error('Impossible de charger les commandes de la boutique.', { cause: error });
  }
}

export async function updateShopOrderStatus(
  uid: string,
  email: string,
  orderId: string,
  status: string,
) {
  if (!UUID_REGEX.test(orderId)) {
    throw new ValidationError('Identifiant de commande invalide.');
  }
  const allowedStatuses = new Set(STOREFRONT_ORDER_STATUSES.map((s) => s.value));
  if (!allowedStatuses.has(status as OrderStatus)) {
    throw new ValidationError('Statut de commande invalide.');
  }
  const user = await getOrCreateUser(uid, email);

  const updated = await db
    .update(shopOrders)
    .set({ status })
    .where(and(eq(shopOrders.id, orderId), eq(shopOrders.userId, user.id)))
    .returning();

  if (updated.length === 0) {
    throw new ValidationError('Commande introuvable.');
  }

  const allOrders = await listOwnerOrders(uid, email);
  return allOrders.find((o) => o.id === orderId)!;
}

export async function convertShopOrder(
  uid: string,
  email: string,
  orderId: string,
  action: 'debt' | 'payment' | 'dismiss',
) {
  if (!UUID_REGEX.test(orderId)) {
    throw new ValidationError('Identifiant de commande invalide.');
  }
  if (action !== 'debt' && action !== 'payment' && action !== 'dismiss') {
    throw new ValidationError('Action de conversion invalide.');
  }

  const user = await getOrCreateUser(uid, email);

  return db.transaction(async (tx) => {
    const orderRows = await tx
      .select()
      .from(shopOrders)
      .where(and(eq(shopOrders.id, orderId), eq(shopOrders.userId, user.id)));

    if (orderRows.length === 0) {
      throw new ValidationError('Commande introuvable.');
    }

    const order = orderRows[0];
    if (order.convertedTransactionId) {
      throw new ValidationError('Cette commande a déjà été convertie dans le carnet.');
    }
    if (order.status === 'dismissed' || order.status === 'annulée') {
      throw new ValidationError('Une commande annulée ou ignorée ne peut pas être convertie.');
    }

    if (action === 'dismiss') {
      const updated = await tx
        .update(shopOrders)
        .set({ status: 'annulée' })
        .where(and(eq(shopOrders.id, orderId), eq(shopOrders.userId, user.id)))
        .returning();
      return { order: updated[0], customer: null, transaction: null };
    }

    const existingCustomers = await tx
      .select()
      .from(customers)
      .where(
        and(
          eq(customers.userId, user.id),
          eq(customers.whatsappNumber, order.customerWhatsapp),
        ),
      );

    let customer = existingCustomers[0];
    if (!customer) {
      const fullAddress = [order.customerAddress, order.customerQuartier, order.customerCity]
        .filter(Boolean)
        .join(', ');
      const insertedCustomer = await tx
        .insert(customers)
        .values({
          userId: user.id,
          name: order.customerName,
          whatsappNumber: order.customerWhatsapp,
          address: fullAddress ? fullAddress.slice(0, 160) : null,
        })
        .returning();
      customer = insertedCustomer[0];
    }

    const txType = action === 'debt' ? 'sale_credit' : 'payment';
    const paymentMethod =
      order.paymentMethod === 'wave'
        ? 'wave'
        : order.paymentMethod === 'orange_money'
          ? 'orange_money'
          : 'especes';
    const today = new Date().toISOString().slice(0, 10);
    const note = `Commande boutique : ${order.productName} (x${order.quantity})`.slice(0, 200);

    const insertedTx = await tx
      .insert(transactions)
      .values({
        userId: user.id,
        customerId: customer.id,
        type: txType,
        paymentMethod,
        amount: order.totalAmount,
        note,
        transactionDate: today,
      })
      .returning();

    const nextStatus = action === 'debt' ? 'converted_debt' : 'payée';
    const updatedOrder = await tx
      .update(shopOrders)
      .set({
        status: nextStatus,
        convertedTransactionId: insertedTx[0].id,
      })
      .where(and(eq(shopOrders.id, orderId), eq(shopOrders.userId, user.id)))
      .returning();

    return {
      order: updatedOrder[0],
      customer: {
        id: customer.id,
        name: customer.name,
        whatsappNumber: customer.whatsappNumber,
        createdAt: customer.createdAt,
      },
      transaction: {
        id: insertedTx[0].id,
        customerId: insertedTx[0].customerId,
        type: insertedTx[0].type,
        paymentMethod: insertedTx[0].paymentMethod,
        amount: insertedTx[0].amount,
        note: insertedTx[0].note,
        transactionDate: insertedTx[0].transactionDate,
        createdAt: insertedTx[0].createdAt,
      },
    };
  });
}

// ---------- PUBLIC STOREFRONT (STRICTLY NO SUPPLIER DATA) ----------

export interface PublicVariantDTO {
  id: string;
  name: string;
  value: string;
  price: number | null;
  imageUrl: string;
  stockQty: number | null;
}

export interface PublicProductDTO {
  id: string;
  collectionId: string | null;
  slug: string | null;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  images: string[];
  sellingPoints: SellingPoints;
  productType: ProductType;
  trackStock: boolean;
  stockQty: number | null;
  supplierDeliveryDays: number;
  variants: PublicVariantDTO[];
  createdAt: Date;
}

export interface PublicCollectionDTO {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
}

export interface PublicDeliveryZoneDTO {
  id: string;
  name: string;
  fee: number;
  minDays: number;
  maxDays: number;
}

export interface PublicShopDTO {
  shopName: string;
  slug: string;
  whatsappNumber: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  address: string | null;
  city: string;
  currency: string;
  primaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  announcementText: string;
  openingMessage: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string | null;
  aboutTitle: string;
  aboutText: string;
  aboutImageUrl: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  freeDeliveryThreshold: number | null;
  expressEnabled: boolean;
  expressFee: number;
  expressLabel: string;
  returnDays: number;
  policies: ShopPolicies;
  collections: PublicCollectionDTO[];
  products: PublicProductDTO[];
  deliveryZones: PublicDeliveryZoneDTO[];
}

export async function getPublicShopBySlug(slugRaw: string): Promise<PublicShopDTO | null> {
  const slug = slugRaw.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)) {
    return null;
  }

  try {
    const ownerRows = await db
      .select({
        id: users.id,
        shopName: users.shopName,
        shopSlug: users.shopSlug,
        shopWhatsapp: users.shopWhatsapp,
        shopLogoUrl: users.shopLogoUrl,
        faviconUrl: users.faviconUrl,
        shopAddress: users.shopAddress,
        shopCity: users.shopCity,
        currency: users.currency,
        primaryColor: users.primaryColor,
        accentColor: users.accentColor,
        headingFont: users.headingFont,
        bodyFont: users.bodyFont,
        announcementText: users.announcementText,
        openingMessage: users.openingMessage,
        heroTitle: users.heroTitle,
        heroSubtitle: users.heroSubtitle,
        heroImageUrl: users.heroImageUrl,
        aboutTitle: users.aboutTitle,
        aboutText: users.aboutText,
        aboutImageUrl: users.aboutImageUrl,
        instagramUrl: users.instagramUrl,
        facebookUrl: users.facebookUrl,
        tiktokUrl: users.tiktokUrl,
        freeDeliveryThreshold: users.freeDeliveryThreshold,
        expressEnabled: users.expressEnabled,
        expressFee: users.expressFee,
        expressLabel: users.expressLabel,
        returnDays: users.returnDays,
        policiesJson: users.policiesJson,
      })
      .from(users)
      .where(eq(users.shopSlug, slug));

    if (ownerRows.length === 0 || !ownerRows[0].shopSlug) {
      return null;
    }

    const owner = ownerRows[0];
    if (!owner?.shopSlug) {
      return null;
    }

    const [collectionRows, productRows, variantRows, zoneRows] = await Promise.all([
      db
        .select({
          id: collections.id,
          title: collections.title,
          slug: collections.slug,
          description: collections.description,
          imageUrl: collections.imageUrl,
          sortOrder: collections.sortOrder,
        })
        .from(collections)
        .where(and(eq(collections.userId, owner.id), eq(collections.isPublished, true)))
        .orderBy(asc(collections.sortOrder), desc(collections.createdAt)),
      // NEVER select supplierName, supplierUrl, supplierPrice here
      db
        .select({
          id: products.id,
          collectionId: products.collectionId,
          slug: products.slug,
          name: products.name,
          description: products.description,
          price: products.price,
          imageUrl: products.imageUrl,
          imagesJson: products.imagesJson,
          sellingPointsJson: products.sellingPointsJson,
          productType: products.productType,
          trackStock: products.trackStock,
          stockQty: products.stockQty,
          supplierDeliveryDays: products.supplierDeliveryDays,
          createdAt: products.createdAt,
        })
        .from(products)
        .where(
          and(
            eq(products.userId, owner.id),
            eq(products.isAvailable, true),
            eq(products.isPublished, true),
          ),
        )
        .orderBy(desc(products.createdAt)),
      db
        .select({
          id: productVariants.id,
          productId: productVariants.productId,
          name: productVariants.name,
          value: productVariants.value,
          price: productVariants.price,
          imageUrl: productVariants.imageUrl,
          stockQty: productVariants.stockQty,
        })
        .from(productVariants)
        .where(and(eq(productVariants.userId, owner.id), eq(productVariants.isAvailable, true)))
        .orderBy(asc(productVariants.sortOrder), asc(productVariants.createdAt)),
      db
        .select({
          id: deliveryZones.id,
          name: deliveryZones.name,
          fee: deliveryZones.fee,
          minDays: deliveryZones.minDays,
          maxDays: deliveryZones.maxDays,
        })
        .from(deliveryZones)
        .where(and(eq(deliveryZones.userId, owner.id), eq(deliveryZones.isActive, true)))
        .orderBy(asc(deliveryZones.fee), asc(deliveryZones.name)),
    ]);

    const variantsByProduct = new Map<string, PublicVariantDTO[]>();
    for (const v of variantRows) {
      const list = variantsByProduct.get(v.productId) ?? [];
      list.push({
        id: v.id,
        name: v.name,
        value: v.value,
        price: v.price,
        imageUrl: v.imageUrl,
        stockQty: v.stockQty,
      });
      variantsByProduct.set(v.productId, list);
    }

    const publicProducts: PublicProductDTO[] = productRows.map((p) => ({
      id: p.id,
      collectionId: p.collectionId,
      slug: p.slug,
      name: p.name,
      description: p.description,
      price: p.price,
      imageUrl: p.imageUrl,
      images: parseImagesJson(p.imagesJson, p.imageUrl),
      sellingPoints: parseSellingPoints(p.sellingPointsJson),
      productType: (p.productType === 'dropshipping' ? 'dropshipping' : 'stock') as ProductType,
      trackStock: p.trackStock,
      stockQty: p.stockQty,
      supplierDeliveryDays: p.supplierDeliveryDays ?? 0,
      variants: variantsByProduct.get(p.id) ?? [],
      createdAt: p.createdAt,
    }));

    return {
      shopName: owner.shopName,
      slug: owner.shopSlug,
      whatsappNumber: owner.shopWhatsapp,
      logoUrl: owner.shopLogoUrl,
      faviconUrl: owner.faviconUrl,
      address: owner.shopAddress,
      city: owner.shopCity,
      currency: owner.currency || 'FCFA',
      primaryColor: owner.primaryColor || '#059669',
      accentColor: owner.accentColor || '#C59B27',
      headingFont: owner.headingFont || 'Playfair Display',
      bodyFont: owner.bodyFont || 'Plus Jakarta Sans',
      announcementText:
        owner.announcementText || 'Livraison rapide, paiement à la livraison possible',
      openingMessage: owner.openingMessage,
      heroTitle: owner.heroTitle,
      heroSubtitle: owner.heroSubtitle,
      heroImageUrl: owner.heroImageUrl || '/shop-assets/hero-mode.jpg',
      aboutTitle: owner.aboutTitle,
      aboutText: owner.aboutText,
      aboutImageUrl: owner.aboutImageUrl || '/shop-assets/atelier-dakar.jpg',
      instagramUrl: owner.instagramUrl,
      facebookUrl: owner.facebookUrl,
      tiktokUrl: owner.tiktokUrl,
      freeDeliveryThreshold: owner.freeDeliveryThreshold,
      expressEnabled: owner.expressEnabled,
      expressFee: owner.expressFee,
      expressLabel: owner.expressLabel,
      returnDays: owner.returnDays || 7,
      policies: parsePolicies(owner.policiesJson, owner),
      collections: collectionRows,
      products: publicProducts,
      deliveryZones: zoneRows,
    };
  } catch (error) {
    console.error('Public shop lookup failed:', error);
    throw new Error('Impossible de charger cette boutique.', { cause: error });
  }
}

export async function createPublicShopOrder(
  slugRaw: string,
  input: {
    // Multi-item cart support
    items?: Array<{
      productId: string;
      variantId?: string | null;
      quantity: number;
    }>;
    // Legacy single-item fallback
    productId?: string;
    quantity?: number;
    customerName: string;
    customerWhatsapp: string;
    customerCity?: string;
    customerQuartier?: string;
    customerAddress?: string;
    deliveryZoneId?: string | null;
    isExpress?: boolean;
    paymentMethod?: string;
    discountCode?: string | null;
    privacyAccepted?: boolean;
    notes?: string | null;
    honeypot?: string;
    website?: string;
  },
  clientIp = 'unknown',
) {
  if (
    (input.honeypot && input.honeypot.trim().length > 0) ||
    (input.website && input.website.trim().length > 0)
  ) {
    throw new ValidationError('Requête invalide.');
  }

  checkOrderRateLimit(clientIp);

  const slug = slugRaw.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)) {
    throw new ValidationError('Boutique introuvable.');
  }

  const requestedItems =
    Array.isArray(input.items) && input.items.length > 0
      ? input.items
      : input.productId
        ? [{ productId: input.productId, variantId: null, quantity: Number(input.quantity || 1) }]
        : [];

  if (requestedItems.length === 0 || requestedItems.length > 30) {
    throw new ValidationError('Votre panier est vide ou contient trop d’articles.');
  }

  const isMultiItemCheckout = Array.isArray(input.items) && input.items.length > 0;
  if (isMultiItemCheckout && input.privacyAccepted !== true) {
    throw new ValidationError(
      'Veuillez accepter la politique de confidentialité pour confirmer votre commande.',
    );
  }

  const customerName = validateCustomerName(input.customerName);
  const customerWhatsapp = validatePhoneNumber(input.customerWhatsapp);
  const customerCity = (input.customerCity ?? '').trim().slice(0, 80);
  const customerQuartier = (input.customerQuartier ?? '').trim().slice(0, 80);
  const customerAddress = (input.customerAddress ?? '').trim().slice(0, 180);

  if (isMultiItemCheckout && (!customerCity || !customerQuartier || !customerAddress)) {
    throw new ValidationError(
      'Veuillez renseigner la ville, le quartier et l’adresse de livraison.',
    );
  }

  const allowedPay = ['wave', 'orange_money', 'paiement_livraison'];
  const paymentMethod =
    input.paymentMethod && allowedPay.includes(input.paymentMethod)
      ? input.paymentMethod
      : 'paiement_livraison';

  const ownerRows = await db.select().from(users).where(eq(users.shopSlug, slug));
  if (ownerRows.length === 0) {
    throw new ValidationError('Boutique introuvable.');
  }
  const owner = ownerRows[0];

  return db.transaction(async (tx) => {
    const productIds = Array.from(new Set(requestedItems.map((i) => i.productId)));
    if (productIds.some((id) => !UUID_REGEX.test(id))) {
      throw new ValidationError('Produit invalide.');
    }

    const dbProducts = await tx
      .select()
      .from(products)
      .where(
        and(
          eq(products.userId, owner.id),
          eq(products.isAvailable, true),
          eq(products.isPublished, true),
          inArray(products.id, productIds),
        ),
      );
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    const dbVariants = await tx
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.userId, owner.id), inArray(productVariants.productId, productIds)));
    const variantMap = new Map(dbVariants.map((v) => [v.id, v]));

    let subtotalAmount = 0;
    let supplierTotalCost = 0;
    let totalQty = 0;

    const preparedItems: Array<{
      productId: string;
      variantId: string | null;
      productName: string;
      variantLabel: string | null;
      imageUrl: string | null;
      unitPrice: number;
      supplierUnitPrice: number;
      quantity: number;
      lineTotal: number;
    }> = [];

    for (const reqItem of requestedItems) {
      const qty = Math.round(Number(reqItem.quantity));
      if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
        throw new ValidationError('La quantité par article doit être comprise entre 1 et 100.');
      }

      const product = productMap.get(reqItem.productId);
      if (!product) {
        throw new ValidationError('Un des articles de votre panier n’est plus disponible.');
      }

      let variant: typeof dbVariants[number] | undefined;
      if (reqItem.variantId) {
        if (!UUID_REGEX.test(reqItem.variantId)) {
          throw new ValidationError('Variante invalide.');
        }
        variant = variantMap.get(reqItem.variantId);
        if (!variant || variant.productId !== product.id || !variant.isAvailable) {
          throw new ValidationError(`La variante choisie pour « ${product.name} » n’est plus disponible.`);
        }
      }

      if (product.trackStock) {
        const availableStock =
          variant && variant.stockQty != null ? variant.stockQty : product.stockQty;
        if (availableStock != null && availableStock < qty) {
          throw new ValidationError(
            `Stock insuffisant pour « ${product.name} » (${availableStock} disponible).`,
          );
        }
        if (variant && variant.stockQty != null) {
          await tx
            .update(productVariants)
            .set({ stockQty: variant.stockQty - qty })
            .where(eq(productVariants.id, variant.id));
        } else if (product.stockQty != null) {
          await tx
            .update(products)
            .set({ stockQty: product.stockQty - qty })
            .where(eq(products.id, product.id));
        }
      }

      const unitPrice = variant?.price && variant.price > 0 ? variant.price : product.price;
      const supplierUnitPrice = product.supplierPrice && product.supplierPrice > 0 ? product.supplierPrice : 0;
      const lineTotal = unitPrice * qty;

      subtotalAmount += lineTotal;
      supplierTotalCost += supplierUnitPrice * qty;
      totalQty += qty;

      preparedItems.push({
        productId: product.id,
        variantId: variant?.id ?? null,
        productName: product.name,
        variantLabel: variant ? `${variant.name} : ${variant.value}` : null,
        imageUrl: variant?.imageUrl ?? product.imageUrl,
        unitPrice,
        supplierUnitPrice,
        quantity: qty,
        lineTotal,
      });
    }

    // Delivery fee computation
    let deliveryZoneName: string | null = null;
    let deliveryFee = 0;
    const isExpress = Boolean(input.isExpress && owner.expressEnabled);

    if (input.deliveryZoneId && UUID_REGEX.test(input.deliveryZoneId)) {
      const zoneRows = await tx
        .select()
        .from(deliveryZones)
        .where(
          and(
            eq(deliveryZones.id, input.deliveryZoneId),
            eq(deliveryZones.userId, owner.id),
            eq(deliveryZones.isActive, true),
          ),
        );
      if (zoneRows.length === 0) {
        throw new ValidationError('Zone de livraison introuvable.');
      }
      const zone = zoneRows[0];
      deliveryZoneName = isExpress ? `${zone.name} · Express` : zone.name;
      if (isExpress) {
        deliveryFee = owner.expressFee;
      } else if (
        owner.freeDeliveryThreshold &&
        owner.freeDeliveryThreshold > 0 &&
        subtotalAmount >= owner.freeDeliveryThreshold
      ) {
        deliveryFee = 0;
      } else {
        deliveryFee = zone.fee;
      }
    } else if (isExpress) {
      deliveryZoneName = owner.expressLabel;
      deliveryFee = owner.expressFee;
    }

    // Discount code evaluation
    let appliedCode: string | null = null;
    let discountAmount = 0;
    if (input.discountCode && input.discountCode.trim()) {
      const cleanCode = input.discountCode.trim().toUpperCase();
      const promoRows = await tx
        .select()
        .from(discountCodes)
        .where(and(eq(discountCodes.userId, owner.id), eq(discountCodes.code, cleanCode)));
      const evaluated = evaluatePromoCode(promoRows[0], subtotalAmount);
      appliedCode = evaluated.code;
      discountAmount = evaluated.discountAmount;
      await tx
        .update(discountCodes)
        .set({ usedCount: sql`${discountCodes.usedCount} + 1` })
        .where(eq(discountCodes.id, promoRows[0].id));
    }

    const netMerchandise = Math.max(0, subtotalAmount - discountAmount);
    const totalAmount = netMerchandise + deliveryFee;
    const profitAmount = netMerchandise - supplierTotalCost;

    const firstItem = preparedItems[0];
    const summaryName =
      preparedItems.length === 1
        ? firstItem.variantLabel
          ? `${firstItem.productName} (${firstItem.variantLabel})`
          : firstItem.productName
        : `${firstItem.productName} + ${preparedItems.length - 1} autre${
            preparedItems.length > 2 ? 's' : ''
          }`;

    const insertedOrders = await tx
      .insert(shopOrders)
      .values({
        userId: owner.id,
        productId: firstItem.productId,
        productName: summaryName.slice(0, 140),
        unitPrice: firstItem.unitPrice,
        quantity: totalQty,
        subtotalAmount,
        discountCode: appliedCode,
        discountAmount,
        deliveryZoneName,
        deliveryFee,
        isExpress,
        totalAmount,
        supplierTotalCost,
        profitAmount,
        paymentMethod,
        customerName,
        customerWhatsapp,
        customerCity: customerCity || null,
        customerQuartier: customerQuartier || null,
        customerAddress: customerAddress || null,
        privacyAccepted: Boolean(input.privacyAccepted),
        notes: input.notes?.trim() ? input.notes.trim().slice(0, 300) : null,
        status: 'nouvelle',
      })
      .returning();

    const newOrder = insertedOrders[0];
    await tx.insert(shopOrderItems).values(
      preparedItems.map((item) => ({
        orderId: newOrder.id,
        productId: item.productId,
        variantId: item.variantId,
        productName: item.productName,
        variantLabel: item.variantLabel,
        imageUrl: item.imageUrl,
        unitPrice: item.unitPrice,
        supplierUnitPrice: item.supplierUnitPrice,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
      })),
    );

    return {
      id: newOrder.id,
      productName: newOrder.productName,
      subtotalAmount,
      discountCode: appliedCode,
      discountAmount,
      deliveryZoneName,
      deliveryFee,
      totalAmount,
      paymentMethod,
      customerName,
      customerWhatsapp,
      customerCity,
      customerQuartier,
      customerAddress,
      items: preparedItems.map((i) => ({
        productName: i.productName,
        variantLabel: i.variantLabel,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        lineTotal: i.lineTotal,
        imageUrl: i.imageUrl,
      })),
      createdAt: newOrder.createdAt,
    };
  });
}

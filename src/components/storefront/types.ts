import type { ProductType, SellingPoints, ShopPolicies } from '../../lib/shopDefaults.ts';

export interface PublicVariant {
  id: string;
  name: string;
  value: string;
  price: number | null;
  imageUrl: string;
  stockQty: number | null;
}

export interface PublicProduct {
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
  variants: PublicVariant[];
  createdAt: string;
}

export interface PublicCollection {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
}

export interface PublicDeliveryZone {
  id: string;
  name: string;
  fee: number;
  minDays: number;
  maxDays: number;
}

export interface PublicShop {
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
  collections: PublicCollection[];
  products: PublicProduct[];
  deliveryZones: PublicDeliveryZone[];
}

export interface CartItem {
  key: string; // productId + variantId
  productId: string;
  variantId: string | null;
  productName: string;
  variantLabel: string | null;
  unitPrice: number;
  imageUrl: string | null;
  quantity: number;
  productType: ProductType;
  supplierDeliveryDays: number;
}

export interface CreatedOrderSummary {
  id: string;
  productName: string;
  subtotalAmount: number;
  discountCode: string | null;
  discountAmount: number;
  deliveryZoneName: string | null;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: string;
  customerName: string;
  customerWhatsapp: string;
  customerCity: string;
  customerQuartier: string;
  customerAddress: string;
  items: Array<{
    productName: string;
    variantLabel: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    imageUrl: string | null;
  }>;
}

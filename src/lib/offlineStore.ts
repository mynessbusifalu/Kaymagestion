import type { OrderStatus, ProductType, SellingPoints, ShopPolicies } from './shopDefaults.ts';

export type TransactionType = 'cash_sale' | 'sale_credit' | 'payment';
export type PaymentMethod = 'especes' | 'wave' | 'orange_money';

export interface CustomerRecord {
  id: string;
  name: string;
  whatsappNumber: string;
  address?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  customerId: string | null;
  type: TransactionType;
  paymentMethod: PaymentMethod;
  amount: number;
  note: string | null;
  transactionDate: string;
  createdAt: string;
}

export interface CollectionRecord {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isPublished: boolean;
  createdAt: string;
}

export interface ProductVariantRecord {
  id: string;
  productId: string;
  name: string;
  value: string;
  price: number | null;
  imageUrl: string;
  stockQty: number | null;
  isAvailable: boolean;
  sortOrder: number;
}

export interface ProductRecord {
  id: string;
  collectionId?: string | null;
  slug?: string | null;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  images?: string[];
  sellingPoints?: SellingPoints | null;
  productType?: ProductType;
  trackStock?: boolean;
  stockQty?: number | null;
  isAvailable: boolean;
  isPublished?: boolean;
  // Private supplier fields (returned only to authenticated owner)
  supplierName?: string | null;
  supplierUrl?: string | null;
  supplierPrice?: number | null;
  supplierDeliveryDays?: number;
  variants?: ProductVariantRecord[];
  createdAt: string;
}

export interface DeliveryZoneRecord {
  id: string;
  name: string;
  fee: number;
  minDays: number;
  maxDays: number;
  isActive: boolean;
  createdAt: string;
}

export interface DiscountCodeRecord {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  value: number;
  startsAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface ShopOrderItemRecord {
  id: string;
  productId: string | null;
  variantId: string | null;
  productName: string;
  variantLabel: string | null;
  imageUrl: string | null;
  unitPrice: number;
  supplierUnitPrice?: number;
  quantity: number;
  lineTotal: number;
}

export interface ShopOrderRecord {
  id: string;
  productId: string | null;
  productName: string;
  unitPrice: number;
  quantity: number;
  subtotalAmount?: number;
  discountCode?: string | null;
  discountAmount?: number;
  deliveryZoneName?: string | null;
  deliveryFee?: number;
  isExpress?: boolean;
  totalAmount: number;
  supplierTotalCost?: number;
  profitAmount?: number;
  paymentMethod?: string;
  customerName: string;
  customerWhatsapp: string;
  customerCity?: string | null;
  customerQuartier?: string | null;
  customerAddress?: string | null;
  privacyAccepted?: boolean;
  notes?: string | null;
  status: OrderStatus;
  convertedTransactionId: string | null;
  items?: ShopOrderItemRecord[];
  createdAt: string;
}

export interface ShopIdentitySettings {
  shopName: string;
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
  policies?: ShopPolicies;
  currency?: string;
  whatsappTemplate?: string;
}

export interface LedgerSnapshot extends ShopIdentitySettings {
  email: string;
  customers: CustomerRecord[];
  transactions: TransactionRecord[];
  lastSyncedAt?: string;
}

export type QueuedOperation =
  | { queueId: string; queuedAt?: string; op: 'update_shop'; payload: { shopName: string } }
  | {
      queueId: string;
      queuedAt?: string;
      op: 'create_customer';
      payload: {
        id: string;
        name: string;
        whatsappNumber: string;
        address?: string | null;
        note?: string | null;
        createdAt: string;
      };
    }
  | {
      queueId: string;
      queuedAt?: string;
      op: 'update_customer';
      payload: {
        id: string;
        name: string;
        whatsappNumber: string;
        address?: string | null;
        note?: string | null;
      };
    }
  | { queueId: string; queuedAt?: string; op: 'delete_customer'; payload: { id: string } }
  | {
      queueId: string;
      queuedAt?: string;
      op: 'create_transaction';
      payload: {
        id: string;
        customerId: string | null;
        type: TransactionType;
        paymentMethod: PaymentMethod;
        amount: number;
        note: string | null;
        transactionDate: string;
        createdAt: string;
      };
    }
  | {
      queueId: string;
      queuedAt?: string;
      op: 'update_transaction';
      payload: {
        id: string;
        customerId: string | null;
        type: TransactionType;
        paymentMethod: PaymentMethod;
        amount: number;
        note: string | null;
        transactionDate: string;
      };
    }
  | { queueId: string; queuedAt?: string; op: 'delete_transaction'; payload: { id: string } };

export function getPendingEntitySets(queue: QueuedOperation[]): {
  pendingTransactionIds: Set<string>;
  pendingCustomerIds: Set<string>;
} {
  const pendingTransactionIds = new Set<string>();
  const pendingCustomerIds = new Set<string>();

  for (const item of queue) {
    if (item.op === 'create_transaction' || item.op === 'update_transaction') {
      pendingTransactionIds.add(item.payload.id);
      if (item.payload.customerId) {
        pendingCustomerIds.add(item.payload.customerId);
      }
    } else if (item.op === 'create_customer' || item.op === 'update_customer') {
      pendingCustomerIds.add(item.payload.id);
    }
  }

  return { pendingTransactionIds, pendingCustomerIds };
}

function cacheKey(uid: string) {
  return `kayma_cache_${uid}`;
}

function queueKey(uid: string) {
  return `kayma_queue_${uid}`;
}

export function loadCachedLedger(uid: string): LedgerSnapshot | null {
  try {
    const raw = localStorage.getItem(cacheKey(uid));
    if (!raw) return null;
    return JSON.parse(raw) as LedgerSnapshot;
  } catch {
    return null;
  }
}

export function saveCachedLedger(uid: string, snapshot: LedgerSnapshot): void {
  try {
    localStorage.setItem(cacheKey(uid), JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors on restricted devices
  }
}

export function loadPendingQueue(uid: string): QueuedOperation[] {
  try {
    const raw = localStorage.getItem(queueKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedOperation[]) : [];
  } catch {
    return [];
  }
}

export function savePendingQueue(uid: string, queue: QueuedOperation[]): void {
  try {
    localStorage.setItem(queueKey(uid), JSON.stringify(queue));
  } catch {
    // Ignore quota errors
  }
}

export function applyOperationLocally(
  snapshot: LedgerSnapshot,
  operation: QueuedOperation,
): LedgerSnapshot {
  if (operation.op === 'update_shop') {
    return {
      ...snapshot,
      shopName: operation.payload.shopName,
    };
  }

  if (operation.op === 'create_customer') {
    const exists = snapshot.customers.some((c) => c.id === operation.payload.id);
    if (exists) return snapshot;
    return {
      ...snapshot,
      customers: [
        {
          id: operation.payload.id,
          name: operation.payload.name,
          whatsappNumber: operation.payload.whatsappNumber,
          address: operation.payload.address ?? null,
          note: operation.payload.note ?? null,
          createdAt: operation.payload.createdAt,
        },
        ...snapshot.customers,
      ],
    };
  }

  if (operation.op === 'update_customer') {
    return {
      ...snapshot,
      customers: snapshot.customers.map((c) =>
        c.id === operation.payload.id
          ? {
              ...c,
              name: operation.payload.name,
              whatsappNumber: operation.payload.whatsappNumber,
              address: operation.payload.address ?? null,
              note: operation.payload.note ?? null,
            }
          : c,
      ),
    };
  }

  if (operation.op === 'delete_customer') {
    return {
      ...snapshot,
      customers: snapshot.customers.filter((c) => c.id !== operation.payload.id),
      transactions: snapshot.transactions.map((t) =>
        t.customerId === operation.payload.id ? { ...t, customerId: null } : t,
      ),
    };
  }

  if (operation.op === 'create_transaction') {
    const exists = snapshot.transactions.some((t) => t.id === operation.payload.id);
    if (exists) return snapshot;
    return {
      ...snapshot,
      transactions: [
        {
          id: operation.payload.id,
          customerId: operation.payload.customerId,
          type: operation.payload.type,
          paymentMethod: operation.payload.paymentMethod,
          amount: operation.payload.amount,
          note: operation.payload.note,
          transactionDate: operation.payload.transactionDate,
          createdAt: operation.payload.createdAt,
        },
        ...snapshot.transactions,
      ],
    };
  }

  if (operation.op === 'update_transaction') {
    return {
      ...snapshot,
      transactions: snapshot.transactions.map((t) =>
        t.id === operation.payload.id
          ? {
              ...t,
              customerId: operation.payload.customerId,
              type: operation.payload.type,
              paymentMethod: operation.payload.paymentMethod,
              amount: operation.payload.amount,
              note: operation.payload.note,
              transactionDate: operation.payload.transactionDate,
            }
          : t,
      ),
    };
  }

  if (operation.op === 'delete_transaction') {
    return {
      ...snapshot,
      transactions: snapshot.transactions.filter((t) => t.id !== operation.payload.id),
    };
  }

  return snapshot;
}

export function applyQueueToSnapshot(
  snapshot: LedgerSnapshot,
  queue: QueuedOperation[],
): LedgerSnapshot {
  return queue.reduce((acc, item) => applyOperationLocally(acc, item), snapshot);
}

import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    shopName: text('shop_name').notNull().default('Ma Boutique'),
    shopSlug: text('shop_slug'),
    shopWhatsapp: text('shop_whatsapp'),
    shopLogoUrl: text('shop_logo_url'),
    shopAddress: text('shop_address'),
    shopCity: text('shop_city').notNull().default('Dakar'),
    timezone: text('timezone').notNull().default('Africa/Dakar'),
    shopLanguage: text('shop_language').notNull().default('fr'),
    faviconUrl: text('favicon_url'),
    primaryColor: text('primary_color').notNull().default('#059669'),
    accentColor: text('accent_color').notNull().default('#C59B27'),
    headingFont: text('heading_font').notNull().default('Playfair Display'),
    bodyFont: text('body_font').notNull().default('Plus Jakarta Sans'),
    announcementText: text('announcement_text')
      .notNull()
      .default('Livraison rapide, paiement à la livraison possible'),
    openingMessage: text('opening_message')
      .notNull()
      .default('Ouvert du lundi au samedi de 9h à 20h · Commandes 24h/24 en ligne.'),
    heroTitle: text('hero_title')
      .notNull()
      .default('Nos pièces mode et accessoires pensées pour vous'),
    heroSubtitle: text('hero_subtitle')
      .notNull()
      .default(
        'Sélection de mode sénégalaise et accessoires soignés, livrés à Dakar et dans les régions.',
      ),
    heroImageUrl: text('hero_image_url'),
    aboutTitle: text('about_title').notNull().default('Notre maison'),
    aboutText: text('about_text')
      .notNull()
      .default(
        'Chaque pièce est choisie avec exigence entre nos ateliers partenaires au Sénégal et nos fournisseurs sélectionnés, pour allier élégance durable et juste prix en FCFA.',
      ),
    aboutImageUrl: text('about_image_url'),
    instagramUrl: text('instagram_url'),
    facebookUrl: text('facebook_url'),
    tiktokUrl: text('tiktok_url'),
    freeDeliveryThreshold: integer('free_delivery_threshold'),
    expressEnabled: boolean('express_enabled').notNull().default(false),
    expressFee: integer('express_fee').notNull().default(3500),
    expressLabel: text('express_label').notNull().default('Livraison express (24h Dakar)'),
    returnDays: integer('return_days').notNull().default(7),
    policiesJson: text('policies_json'),
    currency: text('currency').notNull().default('FCFA'),
    whatsappTemplate: text('whatsapp_template')
      .notNull()
      .default(
        'Bonjour [Nom], petit rappel : vous avez un solde de [Montant] chez [Boutique]. Merci !',
      ),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('users_shop_slug_uidx').on(table.shopSlug)],
);

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    whatsappNumber: text('whatsapp_number').notNull(),
    address: text('address'),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('customers_user_id_idx').on(table.userId),
    index('customers_created_at_idx').on(table.createdAt),
  ],
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    type: text('type').notNull(), // 'cash_sale' | 'sale_credit' | 'payment'
    paymentMethod: text('payment_method').notNull().default('especes'), // 'especes' | 'wave' | 'orange_money'
    amount: integer('amount').notNull(),
    note: text('note'),
    transactionDate: text('transaction_date').notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('transactions_user_id_idx').on(table.userId),
    index('transactions_customer_id_idx').on(table.customerId),
    index('transactions_created_at_idx').on(table.createdAt),
    index('transactions_date_idx').on(table.transactionDate),
  ],
);

export const collections = pgTable(
  'collections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    sortOrder: integer('sort_order').notNull().default(0),
    isPublished: boolean('is_published').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('collections_user_id_idx').on(table.userId),
    uniqueIndex('collections_user_slug_uidx').on(table.userId, table.slug),
  ],
);

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    collectionId: uuid('collection_id').references(() => collections.id, {
      onDelete: 'set null',
    }),
    slug: text('slug'),
    name: text('name').notNull(),
    description: text('description'),
    price: integer('price').notNull(),
    imageUrl: text('image_url'),
    imagesJson: text('images_json'), // JSON string[]
    sellingPointsJson: text('selling_points_json'), // JSON object { fabrication, materiaux, engagement, style }
    productType: text('product_type').notNull().default('stock'), // 'stock' | 'dropshipping'
    trackStock: boolean('track_stock').notNull().default(false),
    stockQty: integer('stock_qty'),
    isAvailable: boolean('is_available').default(true).notNull(),
    isPublished: boolean('is_published').default(false).notNull(),
    // Private supplier fields (strictly excluded from public DTOs)
    supplierName: text('supplier_name'),
    supplierUrl: text('supplier_url'),
    supplierPrice: integer('supplier_price'),
    supplierDeliveryDays: integer('supplier_delivery_days').notNull().default(10),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('products_user_id_idx').on(table.userId),
    index('products_collection_id_idx').on(table.collectionId),
    index('products_created_at_idx').on(table.createdAt),
  ],
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull().default('Modèle'),
    value: text('value').notNull(),
    price: integer('price'),
    imageUrl: text('image_url').notNull(),
    stockQty: integer('stock_qty'),
    isAvailable: boolean('is_available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('product_variants_user_id_idx').on(table.userId),
    index('product_variants_product_id_idx').on(table.productId),
  ],
);

export const deliveryZones = pgTable(
  'delivery_zones',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    fee: integer('fee').notNull().default(0),
    minDays: integer('min_days').notNull().default(1),
    maxDays: integer('max_days').notNull().default(3),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('delivery_zones_user_id_idx').on(table.userId)],
);

export const discountCodes = pgTable(
  'discount_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    discountType: text('discount_type').notNull().default('percentage'), // 'percentage' | 'fixed'
    value: integer('value').notNull(),
    startsAt: text('starts_at').notNull(), // YYYY-MM-DD
    expiresAt: text('expires_at'), // YYYY-MM-DD nullable
    maxUses: integer('max_uses'),
    usedCount: integer('used_count').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('discount_codes_user_id_idx').on(table.userId),
    uniqueIndex('discount_codes_user_code_uidx').on(table.userId, table.code),
  ],
);

export const shopOrders = pgTable(
  'shop_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    productName: text('product_name').notNull(),
    unitPrice: integer('unit_price').notNull(),
    quantity: integer('quantity').notNull(),
    subtotalAmount: integer('subtotal_amount').notNull().default(0),
    discountCode: text('discount_code'),
    discountAmount: integer('discount_amount').notNull().default(0),
    deliveryZoneName: text('delivery_zone_name'),
    deliveryFee: integer('delivery_fee').notNull().default(0),
    isExpress: boolean('is_express').notNull().default(false),
    totalAmount: integer('total_amount').notNull(),
    supplierTotalCost: integer('supplier_total_cost').notNull().default(0),
    profitAmount: integer('profit_amount').notNull().default(0),
    paymentMethod: text('payment_method').notNull().default('paiement_livraison'), // 'wave' | 'orange_money' | 'paiement_livraison'
    customerName: text('customer_name').notNull(),
    customerWhatsapp: text('customer_whatsapp').notNull(),
    customerCity: text('customer_city'),
    customerQuartier: text('customer_quartier'),
    customerAddress: text('customer_address'),
    privacyAccepted: boolean('privacy_accepted').notNull().default(false),
    notes: text('notes'),
    status: text('status').default('nouvelle').notNull(), // 'nouvelle' | 'confirmée' | 'payée' | 'commandée chez le fournisseur' | 'expédiée' | 'livrée' | 'annulée' | legacy 'pending' | 'converted_debt' | 'converted_payment' | 'dismissed'
    convertedTransactionId: uuid('converted_transaction_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('shop_orders_user_id_idx').on(table.userId),
    index('shop_orders_created_at_idx').on(table.createdAt),
  ],
);

export const shopOrderItems = pgTable(
  'shop_order_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .references(() => shopOrders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
    productName: text('product_name').notNull(),
    variantLabel: text('variant_label'),
    imageUrl: text('image_url'),
    unitPrice: integer('unit_price').notNull(),
    supplierUnitPrice: integer('supplier_unit_price').notNull().default(0),
    quantity: integer('quantity').notNull(),
    lineTotal: integer('line_total').notNull(),
  },
  (table) => [index('shop_order_items_order_id_idx').on(table.orderId)],
);

export const usersRelations = relations(users, ({ many }) => ({
  customers: many(customers),
  transactions: many(transactions),
  collections: many(collections),
  products: many(products),
  deliveryZones: many(deliveryZones),
  discountCodes: many(discountCodes),
  shopOrders: many(shopOrders),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  owner: one(users, {
    fields: [customers.userId],
    references: [users.id],
  }),
  transactions: many(transactions),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  owner: one(users, {
    fields: [transactions.userId],
    references: [users.id],
  }),
  customer: one(customers, {
    fields: [transactions.customerId],
    references: [customers.id],
  }),
}));

export const collectionsRelations = relations(collections, ({ one, many }) => ({
  owner: one(users, {
    fields: [collections.userId],
    references: [users.id],
  }),
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  owner: one(users, {
    fields: [products.userId],
    references: [users.id],
  }),
  collection: one(collections, {
    fields: [products.collectionId],
    references: [collections.id],
  }),
  variants: many(productVariants),
  orders: many(shopOrders),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  owner: one(users, {
    fields: [productVariants.userId],
    references: [users.id],
  }),
  product: one(products, {
    fields: [productVariants.productId],
    references: [products.id],
  }),
}));

export const deliveryZonesRelations = relations(deliveryZones, ({ one }) => ({
  owner: one(users, {
    fields: [deliveryZones.userId],
    references: [users.id],
  }),
}));

export const discountCodesRelations = relations(discountCodes, ({ one }) => ({
  owner: one(users, {
    fields: [discountCodes.userId],
    references: [users.id],
  }),
}));

export const shopOrdersRelations = relations(shopOrders, ({ one, many }) => ({
  owner: one(users, {
    fields: [shopOrders.userId],
    references: [users.id],
  }),
  product: one(products, {
    fields: [shopOrders.productId],
    references: [products.id],
  }),
  items: many(shopOrderItems),
}));

export const shopOrderItemsRelations = relations(shopOrderItems, ({ one }) => ({
  order: one(shopOrders, {
    fields: [shopOrderItems.orderId],
    references: [shopOrders.id],
  }),
  product: one(products, {
    fields: [shopOrderItems.productId],
    references: [products.id],
  }),
  variant: one(productVariants, {
    fields: [shopOrderItems.variantId],
    references: [productVariants.id],
  }),
}));

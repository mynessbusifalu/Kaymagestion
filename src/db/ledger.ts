import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { customers, transactions, users } from './schema.ts';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type TransactionType = 'cash_sale' | 'sale_credit' | 'payment';
export type PaymentMethod = 'especes' | 'wave' | 'orange_money';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function validatePhoneNumber(raw: string): string {
  const cleaned = raw.replace(/[\s\-().]/g, '').trim();
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    throw new ValidationError(
      'Numéro WhatsApp invalide. Utilisez l’indicatif pays (ex : +221771234567).',
    );
  }
  return cleaned;
}

export function validateCustomerName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length < 1 || trimmed.length > 80) {
    throw new ValidationError('Le nom du client doit contenir entre 1 et 80 caractères.');
  }
  return trimmed;
}

export function validateOptionalText(raw: string | null | undefined, maxLen = 200): string | null {
  if (raw == null) return null;
  const trimmed = String(raw).trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

export function validateShopName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length < 1 || trimmed.length > 80) {
    throw new ValidationError('Le nom de la boutique doit contenir entre 1 et 80 caractères.');
  }
  return trimmed;
}

export function validatePaymentMethod(raw: string | null | undefined): PaymentMethod {
  if (!raw) return 'especes';
  if (raw === 'especes' || raw === 'wave' || raw === 'orange_money') {
    return raw;
  }
  throw new ValidationError('Mode de paiement invalide.');
}

export function validateTransactionInput(input: {
  type: string;
  paymentMethod?: string | null;
  amount: number;
  note?: string | null;
  transactionDate?: string;
}) {
  if (input.type !== 'cash_sale' && input.type !== 'sale_credit' && input.type !== 'payment') {
    throw new ValidationError('Type de transaction invalide.');
  }
  const paymentMethod = validatePaymentMethod(input.paymentMethod);
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 500_000_000) {
    throw new ValidationError('Le montant doit être un nombre entier positif en FCFA.');
  }
  const note = input.note ? input.note.trim().slice(0, 200) : null;
  const dateStr = input.transactionDate?.trim() || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new ValidationError('Format de date invalide (AAAA-MM-JJ).');
  }
  return {
    type: input.type as TransactionType,
    paymentMethod,
    amount: input.amount,
    note: note || null,
    transactionDate: dateStr,
  };
}

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const safeEmail = email || `${uid}@kayma.local`;
    const result = await db
      .insert(users)
      .values({ uid, email: safeEmail })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: safeEmail },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Impossible de charger le profil utilisateur.', { cause: error });
  }
}

export async function updateShopName(uid: string, email: string, shopNameRaw: string) {
  const shopName = validateShopName(shopNameRaw);
  const user = await getOrCreateUser(uid, email);
  try {
    const updated = await db
      .update(users)
      .set({ shopName })
      .where(eq(users.id, user.id))
      .returning();
    return updated[0];
  } catch (error) {
    console.error('Shop name update failed:', error);
    throw new Error('Impossible d’enregistrer le nom de la boutique.', { cause: error });
  }
}

export async function getLedgerSnapshot(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [customerRows, transactionRows] = await Promise.all([
      db
        .select({
          id: customers.id,
          name: customers.name,
          whatsappNumber: customers.whatsappNumber,
          address: customers.address,
          note: customers.note,
          createdAt: customers.createdAt,
        })
        .from(customers)
        .where(eq(customers.userId, user.id))
        .orderBy(desc(customers.createdAt)),
      db
        .select({
          id: transactions.id,
          customerId: transactions.customerId,
          type: transactions.type,
          paymentMethod: transactions.paymentMethod,
          amount: transactions.amount,
          note: transactions.note,
          transactionDate: transactions.transactionDate,
          createdAt: transactions.createdAt,
        })
        .from(transactions)
        .where(eq(transactions.userId, user.id))
        .orderBy(desc(transactions.transactionDate), desc(transactions.createdAt)),
    ]);

    return {
      shopName: user.shopName,
      shopSlug: user.shopSlug,
      shopWhatsapp: user.shopWhatsapp,
      shopLogoUrl: user.shopLogoUrl,
      shopAddress: user.shopAddress,
      currency: user.currency,
      whatsappTemplate: user.whatsappTemplate,
      email: user.email,
      customers: customerRows,
      transactions: transactionRows,
    };
  } catch (error) {
    console.error('Ledger snapshot fetch failed:', error);
    throw new Error('Impossible de charger les données du carnet.', { cause: error });
  }
}

export async function createCustomer(
  uid: string,
  email: string,
  input: {
    id?: string;
    name: string;
    whatsappNumber: string;
    address?: string | null;
    note?: string | null;
    createdAt?: string;
  },
) {
  const name = validateCustomerName(input.name);
  const whatsappNumber = validatePhoneNumber(input.whatsappNumber);
  const address = validateOptionalText(input.address, 160);
  const note = validateOptionalText(input.note, 300);

  if (input.id && !UUID_REGEX.test(input.id)) {
    throw new ValidationError('Identifiant client invalide.');
  }

  const user = await getOrCreateUser(uid, email);

  try {
    if (input.id) {
      const existing = await db
        .select({
          id: customers.id,
          userId: customers.userId,
          name: customers.name,
          whatsappNumber: customers.whatsappNumber,
          address: customers.address,
          note: customers.note,
          createdAt: customers.createdAt,
        })
        .from(customers)
        .where(eq(customers.id, input.id));

      if (existing.length > 0) {
        if (existing[0].userId !== user.id) {
          throw new ValidationError('Action non autorisée sur ce client.');
        }
        return {
          id: existing[0].id,
          name: existing[0].name,
          whatsappNumber: existing[0].whatsappNumber,
          address: existing[0].address,
          note: existing[0].note,
          createdAt: existing[0].createdAt,
        };
      }
    }

    const inserted = await db
      .insert(customers)
      .values({
        ...(input.id ? { id: input.id } : {}),
        userId: user.id,
        name,
        whatsappNumber,
        address,
        note,
        ...(input.createdAt ? { createdAt: new Date(input.createdAt) } : {}),
      })
      .returning({
        id: customers.id,
        name: customers.name,
        whatsappNumber: customers.whatsappNumber,
        address: customers.address,
        note: customers.note,
        createdAt: customers.createdAt,
      });

    return inserted[0];
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    console.error('Customer creation failed:', error);
    throw new Error('Impossible d’ajouter le client.', { cause: error });
  }
}

export async function updateCustomer(
  uid: string,
  email: string,
  customerId: string,
  input: {
    name: string;
    whatsappNumber: string;
    address?: string | null;
    note?: string | null;
  },
) {
  if (!UUID_REGEX.test(customerId)) {
    throw new ValidationError('Identifiant client invalide.');
  }
  const name = validateCustomerName(input.name);
  const whatsappNumber = validatePhoneNumber(input.whatsappNumber);
  const address = validateOptionalText(input.address, 160);
  const note = validateOptionalText(input.note, 300);
  const user = await getOrCreateUser(uid, email);

  try {
    const updated = await db
      .update(customers)
      .set({ name, whatsappNumber, address, note })
      .where(and(eq(customers.id, customerId), eq(customers.userId, user.id)))
      .returning({
        id: customers.id,
        name: customers.name,
        whatsappNumber: customers.whatsappNumber,
        address: customers.address,
        note: customers.note,
        createdAt: customers.createdAt,
      });

    if (updated.length === 0) {
      throw new ValidationError('Client introuvable.');
    }
    return updated[0];
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    console.error('Customer update failed:', error);
    throw new Error('Impossible de modifier le client.', { cause: error });
  }
}

export async function deleteCustomer(uid: string, email: string, customerId: string) {
  if (!UUID_REGEX.test(customerId)) {
    throw new ValidationError('Identifiant client invalide.');
  }
  const user = await getOrCreateUser(uid, email);

  try {
    await db
      .delete(customers)
      .where(and(eq(customers.id, customerId), eq(customers.userId, user.id)));
  } catch (error) {
    console.error('Customer deletion failed:', error);
    throw new Error('Impossible de supprimer le client.', { cause: error });
  }
}

export async function createTransaction(
  uid: string,
  email: string,
  input: {
    id?: string;
    customerId?: string | null;
    type: string;
    paymentMethod?: string | null;
    amount: number;
    note?: string | null;
    transactionDate?: string;
    createdAt?: string;
  },
) {
  const valid = validateTransactionInput(input);
  const customerId = input.customerId?.trim() || null;

  if (valid.type !== 'cash_sale' && !customerId) {
    throw new ValidationError('Veuillez sélectionner un client pour une dette ou un paiement.');
  }
  if (customerId && !UUID_REGEX.test(customerId)) {
    throw new ValidationError('Client invalide.');
  }
  if (input.id && !UUID_REGEX.test(input.id)) {
    throw new ValidationError('Identifiant de transaction invalide.');
  }

  const user = await getOrCreateUser(uid, email);

  try {
    if (customerId) {
      const ownerCustomer = await db
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.id, customerId), eq(customers.userId, user.id)));

      if (ownerCustomer.length === 0) {
        throw new ValidationError('Client introuvable.');
      }
    }

    if (input.id) {
      const existing = await db
        .select({
          id: transactions.id,
          userId: transactions.userId,
          customerId: transactions.customerId,
          type: transactions.type,
          paymentMethod: transactions.paymentMethod,
          amount: transactions.amount,
          note: transactions.note,
          transactionDate: transactions.transactionDate,
          createdAt: transactions.createdAt,
        })
        .from(transactions)
        .where(eq(transactions.id, input.id));

      if (existing.length > 0) {
        if (existing[0].userId !== user.id) {
          throw new ValidationError('Action non autorisée sur cette opération.');
        }
        return {
          id: existing[0].id,
          customerId: existing[0].customerId,
          type: existing[0].type,
          paymentMethod: existing[0].paymentMethod,
          amount: existing[0].amount,
          note: existing[0].note,
          transactionDate: existing[0].transactionDate,
          createdAt: existing[0].createdAt,
        };
      }
    }

    const inserted = await db
      .insert(transactions)
      .values({
        ...(input.id ? { id: input.id } : {}),
        userId: user.id,
        customerId,
        type: valid.type,
        paymentMethod: valid.paymentMethod,
        amount: valid.amount,
        note: valid.note,
        transactionDate: valid.transactionDate,
        ...(input.createdAt ? { createdAt: new Date(input.createdAt) } : {}),
      })
      .returning({
        id: transactions.id,
        customerId: transactions.customerId,
        type: transactions.type,
        paymentMethod: transactions.paymentMethod,
        amount: transactions.amount,
        note: transactions.note,
        transactionDate: transactions.transactionDate,
        createdAt: transactions.createdAt,
      });

    return inserted[0];
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    console.error('Transaction creation failed:', error);
    throw new Error('Impossible d’enregistrer l’opération.', { cause: error });
  }
}

export async function updateTransaction(
  uid: string,
  email: string,
  transactionId: string,
  input: {
    customerId?: string | null;
    type: string;
    paymentMethod?: string | null;
    amount: number;
    note?: string | null;
    transactionDate?: string;
  },
) {
  if (!UUID_REGEX.test(transactionId)) {
    throw new ValidationError('Identifiant d’opération invalide.');
  }

  const valid = validateTransactionInput(input);
  const customerId = input.customerId?.trim() || null;

  if (valid.type !== 'cash_sale' && !customerId) {
    throw new ValidationError('Veuillez sélectionner un client pour une dette ou un paiement.');
  }
  if (customerId && !UUID_REGEX.test(customerId)) {
    throw new ValidationError('Client invalide.');
  }

  const user = await getOrCreateUser(uid, email);

  try {
    if (customerId) {
      const ownerCustomer = await db
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.id, customerId), eq(customers.userId, user.id)));

      if (ownerCustomer.length === 0) {
        throw new ValidationError('Client introuvable.');
      }
    }

    const updated = await db
      .update(transactions)
      .set({
        customerId,
        type: valid.type,
        paymentMethod: valid.paymentMethod,
        amount: valid.amount,
        note: valid.note,
        transactionDate: valid.transactionDate,
      })
      .where(and(eq(transactions.id, transactionId), eq(transactions.userId, user.id)))
      .returning({
        id: transactions.id,
        customerId: transactions.customerId,
        type: transactions.type,
        paymentMethod: transactions.paymentMethod,
        amount: transactions.amount,
        note: transactions.note,
        transactionDate: transactions.transactionDate,
        createdAt: transactions.createdAt,
      });

    if (updated.length === 0) {
      throw new ValidationError('Opération introuvable.');
    }
    return updated[0];
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    console.error('Transaction update failed:', error);
    throw new Error('Impossible de modifier l’opération.', { cause: error });
  }
}

export async function deleteTransaction(uid: string, email: string, transactionId: string) {
  if (!UUID_REGEX.test(transactionId)) {
    throw new ValidationError('Identifiant d’opération invalide.');
  }
  const user = await getOrCreateUser(uid, email);

  try {
    await db
      .delete(transactions)
      .where(and(eq(transactions.id, transactionId), eq(transactions.userId, user.id)));
  } catch (error) {
    console.error('Transaction deletion failed:', error);
    throw new Error('Impossible de supprimer l’opération.', { cause: error });
  }
}

export type SyncOperation =
  | { op: 'update_shop'; payload: { shopName: string } }
  | {
      op: 'create_customer';
      payload: {
        id: string;
        name: string;
        whatsappNumber: string;
        address?: string | null;
        note?: string | null;
        createdAt?: string;
      };
    }
  | {
      op: 'update_customer';
      payload: {
        id: string;
        name: string;
        whatsappNumber: string;
        address?: string | null;
        note?: string | null;
      };
    }
  | { op: 'delete_customer'; payload: { id: string } }
  | {
      op: 'create_transaction';
      payload: {
        id: string;
        customerId: string | null;
        type: TransactionType;
        paymentMethod?: PaymentMethod;
        amount: number;
        note?: string | null;
        transactionDate: string;
        createdAt?: string;
      };
    }
  | {
      op: 'update_transaction';
      payload: {
        id: string;
        customerId: string | null;
        type: TransactionType;
        paymentMethod?: PaymentMethod;
        amount: number;
        note?: string | null;
        transactionDate: string;
      };
    }
  | { op: 'delete_transaction'; payload: { id: string } };

export async function applySyncBatch(uid: string, email: string, operations: SyncOperation[]) {
  for (const item of operations) {
    if (item.op === 'update_shop') {
      await updateShopName(uid, email, item.payload.shopName);
    } else if (item.op === 'create_customer') {
      await createCustomer(uid, email, item.payload);
    } else if (item.op === 'update_customer') {
      await updateCustomer(uid, email, item.payload.id, item.payload);
    } else if (item.op === 'delete_customer') {
      await deleteCustomer(uid, email, item.payload.id);
    } else if (item.op === 'create_transaction') {
      await createTransaction(uid, email, item.payload);
    } else if (item.op === 'update_transaction') {
      await updateTransaction(uid, email, item.payload.id, item.payload);
    } else if (item.op === 'delete_transaction') {
      await deleteTransaction(uid, email, item.payload.id);
    }
  }

  return getLedgerSnapshot(uid, email);
}

export interface ReportCustomerRow {
  id: string;
  name: string;
  whatsappNumber: string;
  totalDebt: number;
  totalPaid: number;
  balance: number;
  lastTransactionDate: string | null;
}

export interface ReportSeriesPoint {
  key: string;
  label: string;
  revenue: number;
  debts: number;
  payments: number;
  cumulativeDebt: number;
}

export interface ReportPieSlice {
  name: string;
  value: number;
}

export interface ReportBarCustomer {
  name: string;
  balance: number;
}

export interface ReportData {
  granularity: 'day' | 'month';
  kpis: {
    totalOwed: number;
    revenueThisMonth: number;
    paymentsThisMonth: number;
    debtorsCount: number;
    recoveryRate: number;
    periodRevenue: number;
    periodDebts: number;
    periodPayments: number;
  };
  series: ReportSeriesPoint[];
  paymentMethodSplit: ReportPieSlice[];
  pieDebtors: ReportPieSlice[];
  top10Customers: ReportBarCustomer[];
  customerSummaries: ReportCustomerRow[];
}

function formatSeriesLabel(key: string, granularity: 'day' | 'month'): string {
  const months = [
    'janv.',
    'févr.',
    'mars',
    'avr.',
    'mai',
    'juin',
    'juil.',
    'août',
    'sept.',
    'oct.',
    'nov.',
    'déc.',
  ];
  if (granularity === 'month') {
    const [y, m] = key.split('-').map(Number);
    if (!y || !m) return key;
    return `${months[m - 1] ?? m} ${String(y).slice(2)}`;
  }
  const parts = key.split('-').map(Number);
  if (parts.length !== 3) return key;
  return `${String(parts[2]).padStart(2, '0')}/${String(parts[1]).padStart(2, '0')}`;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  especes: 'Espèces',
  wave: 'Wave',
  orange_money: 'Orange Money',
};

export async function getReportingData(
  uid: string,
  email: string,
  range: { startDate: string; endDate: string },
): Promise<ReportData> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(range.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(range.endDate)) {
    throw new ValidationError('Période invalide.');
  }
  if (range.startDate > range.endDate) {
    throw new ValidationError('La date de début doit précéder la date de fin.');
  }

  const user = await getOrCreateUser(uid, email);

  const startMs = Date.parse(range.startDate);
  const endMs = Date.parse(range.endDate);
  const daysSpan = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
  const granularity: 'day' | 'month' = daysSpan > 62 ? 'month' : 'day';

  const now = new Date();
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const monthEnd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-31`;

  try {
    const [
      customerAggRows,
      monthKpisRes,
      openingDebtRes,
      periodSeriesRows,
      paymentMethodRows,
    ] = await Promise.all([
      db.execute<{
        id: string;
        name: string;
        whatsapp_number: string;
        total_debt: number;
        total_paid: number;
        last_transaction_date: string | null;
      }>(sql`
        SELECT
          c.id,
          c.name,
          c.whatsapp_number,
          COALESCE(SUM(CASE WHEN t.type = 'sale_credit' THEN t.amount ELSE 0 END), 0)::int AS total_debt,
          COALESCE(SUM(CASE WHEN t.type = 'payment' THEN t.amount ELSE 0 END), 0)::int AS total_paid,
          MAX(t.transaction_date) AS last_transaction_date
        FROM customers c
        LEFT JOIN transactions t
          ON t.customer_id = c.id AND t.user_id = c.user_id
        WHERE c.user_id = ${user.id}
        GROUP BY c.id, c.name, c.whatsapp_number
        ORDER BY (COALESCE(SUM(CASE WHEN t.type = 'sale_credit' THEN t.amount ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN t.type = 'payment' THEN t.amount ELSE 0 END), 0)) DESC, c.name ASC
      `),
      db.execute<{ revenue_month: number; payments_month: number }>(sql`
        SELECT
          COALESCE(SUM(CASE WHEN type IN ('cash_sale', 'sale_credit') THEN amount ELSE 0 END), 0)::int AS revenue_month,
          COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0)::int AS payments_month
        FROM transactions
        WHERE user_id = ${user.id}
          AND transaction_date >= ${monthStart}
          AND transaction_date <= ${monthEnd}
      `),
      db.execute<{ opening_debt: number }>(sql`
        SELECT COALESCE(SUM(CASE WHEN type = 'sale_credit' THEN amount WHEN type = 'payment' THEN -amount ELSE 0 END), 0)::int AS opening_debt
        FROM transactions
        WHERE user_id = ${user.id}
          AND transaction_date < ${range.startDate}
      `),
      granularity === 'month'
        ? db.execute<{ bucket: string; revenue: number; debts: number; payments: number }>(sql`
            SELECT
              SUBSTR(transaction_date, 1, 7) AS bucket,
              COALESCE(SUM(CASE WHEN type IN ('cash_sale', 'sale_credit') THEN amount ELSE 0 END), 0)::int AS revenue,
              COALESCE(SUM(CASE WHEN type = 'sale_credit' THEN amount ELSE 0 END), 0)::int AS debts,
              COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0)::int AS payments
            FROM transactions
            WHERE user_id = ${user.id}
              AND transaction_date >= ${range.startDate}
              AND transaction_date <= ${range.endDate}
            GROUP BY SUBSTR(transaction_date, 1, 7)
            ORDER BY bucket ASC
          `)
        : db.execute<{ bucket: string; revenue: number; debts: number; payments: number }>(sql`
            SELECT
              transaction_date AS bucket,
              COALESCE(SUM(CASE WHEN type IN ('cash_sale', 'sale_credit') THEN amount ELSE 0 END), 0)::int AS revenue,
              COALESCE(SUM(CASE WHEN type = 'sale_credit' THEN amount ELSE 0 END), 0)::int AS debts,
              COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0)::int AS payments
            FROM transactions
            WHERE user_id = ${user.id}
              AND transaction_date >= ${range.startDate}
              AND transaction_date <= ${range.endDate}
            GROUP BY transaction_date
            ORDER BY bucket ASC
          `),
      db.execute<{ payment_method: string; total: number }>(sql`
        SELECT
          payment_method,
          COALESCE(SUM(amount), 0)::int AS total
        FROM transactions
        WHERE user_id = ${user.id}
          AND type IN ('cash_sale', 'payment')
          AND transaction_date >= ${range.startDate}
          AND transaction_date <= ${range.endDate}
        GROUP BY payment_method
        ORDER BY total DESC
      `),
    ]);

    const customerSummaries: ReportCustomerRow[] = customerAggRows.rows.map((r) => {
      const totalDebt = Number(r.total_debt) || 0;
      const totalPaid = Number(r.total_paid) || 0;
      return {
        id: r.id,
        name: r.name,
        whatsappNumber: r.whatsapp_number,
        totalDebt,
        totalPaid,
        balance: totalDebt - totalPaid,
        lastTransactionDate: r.last_transaction_date,
      };
    });

    const totalOwed = customerSummaries.reduce(
      (sum, c) => (c.balance > 0 ? sum + c.balance : sum),
      0,
    );
    const debtorsCount = customerSummaries.filter((c) => c.balance > 0).length;
    const allDebts = customerSummaries.reduce((sum, c) => sum + c.totalDebt, 0);
    const allPaid = customerSummaries.reduce((sum, c) => sum + c.totalPaid, 0);

    let runningDebt = Number(openingDebtRes.rows[0]?.opening_debt ?? 0);
    let periodRevenue = 0;
    let periodDebts = 0;
    let periodPayments = 0;

    const series: ReportSeriesPoint[] = periodSeriesRows.rows.map((row) => {
      const revenue = Number(row.revenue) || 0;
      const debts = Number(row.debts) || 0;
      const payments = Number(row.payments) || 0;
      periodRevenue += revenue;
      periodDebts += debts;
      periodPayments += payments;
      runningDebt = Math.max(0, runningDebt + debts - payments);
      return {
        key: row.bucket,
        label: formatSeriesLabel(row.bucket, granularity),
        revenue,
        debts,
        payments,
        cumulativeDebt: runningDebt,
      };
    });

    const positiveDebtors = customerSummaries.filter((c) => c.balance > 0);
    const top5 = positiveDebtors.slice(0, 5);
    const restSum = positiveDebtors.slice(5).reduce((sum, c) => sum + c.balance, 0);
    const pieDebtors: ReportPieSlice[] = top5.map((c) => ({
      name: c.name,
      value: c.balance,
    }));
    if (restSum > 0) {
      pieDebtors.push({ name: 'Autres clients', value: restSum });
    }

    const paymentMethodSplit: ReportPieSlice[] = paymentMethodRows.rows
      .map((r) => ({
        name: PAYMENT_METHOD_LABELS[r.payment_method] ?? r.payment_method,
        value: Number(r.total) || 0,
      }))
      .filter((slice) => slice.value > 0);

    const top10Customers: ReportBarCustomer[] = positiveDebtors.slice(0, 10).map((c) => ({
      name: c.name,
      balance: c.balance,
    }));

    const recoveryRate =
      periodDebts > 0
        ? Math.round((periodPayments / periodDebts) * 100)
        : allDebts > 0
          ? Math.round((allPaid / allDebts) * 100)
          : 0;

    return {
      granularity,
      kpis: {
        totalOwed,
        revenueThisMonth: Number(monthKpisRes.rows[0]?.revenue_month ?? 0),
        paymentsThisMonth: Number(monthKpisRes.rows[0]?.payments_month ?? 0),
        debtorsCount,
        recoveryRate,
        periodRevenue,
        periodDebts,
        periodPayments,
      },
      series,
      paymentMethodSplit,
      pieDebtors,
      top10Customers,
      customerSummaries,
    };
  } catch (error) {
    console.error('Reporting query failed:', error);
    throw new Error('Impossible de calculer les rapports.', { cause: error });
  }
}

export function formatFCFA(amount: number, currency = 'FCFA'): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${rounded < 0 ? '-' : ''}${formatted} ${currency}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateDDMMYYYY(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatFrenchDate(dateStr: string): string {
  const today = getTodayISO();
  if (dateStr === today) return "Aujourd'hui";

  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayISO = `${yesterdayDate.getFullYear()}-${String(
    yesterdayDate.getMonth() + 1,
  ).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;
  if (dateStr === yesterdayISO) return 'Hier';

  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;

  const [year, month, day] = parts;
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
  return `${day} ${months[month - 1] ?? ''} ${year}`;
}

export function validatePhoneClient(
  raw: string,
): { valid: true; normalized: string } | { valid: false; error: string } {
  const cleaned = raw.replace(/[\s\-().]/g, '').trim();
  if (!cleaned) {
    return { valid: false, error: 'Veuillez saisir un numéro WhatsApp.' };
  }
  if (!cleaned.startsWith('+')) {
    return {
      valid: false,
      error: 'Ajoutez l’indicatif pays devant le numéro (ex : +221 77 123 45 67).',
    };
  }
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return {
      valid: false,
      error: 'Numéro invalide. Exemple attendu : +221771234567.',
    };
  }
  return { valid: true, normalized: cleaned };
}

export const DEFAULT_WHATSAPP_TEMPLATE =
  'Bonjour [Nom], petit rappel : vous avez un solde de [Montant] chez [Boutique]. Merci !';

export function buildWhatsAppReminderMessage(
  customerName: string,
  balance: number,
  shopName: string,
  template?: string | null,
  currency = 'FCFA',
): string {
  const tpl = (template && template.trim()) || DEFAULT_WHATSAPP_TEMPLATE;
  return tpl
    .replace(/\[Nom\]/gi, customerName)
    .replace(/\[Montant\]/gi, formatFCFA(balance, currency))
    .replace(/\[Boutique\]/gi, shopName);
}

export function buildWhatsAppReminderUrl(
  whatsappNumber: string,
  customerName: string,
  balance: number,
  shopName: string,
  template?: string | null,
  currency = 'FCFA',
): string {
  const digits = whatsappNumber.replace(/\D/g, '');
  const message = buildWhatsAppReminderMessage(
    customerName,
    balance,
    shopName,
    template,
    currency,
  );
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export const TRANSACTION_TYPE_LABELS: Record<'cash_sale' | 'sale_credit' | 'payment', string> = {
  cash_sale: 'Vente comptant',
  sale_credit: 'Vente à crédit',
  payment: 'Paiement',
};

export const PAYMENT_METHOD_LABELS: Record<'especes' | 'wave' | 'orange_money', string> = {
  especes: 'Espèces',
  wave: 'Wave',
  orange_money: 'Orange Money',
};

export function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function getPublicShopUrl(slug: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/boutique/${encodeURIComponent(slug)}`;
}

export function buildWhatsAppShopShareUrl(shopName: string, shopUrl: string): string {
  const message = `Bonjour ! Découvrez les produits de ${shopName} et commandez directement ici : ${shopUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppOrderUrl(params: {
  whatsappNumber: string;
  shopName: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  totalAmount: number;
  customerName?: string;
}): string {
  const digits = params.whatsappNumber.replace(/\D/g, '');
  const who = params.customerName?.trim() ? `Je m'appelle ${params.customerName.trim()}. ` : '';
  const message = `Bonjour ${params.shopName}, ${who}je souhaite commander : ${params.productName} (${formatFCFA(
    params.unitPrice,
  )}) x ${params.quantity} = ${formatFCFA(params.totalAmount)}. Est-ce disponible ?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildMultiItemWhatsAppOrderUrl(params: {
  whatsappNumber: string;
  shopName: string;
  orderId: string;
  items: Array<{
    productName: string;
    variantLabel?: string | null;
    quantity: number;
    lineTotal: number;
  }>;
  subtotalAmount: number;
  discountCode?: string | null;
  discountAmount: number;
  deliveryZoneName?: string | null;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod: string;
  customerName: string;
  customerWhatsapp: string;
  customerCity: string;
  customerQuartier: string;
  customerAddress: string;
}): string {
  const digits = params.whatsappNumber.replace(/\D/g, '');
  const paymentLabels: Record<string, string> = {
    wave: 'Wave',
    orange_money: 'Orange Money',
    paiement_livraison: 'Paiement à la livraison',
  };
  const lines = params.items
    .map((item) => {
      const variant = item.variantLabel ? ` (${item.variantLabel})` : '';
      return `• ${item.productName}${variant} × ${item.quantity} : ${formatFCFA(item.lineTotal)}`;
    })
    .join('\n');

  const parts = [
    `Bonjour ${params.shopName}, je confirme ma commande #${params.orderId.slice(0, 8).toUpperCase()} :`,
    lines,
    `Sous-total : ${formatFCFA(params.subtotalAmount)}`,
  ];

  if (params.discountAmount > 0) {
    parts.push(
      `Réduction (${params.discountCode || 'Promo'}) : -${formatFCFA(params.discountAmount)}`,
    );
  }
  if (params.deliveryZoneName) {
    parts.push(
      `Livraison (${params.deliveryZoneName}) : ${
        params.deliveryFee === 0 ? 'Gratuite' : formatFCFA(params.deliveryFee)
      }`,
    );
  }
  parts.push(`Total à payer : ${formatFCFA(params.totalAmount)}`);
  parts.push(`Paiement souhaité : ${paymentLabels[params.paymentMethod] || params.paymentMethod}`);
  parts.push(
    `Client : ${params.customerName} (${params.customerWhatsapp})\nAdresse : ${params.customerAddress}, ${params.customerQuartier}, ${params.customerCity}`,
  );

  return `https://wa.me/${digits}?text=${encodeURIComponent(parts.join('\n'))}`;
}

export function hexWithAlpha(hex: string | null | undefined, alpha = 0.3): string {
  const clean = (hex || '#059669').trim();
  const match = clean.match(/^#([0-9a-f]{6})$/i);
  if (!match) return `rgba(5, 150, 105, ${alpha})`;
  const int = parseInt(match[1], 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}


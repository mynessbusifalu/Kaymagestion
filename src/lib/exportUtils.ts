import {
  formatDateDDMMYYYY,
  formatFCFA,
  getTodayISO,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_LABELS,
} from './format.ts';
import type { PaymentMethod, TransactionRecord, TransactionType } from './offlineStore.ts';

export interface ExportCustomerRow {
  name: string;
  whatsappNumber: string;
  totalDebt: number;
  totalPaid: number;
  balance: number;
  lastTransactionDate: string | null;
}

export interface ExportTransactionRow {
  transactionDate: string;
  customerName: string;
  type: TransactionType;
  paymentMethod?: PaymentMethod;
  amount: number;
  note: string | null;
}

export async function exportCustomersToXlsx(rows: ExportCustomerRow[]): Promise<void> {
  const XLSX = await import('xlsx');
  const today = getTodayISO();

  const header = [
    'Client',
    'Numéro WhatsApp',
    'Total dettes (FCFA)',
    'Total payé (FCFA)',
    'Solde (FCFA)',
    'Dernière opération',
  ];

  let sumDebt = 0;
  let sumPaid = 0;
  let sumBalance = 0;

  const body = rows.map((row) => {
    sumDebt += row.totalDebt;
    sumPaid += row.totalPaid;
    sumBalance += row.balance;
    return [
      row.name,
      row.whatsappNumber,
      row.totalDebt,
      row.totalPaid,
      row.balance,
      formatDateDDMMYYYY(row.lastTransactionDate),
    ];
  });

  const totalsRow = ['TOTAL', `${rows.length} client(s)`, sumDebt, sumPaid, sumBalance, ''];

  const worksheet = XLSX.utils.aoa_to_sheet([header, ...body, totalsRow]);
  worksheet['!cols'] = [
    { wch: 24 },
    { wch: 18 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
    { wch: 18 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Clients');
  XLSX.writeFile(workbook, `kayma-clients-${today}.xlsx`);
}

export async function exportTransactionsToXlsx(rows: ExportTransactionRow[]): Promise<void> {
  const XLSX = await import('xlsx');
  const today = getTodayISO();

  const header = ['Date', 'Client', 'Type', 'Mode de paiement', 'Montant (FCFA)', 'Note'];

  let totalCash = 0;
  let totalDebts = 0;
  let totalPayments = 0;

  const body = rows.map((row) => {
    if (row.type === 'cash_sale') {
      totalCash += row.amount;
    } else if (row.type === 'sale_credit') {
      totalDebts += row.amount;
    } else {
      totalPayments += row.amount;
    }
    return [
      formatDateDDMMYYYY(row.transactionDate),
      row.customerName,
      TRANSACTION_TYPE_LABELS[row.type],
      row.type === 'sale_credit'
        ? 'Crédit'
        : PAYMENT_METHOD_LABELS[row.paymentMethod ?? 'especes'],
      row.amount,
      row.note ?? '',
    ];
  });

  const summaryAmount = totalCash + totalPayments - totalDebts;
  const totalsRow = [
    'TOTAL',
    `${rows.length} opération(s)`,
    'Bilan',
    '',
    summaryAmount,
    `Comptant : ${totalCash} | Dettes : ${totalDebts} | Paiements : ${totalPayments}`,
  ];

  const worksheet = XLSX.utils.aoa_to_sheet([header, ...body, totalsRow]);
  worksheet['!cols'] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 36 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Transactions');
  XLSX.writeFile(workbook, `kayma-transactions-${today}.xlsx`);
}

export async function exportCustomerStatementPdf(input: {
  shopName: string;
  customerName: string;
  whatsappNumber: string;
  balance: number;
  transactions: TransactionRecord[];
  currency?: string;
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const today = getTodayISO();
  const currency = input.currency || 'FCFA';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(5, 150, 105);
  doc.text(input.shopName || 'Kayma', 14, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Relevé de compte client · Édité le ${formatDateDDMMYYYY(today)}`, 14, 25);

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 29, 196, 29);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(`Client : ${input.customerName}`, 14, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`WhatsApp : ${input.whatsappNumber}`, 14, 44);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Solde actuel : ${formatFCFA(input.balance, currency)}`, 14, 53);

  let y = 64;
  doc.setFillColor(248, 250, 252);
  doc.rect(14, y - 5, 182, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Date', 16, y);
  doc.text('Type', 44, y);
  doc.text('Mode / Note', 80, y);
  doc.text('Montant', 194, y, { align: 'right' });
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  if (input.transactions.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text('Aucune opération enregistrée pour ce client.', 16, y + 2);
  } else {
    for (const tx of input.transactions) {
      if (y > 276) {
        doc.addPage();
        y = 20;
      }
      const isDebt = tx.type === 'sale_credit';
      const isCash = tx.type === 'cash_sale';
      doc.setTextColor(15, 23, 42);
      doc.text(formatDateDDMMYYYY(tx.transactionDate), 16, y);
      doc.text(TRANSACTION_TYPE_LABELS[tx.type], 44, y);
      const pmLabel = isDebt
        ? ''
        : PAYMENT_METHOD_LABELS[tx.paymentMethod ?? 'especes'];
      const noteText = [pmLabel, tx.note].filter(Boolean).join(' · ').slice(0, 42) || '-';
      doc.text(noteText, 80, y);
      if (isDebt) {
        doc.setTextColor(180, 83, 9);
      } else if (isCash) {
        doc.setTextColor(15, 23, 42);
      } else {
        doc.setTextColor(5, 150, 105);
      }
      const prefix = isDebt ? '+ ' : isCash ? '' : '- ';
      doc.text(`${prefix}${formatFCFA(tx.amount, currency)}`, 194, y, { align: 'right' });

      doc.setDrawColor(241, 245, 249);
      doc.line(14, y + 2.5, 196, y + 2.5);
      y += 7;
    }
  }

  const slug = input.customerName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  doc.save(`kayma-releve-${slug || 'client'}-${today}.pdf`);
}

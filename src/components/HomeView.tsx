import React from 'react';
import {
  ArrowDownLeft,
  ChevronRight,
  MessageCircle,
  Plus,
  ShoppingBag,
  UserPlus,
} from 'lucide-react';
import {
  buildWhatsAppReminderUrl,
  formatFCFA,
  formatFrenchDate,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_LABELS,
} from '../lib/format.ts';
import type { CustomerRecord, TransactionRecord } from '../lib/offlineStore.ts';
import { StatCard } from './ui/StatCard.tsx';

export interface CustomerWithBalance extends CustomerRecord {
  balance: number;
}

interface HomeViewProps {
  shopName: string;
  currency?: string;
  whatsappTemplate?: string;
  monthlyRevenue: number;
  totalOwed: number;
  monthlyPayments: number;
  debtorsCount: number;
  lastTransactions: Array<TransactionRecord & { customerName: string }>;
  topDebtors: CustomerWithBalance[];
  totalCustomerCount: number;
  loading: boolean;
  onNewSale: () => void;
  onAddPayment: () => void;
  onNewCustomer: () => void;
  onSelectCustomer: (customerId: string) => void;
  onViewAllCustomers: () => void;
  onViewAllTransactions: () => void;
  onOpenProducts: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  shopName,
  currency = 'FCFA',
  whatsappTemplate,
  monthlyRevenue,
  totalOwed,
  monthlyPayments,
  debtorsCount,
  lastTransactions,
  topDebtors,
  totalCustomerCount,
  loading,
  onNewSale,
  onAddPayment,
  onNewCustomer,
  onSelectCustomer,
  onViewAllCustomers,
  onViewAllTransactions,
  onOpenProducts,
}) => {
  return (
    <div className="space-y-6">
      {/* 4 KPI Cards */}
      <section
        aria-label="Indicateurs du mois"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        <StatCard
          label="Chiffre d’affaires du mois"
          value={formatFCFA(monthlyRevenue, currency)}
          hint="Comptant + crédits du mois"
          tone="emerald"
          loading={loading}
        />
        <StatCard
          label="Total des dettes"
          value={formatFCFA(totalOwed, currency)}
          hint="Montant total à recevoir"
          tone="amber"
          loading={loading}
        />
        <StatCard
          label="Paiements encaissés"
          value={formatFCFA(monthlyPayments, currency)}
          hint="Encaissements ce mois"
          tone="emerald"
          loading={loading}
        />
        <StatCard
          label="Clients avec dette"
          value={String(debtorsCount)}
          hint={`Sur ${totalCustomerCount} client${totalCustomerCount > 1 ? 's' : ''}`}
          loading={loading}
        />
      </section>

      {/* Quick Actions */}
      <section aria-label="Actions rapides" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={onNewSale}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 active:scale-[0.99]"
        >
          <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Nouvelle vente</span>
        </button>

        <button
          type="button"
          onClick={onAddPayment}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-emerald-600 bg-white px-4 py-3 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 active:scale-[0.99]"
        >
          <ArrowDownLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Encaisser un paiement</span>
        </button>

        <button
          type="button"
          onClick={onNewCustomer}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 active:scale-[0.99]"
        >
          <UserPlus className="h-5 w-5 shrink-0 text-slate-600" aria-hidden="true" />
          <span className="whitespace-nowrap">Ajouter un client</span>
        </button>
      </section>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Last 5 Transactions */}
        <section
          aria-labelledby="recent-tx-heading"
          className="rounded-2xl border border-slate-200 bg-white lg:col-span-6"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 id="recent-tx-heading" className="text-base font-bold text-slate-900">
                5 dernières transactions
              </h2>
              <p className="text-xs text-slate-500">Ventes et encaissements récents</p>
            </div>
            <button
              type="button"
              onClick={onViewAllTransactions}
              className="min-h-[40px] rounded-lg px-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 whitespace-nowrap shrink-0"
            >
              Tout voir
            </button>
          </div>

          {loading ? (
            <div className="divide-y divide-slate-100 px-5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex items-center justify-between py-4">
                  <div className="space-y-2">
                    <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
                    <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
                  </div>
                  <div className="h-5 w-20 animate-pulse rounded bg-slate-200" />
                </div>
              ))}
            </div>
          ) : lastTransactions.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-semibold text-slate-900">
                Aucune transaction enregistrée
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Appuyez sur « Nouvelle vente » pour enregistrer votre première opération.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lastTransactions.map((tx) => {
                const isDebt = tx.type === 'sale_credit';
                const isCash = tx.type === 'cash_sale';
                return (
                  <li key={tx.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (tx.customerId) onSelectCustomer(tx.customerId);
                        else onViewAllTransactions();
                      }}
                      className="flex min-h-[60px] w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {tx.customerName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {TRANSACTION_TYPE_LABELS[tx.type]}
                          {!isDebt ? ` · ${PAYMENT_METHOD_LABELS[tx.paymentMethod ?? 'especes']}` : ''}
                          {` · ${formatFrenchDate(tx.transactionDate)}`}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          isDebt
                            ? 'text-amber-800'
                            : isCash
                              ? 'text-slate-900'
                              : 'text-emerald-700'
                        }`}
                      >
                        {isDebt ? '+' : isCash ? '' : '-'} {formatFCFA(tx.amount, currency)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Top 5 Debtors */}
        <section
          aria-labelledby="top-debtors-heading"
          className="rounded-2xl border border-slate-200 bg-white lg:col-span-6"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 id="top-debtors-heading" className="text-base font-bold text-slate-900">
                Top 5 des clients à relancer
              </h2>
              <p className="text-xs text-slate-500">Classés du plus gros solde au plus petit</p>
            </div>
            {totalCustomerCount > 0 && (
              <button
                type="button"
                onClick={onViewAllCustomers}
                className="min-h-[40px] rounded-lg px-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 whitespace-nowrap shrink-0"
              >
                Tout voir
              </button>
            )}
          </div>

          {loading ? (
            <div className="divide-y divide-slate-100 px-5">
              {[1, 2, 3].map((item) => (
                <div key={item} className="flex items-center justify-between py-4">
                  <div className="space-y-2">
                    <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
                    <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
                  </div>
                  <div className="h-5 w-24 animate-pulse rounded bg-slate-200" />
                </div>
              ))}
            </div>
          ) : totalCustomerCount === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-semibold text-slate-900">
                Aucun client enregistré pour le moment
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ajoutez un client pour suivre ses crédits et envoyer des rappels WhatsApp.
              </p>
              <button
                type="button"
                onClick={onNewCustomer}
                className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Ajouter un client
              </button>
            </div>
          ) : topDebtors.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-semibold text-emerald-800">Aucune dette en cours</p>
              <p className="mt-1 text-xs text-slate-500">
                Tous vos clients sont à jour dans leurs paiements.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {topDebtors.map((customer) => (
                <li key={customer.id} className="flex items-center gap-2 px-4 py-2 sm:px-5">
                  <button
                    type="button"
                    onClick={() => onSelectCustomer(customer.id)}
                    className="flex min-h-[56px] flex-1 items-center justify-between gap-3 rounded-xl px-1.5 py-2 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                        {customer.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {customer.whatsappNumber}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-bold text-amber-800 tabular-nums sm:text-base">
                        {formatFCFA(customer.balance, currency)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    </div>
                  </button>

                  <a
                    href={buildWhatsAppReminderUrl(
                      customer.whatsappNumber,
                      customer.name,
                      customer.balance,
                      shopName,
                      whatsappTemplate,
                      currency,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Envoyer un rappel WhatsApp à ${customer.name}`}
                    title={`Rappel WhatsApp (${customer.name})`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-5 w-5" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Mini-shop quick access bar */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">Mini-boutique publique & produits</p>
            <p className="text-xs text-slate-600">
              Gérez vos articles en ligne et convertissez les commandes WhatsApp dans le carnet.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenProducts}
          className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          Ouvrir Mes produits
        </button>
      </section>
    </div>
  );
};

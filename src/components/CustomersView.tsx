import React, { useMemo, useState } from 'react';
import { ChevronRight, MapPin, Search, UserPlus, Users } from 'lucide-react';
import { formatFCFA } from '../lib/format.ts';
import type { CustomerWithBalance } from './HomeView.tsx';
import { EmptyState } from './ui/EmptyState.tsx';

type CustomerFilter = 'all' | 'with_debt' | 'up_to_date';
type CustomerSort = 'debt_desc' | 'name_asc' | 'debt_asc';

interface CustomersViewProps {
  customers: CustomerWithBalance[];
  pendingCustomerIds: Set<string>;
  currency?: string;
  loading: boolean;
  onSelectCustomer: (customerId: string) => void;
  onNewCustomer: () => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  pendingCustomerIds,
  currency = 'FCFA',
  loading,
  onSelectCustomer,
  onNewCustomer,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [sortBy, setSortBy] = useState<CustomerSort>('debt_desc');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (filter === 'with_debt' && c.balance <= 0) return false;
      if (filter === 'up_to_date' && c.balance > 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.whatsappNumber.toLowerCase().includes(q) ||
        (c.address ?? '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name, 'fr');
      }
      if (sortBy === 'debt_asc') {
        if (a.balance !== b.balance) return a.balance - b.balance;
        return a.name.localeCompare(b.name, 'fr');
      }
      if (b.balance !== a.balance) return b.balance - a.balance;
      return a.name.localeCompare(b.name, 'fr');
    });
  }, [customers, query, filter, sortBy]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher par nom, téléphone ou adresse..."
            aria-label="Rechercher un client"
            className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pr-4 pl-11 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <button
          type="button"
          onClick={onNewCustomer}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Nouveau client
        </button>
      </div>

      {/* Filter & Sort Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              { id: 'all', label: 'Tous' },
              { id: 'with_debt', label: 'Avec dette' },
              { id: 'up_to_date', label: 'À jour' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`min-h-[38px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-initial ${
                filter === opt.id
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="customers-sort" className="text-xs font-semibold text-slate-600 whitespace-nowrap">
            Trier par
          </label>
          <select
            id="customers-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CustomerSort)}
            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 sm:w-auto"
          >
            <option value="debt_desc">Plus grosse dette</option>
            <option value="name_asc">Nom (A-Z)</option>
            <option value="debt_asc">Plus petite dette</option>
          </select>
        </div>
      </div>

      {loading ? (
        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="divide-y divide-slate-100 px-5">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-center justify-between py-4">
                <div className="space-y-2">
                  <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="h-5 w-24 animate-pulse rounded bg-slate-200" />
              </div>
            ))}
          </div>
        </section>
      ) : customers.length === 0 ? (
        <EmptyState
          title="Aucun client enregistré"
          description="Ajoutez un client avec son nom et son numéro WhatsApp pour démarrer votre suivi."
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          actionLabel="Ajouter un client"
          onAction={onNewCustomer}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Aucun résultat"
          description={
            query.trim()
              ? `Aucun client ne correspond à « ${query.trim()} ».`
              : 'Aucun client dans cette catégorie pour le moment.'
          }
        />
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {filtered.map((customer) => {
              const statusLabel =
                customer.balance > 0
                  ? 'À recevoir'
                  : customer.balance < 0
                    ? 'Avance'
                    : 'À jour';

              const amountColor =
                customer.balance > 0
                  ? 'text-amber-800'
                  : customer.balance < 0
                    ? 'text-emerald-700'
                    : 'text-slate-600';

              return (
                <li key={customer.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCustomer(customer.id)}
                    className="flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-slate-900">
                        {customer.name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500 tabular-nums">
                        <span>{customer.whatsappNumber}</span>
                        <span>· {statusLabel}</span>
                        {customer.address ? (
                          <span className="inline-flex items-center gap-0.5 truncate">
                            <span>·</span>
                            <MapPin className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                            <span className="truncate max-w-[160px]">{customer.address}</span>
                          </span>
                        ) : null}
                        {pendingCustomerIds.has(customer.id) ? (
                          <span className="font-medium text-amber-800">· À synchroniser</span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-base font-bold tabular-nums ${amountColor}`}>
                        {formatFCFA(customer.balance, currency)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
};

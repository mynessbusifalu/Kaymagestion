import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  Film,
  Home,
  Plus,
  Receipt,
  Settings,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import { AuthView } from './components/AuthView.tsx';
import { CustomerDetailView } from './components/CustomerDetailView.tsx';
import { CustomerModal } from './components/CustomerModal.tsx';
import { CustomersView } from './components/CustomersView.tsx';
import { HomeView, type CustomerWithBalance } from './components/HomeView.tsx';
import { OfflineBanner } from './components/OfflineBanner.tsx';
import { ProductsView } from './components/ProductsView.tsx';
import { PublicShopView } from './components/PublicShopView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { SimulationStudio } from './components/SimulationStudio.tsx';
import { SyncQueueModal } from './components/SyncQueueModal.tsx';
import { TransactionModal } from './components/TransactionModal.tsx';
import { TransactionsView } from './components/TransactionsView.tsx';
import { useOnlineStatus } from './hooks/useOnlineStatus.ts';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import { DEFAULT_WHATSAPP_TEMPLATE } from './lib/format.ts';
import {
  applyOperationLocally,
  applyQueueToSnapshot,
  getPendingEntitySets,
  loadCachedLedger,
  loadPendingQueue,
  saveCachedLedger,
  savePendingQueue,
  type CustomerRecord,
  type LedgerSnapshot,
  type PaymentMethod,
  type QueuedOperation,
  type TransactionRecord,
  type TransactionType,
} from './lib/offlineStore.ts';

type ActiveTab =
  | 'home'
  | 'customers'
  | 'transactions'
  | 'reports'
  | 'products'
  | 'settings';

const TAB_TITLES: Record<ActiveTab, string> = {
  home: 'Accueil',
  customers: 'Gestion des clients',
  transactions: 'Transactions',
  reports: 'Statistiques',
  products: 'Mes produits',
  settings: 'Paramètres',
};

function getPublicShopSlugFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/boutique\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function getSimulationParams(): {
  active: boolean;
  tab: 'interactive' | 'video';
  record: boolean;
} {
  if (typeof window === 'undefined') {
    return { active: false, tab: 'interactive', record: false };
  }
  const active = /^\/simulation\/?$/.test(window.location.pathname);
  const params = new URLSearchParams(window.location.search);
  return {
    active,
    tab: params.get('tab') === 'video' ? 'video' : 'interactive',
    record: params.get('record') === '1',
  };
}

export default function App() {
  const [simOverlayTab, setSimOverlayTab] = useState<'interactive' | 'video' | null>(() => {
    const sim = getSimulationParams();
    return sim.active ? sim.tab : null;
  });
  const isRecordingMode = getSimulationParams().record;

  const publicShopSlug = getPublicShopSlugFromUrl();
  if (publicShopSlug) {
    return <PublicShopView slug={publicShopSlug} />;
  }

  if (simOverlayTab) {
    return (
      <SimulationStudio
        initialTab={simOverlayTab}
        isRecordingMode={isRecordingMode}
        onClose={() => {
          setSimOverlayTab(null);
          if (window.location.pathname.startsWith('/simulation')) {
            window.history.replaceState({}, '', '/');
          }
        }}
      />
    );
  }

  return <AuthenticatedLedgerApp onOpenSimulation={(tab) => setSimOverlayTab(tab)} />;
}

function AuthenticatedLedgerApp({
  onOpenSimulation,
}: {
  onOpenSimulation: (tab: 'interactive' | 'video') => void;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [snapshot, setSnapshot] = useState<LedgerSnapshot | null>(null);
  const [pendingQueue, setPendingQueue] = useState<QueuedOperation[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [syncQueueModalOpen, setSyncQueueModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<TransactionType>('cash_sale');
  const [txModalCustomerId, setTxModalCustomerId] = useState<string | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<TransactionRecord | null>(null);

  const isOnline = useOnlineStatus();
  const syncingRef = useRef(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setSnapshot(null);
        setPendingQueue([]);
        setSelectedCustomerId(null);
        setLoadingLedger(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const fetchAndSync = useCallback(
    async (uid: string, email: string, options?: { manual?: boolean }) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      setIsSyncing(true);
      setLoadError(null);
      setSyncError(null);
      if (options?.manual) {
        setSyncFeedback(null);
      }

      try {
        const queued = loadPendingQueue(uid);
        let serverSnapshot: LedgerSnapshot;

        if (queued.length > 0) {
          const syncRes = await authFetch('/api/sync', {
            method: 'POST',
            body: JSON.stringify({
              operations: queued.map(({ op, payload }) => ({ op, payload })),
            }),
          });
          if (!syncRes.ok) {
            const errBody = await syncRes.json().catch(() => ({}));
            throw new Error(errBody.error || 'Échec de la synchronisation.');
          }
          serverSnapshot = (await syncRes.json()) as LedgerSnapshot;
          savePendingQueue(uid, []);
          setPendingQueue([]);
        } else {
          const res = await authFetch('/api/ledger');
          if (!res.ok) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.error || 'Impossible de charger votre carnet.');
          }
          serverSnapshot = (await res.json()) as LedgerSnapshot;
        }

        const withTimestamp: LedgerSnapshot = {
          ...serverSnapshot,
          email: serverSnapshot.email || email,
          lastSyncedAt: new Date().toISOString(),
        };
        saveCachedLedger(uid, withTimestamp);
        setSnapshot(withTimestamp);
        if (options?.manual) {
          setSyncFeedback({
            type: 'success',
            message:
              queued.length > 0
                ? `${queued.length} opération${queued.length > 1 ? 's' : ''} synchronisée${queued.length > 1 ? 's' : ''} avec succès.`
                : 'Carnet synchronisé avec le serveur.',
          });
        }
      } catch (err) {
        const message =
          err instanceof TypeError
            ? 'Réseau inaccessible. Vos opérations restent en attente sur le téléphone.'
            : err instanceof Error
              ? err.message
              : 'Impossible de synchroniser les données. Vérifiez votre connexion.';

        const cached = loadCachedLedger(uid);
        const queue = loadPendingQueue(uid);
        if (cached) {
          setSnapshot(applyQueueToSnapshot(cached, queue));
        } else if (!options?.manual) {
          setLoadError(message);
        }

        if (queue.length > 0) {
          setSyncError(message);
        }
        if (options?.manual) {
          setSyncFeedback({ type: 'error', message });
        }
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
        setLoadingLedger(false);
      }
    },
    [],
  );

  // Hydrate from cache immediately on sign-in, then sync when online
  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const email = user.email ?? '';

    const cached = loadCachedLedger(uid);
    const queued = loadPendingQueue(uid);
    setPendingQueue(queued);

    if (cached) {
      setSnapshot(applyQueueToSnapshot(cached, queued));
      setLoadingLedger(false);
    } else {
      const starter: LedgerSnapshot = {
        shopName: 'Ma Boutique',
        currency: 'FCFA',
        whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
        email,
        customers: [],
        transactions: [],
      };
      setSnapshot(applyQueueToSnapshot(starter, queued));
      setLoadingLedger(isOnline);
    }

    if (isOnline) {
      void fetchAndSync(uid, email);
    } else {
      setLoadingLedger(false);
    }
  }, [user, isOnline, fetchAndSync]);

  const commitOperation = useCallback(
    async (
      operation: QueuedOperation,
      onlineRequest: () => Promise<Response>,
    ) => {
      if (!user) return;
      const uid = user.uid;

      // Always apply optimistically to local UI & cache immediately
      setSnapshot((prev) => {
        const base: LedgerSnapshot = prev ?? {
          shopName: 'Ma Boutique',
          currency: 'FCFA',
          whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
          email: user.email ?? '',
          customers: [],
          transactions: [],
        };
        const updated = applyOperationLocally(base, operation);
        saveCachedLedger(uid, updated);
        return updated;
      });

      const enqueueLocally = () => {
        const currentQueue = loadPendingQueue(uid);
        const queuedOp: QueuedOperation = {
          ...operation,
          queuedAt: operation.queuedAt ?? new Date().toISOString(),
        };
        const nextQueue = [...currentQueue, queuedOp];
        savePendingQueue(uid, nextQueue);
        setPendingQueue(nextQueue);
      };

      if (!isOnline) {
        enqueueLocally();
        return;
      }

      try {
        const res = await onlineRequest();
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          if (res.status >= 400 && res.status < 500) {
            void fetchAndSync(uid, user.email ?? '');
            throw new Error(body.error || 'Données invalides.');
          }
          enqueueLocally();
          return;
        }
        void fetchAndSync(uid, user.email ?? '');
      } catch (err) {
        if (err instanceof TypeError) {
          enqueueLocally();
          return;
        }
        throw err;
      }
    },
    [user, isOnline, fetchAndSync],
  );

  // Recalculate customer debt balance strictly from credit sales minus payments
  const balancesByCustomer = useMemo(() => {
    const map: Record<string, number> = {};
    if (!snapshot) return map;
    for (const c of snapshot.customers) {
      map[c.id] = 0;
    }
    for (const tx of snapshot.transactions) {
      if (!tx.customerId) continue;
      const current = map[tx.customerId] ?? 0;
      if (tx.type === 'sale_credit') {
        map[tx.customerId] = current + tx.amount;
      } else if (tx.type === 'payment') {
        map[tx.customerId] = current - tx.amount;
      }
    }
    return map;
  }, [snapshot]);

  const customersWithBalances: CustomerWithBalance[] = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.customers]
      .map((c) => ({
        ...c,
        balance: balancesByCustomer[c.id] ?? 0,
      }))
      .sort((a, b) => {
        if (b.balance !== a.balance) return b.balance - a.balance;
        return a.name.localeCompare(b.name, 'fr');
      });
  }, [snapshot, balancesByCustomer]);

  const totalOwed = useMemo(
    () =>
      customersWithBalances.reduce(
        (sum, c) => (c.balance > 0 ? sum + c.balance : sum),
        0,
      ),
    [customersWithBalances],
  );

  const debtorsCount = useMemo(
    () => customersWithBalances.filter((c) => c.balance > 0).length,
    [customersWithBalances],
  );

  const { monthlyRevenue, monthlyPayments } = useMemo(() => {
    if (!snapshot) return { monthlyRevenue: 0, monthlyPayments: 0 };
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let rev = 0;
    let pay = 0;
    for (const tx of snapshot.transactions) {
      if (!tx.transactionDate.startsWith(monthPrefix)) continue;
      if (tx.type === 'cash_sale' || tx.type === 'sale_credit') {
        rev += tx.amount;
      } else if (tx.type === 'payment') {
        pay += tx.amount;
      }
    }
    return { monthlyRevenue: rev, monthlyPayments: pay };
  }, [snapshot]);

  const customerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of snapshot?.customers ?? []) {
      map.set(c.id, c.name);
    }
    return map;
  }, [snapshot]);

  const lastTransactions = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.transactions]
      .sort((a, b) => {
        if (b.transactionDate !== a.transactionDate) {
          return b.transactionDate.localeCompare(a.transactionDate);
        }
        return b.createdAt.localeCompare(a.createdAt);
      })
      .slice(0, 5)
      .map((tx) => ({
        ...tx,
        customerName: tx.customerId
          ? customerNameById.get(tx.customerId) ?? 'Client supprimé'
          : 'Client de passage',
      }));
  }, [snapshot, customerNameById]);

  const topDebtors = useMemo(
    () => customersWithBalances.filter((c) => c.balance > 0).slice(0, 5),
    [customersWithBalances],
  );

  const selectedCustomer = useMemo(
    () => snapshot?.customers.find((c) => c.id === selectedCustomerId) ?? null,
    [snapshot, selectedCustomerId],
  );

  const selectedCustomerTransactions = useMemo(() => {
    if (!snapshot || !selectedCustomerId) return [];
    return snapshot.transactions
      .filter((tx) => tx.customerId === selectedCustomerId)
      .sort((a, b) => {
        if (b.transactionDate !== a.transactionDate) {
          return b.transactionDate.localeCompare(a.transactionDate);
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [snapshot, selectedCustomerId]);

  const { pendingTransactionIds, pendingCustomerIds } = useMemo(
    () => getPendingEntitySets(pendingQueue),
    [pendingQueue],
  );

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm font-medium text-slate-600">Chargement de Kayma...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthView onOpenSimulation={onOpenSimulation} />;
  }

  const shopName = snapshot?.shopName || 'Ma Boutique';
  const currency = snapshot?.currency || 'FCFA';
  const whatsappTemplate = snapshot?.whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE;

  const openTransactionModal = (
    type: TransactionType,
    customerId: string | null = null,
    txToEdit: TransactionRecord | null = null,
  ) => {
    setEditingTransaction(txToEdit);
    setTxModalType(txToEdit ? txToEdit.type : type);
    setTxModalCustomerId(txToEdit ? txToEdit.customerId : customerId);
    setTxModalOpen(true);
  };

  const handleSaveCustomer = async (input: {
    name: string;
    whatsappNumber: string;
    address: string | null;
    note: string | null;
  }) => {
    if (editingCustomer) {
      const op: QueuedOperation = {
        queueId: crypto.randomUUID(),
        op: 'update_customer',
        payload: {
          id: editingCustomer.id,
          name: input.name,
          whatsappNumber: input.whatsappNumber,
          address: input.address,
          note: input.note,
        },
      };
      await commitOperation(op, () =>
        authFetch(`/api/customers/${editingCustomer.id}`, {
          method: 'PATCH',
          body: JSON.stringify(input),
        }),
      );
      return;
    }

    const newId = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const op: QueuedOperation = {
      queueId: crypto.randomUUID(),
      op: 'create_customer',
      payload: {
        id: newId,
        name: input.name,
        whatsappNumber: input.whatsappNumber,
        address: input.address,
        note: input.note,
        createdAt,
      },
    };
    await commitOperation(op, () =>
      authFetch('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          id: newId,
          name: input.name,
          whatsappNumber: input.whatsappNumber,
          address: input.address,
          note: input.note,
          createdAt,
        }),
      }),
    );
  };

  const handleDeleteCustomer = async (customerId: string) => {
    const op: QueuedOperation = {
      queueId: crypto.randomUUID(),
      op: 'delete_customer',
      payload: { id: customerId },
    };
    await commitOperation(op, () =>
      authFetch(`/api/customers/${customerId}`, {
        method: 'DELETE',
      }),
    );
    setSelectedCustomerId(null);
  };

  const handleSaveTransaction = async (input: {
    customerId: string | null;
    type: TransactionType;
    paymentMethod: PaymentMethod;
    amount: number;
    note: string | null;
    transactionDate: string;
  }) => {
    if (editingTransaction) {
      const op: QueuedOperation = {
        queueId: crypto.randomUUID(),
        op: 'update_transaction',
        payload: {
          id: editingTransaction.id,
          customerId: input.customerId,
          type: input.type,
          paymentMethod: input.paymentMethod,
          amount: input.amount,
          note: input.note,
          transactionDate: input.transactionDate,
        },
      };
      await commitOperation(op, () =>
        authFetch(`/api/transactions/${editingTransaction.id}`, {
          method: 'PATCH',
          body: JSON.stringify(input),
        }),
      );
      return;
    }

    const newId = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const op: QueuedOperation = {
      queueId: crypto.randomUUID(),
      op: 'create_transaction',
      payload: {
        id: newId,
        customerId: input.customerId,
        type: input.type,
        paymentMethod: input.paymentMethod,
        amount: input.amount,
        note: input.note,
        transactionDate: input.transactionDate,
        createdAt,
      },
    };
    await commitOperation(op, () =>
      authFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          id: newId,
          customerId: input.customerId,
          type: input.type,
          paymentMethod: input.paymentMethod,
          amount: input.amount,
          note: input.note,
          transactionDate: input.transactionDate,
          createdAt,
        }),
      }),
    );
  };

  const handleDeleteTransaction = async (txId: string) => {
    const op: QueuedOperation = {
      queueId: crypto.randomUUID(),
      op: 'delete_transaction',
      payload: { id: txId },
    };
    await commitOperation(op, () =>
      authFetch(`/api/transactions/${txId}`, {
        method: 'DELETE',
      }),
    );
  };

  const handleSaveShopProfile = async (input: {
    shopName: string;
    shopSlug: string | null;
    shopWhatsapp: string | null;
    shopLogoUrl: string | null;
    shopAddress: string | null;
    currency: string;
    whatsappTemplate: string;
  }) => {
    const onlyNameChanged =
      input.shopSlug === (snapshot?.shopSlug ?? null) &&
      input.shopWhatsapp === (snapshot?.shopWhatsapp ?? null) &&
      input.shopLogoUrl === (snapshot?.shopLogoUrl ?? null) &&
      input.shopAddress === (snapshot?.shopAddress ?? null) &&
      input.currency === (snapshot?.currency ?? 'FCFA') &&
      input.whatsappTemplate === (snapshot?.whatsappTemplate ?? DEFAULT_WHATSAPP_TEMPLATE);

    if (!isOnline) {
      if (onlyNameChanged) {
        const op: QueuedOperation = {
          queueId: crypto.randomUUID(),
          op: 'update_shop',
          payload: { shopName: input.shopName },
        };
        await commitOperation(op, () =>
          authFetch('/api/settings', {
            method: 'PATCH',
            body: JSON.stringify({ shopName: input.shopName }),
          }),
        );
        return;
      }
      throw new Error(
        'Connexion internet requise pour modifier les paramètres complets de la boutique.',
      );
    }

    const res = await authFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Impossible d’enregistrer les paramètres.');
    }
    const updated = (await res.json()) as {
      shopName: string;
      shopSlug: string | null;
      shopWhatsapp: string | null;
      shopLogoUrl: string | null;
      shopAddress: string | null;
      currency: string;
      whatsappTemplate: string;
    };

    setSnapshot((prev) => {
      const base: LedgerSnapshot = prev ?? {
        shopName: updated.shopName,
        email: user.email ?? '',
        customers: [],
        transactions: [],
      };
      const next: LedgerSnapshot = {
        ...base,
        shopName: updated.shopName,
        shopSlug: updated.shopSlug,
        shopWhatsapp: updated.shopWhatsapp,
        shopLogoUrl: updated.shopLogoUrl,
        shopAddress: updated.shopAddress,
        currency: updated.currency,
        whatsappTemplate: updated.whatsappTemplate,
      };
      saveCachedLedger(user.uid, next);
      return next;
    });
  };

  const navigateTab = (tab: ActiveTab) => {
    setSelectedCustomerId(null);
    setActiveTab(tab);
  };

  const handleForceSync = () => {
    if (user) {
      void fetchAndSync(user.uid, user.email ?? '', { manual: true });
    }
  };

  const handleRemoveQueueItem = (queueId: string) => {
    if (!user) return;
    const uid = user.uid;
    const nextQueue = loadPendingQueue(uid).filter((item) => item.queueId !== queueId);
    savePendingQueue(uid, nextQueue);
    setPendingQueue(nextQueue);
    setSyncError(null);
    setSyncFeedback(null);

    const cached = loadCachedLedger(uid) ?? {
      shopName: 'Ma Boutique',
      currency: 'FCFA',
      whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
      email: user.email ?? '',
      customers: [],
      transactions: [],
    };
    setSnapshot(applyQueueToSnapshot(cached, nextQueue));
  };

  const sidebarItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof Home;
  }> = [
    { id: 'home', label: 'Accueil', icon: Home },
    { id: 'customers', label: 'Clients', icon: Users },
    { id: 'transactions', label: 'Transactions', icon: Receipt },
    { id: 'reports', label: 'Statistiques', icon: BarChart3 },
    { id: 'products', label: 'Mes produits', icon: ShoppingBag },
    { id: 'settings', label: 'Paramètres', icon: Settings },
  ];

  const desktopTitle = selectedCustomer ? selectedCustomer.name : TAB_TITLES[activeTab];

  return (
    <div className="min-h-screen bg-slate-50/40 text-slate-900 md:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-slate-200 md:bg-white">
        <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5">
          {snapshot?.shopLogoUrl ? (
            <img
              src={snapshot.shopLogoUrl}
              alt=""
              className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Store className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => navigateTab('home')}
              className="block text-left text-lg font-bold tracking-tight text-slate-900"
            >
              Kayma
            </button>
            <p className="truncate text-xs font-medium text-slate-500">{shopName}</p>
          </div>
        </div>

        <nav aria-label="Menu principal" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.id === 'customers'
                ? activeTab === 'customers' || Boolean(selectedCustomer)
                : activeTab === item.id && !selectedCustomer;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4 space-y-2.5">
          <button
            type="button"
            onClick={() => onOpenSimulation('interactive')}
            className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-emerald-50 hover:text-emerald-800 whitespace-nowrap"
          >
            <Film className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>Simulation & Vidéo guide</span>
          </button>
          <p className="truncate text-xs font-medium text-slate-500">
            {snapshot?.email || user.email}
          </p>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Top Bar */}
        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-8 backdrop-blur-md md:flex">
          <h2 className="truncate text-lg font-bold text-slate-900">{desktopTitle}</h2>
          <button
            type="button"
            onClick={() => openTransactionModal('cash_sale', selectedCustomer?.id ?? null)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nouvelle vente
          </button>
        </header>

        {/* Mobile Compact Header (48px) */}
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              Kayma
            </span>
            <span className="truncate text-xs font-medium text-slate-500">· {shopName}</span>
          </div>
          <button
            type="button"
            onClick={() => navigateTab('products')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              activeTab === 'products' && !selectedCustomer
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            Boutique
          </button>
        </header>

        <OfflineBanner
          isOnline={isOnline}
          pendingCount={pendingQueue.length}
          isSyncing={isSyncing}
          syncError={syncError}
          onSyncNow={handleForceSync}
          onOpenQueue={() => {
            setSyncFeedback(null);
            setSyncQueueModalOpen(true);
          }}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 sm:px-6 md:px-8 md:pt-7 md:pb-12">
          {loadError && (
            <div
              role="alert"
              className="mb-5 flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm font-medium text-red-800">{loadError}</p>
              <button
                type="button"
                onClick={handleForceSync}
                className="min-h-[40px] rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
              >
                Réessayer
              </button>
            </div>
          )}

          {selectedCustomer ? (
            <CustomerDetailView
              customer={selectedCustomer}
              balance={balancesByCustomer[selectedCustomer.id] ?? 0}
              transactions={selectedCustomerTransactions}
              shopName={shopName}
              currency={currency}
              whatsappTemplate={whatsappTemplate}
              pendingTransactionIds={pendingTransactionIds}
              isCustomerPending={pendingCustomerIds.has(selectedCustomer.id)}
              onBack={() => setSelectedCustomerId(null)}
              onEditCustomer={() => {
                setEditingCustomer(selectedCustomer);
                setCustomerModalOpen(true);
              }}
              onDeleteCustomer={() => handleDeleteCustomer(selectedCustomer.id)}
              onAddDebt={() => openTransactionModal('sale_credit', selectedCustomer.id)}
              onAddPayment={() => openTransactionModal('payment', selectedCustomer.id)}
              onEditTransaction={(tx) => openTransactionModal(tx.type, tx.customerId, tx)}
              onDeleteTransaction={handleDeleteTransaction}
            />
          ) : activeTab === 'home' ? (
            <HomeView
              shopName={shopName}
              currency={currency}
              whatsappTemplate={whatsappTemplate}
              monthlyRevenue={monthlyRevenue}
              totalOwed={totalOwed}
              monthlyPayments={monthlyPayments}
              debtorsCount={debtorsCount}
              lastTransactions={lastTransactions}
              topDebtors={topDebtors}
              totalCustomerCount={customersWithBalances.length}
              loading={loadingLedger}
              onNewSale={() => openTransactionModal('cash_sale')}
              onAddPayment={() => openTransactionModal('payment')}
              onNewCustomer={() => {
                setEditingCustomer(null);
                setCustomerModalOpen(true);
              }}
              onSelectCustomer={(id) => setSelectedCustomerId(id)}
              onViewAllCustomers={() => navigateTab('customers')}
              onViewAllTransactions={() => navigateTab('transactions')}
              onOpenProducts={() => navigateTab('products')}
            />
          ) : activeTab === 'customers' ? (
            <CustomersView
              customers={customersWithBalances}
              pendingCustomerIds={pendingCustomerIds}
              currency={currency}
              loading={loadingLedger}
              onSelectCustomer={(id) => setSelectedCustomerId(id)}
              onNewCustomer={() => {
                setEditingCustomer(null);
                setCustomerModalOpen(true);
              }}
            />
          ) : activeTab === 'transactions' ? (
            <TransactionsView
              transactions={snapshot?.transactions ?? []}
              customers={snapshot?.customers ?? []}
              pendingTransactionIds={pendingTransactionIds}
              currency={currency}
              loading={loadingLedger}
              onNewTransaction={(type = 'cash_sale') => openTransactionModal(type)}
              onEditTransaction={(tx) => openTransactionModal(tx.type, tx.customerId, tx)}
              onDeleteTransaction={handleDeleteTransaction}
              onSelectCustomer={(id) => setSelectedCustomerId(id)}
            />
          ) : activeTab === 'products' ? (
            <ProductsView
              shopName={shopName}
              shopSlug={snapshot?.shopSlug}
              shopWhatsapp={snapshot?.shopWhatsapp}
              isOnline={isOnline}
              onGoToSettings={() => navigateTab('settings')}
              onOrderConverted={handleForceSync}
              onOpenSimulation={() => onOpenSimulation('interactive')}
            />
          ) : activeTab === 'reports' ? (
            <ReportsView
              snapshot={snapshot}
              currency={currency}
              isOnline={isOnline}
              pendingCount={pendingQueue.length}
              onSelectCustomer={(id) => setSelectedCustomerId(id)}
            />
          ) : (
            <SettingsView
              shopName={shopName}
              shopSlug={snapshot?.shopSlug}
              shopWhatsapp={snapshot?.shopWhatsapp}
              shopLogoUrl={snapshot?.shopLogoUrl}
              shopAddress={snapshot?.shopAddress}
              currency={currency}
              whatsappTemplate={whatsappTemplate}
              email={snapshot?.email || user.email || ''}
              isOnline={isOnline}
              pendingCount={pendingQueue.length}
              isSyncing={isSyncing}
              lastSyncedAt={snapshot?.lastSyncedAt}
              syncFeedback={syncFeedback}
              onSaveShopProfile={handleSaveShopProfile}
              onSyncNow={handleForceSync}
              onOpenQueue={() => {
                setSyncFeedback(null);
                setSyncQueueModalOpen(true);
              }}
              onLogout={logOut}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (56px, total sticky mobile height = 104px <= 15%) */}
      <nav
        aria-label="Menu mobile"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => navigateTab('home')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 ${
              activeTab === 'home' && !selectedCustomer
                ? 'text-emerald-700'
                : 'text-slate-500'
            }`}
          >
            <Home className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold">Accueil</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('customers')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 ${
              activeTab === 'customers' || Boolean(selectedCustomer)
                ? 'text-emerald-700'
                : 'text-slate-500'
            }`}
          >
            <Users className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold">Clients</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('transactions')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 ${
              activeTab === 'transactions' && !selectedCustomer
                ? 'text-emerald-700'
                : 'text-slate-500'
            }`}
          >
            <Receipt className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold">Transactions</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('reports')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 ${
              activeTab === 'reports' && !selectedCustomer
                ? 'text-emerald-700'
                : 'text-slate-500'
            }`}
          >
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold">Stats</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTab('settings')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 ${
              activeTab === 'settings' && !selectedCustomer
                ? 'text-emerald-700'
                : 'text-slate-500'
            }`}
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] font-semibold">Réglages</span>
          </button>
        </div>
      </nav>

      <CustomerModal
        open={customerModalOpen}
        editingCustomer={editingCustomer}
        onClose={() => {
          setCustomerModalOpen(false);
          setEditingCustomer(null);
        }}
        onSave={handleSaveCustomer}
      />

      <TransactionModal
        open={txModalOpen}
        initialType={txModalType}
        editingTransaction={editingTransaction}
        preselectedCustomerId={txModalCustomerId}
        customers={customersWithBalances}
        balancesByCustomer={balancesByCustomer}
        currency={currency}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTransaction(null);
        }}
        onSave={handleSaveTransaction}
        onRequestNewCustomer={() => {
          setEditingCustomer(null);
          setCustomerModalOpen(true);
        }}
      />

      <SyncQueueModal
        open={syncQueueModalOpen}
        isOnline={isOnline}
        isSyncing={isSyncing}
        queue={pendingQueue}
        customers={snapshot?.customers ?? []}
        currency={currency}
        lastSyncedAt={snapshot?.lastSyncedAt}
        syncFeedback={syncFeedback}
        onClose={() => setSyncQueueModalOpen(false)}
        onForceSync={handleForceSync}
        onRemoveQueueItem={handleRemoveQueueItem}
      />
    </div>
  );
}

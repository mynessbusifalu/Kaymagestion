import React from 'react';
import { AlertCircle, Clock, ListFilter, RefreshCw, WifiOff } from 'lucide-react';

interface OfflineBannerProps {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  syncError: string | null;
  onSyncNow: () => void;
  onOpenQueue: () => void;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  isOnline,
  pendingCount,
  isSyncing,
  syncError,
  onSyncNow,
  onOpenQueue,
}) => {
  if (isOnline && pendingCount === 0 && !isSyncing && !syncError) {
    return null;
  }

  const isWarning = !isOnline || !!syncError;
  const containerStyle = isWarning
    ? 'border-b border-amber-200 bg-amber-50 text-amber-950'
    : 'border-b border-emerald-200 bg-emerald-50 text-emerald-950';

  return (
    <div role="status" className={`${containerStyle} px-4 py-2.5`}>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 text-xs sm:text-sm">
        <div className="flex min-w-0 items-center gap-2 font-medium">
          {!isOnline ? (
            <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          ) : syncError ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          ) : (
            <Clock className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          )}
          <span className="truncate">
            {!isOnline
              ? `Hors ligne · ${
                  pendingCount > 0
                    ? `${pendingCount} opération${pendingCount > 1 ? 's' : ''} en file`
                    : 'Données en cache'
                }`
              : syncError
                ? syncError
                : isSyncing
                  ? 'Synchronisation des opérations en cours...'
                  : `${pendingCount} opération${pendingCount > 1 ? 's' : ''} en attente d’envoi`}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={onOpenQueue}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isWarning
                  ? 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100/70'
                  : 'border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100/70'
              }`}
            >
              <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />
              Voir la file ({pendingCount})
            </button>
          )}

          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 ${
              isWarning
                ? 'bg-amber-700 hover:bg-amber-800'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Forcer synchro
          </button>
        </div>
      </div>
    </div>
  );
};

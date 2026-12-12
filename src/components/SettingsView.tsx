import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ImagePlus,
  KeyRound,
  ListFilter,
  Loader2,
  LogOut,
  MessageSquareText,
  RefreshCw,
  Share2,
  Store,
  Trash2,
} from 'lucide-react';
import { authFetch, changeAccountPassword } from '../lib/firebase.ts';
import {
  buildWhatsAppReminderMessage,
  buildWhatsAppShopShareUrl,
  DEFAULT_WHATSAPP_TEMPLATE,
  getPublicShopUrl,
  getTodayISO,
  normalizeSlug,
  validatePhoneClient,
} from '../lib/format.ts';
import { compressImageToDataUrl } from '../lib/imageUtils.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

const CURRENCY_OPTIONS = ['FCFA', 'XOF', 'XAF', 'GNF', 'EUR', 'USD'];

interface SettingsViewProps {
  shopName: string;
  shopSlug: string | null | undefined;
  shopWhatsapp: string | null | undefined;
  shopLogoUrl: string | null | undefined;
  shopAddress: string | null | undefined;
  currency: string;
  whatsappTemplate: string;
  email: string;
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedAt?: string;
  syncFeedback: { type: 'success' | 'error'; message: string } | null;
  onSaveShopProfile: (input: {
    shopName: string;
    shopSlug: string | null;
    shopWhatsapp: string | null;
    shopLogoUrl: string | null;
    shopAddress: string | null;
    currency: string;
    whatsappTemplate: string;
  }) => Promise<void>;
  onSyncNow: () => void;
  onOpenQueue: () => void;
  onLogout: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  shopName,
  shopSlug,
  shopWhatsapp,
  shopLogoUrl,
  shopAddress,
  currency,
  whatsappTemplate,
  email,
  isOnline,
  pendingCount,
  isSyncing,
  lastSyncedAt,
  syncFeedback,
  onSaveShopProfile,
  onSyncNow,
  onOpenQueue,
  onLogout,
}) => {
  const [nameInput, setNameInput] = useState(shopName);
  const [slugInput, setSlugInput] = useState(shopSlug ?? '');
  const [whatsappInput, setWhatsappInput] = useState(shopWhatsapp ?? '');
  const [logoInput, setLogoInput] = useState<string | null>(shopLogoUrl ?? null);
  const [addressInput, setAddressInput] = useState(shopAddress ?? '');
  const [currencyInput, setCurrencyInput] = useState(currency || 'FCFA');
  const [templateInput, setTemplateInput] = useState(
    whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE,
  );
  const [compressingLogo, setCompressingLogo] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNameInput(shopName);
  }, [shopName]);

  useEffect(() => {
    setSlugInput(shopSlug ?? '');
  }, [shopSlug]);

  useEffect(() => {
    setWhatsappInput(shopWhatsapp ?? '');
  }, [shopWhatsapp]);

  useEffect(() => {
    setLogoInput(shopLogoUrl ?? null);
  }, [shopLogoUrl]);

  useEffect(() => {
    setAddressInput(shopAddress ?? '');
  }, [shopAddress]);

  useEffect(() => {
    setCurrencyInput(currency || 'FCFA');
  }, [currency]);

  useEffect(() => {
    setTemplateInput(whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE);
  }, [whatsappTemplate]);

  const handleLogoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setSavedNotice(false);
    setCompressingLogo(true);
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxDimension: 320,
        quality: 0.78,
        maxDataUrlChars: 150_000,
      });
      setLogoInput(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du traitement du logo.');
    } finally {
      setCompressingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setError('Veuillez saisir le nom de votre boutique.');
      return;
    }

    const normalizedSlug = slugInput.trim() ? normalizeSlug(slugInput) : null;
    if (normalizedSlug && !/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(normalizedSlug)) {
      setError(
        'Le lien de boutique doit contenir entre 3 et 50 caractères (lettres, chiffres, tirets).',
      );
      return;
    }

    let normalizedWhatsapp: string | null = null;
    if (whatsappInput.trim()) {
      const check = validatePhoneClient(whatsappInput);
      if (check.valid === false) {
        setError(check.error);
        return;
      }
      normalizedWhatsapp = check.normalized;
    }

    const finalTemplate = templateInput.trim() || DEFAULT_WHATSAPP_TEMPLATE;

    setError(null);
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveShopProfile({
        shopName: trimmedName,
        shopSlug: normalizedSlug,
        shopWhatsapp: normalizedWhatsapp,
        shopLogoUrl: logoInput,
        shopAddress: addressInput.trim() || null,
        currency: currencyInput,
        whatsappTemplate: finalTemplate,
      });
      setSlugInput(normalizedSlug ?? '');
      setWhatsappInput(normalizedWhatsapp ?? '');
      setTemplateInput(finalTemplate);
      setSavedNotice(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de mettre à jour les paramètres de la boutique.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleInsertVariable = (token: string) => {
    setTemplateInput((prev) => {
      const space = prev.length > 0 && !prev.endsWith(' ') ? ' ' : '';
      return `${prev}${space}${token}`.slice(0, 400);
    });
    setSavedNotice(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      setPwMessage({ type: 'error', text: 'Saisissez votre mot de passe actuel.' });
      return;
    }
    if (newPassword.length < 6) {
      setPwMessage({
        type: 'error',
        text: 'Le nouveau mot de passe doit contenir au moins 6 caractères.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMessage({
        type: 'error',
        text: 'Les deux nouveaux mots de passe ne correspondent pas.',
      });
      return;
    }

    setPwSaving(true);
    setPwMessage(null);
    try {
      await changeAccountPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMessage({ type: 'success', text: 'Mot de passe mis à jour avec succès.' });
    } catch (err) {
      setPwMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de modifier le mot de passe. Vérifiez votre mot de passe actuel.',
      });
    } finally {
      setPwSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    if (!isOnline) {
      setBackupError('Connexion internet requise pour télécharger la sauvegarde complète.');
      return;
    }
    setDownloadingBackup(true);
    setBackupError(null);
    try {
      const res = await authFetch('/api/backup');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Impossible de générer la sauvegarde.');
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `kayma-sauvegarde-${getTodayISO()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setBackupError(
        err instanceof Error ? err.message : 'Erreur lors du téléchargement de la sauvegarde.',
      );
    } finally {
      setDownloadingBackup(false);
    }
  };

  const previewSlug = slugInput.trim() ? normalizeSlug(slugInput) : '';
  const activePublicUrl = shopSlug ? getPublicShopUrl(shopSlug) : null;
  const templatePreview = buildWhatsAppReminderMessage(
    'Moussa Diop',
    25000,
    nameInput.trim() || shopName || 'Ma Boutique',
    templateInput,
    currencyInput,
  );

  const handleCopyLink = async () => {
    if (!activePublicUrl) return;
    try {
      await navigator.clipboard.writeText(activePublicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
        <div className="flex items-center gap-2.5">
          <Store className="h-5 w-5 text-emerald-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">Paramètres de la boutique</h2>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Ces informations servent aux rappels WhatsApp, aux reçus et à votre mini-boutique.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <span className="block text-sm font-semibold text-slate-800">
              Logo de la boutique (optionnel)
            </span>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              onChange={handleLogoPick}
              className="hidden"
            />
            <div className="mt-2 flex items-center gap-4">
              {logoInput ? (
                <img
                  src={logoInput}
                  alt="Logo boutique"
                  className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                  <Store className="h-6 w-6" aria-hidden="true" />
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={compressingLogo}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  {compressingLogo ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
                      Compression...
                    </>
                  ) : (
                    <>
                      <ImagePlus className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      {logoInput ? 'Changer' : 'Ajouter un logo'}
                    </>
                  )}
                </button>
                {logoInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoInput(null);
                      setSavedNotice(false);
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Retirer
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="shop-name" className="block text-sm font-semibold text-slate-800">
              Nom de la boutique
            </label>
            <input
              id="shop-name"
              type="text"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="Ex : Alimentation Diallo"
              maxLength={80}
              className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="shop-whatsapp" className="block text-sm font-semibold text-slate-800">
                Téléphone / WhatsApp
              </label>
              <input
                id="shop-whatsapp"
                type="tel"
                value={whatsappInput}
                onChange={(e) => {
                  setWhatsappInput(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder="+221 77 123 45 67"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label htmlFor="shop-currency" className="block text-sm font-semibold text-slate-800">
                Devise par défaut
              </label>
              <select
                id="shop-currency"
                value={currencyInput}
                onChange={(e) => {
                  setCurrencyInput(e.target.value);
                  setSavedNotice(false);
                }}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                {CURRENCY_OPTIONS.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="shop-address" className="block text-sm font-semibold text-slate-800">
              Adresse de la boutique (optionnel)
            </label>
            <input
              id="shop-address"
              type="text"
              value={addressInput}
              onChange={(e) => {
                setAddressInput(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="Ex : Marché Sandaga, Dakar"
              maxLength={160}
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="shop-slug" className="block text-sm font-semibold text-slate-800">
                Lien public mini-boutique (slug)
              </label>
              <button
                type="button"
                onClick={() => {
                  setSlugInput(normalizeSlug(nameInput));
                  setSavedNotice(false);
                }}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Générer depuis le nom
              </button>
            </div>
            <input
              id="shop-slug"
              type="text"
              value={slugInput}
              onChange={(e) => {
                setSlugInput(e.target.value);
                setSavedNotice(false);
              }}
              placeholder="Ex : alimentation-diallo"
              maxLength={50}
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            {previewSlug && (
              <p className="mt-1 text-xs text-slate-500">
                Adresse : <span className="font-semibold text-slate-700">/boutique/{previewSlug}</span>
              </p>
            )}
          </div>

          {/* Customizable WhatsApp reminder template */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="whatsapp-template"
                className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"
              >
                <MessageSquareText className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Modèle de rappel WhatsApp
              </label>
              <button
                type="button"
                onClick={() => {
                  setTemplateInput(DEFAULT_WHATSAPP_TEMPLATE);
                  setSavedNotice(false);
                }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline"
              >
                Réinitialiser
              </button>
            </div>

            <textarea
              id="whatsapp-template"
              rows={3}
              value={templateInput}
              onChange={(e) => {
                setTemplateInput(e.target.value);
                setSavedNotice(false);
              }}
              maxLength={400}
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500">Insérer :</span>
              {(['[Nom]', '[Montant]', '[Boutique]'] as const).map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => handleInsertVariable(token)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {token}
                </button>
              ))}
            </div>

            <p className="mt-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Aperçu : </span>
              {templatePreview}
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          {savedNotice && (
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Paramètres de boutique enregistrés.
            </p>
          )}

          <button
            type="submit"
            disabled={saving || compressingLogo}
            className="min-h-[48px] w-full rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 sm:w-auto"
          >
            {saving ? 'Enregistrement...' : 'Enregistrer les paramètres'}
          </button>
        </form>

        {activePublicUrl && (
          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold text-slate-500">Partager ma mini-boutique</p>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    Lien copié !
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-slate-600" aria-hidden="true" />
                    Copier le lien de ma boutique
                  </>
                )}
              </button>

              <a
                href={buildWhatsAppShopShareUrl(shopName, activePublicUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Partager sur WhatsApp
              </a>
            </div>
          </div>
        )}
      </section>

      <div className="space-y-4 lg:col-span-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Application sur téléphone</h2>
          <p className="mt-1 text-sm text-slate-600">
            Installez Kayma sur votre écran d’accueil pour y accéder vite, même avec un faible
            réseau.
          </p>
          <div className="mt-4">
            <PWAInstallButton variant="card" />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">Synchronisation et file d’attente</h2>
            <p className="mt-1 text-sm text-slate-600">
              {pendingCount > 0
                ? `${pendingCount} opération${pendingCount > 1 ? 's' : ''} en attente d’envoi vers le serveur`
                : 'Toutes vos données sont synchronisées'}
            </p>
            {lastSyncedAt && (
              <p className="mt-1 text-xs text-slate-500">
                Dernière mise à jour :{' '}
                {new Date(lastSyncedAt).toLocaleTimeString('fr-FR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            )}
          </div>

          {syncFeedback && (
            <div
              role="status"
              className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                syncFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {syncFeedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              )}
              <span>{syncFeedback.message}</span>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Synchronisation...' : 'Forcer la resynchronisation'}
            </button>

            <button
              type="button"
              onClick={onOpenQueue}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ListFilter className="h-4 w-4 text-slate-600" aria-hidden="true" />
              Voir la file ({pendingCount})
            </button>
          </div>
        </section>

        {/* Backup Export */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Sauvegarde des données</h2>
          <p className="mt-1 text-sm text-slate-600">
            Exportez une copie complète de vos clients, transactions et produits au format JSON.
          </p>
          {backupError && (
            <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {backupError}
            </p>
          )}
          <div className="mt-4">
            <button
              type="button"
              onClick={handleDownloadBackup}
              disabled={downloadingBackup}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              {downloadingBackup
                ? 'Préparation...'
                : 'Télécharger une sauvegarde (JSON)'}
            </button>
          </div>
        </section>

        {/* Change Password */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">Changer le mot de passe</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Pour les comptes créés par e-mail et mot de passe.
          </p>

          <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
            <div>
              <label htmlFor="pw-current" className="block text-xs font-semibold text-slate-700">
                Mot de passe actuel
              </label>
              <input
                id="pw-current"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pw-new" className="block text-xs font-semibold text-slate-700">
                  Nouveau mot de passe
                </label>
                <input
                  id="pw-new"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="pw-confirm" className="block text-xs font-semibold text-slate-700">
                  Confirmer
                </label>
                <input
                  id="pw-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            {pwMessage && (
              <p
                role={pwMessage.type === 'error' ? 'alert' : 'status'}
                className={`rounded-xl px-3 py-2 text-xs font-medium ${
                  pwMessage.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {pwMessage.text}
              </p>
            )}

            <button
              type="submit"
              disabled={pwSaving}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {pwSaving ? 'Mise à jour...' : 'Mettre à jour le mot de passe'}
            </button>
          </form>
        </section>

        {/* Account & Logout */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">Compte connecté</p>
              <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{email}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Se déconnecter
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

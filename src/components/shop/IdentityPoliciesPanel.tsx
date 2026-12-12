import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileText, ImagePlus, Palette } from 'lucide-react';
import { compressImageToDataUrl } from '../../lib/imageUtils.ts';
import type { ShopIdentitySettings } from '../../lib/offlineStore.ts';
import {
  BODY_FONT_OPTIONS,
  getDefaultPolicies,
  HEADING_FONT_OPTIONS,
  POLICY_LABELS,
  type ShopPolicies,
} from '../../lib/shopDefaults.ts';

interface IdentityPoliciesPanelProps {
  profile: ShopIdentitySettings;
  onSaveProfile: (patch: Partial<ShopIdentitySettings>) => Promise<void>;
}

export const IdentityPoliciesPanel: React.FC<IdentityPoliciesPanelProps> = ({
  profile,
  onSaveProfile,
}) => {
  const [primaryColor, setPrimaryColor] = useState(profile.primaryColor || '#059669');
  const [accentColor, setAccentColor] = useState(profile.accentColor || '#C59B27');
  const [headingFont, setHeadingFont] = useState(profile.headingFont || 'Playfair Display');
  const [bodyFont, setBodyFont] = useState(profile.bodyFont || 'Plus Jakarta Sans');
  const [faviconUrl, setFaviconUrl] = useState<string | null>(profile.faviconUrl ?? null);
  const [shopCity, setShopCity] = useState(profile.shopCity || 'Dakar');
  const [timezone, setTimezone] = useState(profile.timezone || 'Africa/Dakar');
  const [announcementText, setAnnouncementText] = useState(
    profile.announcementText || 'Livraison rapide, paiement à la livraison possible',
  );
  const [openingMessage, setOpeningMessage] = useState(
    profile.openingMessage || 'Ouvert du lundi au samedi de 9h à 20h · Commandes 24h/24 en ligne.',
  );
  const [heroTitle, setHeroTitle] = useState(
    profile.heroTitle || 'Nos pièces mode et accessoires pensées pour vous',
  );
  const [heroSubtitle, setHeroSubtitle] = useState(profile.heroSubtitle || '');
  const [heroImageUrl, setHeroImageUrl] = useState<string | null>(
    profile.heroImageUrl ?? '/shop-assets/hero-mode.jpg',
  );
  const [aboutTitle, setAboutTitle] = useState(profile.aboutTitle || 'Notre maison');
  const [aboutText, setAboutText] = useState(profile.aboutText || '');
  const [aboutImageUrl, setAboutImageUrl] = useState<string | null>(
    profile.aboutImageUrl ?? '/shop-assets/atelier-dakar.jpg',
  );
  const [instagramUrl, setInstagramUrl] = useState(profile.instagramUrl ?? '');
  const [facebookUrl, setFacebookUrl] = useState(profile.facebookUrl ?? '');
  const [tiktokUrl, setTiktokUrl] = useState(profile.tiktokUrl ?? '');

  const [policies, setPolicies] = useState<ShopPolicies>(
    profile.policies ??
      getDefaultPolicies({
        shopName: profile.shopName,
        city: profile.shopCity,
        address: profile.shopAddress,
        whatsapp: profile.shopWhatsapp,
        returnDays: profile.returnDays,
      }),
  );
  const [activePolicy, setActivePolicy] = useState<keyof ShopPolicies>('cgv');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const faviconRef = useRef<HTMLInputElement>(null);
  const heroImgRef = useRef<HTMLInputElement>(null);
  const aboutImgRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPrimaryColor(profile.primaryColor || '#059669');
    setAccentColor(profile.accentColor || '#C59B27');
    setHeadingFont(profile.headingFont || 'Playfair Display');
    setBodyFont(profile.bodyFont || 'Plus Jakarta Sans');
    setFaviconUrl(profile.faviconUrl ?? null);
    setShopCity(profile.shopCity || 'Dakar');
    setTimezone(profile.timezone || 'Africa/Dakar');
    setAnnouncementText(
      profile.announcementText || 'Livraison rapide, paiement à la livraison possible',
    );
    setOpeningMessage(profile.openingMessage || '');
    setHeroTitle(profile.heroTitle || '');
    setHeroSubtitle(profile.heroSubtitle || '');
    setHeroImageUrl(profile.heroImageUrl ?? '/shop-assets/hero-mode.jpg');
    setAboutTitle(profile.aboutTitle || 'Notre maison');
    setAboutText(profile.aboutText || '');
    setAboutImageUrl(profile.aboutImageUrl ?? '/shop-assets/atelier-dakar.jpg');
    setInstagramUrl(profile.instagramUrl ?? '');
    setFacebookUrl(profile.facebookUrl ?? '');
    setTiktokUrl(profile.tiktokUrl ?? '');
    if (profile.policies) {
      setPolicies(profile.policies);
    }
  }, [profile]);

  const handleUploadImage = async (
    file: File | undefined,
    setter: (val: string | null) => void,
    maxDimension = 960,
  ) => {
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxDimension,
        quality: 0.78,
        maxDataUrlChars: 350_000,
      });
      setter(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du traitement de l’image.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveProfile({
        primaryColor,
        accentColor,
        headingFont,
        bodyFont,
        faviconUrl,
        shopCity,
        timezone,
        announcementText,
        openingMessage,
        heroTitle,
        heroSubtitle,
        heroImageUrl,
        aboutTitle,
        aboutText,
        aboutImageUrl,
        instagramUrl: instagramUrl.trim() || null,
        facebookUrl: facebookUrl.trim() || null,
        tiktokUrl: tiktokUrl.trim() || null,
        policies,
      });
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPolicies = () => {
    setPolicies(
      getDefaultPolicies({
        shopName: profile.shopName,
        city: shopCity,
        address: profile.shopAddress,
        whatsapp: profile.shopWhatsapp,
        returnDays: profile.returnDays,
      }),
    );
    setSavedNotice(false);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Identity & Colors */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Identité visuelle & Vitrine
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Couleur principale
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-300 px-3 text-xs font-mono text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Couleur d’accent
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-xl border border-slate-300 px-3 text-xs font-mono text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Police des titres
              </label>
              <select
                value={headingFont}
                onChange={(e) => setHeadingFont(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900"
              >
                {HEADING_FONT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Police du texte
              </label>
              <select
                value={bodyFont}
                onChange={(e) => setBodyFont(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900"
              >
                {BODY_FONT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Ville principale</label>
              <input
                type="text"
                value={shopCity}
                onChange={(e) => setShopCity(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Fuseau horaire</label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Barre d’annonce en haut de la vitrine
            </label>
            <input
              type="text"
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              maxLength={140}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Message d’ouverture / horaires
            </label>
            <input
              type="text"
              value={openingMessage}
              onChange={(e) => setOpeningMessage(e.target.value)}
              maxLength={200}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
            />
          </div>

          <div className="flex items-center gap-3">
            <input
              ref={faviconRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleUploadImage(e.target.files?.[0], setFaviconUrl, 128)}
              className="hidden"
            />
            {faviconUrl && (
              <img
                src={faviconUrl}
                alt="Favicon"
                className="h-10 w-10 rounded-lg border border-slate-200 object-cover"
              />
            )}
            <button
              type="button"
              onClick={() => faviconRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ImagePlus className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              {faviconUrl ? 'Changer le favicon' : 'Ajouter un favicon'}
            </button>
          </div>
        </section>

        {/* Hero, Brand Story & Socials */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">
            Bannière d’accueil, Histoire & Réseaux sociaux
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Titre Hero</label>
            <input
              type="text"
              value={heroTitle}
              onChange={(e) => setHeroTitle(e.target.value)}
              maxLength={120}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Sous-titre Hero</label>
            <input
              type="text"
              value={heroSubtitle}
              onChange={(e) => setHeroSubtitle(e.target.value)}
              maxLength={240}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
            />
          </div>

          <div className="flex items-center gap-3">
            <input
              ref={heroImgRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleUploadImage(e.target.files?.[0], setHeroImageUrl, 1280)}
              className="hidden"
            />
            {heroImageUrl && (
              <img
                src={heroImageUrl}
                alt=""
                className="h-14 w-24 rounded-xl border border-slate-200 object-cover"
              />
            )}
            <button
              type="button"
              onClick={() => heroImgRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ImagePlus className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Image Hero
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Titre histoire</label>
              <input
                type="text"
                value={aboutTitle}
                onChange={(e) => setAboutTitle(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
              />
            </div>
            <div className="flex items-end gap-2">
              <input
                ref={aboutImgRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadImage(e.target.files?.[0], setAboutImageUrl, 960)}
                className="hidden"
              />
              {aboutImageUrl && (
                <img
                  src={aboutImageUrl}
                  alt=""
                  className="h-10 w-14 rounded-lg border border-slate-200 object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => aboutImgRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Image Histoire
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Texte histoire</label>
            <textarea
              rows={3}
              value={aboutText}
              onChange={(e) => setAboutText(e.target.value)}
              maxLength={1000}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            <input
              type="url"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              placeholder="Instagram https://..."
              className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
            />
            <input
              type="url"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
              placeholder="Facebook https://..."
              className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
            />
            <input
              type="url"
              value={tiktokUrl}
              onChange={(e) => setTiktokUrl(e.target.value)}
              placeholder="TikTok https://..."
              className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
            />
          </div>
        </section>
      </div>

      {/* 5 Legal Policy Pages */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pages légales et politiques (Sénégal)
              </h2>
              <p className="text-xs text-slate-500">
                Modèles personnalisables avec NINEA / RCCM — à faire relire par un juriste avant
                campagnes publiques.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetPolicies}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline"
          >
            Réinitialiser les modèles Sénégal
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {POLICY_LABELS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setActivePolicy(item.key)}
              className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold ${
                activePolicy === item.key
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.title}
            </button>
          ))}
        </div>

        <textarea
          rows={8}
          value={policies[activePolicy]}
          onChange={(e) =>
            setPolicies((prev) => ({ ...prev, [activePolicy]: e.target.value }))
          }
          className="mt-3 w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-emerald-600 focus:outline-none"
        />
      </section>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}

      {savedNotice && (
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Identité, vitrine et politiques enregistrées.
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="min-h-[48px] rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {saving ? 'Enregistrement...' : 'Enregistrer l’identité et les politiques'}
      </button>
    </form>
  );
};

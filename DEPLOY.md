# Guide d'installation et de déploiement — Kayma

## 1. Architecture incluse
- **Frontend & PWA** : React + Vite + TypeScript + Tailwind CSS (`vite-plugin-pwa`, cache hors-ligne et file de synchronisation locale).
- **Backend & Base de données (AI Studio)** : Express (`server.ts`) + Drizzle ORM (`src/db/schema.ts`) sur PostgreSQL (Cloud SQL) avec authentification Firebase Auth.
- **Schéma Supabase avec RLS** : Fourni dans `supabase/schema.sql` (`shop_profiles`, `customers`, `transactions`, avec politiques Row Level Security par `auth.uid()`).

## 2. Variables d'environnement
Consultez `.env.example`. Dans AI Studio, `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` et `firebase-applet-config.json` sont injectés automatiquement.

Si vous hébergez sur Supabase + Vercel :
```env
NEXT_PUBLIC_SUPABASE_URL=https://votre-projet.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=votre_cle_publique_anon
```

## 3. Configuration Supabase (si déploiement externe)
1. Créez un projet gratuit sur [supabase.com](https://supabase.com).
2. Ouvrez **SQL Editor** et exécutez le fichier `supabase/schema.sql`.
3. Dans **Authentication → Providers**, activez **Email** ou **Phone (SMS)**.

## 4. Déploiement sur Vercel
1. Poussez le dépôt sur GitHub.
2. Importez le projet sur [vercel.com](https://vercel.com).
3. Renseignez vos variables d'environnement dans **Settings → Environment Variables**.
4. Lancez **Deploy** : la commande `npm run build` génère l'application et le Service Worker PWA.

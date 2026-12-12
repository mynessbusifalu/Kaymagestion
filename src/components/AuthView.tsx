import React, { useState } from 'react';
import { BookOpen, Film, Play, ShieldCheck, Smartphone, WifiOff } from 'lucide-react';
import { signInWithEmail, signInWithGoogle, signUpWithEmail } from '../lib/firebase.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface AuthViewProps {
  onOpenSimulation?: (tab: 'interactive' | 'video') => void;
}

export const AuthView: React.FC<AuthViewProps> = ({ onOpenSimulation }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-closed-by-user') {
      return 'Connexion annulée. Appuyez sur le bouton pour réessayer.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Pas de connexion internet. Vérifiez votre réseau et réessayez.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'E-mail ou mot de passe incorrect.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Un compte existe déjà avec cet e-mail.';
    }
    if (code === 'auth/weak-password') {
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    }
    if (code === 'auth/invalid-email') {
      return 'Veuillez saisir une adresse e-mail valide.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'La connexion par e-mail n’est pas activée. Utilisez « Continuer avec Google ».';
    }
    return 'Impossible de vous connecter pour le moment. Veuillez réessayer.';
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapAuthError(err));
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Veuillez saisir votre e-mail et votre mot de passe.');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password);
      }
    } catch (err) {
      setError(mapAuthError(err));
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white px-4 py-10 sm:px-6 lg:flex lg:items-center lg:justify-center">
      <div className="mx-auto grid w-full max-w-5xl gap-10 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-3">
            <img
              src="/icon.svg"
              alt="Logo Kayma"
              className="h-12 w-12 rounded-2xl shadow-sm"
            />
            <span className="text-2xl font-bold tracking-tight text-slate-900">Kayma</span>
          </div>

          <h1
            className="mt-6 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            Le carnet simple de ventes, crédits et mini-boutique pour votre commerce.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
            Enregistrez vos ventes comptant, suivez les dettes et paiements (Espèces, Wave, Orange
            Money) et envoyez un rappel WhatsApp en un geste.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <BookOpen className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900">Calcul automatique</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Le solde de chaque client se met à jour tout seul en FCFA.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <WifiOff className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900">Utile hors ligne</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Notez vos opérations sans réseau, la synchronisation suit au retour.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <Smartphone className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900">Rappel WhatsApp</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Modèle de message personnalisable avec le montant exact dû.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (onOpenSimulation) {
                  onOpenSimulation('interactive');
                } else {
                  window.location.href = '/simulation';
                }
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Simulation directe sur l’interface
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenSimulation) {
                  onOpenSimulation('video');
                } else {
                  window.location.href = '/simulation?tab=video';
                }
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Film className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Voir la vidéo guide (MP4)
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Espace commerçant privé</span>
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              {mode === 'login' ? 'Ouvrir votre carnet' : 'Créer votre compte'}
            </h2>

            <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Nouveau compte
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3">
              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700">
                  Adresse e-mail
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="boutique@exemple.com"
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>
              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700">
                  Mot de passe
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6 caractères minimum"
                  className="mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                {loading
                  ? 'Connexion en cours...'
                  : mode === 'login'
                    ? 'Se connecter'
                    : 'Créer mon compte'}
              </button>
            </form>

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium text-slate-400">ou</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              Continuer avec Google
            </button>

            <div className="mt-4 flex justify-center">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import { useEffect, useState } from 'react';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import { CloseIcon } from './icons';
import { Spinner } from './Loading';

const GOOGLE_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';

type Mode = 'signin' | 'signup';

export function AuthModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { setSession } = useAuthStore();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Reset on close
  useEffect(() => {
    if (!open) {
      setError('');
      setBusy(false);
    }
  }, [open]);

  // Esc to close
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const path = mode === 'signin' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'signin'
          ? { email, password }
          : { email, password, name: name.trim() || undefined };
      const r = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error ?? `${r.status}`);
      setSession(data.token, data.user);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle(idToken: string) {
    setError('');
    setBusy(true);
    try {
      const r = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error ?? `${r.status}`);
      setSession(data.token, data.user);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm px-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white rounded-xl shadow-2xl border border-notion-border overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between px-5 py-4 border-b border-notion-border">
          <h2 className="text-base font-semibold tracking-tight">
            {mode === 'signin' ? t('auth.sign_in_title') : t('auth.sign_up_title')}
          </h2>
          <button
            onClick={onClose}
            aria-label="close"
            className="p-1 rounded hover:bg-notion-hover text-notion-sub hover:text-notion-fg"
          >
            <CloseIcon size={16} />
          </button>
        </header>

        {/* Mode tabs */}
        <div className="flex border-b border-notion-border text-sm">
          <button
            type="button"
            onClick={() => setMode('signin')}
            className={`flex-1 py-2 transition-colors ${
              mode === 'signin'
                ? 'text-notion-fg font-medium border-b-2 border-notion-accent'
                : 'text-notion-sub hover:text-notion-fg'
            }`}
          >
            {t('auth.sign_in')}
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`flex-1 py-2 transition-colors ${
              mode === 'signup'
                ? 'text-notion-fg font-medium border-b-2 border-notion-accent'
                : 'text-notion-sub hover:text-notion-fg'
            }`}
          >
            {t('auth.sign_up')}
          </button>
        </div>

        <form onSubmit={submit} className="px-5 py-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs text-notion-sub mb-1">{t('auth.name')}</label>
              <input
                type="text"
                className="nt-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                placeholder={t('auth.name_placeholder') ?? ''}
              />
            </div>
          )}
          <div>
            <label className="block text-xs text-notion-sub mb-1">{t('auth.email')}</label>
            <input
              type="email"
              required
              className="nt-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="block text-xs text-notion-sub mb-1">
              {t('auth.password')}{' '}
              {mode === 'signup' && (
                <span className="text-[10px] text-notion-sub">
                  ({t('auth.password_hint')})
                </span>
              )}
            </label>
            <input
              type="password"
              required
              className="nt-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              minLength={6}
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-2 py-1.5 rounded">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="nt-btn-primary w-full justify-center disabled:opacity-60"
          >
            {busy ? (
              <span className="inline-flex items-center gap-1.5">
                <Spinner size={14} />
                {t('common.loading')}
              </span>
            ) : mode === 'signin' ? (
              t('auth.sign_in')
            ) : (
              t('auth.sign_up')
            )}
          </button>
        </form>

        {GOOGLE_CLIENT_ID && (
          <>
            <div className="px-5 flex items-center gap-2 text-xs text-notion-sub mb-3">
              <span className="flex-1 h-px bg-notion-border" />
              <span>{t('auth.or')}</span>
              <span className="flex-1 h-px bg-notion-border" />
            </div>
            <div className="px-5 pb-5 flex justify-center">
              <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
                <GoogleLogin
                  theme="outline"
                  size="medium"
                  text="continue_with"
                  shape="pill"
                  onSuccess={(resp) => {
                    if (resp.credential) handleGoogle(resp.credential);
                  }}
                  onError={() => setError('Google sign-in failed')}
                />
              </GoogleOAuthProvider>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

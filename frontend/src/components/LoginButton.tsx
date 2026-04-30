import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import { AuthModal } from './AuthModal';

export function LoginButton({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const { user, token, setSession, clear } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  // Validate stored token on first render: if expired, /auth/me 401s and the
  // request layer auto-clears the session.
  useEffect(() => {
    if (!token || user) return;
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((d) => setSession(token, d.user))
      .catch(() => clear());
  }, [token, user, setSession, clear]);

  if (user) {
    return (
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen((v) => !v)}
          className={
            compact
              ? 'flex items-center gap-2 w-full px-2 py-1.5 rounded-md hover:bg-notion-hover text-left'
              : 'flex items-center gap-2 px-2 py-1 rounded-md hover:bg-notion-hover'
          }
        >
          {user.picture ? (
            <img
              src={user.picture}
              alt={user.name ?? ''}
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-full ring-1 ring-notion-border"
            />
          ) : (
            <span className="w-6 h-6 rounded-full bg-notion-accent text-white text-xs font-bold flex items-center justify-center">
              {(user.name ?? user.email ?? '?').slice(0, 1).toUpperCase()}
            </span>
          )}
          <span className="text-xs truncate flex-1">{user.name ?? user.email}</span>
          {user.isAdmin ? (
            <span className="text-[9px] uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-1 py-0.5 rounded">
              admin
            </span>
          ) : user.isPro ? (
            <span className="text-[9px] uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-1 py-0.5 rounded">
              pro
            </span>
          ) : null}
        </button>
        {open && (
          <div className="absolute bottom-full left-0 mb-1 w-44 bg-white border border-notion-border rounded-md shadow-notion overflow-hidden z-30">
            <div className="px-3 py-2 text-xs text-notion-sub border-b border-notion-border truncate">
              {user.email}
            </div>
            <button
              onClick={() => {
                clear();
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-notion-hover"
            >
              {t('auth.sign_out')}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <button
        onClick={() => setModalOpen(true)}
        className={
          compact
            ? 'w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-notion-border bg-white hover:bg-notion-hover text-xs font-medium'
            : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-notion-border bg-white hover:bg-notion-hover text-sm font-medium'
        }
      >
        {t('auth.sign_in')}
      </button>
      <AuthModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}

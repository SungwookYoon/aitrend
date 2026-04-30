import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { GlobeIcon } from './icons';
import { LANGS } from '../i18n';
import { i18nFlags } from '../api/client';

export function LanguageToggle() {
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const current = LANGS.find((l) => l.code === i18n.resolvedLanguage) ?? LANGS[0];

  return (
    <div className="relative" ref={ref}>
      <button
        className="nt-btn"
        onClick={() => setOpen((v) => !v)}
        aria-label="language"
      >
        <GlobeIcon size={16} />
        <span className="text-xs font-mono uppercase">{current.code}</span>
      </button>
      {open && (
        <div className="absolute right-0 mt-1 bg-white border border-notion-border rounded-md shadow-notion z-10 w-36 overflow-hidden">
          {LANGS.map((l) => (
            <button
              key={l.code}
              className={`flex items-center justify-between gap-2 w-full text-left px-3 py-2 text-sm hover:bg-notion-hover ${
                l.code === i18n.resolvedLanguage ? 'bg-notion-softbg' : ''
              }`}
              onClick={() => {
                // Mark this as a deliberate user choice — content translation
                // will now follow the UI language until the user clears storage.
                i18nFlags.markExplicit();
                i18n.changeLanguage(l.code);
                setOpen(false);
              }}
            >
              <span>{l.label}</span>
              <span className="text-[10px] font-mono uppercase text-notion-sub">{l.code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

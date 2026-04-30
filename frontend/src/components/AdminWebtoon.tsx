import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { WebtoonIcon, RefreshIcon } from './icons';

type Style = 'webtoon' | 'manga' | 'sketch';
type Panels = 1 | 2 | 4;

export function AdminWebtoon({ videoId }: { videoId: string }) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  // Webtoon generation is a Pro feature (admins also implicitly Pro).
  const canGenerate = !!(user?.isPro || user?.isAdmin);
  const [busy, setBusy] = useState(false);
  const [panels, setPanels] = useState<Panels>(2);
  const [style, setStyle] = useState<Style>('webtoon');
  const [imgs, setImgs] = useState<Array<{ panelIdx: number; url: string }>>([]);

  async function load() {
    try {
      const r = await api.webtoon.list(videoId);
      setImgs(r.panels.map((p) => ({ panelIdx: p.panelIdx, url: p.url })));
    } catch {
      /* none yet */
    }
  }
  useEffect(() => {
    load();
  }, [videoId]);

  async function generate() {
    setBusy(true);
    try {
      const r = await api.webtoon.generate(videoId, panels, style);
      setImgs(r.panels);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Non-eligible users see a small "Pro feature" badge instead of the form
  // — gives discoverability without burning Kie API spend.
  if (!user) {
    return (
      <div className="border border-dashed border-notion-border rounded-md bg-white px-3 py-2 text-xs text-notion-sub flex items-center gap-1.5">
        <WebtoonIcon size={14} />
        <span>{t('admin.webtoon')} · {t('pro.signin_required')}</span>
      </div>
    );
  }
  if (!canGenerate) {
    return (
      <div className="border border-dashed border-amber-200 bg-amber-50/50 rounded-md px-3 py-2 text-xs text-amber-800 flex items-center gap-1.5">
        <WebtoonIcon size={14} />
        <span>{t('admin.webtoon')} · {t('pro.upgrade_hint')}</span>
      </div>
    );
  }

  return (
    <div className="border border-notion-border rounded-md bg-white p-3 space-y-3">
      <div className="text-xs uppercase tracking-wide text-notion-sub font-semibold flex items-center gap-1.5">
        <WebtoonIcon size={14} />
        <span>{t('admin.webtoon')}</span>
      </div>
      <div className="flex items-center gap-2 text-xs">
        <span className="text-notion-sub">{t('report.panels_per_video')}</span>
        {[1, 2, 4].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setPanels(n as Panels)}
            className={`px-2 py-0.5 rounded border ${
              n === panels
                ? 'bg-notion-fg text-white border-notion-fg'
                : 'border-notion-border hover:bg-notion-hover'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-notion-sub">{t('report.style')}</span>
        {(['webtoon', 'manga', 'sketch'] as Style[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStyle(s)}
            className={`px-2 py-0.5 rounded border ${
              s === style
                ? 'bg-notion-fg text-white border-notion-fg'
                : 'border-notion-border hover:bg-notion-hover'
            }`}
          >
            {t(`report.style.${s}`)}
          </button>
        ))}
      </div>
      <button
        className="nt-btn-primary w-full justify-center text-xs"
        onClick={generate}
        disabled={busy}
      >
        <RefreshIcon size={12} className={busy ? 'animate-spin' : ''} />
        {busy ? t('section.generating') : t('admin.generate_webtoon')}
      </button>
      {imgs.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5">
          {imgs.map((p) => (
            <img
              key={p.panelIdx}
              src={p.url}
              alt={`panel ${p.panelIdx + 1}`}
              className="w-full rounded border border-notion-border"
            />
          ))}
        </div>
      )}
    </div>
  );
}

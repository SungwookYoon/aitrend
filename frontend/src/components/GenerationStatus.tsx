import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client';
import { Spinner } from './Loading';

type Status = Awaited<ReturnType<typeof api.generationQueue.status>>;

/**
 * Compact in-flight indicator for the AI content generation queue. Polls every
 * 4s while running; auto-hides when idle. Sits in the sidebar so the discoverer
 * can see "we're cooking your channel's videos" without a popup.
 */
export function GenerationStatus() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: number | null = null;

    const tick = async () => {
      try {
        const s = await api.generationQueue.status();
        if (!alive) return;
        setStatus(s);
      } catch {
        // network blips are fine; we'll retry on the next interval
      }
    };

    // Run once immediately, then on a polling cadence. The cadence is gentle
    // (4s) because each video takes ~10-20s to generate, so faster polling
    // wouldn't show meaningfully different state.
    tick();
    timer = window.setInterval(tick, 4000);
    return () => {
      alive = false;
      if (timer) window.clearInterval(timer);
    };
  }, []);

  if (!status) return null;
  const active = status.running || status.pending > 0 || status.current != null;
  if (!active) return null;

  const elapsedSec = status.current?.elapsedMs
    ? Math.round(status.current.elapsedMs / 1000)
    : 0;

  return (
    <div className="mx-1 mt-2 text-xs rounded border border-violet-200 bg-violet-50 text-violet-800 px-2 py-2 space-y-1">
      <div className="flex items-center gap-1.5">
        <Spinner size={12} className="text-violet-600" />
        <span className="font-semibold">{t('gen.running')}</span>
      </div>
      {status.current && (
        <div className="font-mono text-[10px] truncate" title={status.current.videoId}>
          {status.current.videoId} · {elapsedSec}s
        </div>
      )}
      {status.pending > 0 && (
        <div className="text-[10px] text-violet-700">
          {t('gen.pending', { n: status.pending })}
        </div>
      )}
    </div>
  );
}

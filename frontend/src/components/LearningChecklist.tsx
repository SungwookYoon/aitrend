import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type LearningItem } from '../api/client';
import { BookOpenIcon, CheckIcon, PlusIcon } from './icons';
import { Spinner } from './Loading';

export function LearningChecklist({ videoId }: { videoId: string }) {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<LearningItem[]>([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await api.learning.list(videoId);
    setItems(r.items);
  }

  useEffect(() => {
    load();
    // Re-fetch whenever the user toggles UI language so item text is localized.
  }, [videoId, i18n.resolvedLanguage]);

  async function generate() {
    setBusy(true);
    try {
      const r = await api.learning.generate(videoId);
      setItems(r.items);
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(false);
    }
  }

  async function cycleStatus(it: LearningItem) {
    const next = it.status === 'todo' ? 'studying' : it.status === 'studying' ? 'done' : 'todo';
    await api.learning.updateStatus(it.id, next);
    setItems((arr) => arr.map((x) => (x.id === it.id ? { ...x, status: next } : x)));
  }

  const done = items.filter((i) => i.status === 'done').length;
  const total = items.length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <div>
      <div className="flex items-center justify-end mb-3">
        <button className="nt-btn text-xs" onClick={generate} disabled={busy}>
          <PlusIcon size={14} />
          {t('video.generate_learning')}
        </button>
      </div>

      {total > 0 && (
        <div className="mb-3">
          <div className="h-1.5 bg-notion-softbg rounded">
            <div
              className="h-1.5 bg-notion-accent rounded transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="text-xs text-notion-sub mt-1">
            {done}/{total} ({pct}%)
          </div>
        </div>
      )}

      {!total && (
        <div className="text-sm text-notion-sub flex items-center gap-2">
          {busy ? (
            <>
              <Spinner size={14} />
              {t('common.loading')}
            </>
          ) : (
            t('common.empty')
          )}
        </div>
      )}

      <ul className="space-y-1.5">
        {items.map((it) => (
          <li
            key={it.id}
            className="flex items-start gap-2 text-sm py-1.5 px-2 rounded hover:bg-notion-hover cursor-pointer"
            onClick={() => cycleStatus(it)}
          >
            <StatusBox status={it.status} />
            <div className="flex-1">
              <div className={it.status === 'done' ? 'line-through text-notion-sub' : ''}>{it.text}</div>
              <div className="text-xs text-notion-sub mt-0.5 flex gap-2">
                {it.difficulty && <span>{t(`learning.difficulty.${it.difficulty}`)}</span>}
                {it.est_minutes != null && <span>· {t('learning.minutes', { n: it.est_minutes })}</span>}
                <span>· {t(`learning.${it.status}`)}</span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatusBox({ status }: { status: 'todo' | 'studying' | 'done' }) {
  const cls =
    'w-4 h-4 mt-0.5 shrink-0 border rounded flex items-center justify-center';
  if (status === 'done')
    return (
      <span className={`${cls} bg-notion-accent border-notion-accent text-white`}>
        <CheckIcon size={12} />
      </span>
    );
  if (status === 'studying')
    return (
      <span className={`${cls} border-notion-accent bg-blue-50 text-notion-accent`}>
        <BookOpenIcon size={11} />
      </span>
    );
  return <span className={`${cls} border-notion-border`} />;
}

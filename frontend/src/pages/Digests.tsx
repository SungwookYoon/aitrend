import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client';
import { ReportIcon, RefreshIcon } from '../components/icons';

type DigestRow = Awaited<ReturnType<typeof api.digests.list>>['digests'][number];

export function DigestsPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<DigestRow[]>([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await api.digests.list();
    setRows(r.digests);
  }
  useEffect(() => {
    load();
  }, []);

  async function rebuild() {
    setBusy(true);
    try {
      await api.digests.build(true);
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ReportIcon size={20} />
            {t('digests.title')}
          </h1>
          <p className="text-sm text-notion-sub mt-1">{t('digests.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/digests/feed.xml"
            target="_blank"
            rel="noreferrer"
            className="nt-btn text-xs"
          >
            RSS
          </a>
          <button className="nt-btn-primary" onClick={rebuild} disabled={busy}>
            <RefreshIcon size={14} className={busy ? 'animate-spin' : ''} />
            {t('digests.rebuild')}
          </button>
        </div>
      </div>

      {!rows.length ? (
        <EmptyHint />
      ) : (
        <ul className="space-y-3">
          {rows.map((d) => (
            <li key={d.id}>
              <Link
                to={`/digests/${d.id}`}
                className="block rounded-xl border border-notion-border bg-white p-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-baseline justify-between gap-3 mb-1">
                  <h2 className="text-base font-semibold tracking-tight">{d.title}</h2>
                  <span className="text-xs font-mono text-notion-sub shrink-0">
                    {d.weekStart} ~ {d.weekEnd}
                  </span>
                </div>
                <p className="text-sm text-notion-fg/80 mb-2 line-clamp-2">{d.intro}</p>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {d.topics.slice(0, 8).map((k) => (
                    <span
                      key={k.keyword}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-notion-softbg"
                    >
                      <span>#{k.keyword}</span>
                      <span className="font-mono text-notion-sub">{k.count}</span>
                    </span>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EmptyHint() {
  const { t } = useTranslation();
  return (
    <div className="text-center py-16 border border-dashed border-notion-border rounded-xl text-sm text-notion-sub">
      {t('digests.empty_hint')}
    </div>
  );
}

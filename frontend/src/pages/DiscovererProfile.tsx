import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client';
import { ArrowLeftIcon } from '../components/icons';
import { PageSkeleton } from '../components/Loading';
import { AwardChip } from './Discoverers';

type Profile = Awaited<ReturnType<typeof api.discoverers.get>>;

export function DiscovererProfilePage() {
  const { userId } = useParams();
  const { t } = useTranslation();
  const nav = useNavigate();
  const [data, setData] = useState<Profile | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!userId) return;
    api.discoverers
      .get(userId)
      .then(setData)
      .catch(() => setMissing(true));
  }, [userId]);

  if (missing) {
    return (
      <div className="p-6 text-sm text-notion-sub">
        <button className="nt-btn mb-4" onClick={() => nav(-1)}>
          <ArrowLeftIcon size={14} />
          {t('common.back')}
        </button>
        <div>not found</div>
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <button className="nt-btn mb-4" onClick={() => nav(-1)}>
        <ArrowLeftIcon size={14} />
        {t('common.back')}
      </button>

      <header className="rounded-xl border border-notion-border bg-white p-6 mb-6 flex items-center gap-5">
        {data.user.picture ? (
          <img
            src={data.user.picture}
            alt=""
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-full ring-1 ring-notion-border"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-notion-softbg" />
        )}
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight mb-2">
            {data.user.name || t('discoverer.anon')}
          </h1>
          <div className="flex flex-wrap gap-1.5">
            {data.awards.map((a) => (
              <AwardChip key={a} award={a} />
            ))}
          </div>
          <div className="mt-3 text-sm text-notion-sub flex gap-4">
            <span>
              <strong className="text-notion-fg">{data.channels.length}</strong>{' '}
              {t('discoverer.col.channels')}
            </span>
            <span>
              <strong className="text-notion-fg">{data.videos.length}</strong>{' '}
              {t('discoverer.col.videos')}
            </span>
          </div>
        </div>
      </header>

      {data.channels.length > 0 && (
        <section className="mb-8">
          <h2 className="text-lg font-semibold mb-3">{t('discoverer.col.channels')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.channels.map((c) => (
              <Link
                key={c.id}
                to={`/channel/${c.id}`}
                className="flex items-center gap-3 p-3 rounded-lg border border-notion-border bg-white hover:bg-notion-hover transition-colors"
              >
                {c.thumbnail ? (
                  <img
                    src={c.thumbnail}
                    alt=""
                    className="w-10 h-10 rounded-full"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-notion-softbg" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{c.title}</div>
                  <div className="text-xs text-notion-sub font-mono">@{c.handle}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {data.videos.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold mb-3">{t('discoverer.col.videos')}</h2>
          <ul className="divide-y divide-notion-border rounded-lg border border-notion-border bg-white overflow-hidden">
            {data.videos.map((v) => (
              <li key={v.id}>
                <Link
                  to={`/video/${v.id}`}
                  className="flex items-center gap-3 p-3 hover:bg-notion-hover transition-colors"
                >
                  {v.thumbnail ? (
                    <img
                      src={v.thumbnail}
                      alt=""
                      className="w-20 h-12 rounded object-cover shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-20 h-12 rounded bg-notion-softbg shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{v.title}</div>
                    <div className="text-xs text-notion-sub flex gap-2">
                      <span className="truncate">{v.channel_title}</span>
                      {v.published_at && <span>· {v.published_at.slice(0, 10)}</span>}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

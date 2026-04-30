import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client';
import { ArrowLeftIcon } from '../components/icons';
import { VideoCard } from '../components/VideoCard';
import type { Video } from '../api/client';

export function DigestDetailPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const nav = useNavigate();
  const [data, setData] = useState<Awaited<ReturnType<typeof api.digests.get>> | null>(null);

  useEffect(() => {
    if (!id) return;
    api.digests.get(id).then(setData).catch(() => setData(null));
  }, [id]);

  if (!data) return <div className="p-6 text-sm text-notion-sub">{t('common.loading')}</div>;

  const channelVideos: Video[] = data.videos.map((v) => ({
    id: v.id,
    channel_id: v.channelId,
    channel_title: v.channelTitle,
    title: v.title,
    thumbnail: v.thumbnail,
    published_at: v.publishedAt,
    duration_sec: v.durationSec,
    description: null,
  }));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <button className="nt-btn mb-5" onClick={() => nav(-1)}>
        <ArrowLeftIcon size={14} />
        {t('common.back')}
      </button>

      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight mb-1">{data.title}</h1>
        <div className="text-sm text-notion-sub">
          {data.weekStart} ~ {data.weekEnd} · {data.videos.length} videos
        </div>
        {data.intro && <p className="text-base mt-3 leading-relaxed">{data.intro}</p>}
      </header>

      {data.topics.length > 0 && (
        <section className="mb-6">
          <h2 className="text-xs uppercase tracking-wider text-notion-sub font-semibold mb-2">
            {t('digests.topics')}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {data.topics.map((k) => (
              <span
                key={k.keyword}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-notion-border text-sm"
              >
                <span className="font-medium">#{k.keyword}</span>
                <span className="text-[11px] text-notion-sub font-mono">{k.count}</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {data.channelBreakdown.length > 0 && (
        <section className="mb-6">
          <h2 className="text-xs uppercase tracking-wider text-notion-sub font-semibold mb-2">
            {t('digests.channels')}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {data.channelBreakdown.map((c) => (
              <Link
                key={c.channelId}
                to={`/channel/${c.channelId}`}
                className="block px-3 py-2 rounded-md border border-notion-border bg-white hover:bg-notion-hover text-sm flex items-baseline justify-between"
              >
                <span className="truncate">{c.title}</span>
                <span className="text-[11px] font-mono text-notion-sub ml-2 shrink-0">
                  {c.videos}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-xs uppercase tracking-wider text-notion-sub font-semibold mb-3">
          {t('digests.videos')}
        </h2>
        {data.videos.length === 0 ? (
          <div className="text-sm text-notion-sub border border-dashed border-notion-border rounded-xl p-8 text-center">
            {t('common.empty')}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {channelVideos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, type Video, type ChannelDetail } from '../api/client';
import { VideoCard } from '../components/VideoCard';
import { ArrowLeftIcon, RefreshIcon, ChannelIcon } from '../components/icons';
import { AdSlot } from '../components/AdSlot';
import { AD_SLOTS } from '../components/adSlots';
import { PageSkeleton, Spinner } from '../components/Loading';
import { DiscovererBadge } from '../components/DiscovererBadge';

export function ChannelPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const nav = useNavigate();
  const [detail, setDetail] = useState<ChannelDetail | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [busyMeta, setBusyMeta] = useState(false);
  const [busyCrawl, setBusyCrawl] = useState(false);
  const [expandDesc, setExpandDesc] = useState(false);

  async function load() {
    if (!id) return;
    const [d, v] = await Promise.all([api.channels.get(id), api.videos.list({ channelId: id, limit: 60 })]);
    setDetail(d);
    setVideos(v.videos);
  }

  useEffect(() => {
    load();
  }, [id]);

  async function refreshMeta() {
    if (!id) return;
    setBusyMeta(true);
    try {
      await api.channels.refreshMeta(id);
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusyMeta(false);
    }
  }

  async function crawl30() {
    if (!id) return;
    setBusyCrawl(true);
    try {
      await api.crawl.channel(id, 30);
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusyCrawl(false);
    }
  }

  if (!detail) return <PageSkeleton />;

  const { channel, stats } = detail;
  const subs = channel.subscriber_count ?? 0;
  const totalHours = stats.total_seconds ? Math.round(stats.total_seconds / 360) / 10 : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <div className="flex items-center justify-between mb-5">
        <button className="nt-btn" onClick={() => nav(-1)}>
          <ArrowLeftIcon size={14} />
          {t('common.back')}
        </button>
        <div className="flex gap-2">
          <button className="nt-btn" onClick={refreshMeta} disabled={busyMeta}>
            <RefreshIcon size={14} className={busyMeta ? 'animate-spin' : ''} />
            {t('channel.refresh_meta')}
          </button>
          <button className="nt-btn-primary" onClick={crawl30} disabled={busyCrawl}>
            <RefreshIcon size={14} className={busyCrawl ? 'animate-spin' : ''} />
            {t('channel.crawl_30d')}
          </button>
        </div>
      </div>

      {/* Hero */}
      <header className="rounded-xl border border-notion-border bg-white p-6 mb-6 flex gap-5">
        <div className="shrink-0">
          {channel.thumbnail ? (
            <img
              src={channel.thumbnail}
              alt={channel.title}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover ring-1 ring-notion-border"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-notion-softbg flex items-center justify-center text-notion-sub">
              <ChannelIcon size={36} />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold leading-tight tracking-tight mb-1">{channel.title}</h1>
          <div className="text-sm text-notion-sub flex flex-wrap items-center gap-x-3 gap-y-1 mb-3">
            <span className="font-mono">@{channel.handle}</span>
            {channel.subscriber_count != null && (
              <span>
                · {t('channel.subscribers')} <strong className="text-notion-fg">{formatCount(subs)}</strong>
              </span>
            )}
            {channel.channel_url && (
              <a
                href={channel.channel_url}
                target="_blank"
                rel="noreferrer"
                className="text-notion-accent hover:underline"
              >
                · {t('channel.visit_youtube')}
              </a>
            )}
            <DiscovererBadge
              userId={channel.discovered_by}
              name={channel.discoverer_name}
              picture={channel.discoverer_picture}
            />
          </div>

          {channel.description ? (
            <div className="text-sm text-notion-fg/85 leading-relaxed">
              <div
                className={
                  expandDesc
                    ? 'whitespace-pre-line'
                    : 'whitespace-pre-line line-clamp-3'
                }
              >
                {channel.description}
              </div>
              {channel.description.length > 220 && (
                <button
                  onClick={() => setExpandDesc((v) => !v)}
                  className="mt-1 text-xs text-notion-accent hover:underline"
                >
                  {expandDesc ? '▲' : '▼'}
                </button>
              )}
            </div>
          ) : (
            <p className="text-sm text-notion-sub italic">— no description —</p>
          )}
        </div>
      </header>

      <AdSlot slot={AD_SLOTS.channel} format="horizontal" minHeight={90} />

      {/* Stats */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <Stat label={t('channel.video_count')} value={String(stats.videos)} />
        <Stat label={t('channel.latest')} value={stats.latest_at?.slice(0, 10) ?? '—'} />
        <Stat label="Total runtime" value={totalHours ? `${totalHours} h` : '—'} />
        <Stat label={t('channel.subscribers')} value={subs ? formatCount(subs) : '—'} />
      </section>

      {/* Videos grid */}
      <section>
        <h2 className="text-xs uppercase tracking-wider text-notion-sub font-semibold mb-3">
          Videos
        </h2>
        {videos.length === 0 ? (
          <div className="text-sm text-notion-sub border border-dashed border-notion-border rounded-xl p-8 text-center">
            {t('common.empty')}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {videos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-notion-border rounded-lg bg-white p-3">
      <div className="text-[10px] uppercase tracking-wider text-notion-sub font-semibold mb-1">
        {label}
      </div>
      <div className="text-lg font-bold tracking-tight">{value}</div>
    </div>
  );
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, type Video, type Channel } from '../api/client';
import { VideoCard } from '../components/VideoCard';
import { SearchIcon, BoltIcon, InboxIcon, StarIcon } from '../components/icons';
import { AdSlot } from '../components/AdSlot';
import { AD_SLOTS } from '../components/adSlots';

type SortKey = 'latest' | 'duration' | 'channel';

export function Home() {
  const { t } = useTranslation();
  const [videos, setVideos] = useState<Video[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [q, setQ] = useState('');
  const [keywords, setKeywords] = useState<Array<{ keyword: string; count: number }>>([]);
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [sort, setSort] = useState<SortKey>(() =>
    (localStorage.getItem('aitrend.sort') as SortKey) ?? 'latest'
  );

  async function load() {
    const [v, tr, ch] = await Promise.all([
      api.videos.list({ q, limit: 60 }),
      api.trends.get(),
      api.channels.list(),
    ]);
    setVideos(v.videos);
    setKeywords(tr.topKeywords);
    setChannels(ch.channels);
  }
  useEffect(() => {
    load();
    const onCrawl = () => load();
    window.addEventListener('aitrend:crawled', onCrawl);
    return () => window.removeEventListener('aitrend:crawled', onCrawl);
  }, []);

  useEffect(() => {
    localStorage.setItem('aitrend.sort', sort);
  }, [sort]);

  const filtered = useMemo(() => {
    let arr = [...videos];
    if (channelFilter !== 'all') arr = arr.filter((v) => v.channel_id === channelFilter);
    if (sort === 'latest') {
      arr.sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''));
    } else if (sort === 'duration') {
      arr.sort((a, b) => (b.duration_sec ?? 0) - (a.duration_sec ?? 0));
    } else if (sort === 'channel') {
      arr.sort((a, b) =>
        (a.channel_title ?? '').localeCompare(b.channel_title ?? '') ||
        (b.published_at ?? '').localeCompare(a.published_at ?? '')
      );
    }
    return arr;
  }, [videos, channelFilter, sort]);

  const hero = filtered[0];
  const rest = filtered.slice(1);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      {/* Top bar: search — stacks under title on small screens */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t('nav.home')}</h1>
          <p className="text-xs sm:text-sm text-notion-sub mt-0.5">{t('app.subtitle')}</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
          className="relative w-full sm:max-w-xs"
        >
          <SearchIcon
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-notion-sub pointer-events-none"
          />
          <input
            className="w-full pl-9 pr-3 py-2 text-sm bg-notion-softbg border border-transparent rounded-lg focus:outline-none focus:bg-white focus:border-notion-accent transition-colors"
            placeholder={t('common.search')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </form>
      </div>

      {/* HERO */}
      {hero && <HeroCard video={hero} />}

      {/* AD: above-the-fold leaderboard */}
      <AdSlot slot={AD_SLOTS.home} format="auto" minHeight={100} className="mt-6" />

      {/* TODAY'S PULSE */}
      {keywords.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xs uppercase tracking-wider text-notion-sub font-semibold mb-3 flex items-center gap-1.5">
            <BoltIcon size={14} />
            <span>Today's Pulse</span>
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {keywords.map((k) => (
              <span
                key={k.keyword}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-notion-border text-sm hover:bg-notion-hover transition-colors cursor-default"
              >
                <span className="font-medium">#{k.keyword}</span>
                <span className="text-[11px] text-notion-sub font-mono">{k.count}</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* FILTER ROW */}
      <section className="mt-8 mb-4">
        <div className="flex items-center gap-3 flex-wrap">
          <FilterChip
            label="All"
            count={videos.length}
            active={channelFilter === 'all'}
            onClick={() => setChannelFilter('all')}
          />
          {channels.map((c) => {
            const n = videos.filter((v) => v.channel_id === c.id).length;
            return (
              <FilterChip
                key={c.id}
                label={c.handle}
                count={n}
                active={channelFilter === c.id}
                onClick={() => setChannelFilter(c.id)}
              />
            );
          })}
          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs text-notion-sub">Sort</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="text-sm bg-notion-softbg border border-transparent rounded-md px-2 py-1 hover:bg-notion-hover focus:outline-none focus:bg-white focus:border-notion-accent"
            >
              <option value="latest">Latest</option>
              <option value="duration">Duration</option>
              <option value="channel">Channel</option>
            </select>
          </div>
        </div>
      </section>

      {/* GRID */}
      {rest.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {rest.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      ) : !hero ? (
        <EmptyState />
      ) : null}
    </div>
  );
}

function HeroCard({ video }: { video: Video }) {
  const date = video.published_at?.slice(0, 10) ?? '';
  const dur = formatDuration(video.duration_sec ?? 0);
  return (
    <Link
      to={`/video/${video.id}`}
      className="group grid grid-cols-1 md:grid-cols-12 gap-5 p-5 rounded-xl border border-notion-border bg-white hover:shadow-md transition-shadow"
    >
      <div className="md:col-span-7 relative aspect-video rounded-lg overflow-hidden bg-notion-softbg">
        {video.thumbnail ? (
          <img
            src={video.thumbnail}
            alt={video.title}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            referrerPolicy="no-referrer"
          />
        ) : null}
        {dur && (
          <span className="absolute bottom-2 right-2 text-[11px] font-mono bg-black/75 text-white px-2 py-0.5 rounded">
            {dur}
          </span>
        )}
        <span className="absolute top-3 left-3 inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold bg-notion-accent text-white px-2 py-0.5 rounded">
          <StarIcon size={11} />
          <span>Top Story</span>
        </span>
      </div>
      <div className="md:col-span-5 flex flex-col justify-center">
        <div className="text-xs text-notion-sub mb-2">
          {video.channel_title} · {date}
        </div>
        <h2 className="text-xl md:text-2xl font-bold leading-tight tracking-tight mb-3 group-hover:text-notion-accent transition-colors">
          {video.title}
        </h2>
        {video.description && (
          <p className="text-sm text-notion-sub leading-relaxed line-clamp-3">
            {video.description}
          </p>
        )}
      </div>
    </Link>
  );
}

function FilterChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm border transition-colors ${
        active
          ? 'bg-notion-fg text-white border-notion-fg'
          : 'bg-white text-notion-fg border-notion-border hover:bg-notion-hover'
      }`}
    >
      <span>{label}</span>
      {count != null && (
        <span className={`text-[11px] font-mono ${active ? 'text-white/70' : 'text-notion-sub'}`}>
          {count}
        </span>
      )}
    </button>
  );
}

function EmptyState() {
  const { t } = useTranslation();
  return (
    <div className="text-center py-16 border border-dashed border-notion-border rounded-xl">
      <InboxIcon size={48} className="mx-auto text-notion-sub mb-3" />
      <p className="text-sm text-notion-sub">{t('home.empty_hint')}</p>
    </div>
  );
}

function formatDuration(sec: number) {
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

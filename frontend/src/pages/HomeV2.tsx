import { useEffect, useMemo, useState } from 'react';
import { api, type Video, type Channel } from '../api/client';
import { VideoCardV2 } from '../components/VideoCardV2';
import { V2Chrome, V2_ACCENT } from '../components/V2Chrome';
import { SearchIcon } from '../components/icons';

type SortKey = 'latest' | 'duration' | 'channel';

// aiword-style multi-color soft tints, cycled across keyword chips.
const CHIP_TINTS = [
  { fg: '#6366F1', bg: 'rgba(99,102,241,0.10)' }, // indigo
  { fg: '#0891B2', bg: 'rgba(8,145,178,0.10)' }, // cyan
  { fg: '#059669', bg: 'rgba(5,150,105,0.10)' }, // green
  { fg: '#D97706', bg: 'rgba(217,119,6,0.10)' }, // amber
  { fg: '#E11D48', bg: 'rgba(225,29,72,0.10)' }, // rose
];

/**
 * Home v2 — aiword-inspired landing: a dark photographic-feel hero with a
 * centered white headline + pill search, colored keyword chips, and a roomy
 * card grid. Rendered inside V2Chrome (top nav + zoom 1.2). Additive: "/" is
 * untouched.
 */
export function HomeV2() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [q, setQ] = useState('');
  const [keywords, setKeywords] = useState<Array<{ keyword: string; count: number }>>([]);
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [sort, setSort] = useState<SortKey>('latest');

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    let arr = [...videos];
    if (channelFilter !== 'all') arr = arr.filter((v) => v.channel_id === channelFilter);
    if (sort === 'latest') {
      arr.sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''));
    } else if (sort === 'duration') {
      arr.sort((a, b) => (b.duration_sec ?? 0) - (a.duration_sec ?? 0));
    } else if (sort === 'channel') {
      arr.sort(
        (a, b) =>
          (a.channel_title ?? '').localeCompare(b.channel_title ?? '') ||
          (b.published_at ?? '').localeCompare(a.published_at ?? '')
      );
    }
    return arr;
  }, [videos, channelFilter, sort]);

  return (
    <V2Chrome>
      {/* ---- Hero (aiword: dark bg, centered white title, pill search) ---- */}
      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(1200px 400px at 50% -10%, rgba(99,102,241,0.55), transparent 60%), linear-gradient(160deg, #1e1b4b 0%, #312e81 45%, #0f172a 100%)',
          }}
        />
        {/* subtle grid texture */}
        <div
          className="absolute inset-0 opacity-[0.15]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.35) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(70% 60% at 50% 30%, black, transparent)',
          }}
        />
        <div className="relative max-w-4xl mx-auto px-6 py-16 md:py-20 text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-white/90 bg-white/15 ring-1 ring-white/20 rounded-full px-3 py-1 mb-5 backdrop-blur">
            🔥 AI 유튜브 트렌드 큐레이터
          </div>
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-[1.08] text-white">
            매일 쏟아지는 AI 영상,
            <br />
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: 'linear-gradient(90deg,#a5b4fc,#67e8f9)' }}
            >
              핵심만 요약
            </span>
            해서 한눈에.
          </h1>
          <p className="mt-5 text-base md:text-lg text-white/70 max-w-2xl mx-auto leading-relaxed">
            안될공학·코드깎는노인·노마드코더 등 국내외 AI 채널 영상을 자동 요약하고,
            학습 체크리스트와 퀴즈로 정리해 드립니다.
          </p>

          {/* pill search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              load();
            }}
            className="mt-9 relative max-w-2xl mx-auto"
          >
            <SearchIcon
              size={20}
              className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="키워드로 영상 검색 (예: RAG, 에이전트, 파인튜닝)"
              className="w-full py-4 pl-14 pr-28 text-base rounded-full bg-white shadow-xl focus:outline-none text-slate-800 placeholder:text-slate-400"
            />
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-white font-bold text-sm px-5 py-2.5 rounded-full"
              style={{ backgroundColor: V2_ACCENT }}
            >
              검색
            </button>
          </form>

          {/* keyword chips */}
          {keywords.length > 0 && (
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {keywords.slice(0, 10).map((k, i) => {
                const t = CHIP_TINTS[i % CHIP_TINTS.length];
                return (
                  <button
                    key={k.keyword}
                    onClick={() => {
                      setQ(k.keyword);
                      setTimeout(load, 0);
                    }}
                    className="text-sm font-bold rounded-full px-3.5 py-1.5 ring-1 ring-white/15 transition-transform hover:-translate-y-0.5"
                    style={{ color: '#fff', backgroundColor: t.bg }}
                  >
                    #{k.keyword}
                    <span className="ml-1.5 font-normal text-white/60">{k.count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ---- Feed ---- */}
      <section id="feed" className="max-w-6xl mx-auto px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <FilterChip active={channelFilter === 'all'} onClick={() => setChannelFilter('all')}>
              전체
            </FilterChip>
            {channels.map((c) => (
              <FilterChip
                key={c.id}
                active={channelFilter === c.id}
                onClick={() => setChannelFilter(c.id)}
              >
                {c.title}
              </FilterChip>
            ))}
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="text-sm font-semibold bg-white border border-[#E6E8EC] rounded-lg px-3 py-2 focus:outline-none"
          >
            <option value="latest">최신순</option>
            <option value="duration">긴 영상순</option>
            <option value="channel">채널순</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((v) => (
            <VideoCardV2 key={v.id} video={v} />
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="text-center text-slate-500 py-24 text-lg">표시할 영상이 없습니다.</div>
        )}
      </section>
    </V2Chrome>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="whitespace-nowrap text-sm font-semibold rounded-full px-4 py-1.5 border transition-colors"
      style={
        active
          ? { backgroundColor: '#0f172a', color: '#fff', borderColor: '#0f172a' }
          : { backgroundColor: '#fff', color: '#64748b', borderColor: '#E6E8EC' }
      }
    >
      {children}
    </button>
  );
}

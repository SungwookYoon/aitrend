import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { api, type Channel } from '../api/client';
import { TipJar } from './TipJar';
import { LoginButton } from './LoginButton';
import { GenerationStatus } from './GenerationStatus';
import {
  HomeIcon,
  TrendUpIcon,
  PinIcon,
  ChannelIcon,
  PlusIcon,
  RefreshIcon,
  FireIcon,
  ReportIcon,
  ChartIcon,
  TrophyIcon,
} from './icons';

export function Sidebar() {
  const { t } = useTranslation();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [adding, setAdding] = useState(false);
  const [handle, setHandle] = useState('');
  const [crawling, setCrawling] = useState(false);
  const [crawlMsg, setCrawlMsg] = useState<string>('');

  async function load() {
    const r = await api.channels.list();
    setChannels(r.channels);
  }

  useEffect(() => {
    load();
    // Refresh ranking when a crawl completes...
    const onCrawl = () => load();
    window.addEventListener('aitrend:crawled', onCrawl);
    // ...and on a soft cadence so the sidebar reflects new uploads picked up
    // by background activity even without an explicit user refresh.
    const interval = window.setInterval(load, 5 * 60 * 1000);
    return () => {
      window.removeEventListener('aitrend:crawled', onCrawl);
      window.clearInterval(interval);
    };
  }, []);

  async function add() {
    if (!handle.trim()) return;
    await api.channels.add(handle.trim());
    setHandle('');
    setAdding(false);
    load();
  }

  async function crawl() {
    setCrawling(true);
    setCrawlMsg('');
    try {
      try {
        await api.crawl.all(30, 40);
      } catch (e) {
        // 409 means a crawl is already running — fall through to polling.
        if (!/409/.test((e as Error).message)) throw e;
      }
      // Poll status until the background job finishes.
      const POLL_MS = 3000;
      const POLL_TIMEOUT_MS = 20 * 60 * 1000;
      const startedAt = Date.now();
      while (Date.now() - startedAt < POLL_TIMEOUT_MS) {
        const s = await api.crawl.status();
        if (s.running) {
          setCrawlMsg(t('crawl.progress', {
            current: s.current ?? '',
            done: s.completed,
            total: s.total,
          }));
          await new Promise((r) => setTimeout(r, POLL_MS));
          continue;
        }
        if (s.error) {
          setCrawlMsg(s.error);
        } else {
          const total = s.results.reduce((sum, c) => sum + (c.inserted ?? 0), 0);
          setCrawlMsg(t('crawl.done', { n: total }));
        }
        window.dispatchEvent(new CustomEvent('aitrend:crawled'));
        return;
      }
      setCrawlMsg(t('crawl.timeout'));
    } catch (e) {
      setCrawlMsg((e as Error).message);
    } finally {
      setCrawling(false);
      setTimeout(() => setCrawlMsg(''), 8000);
    }
  }

  return (
    <aside className="w-60 shrink-0 border-r border-notion-border bg-notion-bg py-5 px-3 h-full overflow-y-auto">
      <NavItem to="/" icon={<HomeIcon size={16} />} label={t('nav.home')} end />
      <NavItem to="/trends" icon={<TrendUpIcon size={16} />} label={t('nav.trends')} />
      <NavItem to="/digests" icon={<ReportIcon size={16} />} label={t('nav.digests')} />
      <NavItem to="/pins" icon={<PinIcon size={16} />} label={t('nav.pins')} />
      <NavItem to="/sustainability" icon={<ChartIcon size={16} />} label={t('nav.sustainability')} />
      <NavItem to="/discoverers" icon={<TrophyIcon size={16} />} label={t('nav.discoverers')} />

      <button
        onClick={crawl}
        disabled={crawling}
        className="mt-4 mx-1 w-[calc(100%-0.5rem)] flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-white bg-notion-accent hover:opacity-90 disabled:opacity-60 transition"
      >
        <RefreshIcon size={14} className={crawling ? 'animate-spin' : ''} />
        <span>{crawling ? t('crawl.running') : t('crawl.refresh')}</span>
      </button>
      {crawlMsg && (
        <div className="mx-1 mt-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded">
          {crawlMsg}
        </div>
      )}
      <GenerationStatus />

      <div className="mt-4 mx-1 border-t border-notion-border pt-3 space-y-2">
        <LoginButton compact />
        <TipJar compact />
      </div>

      <div className="mt-6 mb-2 px-2 text-xs font-medium text-notion-sub uppercase tracking-wide flex items-center justify-between">
        <span>{t('nav.channels')}</span>
        <button
          className="text-notion-sub hover:text-notion-fg"
          onClick={() => setAdding((v) => !v)}
          aria-label="add channel"
        >
          <PlusIcon size={14} />
        </button>
      </div>

      {adding && (
        <div className="px-2 mb-2 flex gap-1">
          <input
            className="nt-input text-xs py-1"
            placeholder={t('channel.add_placeholder')}
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <button className="nt-btn-primary text-xs px-2" onClick={add}>
            +
          </button>
        </div>
      )}

      <div className="space-y-0.5">
        {channels.map((c, idx) => {
          const hot = (c.hot_score ?? 0) > 0;
          const rank = idx + 1;
          const showFire = rank <= 3 && hot;
          return (
            <NavLink
              key={c.id}
              to={`/channel/${c.id}`}
              className={({ isActive }) =>
                `flex items-center gap-2 px-2 py-1 rounded text-sm truncate transition-colors ${
                  isActive
                    ? 'bg-notion-softbg text-notion-fg'
                    : hot
                      ? 'text-notion-fg hover:bg-notion-hover'
                      : 'text-notion-sub hover:bg-notion-hover'
                }`
              }
              title={
                hot
                  ? `${c.recent_count ?? 0} uploads in last 7 days`
                  : 'no recent uploads'
              }
            >
              <span className="w-5 text-[10px] font-mono text-notion-sub text-right shrink-0">
                {rank}
              </span>
              {showFire ? (
                <FireIcon
                  size={13}
                  className={
                    rank === 1
                      ? 'text-rose-500'
                      : rank === 2
                        ? 'text-amber-500'
                        : 'text-amber-400'
                  }
                />
              ) : (
                <ChannelIcon size={13} className="shrink-0" />
              )}
              <span className="truncate flex-1">{c.handle}</span>
              {(c.recent_count ?? 0) > 0 && (
                <span className="text-[10px] font-mono text-notion-sub shrink-0">
                  {c.recent_count}
                </span>
              )}
            </NavLink>
          );
        })}
        {!channels.length && (
          <div className="px-2 text-xs text-notion-sub py-1">{t('common.empty')}</div>
        )}
      </div>
    </aside>
  );
}

function NavItem({
  to,
  icon,
  label,
  end,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-2 px-2 py-1.5 rounded text-sm ${
          isActive ? 'bg-notion-softbg text-notion-fg' : 'text-notion-sub hover:bg-notion-hover'
        }`
      }
    >
      {icon}
      <span>{label}</span>
    </NavLink>
  );
}

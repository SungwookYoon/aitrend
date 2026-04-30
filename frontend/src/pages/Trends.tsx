import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type TrendsData } from '../api/client';
import { RefreshIcon, TrendUpIcon, FireIcon } from '../components/icons';
import { AdSlot } from '../components/AdSlot';
import { AD_SLOTS } from '../components/adSlots';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';

export function Trends() {
  const { t } = useTranslation();
  const [data, setData] = useState<TrendsData | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await api.trends.get();
    setData(r);
  }
  async function refresh() {
    setBusy(true);
    try {
      const r = await api.trends.refresh();
      setData(r);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <TrendUpIcon size={20} />
          <h1 className="text-xl font-semibold">{t('trends.title')}</h1>
          {data && <span className="text-xs text-notion-sub">{data.week}</span>}
        </div>
        <button className="nt-btn" onClick={refresh} disabled={busy}>
          <RefreshIcon size={14} />
          {t('trends.refresh')}
        </button>
      </div>

      <section className="mb-8">
        <h2 className="text-sm font-medium mb-3 text-notion-sub">{t('trends.top_topics')}</h2>
        {!data?.topics.length && (
          <div className="text-sm text-notion-sub border border-dashed border-notion-border rounded p-4">
            {t('trends.no_topics')}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {data?.topics.map((tp) => (
            <div key={tp.id} className="nt-card p-4">
              <div className="flex items-baseline justify-between mb-1">
                <h3 className="font-semibold flex items-center gap-1.5">
                  <FireIcon size={16} className="text-rose-500" />
                  <span>{tp.label}</span>
                </h3>
                <span className="text-xs text-notion-sub">
                  {t('trends.momentum')} {tp.momentum.toFixed(1)}
                </span>
              </div>
              <p className="text-xs text-notion-sub leading-relaxed mb-2 line-clamp-2">
                {tp.description}
              </p>
              <div className="text-xs text-notion-sub">videos: {tp.videoIds.length}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-sm font-medium mb-3 text-notion-sub">{t('trends.keyword_trend')}</h2>
        <div className="border border-notion-border rounded p-3 bg-white">
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={data?.topKeywords ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EBECED" />
                <XAxis dataKey="keyword" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12 }} />
                <Bar dataKey="count" fill="#2E7CD8" radius={[4, 4, 0, 0]}>
                  {(data?.topKeywords ?? []).map((_, i) => (
                    <Cell key={i} fill={i === 0 ? '#1F66B8' : '#2E7CD8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium mb-3 text-notion-sub">{t('trends.channel_share')}</h2>
        <div className="border border-notion-border rounded p-3 bg-white space-y-2">
          {(data?.channelShare ?? []).map((c) => {
            const max = Math.max(1, ...(data?.channelShare ?? []).map((x) => x.videos));
            const pct = Math.round((c.videos / max) * 100);
            return (
              <div key={c.id} className="text-sm">
                <div className="flex justify-between mb-0.5">
                  <span className="truncate">{c.title}</span>
                  <span className="text-notion-sub">{c.videos}</span>
                </div>
                <div className="h-2 bg-notion-softbg rounded">
                  <div className="h-2 bg-notion-accent rounded" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <AdSlot slot={AD_SLOTS.trends} format="auto" minHeight={200} className="mt-8" />
    </div>
  );
}

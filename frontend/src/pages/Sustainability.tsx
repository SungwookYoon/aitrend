import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '../api/client';
import { ChartIcon } from '../components/icons';

type Data = Awaited<ReturnType<typeof api.stats.sustainability>>;

export function SustainabilityPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    api.stats.sustainability().then(setData);
  }, []);

  if (!data) return <div className="p-6 text-sm text-notion-sub">{t('common.loading')}</div>;

  const { totals, series, ops } = data;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <ChartIcon size={20} />
          {t('cost.title')}
        </h1>
        <p className="text-sm text-notion-sub mt-1">{t('cost.subtitle')}</p>
      </header>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <Stat label={t('cost.cost_30d')} value={`$${totals.cost30.toFixed(3)}`} />
        <Stat label={t('cost.calls_30d')} value={String(totals.calls30)} />
        <Stat label={t('cost.views_30d')} value={String(totals.views30)} />
        <Stat
          label={t('cost.per_1000_views')}
          value={`$${totals.costPer1000Views.toFixed(3)}`}
        />
      </section>

      <section className="mb-6">
        <h2 className="text-xs uppercase tracking-wider text-notion-sub font-semibold mb-3">
          {t('cost.daily_chart')}
        </h2>
        <div className="border border-notion-border rounded-xl bg-white p-3">
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <ComposedChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EBECED" />
                <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 10 }} tickFormatter={(v) => `$${v.toFixed(2)}`} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ fontSize: 12 }}
                  formatter={(v: number, name: string) =>
                    name.includes('cost') ? `$${v.toFixed(4)}` : v
                  }
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="left" dataKey="claude_cost" stackId="cost" fill="#2E7CD8" name="Claude $" />
                <Bar yAxisId="left" dataKey="kie_cost" stackId="cost" fill="#F59E0B" name="Kie $" />
                <Line
                  yAxisId="right"
                  dataKey="views"
                  type="monotone"
                  stroke="#10B981"
                  strokeWidth={2}
                  dot={false}
                  name="Page views"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-xs uppercase tracking-wider text-notion-sub font-semibold mb-3">
          {t('cost.by_operation')}
        </h2>
        <div className="border border-notion-border rounded-xl bg-white overflow-x-auto">
          {ops.length === 0 ? (
            <div className="p-6 text-sm text-notion-sub text-center">{t('common.empty')}</div>
          ) : (
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-xs uppercase tracking-wider text-notion-sub border-b border-notion-border">
                <tr>
                  <th className="text-left px-4 py-2">Operation</th>
                  <th className="text-right px-4 py-2">Calls</th>
                  <th className="text-right px-4 py-2">Cost (USD)</th>
                  <th className="text-right px-4 py-2">Avg / call</th>
                </tr>
              </thead>
              <tbody>
                {ops.map((op) => (
                  <tr key={op.operation} className="border-b border-notion-border last:border-0">
                    <td className="px-4 py-2 font-mono text-xs">{op.operation}</td>
                    <td className="px-4 py-2 text-right font-mono">{op.calls}</td>
                    <td className="px-4 py-2 text-right font-mono">${op.cost.toFixed(4)}</td>
                    <td className="px-4 py-2 text-right font-mono text-notion-sub">
                      ${(op.cost / Math.max(1, op.calls)).toFixed(5)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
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

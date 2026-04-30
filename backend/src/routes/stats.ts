import { Router } from 'express';
import { db } from '../db/index.js';
import { recordPageView } from '../services/costTracker.js';

export const statsRouter = Router();

statsRouter.post('/pv', (req, res) => {
  const path = String(req.body?.path ?? '/').slice(0, 256);
  recordPageView(path);
  res.json({ ok: true });
});

statsRouter.get('/sustainability', (_req, res) => {
  // Daily breakdown for the last 60 days.
  const daily = db
    .prepare(
      `SELECT DATE(created_at) as day,
              SUM(CASE WHEN provider='claude' THEN cost_usd ELSE 0 END) as claude_cost,
              SUM(CASE WHEN provider='kie'    THEN cost_usd ELSE 0 END) as kie_cost,
              COUNT(*) as calls
         FROM api_calls
        WHERE created_at >= datetime('now','-60 days')
        GROUP BY DATE(created_at)
        ORDER BY day`
    )
    .all() as Array<{ day: string; claude_cost: number; kie_cost: number; calls: number }>;

  const pv = db
    .prepare(
      `SELECT DATE(created_at) as day, COUNT(*) as views
         FROM page_views
        WHERE created_at >= datetime('now','-60 days')
        GROUP BY DATE(created_at) ORDER BY day`
    )
    .all() as Array<{ day: string; views: number }>;

  // Merge by day
  const byDay = new Map<string, { day: string; claude_cost: number; kie_cost: number; calls: number; views: number }>();
  for (const r of daily) {
    byDay.set(r.day, {
      day: r.day,
      claude_cost: Number(r.claude_cost ?? 0),
      kie_cost: Number(r.kie_cost ?? 0),
      calls: Number(r.calls ?? 0),
      views: 0,
    });
  }
  for (const r of pv) {
    const d = byDay.get(r.day) ?? {
      day: r.day,
      claude_cost: 0,
      kie_cost: 0,
      calls: 0,
      views: 0,
    };
    d.views = Number(r.views ?? 0);
    byDay.set(r.day, d);
  }
  const series = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));

  // Per-operation breakdown (last 30 days)
  const ops = db
    .prepare(
      `SELECT operation, COUNT(*) as calls, SUM(cost_usd) as cost
         FROM api_calls
        WHERE created_at >= datetime('now','-30 days')
        GROUP BY operation
        ORDER BY cost DESC`
    )
    .all() as Array<{ operation: string; calls: number; cost: number }>;

  // Totals
  const totals30 = db
    .prepare(
      `SELECT SUM(cost_usd) as cost, COUNT(*) as calls
         FROM api_calls WHERE created_at >= datetime('now','-30 days')`
    )
    .get() as { cost: number | null; calls: number | null };
  const pv30 = db
    .prepare(
      `SELECT COUNT(*) as views FROM page_views WHERE created_at >= datetime('now','-30 days')`
    )
    .get() as { views: number };

  const cost30 = Number(totals30.cost ?? 0);
  const views30 = Number(pv30.views ?? 0);
  const costPerKv = views30 > 0 ? (cost30 / views30) * 1000 : 0;

  res.json({
    series,
    ops,
    totals: {
      cost30,
      calls30: Number(totals30.calls ?? 0),
      views30,
      costPer1000Views: costPerKv,
    },
  });
});

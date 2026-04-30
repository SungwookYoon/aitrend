import { Router } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db/index.js';
import { clusterTrendTopics } from '../services/claude.js';

export const trendsRouter = Router();

trendsRouter.get('/', (req, res) => {
  const week = (req.query.week as string | undefined) ?? currentWeekStart();
  const topics = db
    .prepare('SELECT * FROM trend_topics WHERE week_start = ? ORDER BY momentum DESC')
    .all(week) as Array<{
    id: string;
    label: string;
    description: string;
    week_start: string;
    video_ids_json: string;
    momentum: number;
  }>;
  const keywordCounts = db
    .prepare(
      `SELECT s.keywords_json, v.published_at FROM summaries s
       JOIN videos v ON v.id = s.video_id
       WHERE v.published_at >= date('now','-28 day')`
    )
    .all() as { keywords_json: string; published_at: string }[];
  const counts = new Map<string, number>();
  keywordCounts.forEach((r) => {
    (JSON.parse(r.keywords_json ?? '[]') as string[]).forEach((k) => {
      counts.set(k, (counts.get(k) ?? 0) + 1);
    });
  });
  const topKeywords = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([k, c]) => ({ keyword: k, count: c }));

  const channelShare = db
    .prepare(
      `SELECT c.id, c.title, COUNT(v.id) as videos
       FROM channels c LEFT JOIN videos v ON v.channel_id = c.id
       AND v.published_at >= date('now','-28 day')
       GROUP BY c.id ORDER BY videos DESC`
    )
    .all();

  res.json({
    week,
    topics: topics.map((t) => ({
      ...t,
      videoIds: JSON.parse(t.video_ids_json ?? '[]') as string[],
    })),
    topKeywords,
    channelShare,
  });
});

trendsRouter.post('/refresh', async (req, res) => {
  try {
    const week = (req.body?.week as string | undefined) ?? currentWeekStart();
    const videos = db
      .prepare(
        `SELECT v.id, v.title, s.one_line, s.keywords_json
         FROM videos v JOIN summaries s ON s.video_id = v.id
         WHERE v.published_at >= date('now','-14 day')
         LIMIT 40`
      )
      .all() as { id: string; title: string; one_line: string; keywords_json: string }[];
    const input = videos.map((v) => ({
      id: v.id,
      title: v.title,
      oneLine: v.one_line,
      keywords: JSON.parse(v.keywords_json ?? '[]') as string[],
    }));

    const { topics } = await clusterTrendTopics({ videos: input });

    db.prepare('DELETE FROM trend_topics WHERE week_start = ?').run(week);
    const ins = db.prepare(
      'INSERT INTO trend_topics (id, label, description, week_start, video_ids_json, momentum) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const tx = db.transaction(() => {
      topics.forEach((t) => {
        ins.run(nanoid(), t.label, t.desc, week, JSON.stringify(t.videoIds), t.momentum);
      });
    });
    tx();
    res.json({ week, topics });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

function currentWeekStart(): string {
  const d = new Date();
  const day = d.getUTCDay(); // 0(Sun) ~ 6
  const diff = day === 0 ? 6 : day - 1; // make week start Mon
  d.setUTCDate(d.getUTCDate() - diff);
  return d.toISOString().slice(0, 10);
}

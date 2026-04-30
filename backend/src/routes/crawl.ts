import { Router } from 'express';
import { db } from '../db/index.js';
import { listChannelVideos } from '../services/youtube.js';

export const crawlRouter = Router();

type Row = { id: string; handle: string; title: string };

crawlRouter.post('/', async (req, res) => {
  const sinceDays = clampInt(req.body?.sinceDays, 1, 30, 7);
  const limit = clampInt(req.body?.limit, 1, 50, 30);

  const channels = db.prepare('SELECT id, handle, title FROM channels').all() as Row[];
  const result: Array<{ channelId: string; handle: string; inserted: number; total: number; error?: string }> = [];

  for (const ch of channels) {
    try {
      const r = await crawlOne(ch, sinceDays, limit);
      result.push({ channelId: ch.id, handle: ch.handle, inserted: r.inserted, total: r.total });
    } catch (err) {
      result.push({
        channelId: ch.id,
        handle: ch.handle,
        inserted: 0,
        total: 0,
        error: (err as Error).message,
      });
    }
  }

  res.json({ sinceDays, channels: result });
});

crawlRouter.post('/channel/:id', async (req, res) => {
  const sinceDays = clampInt(req.body?.sinceDays, 1, 30, 7);
  const limit = clampInt(req.body?.limit, 1, 50, 30);
  const ch = db.prepare('SELECT id, handle, title FROM channels WHERE id = ?').get(req.params.id) as Row | undefined;
  if (!ch) return res.status(404).json({ error: 'channel not found' });
  try {
    const r = await crawlOne(ch, sinceDays, limit);
    res.json({ channelId: ch.id, handle: ch.handle, inserted: r.inserted, total: r.total });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

async function crawlOne(ch: Row, sinceDays: number, limit: number) {
  // yt-dlp uses channel URL/id. We pass the stored channel id (UC...).
  const videos = await listChannelVideos(ch.id, limit, sinceDays);
  let inserted = 0;
  const ins = db.prepare(
    'INSERT OR REPLACE INTO videos (id, channel_id, title, thumbnail, published_at, duration_sec, description) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const tx = db.transaction(() => {
    for (const v of videos) {
      ins.run(
        v.id,
        v.channelId || ch.id,
        v.title,
        v.thumbnail || `/api/thumb/${v.id}`,
        v.publishedAt || null,
        v.durationSec || null,
        v.description || null
      );
      inserted++;
    }
  });
  tx();
  return { inserted, total: videos.length };
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

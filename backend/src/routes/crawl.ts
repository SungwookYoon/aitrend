import { Router } from 'express';
import { db } from '../db/index.js';
import { listChannelVideos } from '../services/youtube.js';

export const crawlRouter = Router();

type Row = { id: string; handle: string; title: string };

type CrawlChannelResult = {
  channelId: string;
  handle: string;
  inserted: number;
  total: number;
  error?: string;
};

type CrawlState = {
  running: boolean;
  sinceDays: number;
  limit: number;
  startedAt: string | null;
  finishedAt: string | null;
  completed: number;
  total: number;
  current: string | null;
  results: CrawlChannelResult[];
  error: string | null;
};

const state: CrawlState = {
  running: false,
  sinceDays: 0,
  limit: 0,
  startedAt: null,
  finishedAt: null,
  completed: 0,
  total: 0,
  current: null,
  results: [],
  error: null,
};

crawlRouter.post('/', (req, res) => {
  if (state.running) {
    return res.status(409).json({ error: 'crawl already running', state });
  }

  const sinceDays = clampInt(req.body?.sinceDays, 1, 30, 7);
  const limit = clampInt(req.body?.limit, 1, 50, 30);
  const channels = db.prepare('SELECT id, handle, title FROM channels').all() as Row[];

  state.running = true;
  state.sinceDays = sinceDays;
  state.limit = limit;
  state.startedAt = new Date().toISOString();
  state.finishedAt = null;
  state.completed = 0;
  state.total = channels.length;
  state.current = null;
  state.results = [];
  state.error = null;

  setImmediate(() => {
    runCrawlAll(channels, sinceDays, limit).catch((err) => {
      state.error = (err as Error).message;
    }).finally(() => {
      state.running = false;
      state.current = null;
      state.finishedAt = new Date().toISOString();
    });
  });

  res.status(202).json({
    started: true,
    sinceDays,
    limit,
    total: channels.length,
    statusUrl: '/api/crawl/status',
  });
});

crawlRouter.get('/status', (_req, res) => {
  res.json(state);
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

async function runCrawlAll(channels: Row[], sinceDays: number, limit: number) {
  for (const ch of channels) {
    state.current = ch.handle;
    try {
      const r = await crawlOne(ch, sinceDays, limit);
      state.results.push({ channelId: ch.id, handle: ch.handle, inserted: r.inserted, total: r.total });
      console.log(`[crawl] ${ch.handle}: ${r.inserted}/${r.total} inserted`);
    } catch (err) {
      const msg = (err as Error).message;
      state.results.push({ channelId: ch.id, handle: ch.handle, inserted: 0, total: 0, error: msg });
      console.warn(`[crawl] ${ch.handle} failed:`, msg);
    }
    state.completed++;
  }
}

async function crawlOne(ch: Row, sinceDays: number, limit: number) {
  // yt-dlp uses channel URL/id. We pass the stored channel id (UC...).
  const videos = await listChannelVideos(ch.id, limit, sinceDays);

  // New videos inherit the channel's discoverer. Existing rows keep their original
  // credit untouched — INSERT OR IGNORE is the safety belt, the UPDATE only
  // refreshes mutable metadata (title can change, thumbnail can rotate, etc.).
  const channelRow = db
    .prepare('SELECT discovered_by FROM channels WHERE id = ?')
    .get(ch.id) as { discovered_by: string | null } | undefined;
  const discovererId = channelRow?.discovered_by ?? null;
  const now = new Date().toISOString();

  let inserted = 0;
  const ins = db.prepare(
    `INSERT OR IGNORE INTO videos
     (id, channel_id, title, thumbnail, published_at, duration_sec, description, discovered_by, discovered_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const upd = db.prepare(
    `UPDATE videos SET title = ?, thumbnail = ?, published_at = ?, duration_sec = ?, description = ?
     WHERE id = ?`
  );
  const tx = db.transaction(() => {
    for (const v of videos) {
      const r = ins.run(
        v.id,
        v.channelId || ch.id,
        v.title,
        v.thumbnail || `/api/thumb/${v.id}`,
        v.publishedAt || null,
        v.durationSec || null,
        v.description || null,
        discovererId,
        now
      );
      if (r.changes === 0) {
        upd.run(
          v.title,
          v.thumbnail || `/api/thumb/${v.id}`,
          v.publishedAt || null,
          v.durationSec || null,
          v.description || null,
          v.id
        );
      }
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

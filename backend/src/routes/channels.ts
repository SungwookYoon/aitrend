import { Router } from 'express';
import { db } from '../db/index.js';
import { resolveChannelByHandle, listChannelVideos } from '../services/youtube.js';
import { fetchChannelMeta } from '../services/ytdlp.js';
import { discoverCandidates } from '../services/channelScorer.js';
import { attachUser } from '../middleware/auth.js';
import { enqueueMany } from '../services/generationQueue.js';

// How many of the most-recent videos to auto-summarize when a user adds a
// channel. Caps token spend (~$0.10 per video for Sonnet 4.6) while still
// giving the discoverer a rich first-impression page.
const AUTO_GEN_PER_CHANNEL = 3;

export const channelsRouter = Router();

channelsRouter.get('/', (_req, res) => {
  type Row = {
    id: string;
    handle: string;
    title: string;
    thumbnail: string | null;
    description: string | null;
    subscriber_count: number | null;
    channel_url: string | null;
    meta_updated_at: string | null;
    added_at: string;
  };
  const channels = db
    .prepare(
      `SELECT id, handle, title, thumbnail, description, subscriber_count,
              channel_url, meta_updated_at, added_at
       FROM channels`
    )
    .all() as Row[];

  // Hot score: exponentially-decayed sum of recent uploads (last 7 days)
  // Half-life ~36h means a video uploaded today carries ~3x the weight of one
  // from 3 days ago. Channels with multiple recent uploads bubble to the top.
  const HALF_LIFE_H = 36;
  const WINDOW_H = 7 * 24;
  const NOW = Date.now();

  const videos = db
    .prepare(
      `SELECT channel_id, published_at FROM videos
       WHERE published_at IS NOT NULL AND published_at > datetime('now','-7 days')`
    )
    .all() as Array<{ channel_id: string; published_at: string }>;

  const scoreMap = new Map<string, { score: number; count: number; latest: number }>();
  for (const v of videos) {
    const t = new Date(v.published_at).getTime();
    if (!Number.isFinite(t)) continue;
    const hoursAgo = (NOW - t) / 3_600_000;
    if (hoursAgo < 0 || hoursAgo > WINDOW_H) continue;
    const w = Math.exp(-hoursAgo / HALF_LIFE_H);
    const cur = scoreMap.get(v.channel_id) ?? { score: 0, count: 0, latest: 0 };
    cur.score += w;
    cur.count += 1;
    cur.latest = Math.max(cur.latest, t);
    scoreMap.set(v.channel_id, cur);
  }

  const ranked = channels
    .map((c) => {
      const s = scoreMap.get(c.id);
      return {
        ...c,
        hot_score: s?.score ?? 0,
        recent_count: s?.count ?? 0,
        last_upload_at: s?.latest ? new Date(s.latest).toISOString() : null,
      };
    })
    .sort((a, b) => {
      if (b.hot_score !== a.hot_score) return b.hot_score - a.hot_score;
      // Ties: more recent upload first; then alphabetical handle
      const al = a.last_upload_at ? Date.parse(a.last_upload_at) : 0;
      const bl = b.last_upload_at ? Date.parse(b.last_upload_at) : 0;
      if (bl !== al) return bl - al;
      return a.handle.localeCompare(b.handle);
    });

  res.json({ channels: ranked });
});

channelsRouter.post('/', attachUser, async (req, res) => {
  const handle = String(req.body?.handle ?? '').trim();
  if (!handle) return res.status(400).json({ error: 'handle required' });
  const discovererId = (req as { user?: { id: string } }).user?.id ?? null;

  try {
    const ch = await resolveChannelByHandle(handle);
    if (!ch) return res.status(404).json({ error: 'channel not found via yt-dlp' });

    // INSERT OR IGNORE — only the *first* registration gets discoverer credit.
    // Subsequent re-adds of the same handle are no-ops, preserving original credit.
    const now = new Date().toISOString();
    db.prepare(
      `INSERT OR IGNORE INTO channels (id, handle, title, thumbnail, discovered_by, discovered_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(ch.id, ch.handle, ch.title, ch.thumbnail, discovererId, now);

    // Resolve the channel's effective discoverer — could be the current request,
    // an earlier user, or null (system seed). Videos from this channel inherit it.
    const channelRow = db
      .prepare('SELECT discovered_by FROM channels WHERE id = ?')
      .get(ch.id) as { discovered_by: string | null } | undefined;
    const inheritedDiscovererId = channelRow?.discovered_by ?? null;

    // Kick off an initial 7-day crawl so the channel doesn't appear empty.
    listChannelVideos(ch.id, 30, 7)
      .then((videos) => {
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
              inheritedDiscovererId,
              now
            );
            // If the row already existed, INSERT OR IGNORE is a no-op — still
            // refresh metadata (title/thumbnail can change) without touching
            // the original discoverer credit.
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
          }
        });
        tx();
        console.log(`[channels] crawled ${videos.length} videos for ${ch.handle}`);

        // Auto-generate content for the discoverer. Take the N most-recent
        // videos by published_at (DB ordering — RSS/yt-dlp may return out of
        // order). The queue dedupes and skips cache hits, so a re-add of the
        // same channel won't regenerate already-summarized videos.
        const recent = db
          .prepare(
            `SELECT id FROM videos WHERE channel_id = ?
             ORDER BY published_at DESC LIMIT ?`
          )
          .all(ch.id, AUTO_GEN_PER_CHANNEL) as Array<{ id: string }>;
        const queued = enqueueMany(
          recent.map((r) => r.id),
          `channel:${ch.id}`
        );
        if (queued > 0) {
          console.log(`[channels] queued ${queued} videos for auto-generation (${ch.handle})`);
        }
      })
      .catch((err) => console.warn(`[channels] initial crawl failed for ${ch.handle}:`, err.message));

    res.json(ch);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

channelsRouter.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM channels WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

channelsRouter.get('/:id', async (req, res) => {
  const id = req.params.id;
  const ch = db
    .prepare(
      `SELECT c.id, c.handle, c.title, c.thumbnail, c.description, c.subscriber_count,
              c.channel_url, c.meta_updated_at, c.added_at,
              c.discovered_by, c.discovered_at,
              u.name as discoverer_name, u.picture as discoverer_picture
       FROM channels c
       LEFT JOIN users u ON u.id = c.discovered_by
       WHERE c.id = ?`
    )
    .get(id) as
    | {
        id: string;
        handle: string;
        title: string;
        thumbnail: string | null;
        description: string | null;
        subscriber_count: number | null;
        channel_url: string | null;
        meta_updated_at: string | null;
        added_at: string;
        discovered_by: string | null;
        discovered_at: string | null;
        discoverer_name: string | null;
        discoverer_picture: string | null;
      }
    | undefined;
  if (!ch) return res.status(404).json({ error: 'channel not found' });

  const stats = db
    .prepare(
      `SELECT COUNT(*) as videos,
              MAX(published_at) as latest_at,
              SUM(duration_sec) as total_seconds
       FROM videos WHERE channel_id = ?`
    )
    .get(id) as { videos: number; latest_at: string | null; total_seconds: number | null };

  res.json({ channel: ch, stats });
});

channelsRouter.post('/:id/refresh-meta', async (req, res) => {
  try {
    const id = req.params.id;
    const ch = db.prepare('SELECT id, handle FROM channels WHERE id = ?').get(id) as
      | { id: string; handle: string }
      | undefined;
    if (!ch) return res.status(404).json({ error: 'channel not found' });

    const meta = await fetchChannelMeta(ch.id);
    if (!meta) return res.status(502).json({ error: 'yt-dlp returned no metadata' });

    // Also update handle when yt-dlp returned a proper @-style one and the current
    // value looks polluted (e.g. video URL fragment, or just the channel id).
    const useNewHandle =
      !!meta.handle &&
      !/^UC[0-9A-Za-z_-]{20,}$/.test(meta.handle) &&
      !/^watch\?|^v=|^shorts\//.test(meta.handle);

    if (useNewHandle) {
      db.prepare(
        `UPDATE channels SET handle = ?, title = ?, thumbnail = ?, description = ?,
                subscriber_count = ?, channel_url = ?, meta_updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).run(
        meta.handle,
        meta.title || null,
        meta.thumbnail || null,
        meta.description || null,
        meta.subscriberCount || null,
        meta.channelUrl || null,
        id
      );
    } else {
      db.prepare(
        `UPDATE channels SET title = ?, thumbnail = ?, description = ?,
                subscriber_count = ?, channel_url = ?, meta_updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).run(
        meta.title || null,
        meta.thumbnail || null,
        meta.description || null,
        meta.subscriberCount || null,
        meta.channelUrl || null,
        id
      );
    }
    res.json({ ok: true, meta });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

channelsRouter.get('/:id/videos', async (req, res) => {
  const limit = Number(req.query.limit ?? 20);
  const { translateBatch, parseLang } = await import('../services/translate.js');
  const lang = parseLang(req.query.lang);
  const rows = db
    .prepare(
      'SELECT * FROM videos WHERE channel_id = ? ORDER BY published_at DESC LIMIT ?'
    )
    .all(req.params.id, limit) as Array<{ id: string; title: string; [k: string]: unknown }>;
  if (lang !== 'ko' && rows.length) {
    const items = rows.map((r) => ({ id: r.id, text: r.title }));
    const translated = await translateBatch({ scope: 'video_title', lang, items });
    const map = new Map(translated.map((t) => [t.id, t.text]));
    for (const r of rows) r.title = map.get(r.id) ?? r.title;
  }
  res.json({ videos: rows });
});

channelsRouter.post('/discover', (req, res) => {
  const keywords = (req.body?.keywords ?? []) as string[];
  const candidates = discoverCandidates(keywords);
  res.json({ candidates });
});

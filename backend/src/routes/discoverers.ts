import { Router } from 'express';
import { db } from '../db/index.js';

export const discoverersRouter = Router();

type LeaderRow = {
  user_id: string;
  name: string | null;
  picture: string | null;
  channel_count: number;
  video_count: number;
  total_views: number;
  digest_picks: number;
  hot_top5: number;
};

type Award =
  | 'scout'        // first discovery
  | 'curator'      // 5+ channels OR 10K+ aggregate views
  | 'trendsetter'  // a discovered video appeared in a weekly digest
  | 'whisperer';   // a discovered channel landed in the hot Top 5

discoverersRouter.get('/', (_req, res) => {
  // Aggregate per-user stats. The view-count sum comes from summaries.bullets_json
  // length (a rough proxy when raw view_count isn't available); for now we use
  // video count as the impact metric.
  const rows = db
    .prepare(
      `SELECT
         u.id as user_id,
         u.name,
         u.picture,
         (SELECT COUNT(*) FROM channels WHERE discovered_by = u.id) as channel_count,
         (SELECT COUNT(*) FROM videos   WHERE discovered_by = u.id) as video_count,
         0 as total_views,
         (SELECT COUNT(DISTINCT d.id)
            FROM digests d, videos v
           WHERE v.discovered_by = u.id
             AND d.video_ids_json LIKE '%' || v.id || '%') as digest_picks,
         0 as hot_top5
       FROM users u
       WHERE EXISTS (SELECT 1 FROM channels WHERE discovered_by = u.id)
          OR EXISTS (SELECT 1 FROM videos   WHERE discovered_by = u.id)
       ORDER BY (
         (SELECT COUNT(*) FROM channels WHERE discovered_by = u.id) * 5
         + (SELECT COUNT(*) FROM videos WHERE discovered_by = u.id)
       ) DESC
       LIMIT 100`
    )
    .all() as LeaderRow[];

  const leaders = rows.map((r) => ({
    userId: r.user_id,
    name: r.name,
    picture: r.picture,
    channelCount: r.channel_count,
    videoCount: r.video_count,
    digestPicks: r.digest_picks,
    awards: computeAwards(r),
  }));

  res.json({ leaders });
});

discoverersRouter.get('/:userId', (req, res) => {
  const userId = req.params.userId;
  const user = db
    .prepare('SELECT id, name, picture FROM users WHERE id = ?')
    .get(userId) as { id: string; name: string | null; picture: string | null } | undefined;
  if (!user) return res.status(404).json({ error: 'user not found' });

  const channels = db
    .prepare(
      `SELECT id, handle, title, thumbnail, discovered_at
       FROM channels WHERE discovered_by = ? ORDER BY discovered_at DESC`
    )
    .all(userId) as Array<{ id: string; handle: string; title: string; thumbnail: string | null; discovered_at: string }>;

  const videos = db
    .prepare(
      `SELECT v.id, v.title, v.thumbnail, v.published_at, v.discovered_at,
              c.title as channel_title, c.handle as channel_handle
       FROM videos v LEFT JOIN channels c ON c.id = v.channel_id
       WHERE v.discovered_by = ? ORDER BY v.discovered_at DESC LIMIT 100`
    )
    .all(userId) as Array<{
      id: string;
      title: string;
      thumbnail: string | null;
      published_at: string | null;
      discovered_at: string;
      channel_title: string | null;
      channel_handle: string | null;
    }>;

  const stats: LeaderRow = {
    user_id: user.id,
    name: user.name,
    picture: user.picture,
    channel_count: channels.length,
    video_count: videos.length,
    total_views: 0,
    digest_picks: 0,
    hot_top5: 0,
  };

  res.json({
    user,
    channels,
    videos,
    awards: computeAwards(stats),
  });
});

function computeAwards(r: LeaderRow): Award[] {
  const out: Award[] = [];
  if (r.channel_count + r.video_count > 0) out.push('scout');
  if (r.channel_count >= 5 || r.total_views >= 10_000) out.push('curator');
  if (r.digest_picks > 0) out.push('trendsetter');
  if (r.hot_top5 > 0) out.push('whisperer');
  return out;
}

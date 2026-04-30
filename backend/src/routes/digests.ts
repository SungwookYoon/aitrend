import { Router } from 'express';
import { db } from '../db/index.js';
import { buildWeeklyDigest, loadDigest, listDigests } from '../services/digest.js';

export const digestsRouter = Router();

digestsRouter.get('/', (_req, res) => {
  const rows = listDigests().map((r) => ({
    id: r.id,
    weekStart: r.week_start,
    weekEnd: r.week_end,
    title: r.title,
    intro: r.intro,
    topics: r.topics_json ? JSON.parse(r.topics_json) : [],
    channelBreakdown: r.channel_breakdown_json ? JSON.parse(r.channel_breakdown_json) : [],
    generatedAt: r.generated_at,
  }));
  res.json({ digests: rows });
});

digestsRouter.post('/build', (req, res) => {
  const force = req.body?.force === true;
  const dateStr = (req.body?.forDate as string | undefined) || undefined;
  const forDate = dateStr ? new Date(dateStr) : undefined;
  try {
    const r = buildWeeklyDigest({ forDate, force });
    res.json(r);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

digestsRouter.get('/:id', (req, res) => {
  const d = loadDigest(req.params.id);
  if (!d) return res.status(404).json({ error: 'digest not found' });

  // Hydrate referenced videos
  if (d.videoIds.length === 0) return res.json({ ...d, videos: [] });
  const placeholders = d.videoIds.map(() => '?').join(',');
  const videos = db
    .prepare(
      `SELECT v.id, v.title, v.thumbnail, v.published_at, v.duration_sec,
              c.title as channel_title, c.handle as channel_handle, c.id as channel_id,
              s.one_line, s.keywords_json
         FROM videos v
         LEFT JOIN channels c ON c.id = v.channel_id
         LEFT JOIN summaries s ON s.video_id = v.id
        WHERE v.id IN (${placeholders})
        ORDER BY v.published_at DESC`
    )
    .all(...d.videoIds) as Array<{
    id: string;
    title: string;
    thumbnail: string | null;
    published_at: string;
    duration_sec: number;
    channel_id: string;
    channel_title: string;
    channel_handle: string;
    one_line: string | null;
    keywords_json: string | null;
  }>;
  res.json({
    ...d,
    videos: videos.map((v) => ({
      id: v.id,
      title: v.title,
      thumbnail: v.thumbnail,
      publishedAt: v.published_at,
      durationSec: v.duration_sec,
      channelId: v.channel_id,
      channelTitle: v.channel_title,
      channelHandle: v.channel_handle,
      oneLine: v.one_line ?? '',
      keywords: v.keywords_json ? (JSON.parse(v.keywords_json) as string[]) : [],
    })),
  });
});

// Optional RSS feed for newsletter clients / external aggregators.
digestsRouter.get('/feed.xml', (_req, res) => {
  const rows = listDigests(50);
  const items = rows
    .map((r) => {
      const link = `/digests/${r.id}`;
      return `<item>
  <title>${escapeXml(r.title)}</title>
  <link>${escapeXml(link)}</link>
  <guid isPermaLink="false">${escapeXml(r.id)}</guid>
  <pubDate>${new Date(r.generated_at).toUTCString()}</pubDate>
  <description>${escapeXml(r.intro ?? '')}</description>
</item>`;
    })
    .join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>AITrend Weekly Digest</title>
  <link>/digests</link>
  <description>주간 한국어 AI 트렌드 다이제스트</description>
  ${items}
</channel></rss>`;
  res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
  res.send(body);
});

function escapeXml(s: string) {
  return s.replace(/[<>&"']/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c] as string
  );
}

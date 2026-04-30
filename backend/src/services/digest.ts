import { db } from '../db/index.js';

export type DigestRecord = {
  id: string;
  weekStart: string;
  weekEnd: string;
  title: string;
  intro: string;
  topics: Array<{ keyword: string; count: number }>;
  videoIds: string[];
  channelBreakdown: Array<{ channelId: string; title: string; videos: number }>;
  generatedAt: string;
};

type VideoRow = {
  id: string;
  channel_id: string;
  channel_title: string;
  title: string;
  published_at: string;
  duration_sec: number;
  one_line: string | null;
  keywords_json: string | null;
};

/** Build the canonical week id (e.g. "2026-W18") for an ISO date. */
export function weekId(d: Date): { id: string; start: string; end: string } {
  // ISO week: Mon = day 1
  const dt = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum); // Thursday of this week
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((+dt - +yearStart) / 86_400_000 + 1) / 7);

  // Monday/Sunday of the same ISO week
  const monday = new Date(d);
  const back = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - back);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    id: `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`,
    start: monday.toISOString().slice(0, 10),
    end: sunday.toISOString().slice(0, 10),
  };
}

/** Build (or refresh) a digest for the week containing the given date (default: now-7d to lock in last completed week). */
export function buildWeeklyDigest(opts: { forDate?: Date; force?: boolean } = {}): DigestRecord {
  const ref = opts.forDate ?? new Date(Date.now() - 7 * 86_400_000); // last week by default
  const wk = weekId(ref);

  const existing = db
    .prepare('SELECT id FROM digests WHERE id = ?')
    .get(wk.id) as { id: string } | undefined;
  if (existing && !opts.force) {
    return loadDigest(wk.id)!;
  }

  const videos = db
    .prepare(
      `SELECT v.id, v.channel_id, c.title as channel_title, v.title, v.published_at, v.duration_sec,
              s.one_line, s.keywords_json
         FROM videos v
         LEFT JOIN channels c ON c.id = v.channel_id
         LEFT JOIN summaries s ON s.video_id = v.id
        WHERE v.published_at >= ? AND v.published_at < datetime(?, '+1 day')
        ORDER BY v.published_at DESC`
    )
    .all(wk.start + 'T00:00:00Z', wk.end + 'T00:00:00Z') as VideoRow[];

  const counts = new Map<string, number>();
  const channels = new Map<string, { id: string; title: string; videos: number }>();
  for (const v of videos) {
    const ch = channels.get(v.channel_id) ?? { id: v.channel_id, title: v.channel_title ?? '', videos: 0 };
    ch.videos += 1;
    channels.set(v.channel_id, ch);
    const kws = v.keywords_json ? (JSON.parse(v.keywords_json) as string[]) : [];
    for (const k of kws) counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  const topics = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([keyword, count]) => ({ keyword, count }));

  const channelBreakdown = [...channels.values()].sort((a, b) => b.videos - a.videos);

  const title = `AI 트렌드 위클리 ${wk.id} (${wk.start} ~ ${wk.end})`;
  const intro =
    videos.length > 0
      ? `이번 주 ${channels.size}개 채널에서 발행된 ${videos.length}개 영상 중 핵심을 추렸습니다.`
      : `이번 주는 추적된 채널의 신규 업로드가 없었습니다.`;

  const record: DigestRecord = {
    id: wk.id,
    weekStart: wk.start,
    weekEnd: wk.end,
    title,
    intro,
    topics,
    videoIds: videos.map((v) => v.id),
    channelBreakdown: channelBreakdown.map((c) => ({
      channelId: c.id,
      title: c.title,
      videos: c.videos,
    })),
    generatedAt: new Date().toISOString(),
  };

  db.prepare(
    `INSERT OR REPLACE INTO digests
       (id, week_start, week_end, title, intro, topics_json, video_ids_json, channel_breakdown_json, generated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    record.id,
    record.weekStart,
    record.weekEnd,
    record.title,
    record.intro,
    JSON.stringify(record.topics),
    JSON.stringify(record.videoIds),
    JSON.stringify(record.channelBreakdown),
    record.generatedAt
  );

  return record;
}

export function loadDigest(id: string): DigestRecord | null {
  const r = db.prepare('SELECT * FROM digests WHERE id = ?').get(id) as
    | {
        id: string;
        week_start: string;
        week_end: string;
        title: string;
        intro: string;
        topics_json: string;
        video_ids_json: string;
        channel_breakdown_json: string;
        generated_at: string;
      }
    | undefined;
  if (!r) return null;
  return {
    id: r.id,
    weekStart: r.week_start,
    weekEnd: r.week_end,
    title: r.title,
    intro: r.intro,
    topics: r.topics_json ? JSON.parse(r.topics_json) : [],
    videoIds: r.video_ids_json ? JSON.parse(r.video_ids_json) : [],
    channelBreakdown: r.channel_breakdown_json ? JSON.parse(r.channel_breakdown_json) : [],
    generatedAt: r.generated_at,
  };
}

export function listDigests(limit = 24) {
  return db
    .prepare(
      `SELECT id, week_start, week_end, title, intro, topics_json, channel_breakdown_json, generated_at
         FROM digests ORDER BY week_start DESC LIMIT ?`
    )
    .all(limit) as Array<{
    id: string;
    week_start: string;
    week_end: string;
    title: string;
    intro: string;
    topics_json: string;
    channel_breakdown_json: string;
    generated_at: string;
  }>;
}

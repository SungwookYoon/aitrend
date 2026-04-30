import { db } from './index.js';
import { resolveChannel, fetchChannelMeta } from '../services/ytdlp.js';

// Curated seed channels — pinned by real YouTube channel IDs to avoid same-handle collisions.
// Each entry can carry either an `id` (resolved YT channel id) or a `handle` (resolved on first boot).
type SeedChannel = {
  id?: string;
  handle?: string;
  fallbackHandle: string;
  fallbackTitle: string;
};

const SEED_CHANNELS: SeedChannel[] = [
  // 한국 — AI/개발 트렌드
  { id: 'UCeN2YeJcBCRJoXgzF_OU3qw', fallbackHandle: '안될공학', fallbackTitle: '안될공학 - IT 테크 신기술' },
  { id: 'UCRpOIr-NJpK9S483ge20Pgw', fallbackHandle: '코드깎는노인', fallbackTitle: '코드깎는노인' },
  { id: 'UCUpJs89fSBXNolQGOYKn0YQ', fallbackHandle: 'nomadcoders', fallbackTitle: '노마드 코더 Nomad Coders' },
  { handle: 'jocoding', fallbackHandle: 'jocoding', fallbackTitle: '조코딩 JoCoding' },
  { handle: 'teddynote', fallbackHandle: 'teddynote', fallbackTitle: '테디노트 TeddyNote' },
  { handle: 'bbanghyong', fallbackHandle: 'bbanghyong', fallbackTitle: '빵형의 개발도상국' },

  // 해외 — AI 트렌드/리서치/실전
  { handle: 'aiexplained-official', fallbackHandle: 'aiexplained-official', fallbackTitle: 'AI Explained' },
  { handle: 'TwoMinutePapers', fallbackHandle: 'TwoMinutePapers', fallbackTitle: 'Two Minute Papers' },
  { handle: 'YannicKilcher', fallbackHandle: 'YannicKilcher', fallbackTitle: 'Yannic Kilcher' },
  { handle: 'matthew_berman', fallbackHandle: 'matthew_berman', fallbackTitle: 'Matthew Berman' },
  { handle: 'mreflow', fallbackHandle: 'mreflow', fallbackTitle: 'Matt Wolfe' },
  { handle: 'AndrejKarpathy', fallbackHandle: 'AndrejKarpathy', fallbackTitle: 'Andrej Karpathy' },
  { handle: 'lexfridman', fallbackHandle: 'lexfridman', fallbackTitle: 'Lex Fridman' },
  { handle: 'Fireship', fallbackHandle: 'Fireship', fallbackTitle: 'Fireship' },
];

/**
 * Wipe legacy demo data and ensure curated channels (resolved by real channel id) exist.
 * Channel title/thumbnail are fetched lazily via yt-dlp; on failure fall back to provided defaults.
 */
export async function seedIfEmpty() {
  // 1) Purge legacy demo data
  const purges = [
    "DELETE FROM webtoon_panels WHERE video_id LIKE 'demo_%'",
    "DELETE FROM quiz_attempts WHERE video_id LIKE 'demo_%'",
    "DELETE FROM learning_items WHERE video_id LIKE 'demo_%'",
    "DELETE FROM summaries WHERE video_id LIKE 'demo_%'",
    "DELETE FROM pins WHERE video_id LIKE 'demo_%'",
    "DELETE FROM videos WHERE id LIKE 'demo_%'",
    "DELETE FROM channels WHERE id LIKE 'UC_%'",
  ];
  for (const sql of purges) {
    try { db.exec(sql); } catch { /* tolerate older DBs */ }
  }

  // 2) Ensure curated channels exist (resolve enriched info via yt-dlp).
  // Run resolves in parallel so cold-starts don't take 60s.
  await Promise.all(
    SEED_CHANNELS.map(async (seed) => {
      const lookupKey = seed.id ?? seed.handle;
      if (!lookupKey) return;

      // Skip if already in DB (matched by id OR by handle)
      const exists =
        (seed.id && db.prepare('SELECT 1 as v FROM channels WHERE id = ?').get(seed.id)) ||
        (seed.handle && db.prepare('SELECT 1 as v FROM channels WHERE LOWER(handle) = LOWER(?)').get(seed.handle));
      if (exists) return;

      let id = seed.id ?? '';
      let title = seed.fallbackTitle;
      let handle = seed.fallbackHandle;
      let thumbnail = '';
      let description = '';
      let subscriberCount = 0;
      let channelUrlVal = '';
      try {
        // Single richer call gets description + subscribers + thumbnail + handle.
        const meta = await fetchChannelMeta(lookupKey);
        if (meta) {
          id = meta.id || id;
          title = meta.title || title;
          if (meta.handle && !/^UC[0-9A-Za-z_-]{20,}$/.test(meta.handle)) handle = meta.handle;
          thumbnail = meta.thumbnail ?? '';
          description = meta.description ?? '';
          subscriberCount = meta.subscriberCount ?? 0;
          channelUrlVal = meta.channelUrl ?? '';
        } else {
          // Fallback to lighter resolver
          const info = await resolveChannel(lookupKey);
          if (info) {
            id = info.id || id;
            title = info.title || title;
            if (info.handle && !/^UC[0-9A-Za-z_-]{20,}$/.test(info.handle)) handle = info.handle;
            thumbnail = info.thumbnail ?? '';
          }
        }
      } catch (err) {
        console.warn(`[seed] yt-dlp resolve failed for ${lookupKey}:`, (err as Error).message);
      }

      if (!id) {
        console.warn(`[seed] no channel id resolved for ${lookupKey}, skipping`);
        return;
      }

      db.prepare(
        `INSERT OR IGNORE INTO channels
           (id, handle, title, thumbnail, description, subscriber_count, channel_url, meta_updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
      ).run(id, handle, title, thumbnail, description || null, subscriberCount || null, channelUrlVal || null);
      console.log(`[seed] registered ${title} (${id})  subs=${subscriberCount}`);
    })
  );
}

import {
  resolveChannel as resolveChannelYtdlp,
  listRecentVideos as listRecentVideosYtdlp,
  type YtChannelInfo,
  type YtVideoInfo,
} from './ytdlp.js';
import { listRecentVideosRss, resolveChannelHttp } from './youtubeRss.js';

export type YtChannel = {
  id: string;
  title: string;
  handle: string;
  thumbnail: string;
};

export type YtVideo = {
  id: string;
  channelId: string;
  title: string;
  thumbnail: string;
  publishedAt: string;
  durationSec: number; // 0 when unknown (RSS path); filled later by transcript pipeline
  description: string;
};

export async function resolveChannelByHandle(handle: string): Promise<YtChannel | null> {
  // HTTP scrape first — works on cloud IPs where yt-dlp gets the bot prompt.
  // yt-dlp stays as a dev / private-network fallback (and copes with edge
  // cases like channels redirecting from legacy /c/ or /user/ URLs).
  try {
    const r = await resolveChannelHttp(handle);
    if (r) {
      return {
        id: r.id,
        title: r.title,
        handle: r.handle,
        thumbnail: r.thumbnail ?? '',
      };
    }
  } catch (err) {
    console.warn(`[youtube] resolveChannelHttp failed for ${handle}:`, (err as Error).message);
  }

  const r: YtChannelInfo | null = await resolveChannelYtdlp(handle);
  if (!r) return null;
  return {
    id: r.id,
    title: r.title,
    handle: r.handle,
    thumbnail: r.thumbnail ?? '',
  };
}

export async function listChannelVideos(
  channelId: string,
  limit = 30,
  sinceDays = 7
): Promise<YtVideo[]> {
  // Primary path: RSS feed. yt-dlp gets blocked on cloud IPs by YouTube's bot
  // detection; the public Atom feed has no such restriction.
  try {
    const rss = await listRecentVideosRss(channelId, sinceDays, limit);
    if (rss.length) {
      return rss.map((v) => ({
        id: v.id,
        channelId: v.channelId,
        title: v.title,
        thumbnail: v.thumbnail,
        publishedAt: v.publishedAt,
        durationSec: 0,
        description: v.description,
      }));
    }
  } catch (err) {
    console.warn(`[youtube] RSS failed for ${channelId}, falling back to yt-dlp:`, (err as Error).message);
  }

  // Fallback: yt-dlp. Useful in dev (residential IP) or if RSS ever returns
  // empty (e.g. brand-new channel before the feed catches up).
  const items: YtVideoInfo[] = await listRecentVideosYtdlp(channelId, sinceDays, limit);
  return items.map((v) => ({
    id: v.id,
    channelId: v.channelId,
    title: v.title,
    thumbnail: v.thumbnail,
    publishedAt: v.publishedAt,
    durationSec: v.durationSec,
    description: v.description,
  }));
}

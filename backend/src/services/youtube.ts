import {
  resolveChannel as resolveChannelYtdlp,
  listRecentVideos as listRecentVideosYtdlp,
  type YtChannelInfo,
  type YtVideoInfo,
} from './ytdlp.js';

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
  durationSec: number;
  description: string;
};

export async function resolveChannelByHandle(handle: string): Promise<YtChannel | null> {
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

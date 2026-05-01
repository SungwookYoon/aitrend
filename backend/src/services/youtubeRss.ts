// YouTube channel video listing via the public Atom feed:
//   https://www.youtube.com/feeds/videos.xml?channel_id=UC...
//
// Why RSS instead of yt-dlp?
//   yt-dlp on cloud IPs (GCE/AWS) is increasingly hit with "Sign in to confirm
//   you're not a bot." The public RSS endpoint is the same one the YouTube
//   subscription system uses — stable for 15+ years, no API key, no auth.
//
// Tradeoff: the feed returns at most the 15 most recent uploads and does NOT
// include duration. We accept null duration in the videos table; transcript
// fetching (where duration becomes relevant) happens lazily per-video.

export type RssVideo = {
  id: string;
  channelId: string;
  title: string;
  thumbnail: string;
  publishedAt: string; // full ISO datetime from <published>
  description: string;
  viewCount: number;
};

const FEED_BASE = 'https://www.youtube.com/feeds/videos.xml?channel_id=';

export async function listRecentVideosRss(
  channelId: string,
  sinceDays: number,
  limit: number
): Promise<RssVideo[]> {
  const url = FEED_BASE + encodeURIComponent(channelId);
  const res = await fetch(url, {
    headers: {
      'user-agent': 'aitrend/1.0 (+https://ductube.com)',
      accept: 'application/atom+xml,application/xml;q=0.9,*/*;q=0.5',
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`RSS ${channelId} HTTP ${res.status}`);
  const xml = await res.text();
  const entries = parseEntries(xml);
  const cutoffMs = Date.now() - sinceDays * 86_400_000;
  return entries
    .filter((e) => Date.parse(e.publishedAt) >= cutoffMs)
    .slice(0, limit);
}

function parseEntries(xml: string): RssVideo[] {
  const out: RssVideo[] = [];
  // Each <entry>...</entry> block is a single video.
  const blockRe = /<entry>([\s\S]*?)<\/entry>/g;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(xml))) {
    const block = m[1];
    const id = pick(block, /<yt:videoId>([^<]+)<\/yt:videoId>/);
    const channelId = pick(block, /<yt:channelId>([^<]+)<\/yt:channelId>/);
    const title = decodeXml(pick(block, /<title>([^<]*)<\/title>/));
    const publishedAt = pick(block, /<published>([^<]+)<\/published>/);
    const thumbnail = pick(block, /<media:thumbnail\s+url="([^"]+)"/);
    const description = decodeXml(
      pickMultiline(block, /<media:description>([\s\S]*?)<\/media:description>/)
    );
    const viewCount = Number(
      pick(block, /<media:statistics\s+views="([^"]+)"/) || '0'
    ) | 0;
    if (!id || !channelId) continue;
    out.push({ id, channelId, title, thumbnail, publishedAt, description, viewCount });
  }
  return out;
}

function pick(s: string, re: RegExp): string {
  const m = s.match(re);
  return m ? m[1].trim() : '';
}
function pickMultiline(s: string, re: RegExp): string {
  const m = s.match(re);
  return m ? m[1].trim() : '';
}
function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&'); // run last so we don't double-decode
}

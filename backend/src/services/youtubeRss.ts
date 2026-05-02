// YouTube channel resolution + video listing without yt-dlp.
//
// - listRecentVideosRss: pulls the public Atom feed
//   (https://www.youtube.com/feeds/videos.xml?channel_id=UC...)
// - resolveChannelHttp: HTML-scrapes the channel page to map a handle
//   ("@codeold") to its UC... id + display title + thumbnail.
//
// Both paths sidestep yt-dlp entirely — important on cloud IPs (GCE/AWS)
// where YouTube's bot-detection sends yt-dlp into "Sign in to confirm
// you're not a bot" failures.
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

export type ResolvedChannel = {
  id: string;
  title: string;
  handle: string;
  thumbnail: string | null;
};

/**
 * Resolve a YouTube handle (e.g. "codeold" or "@codeold" or
 * "https://youtube.com/@codeold") to its channel id + display metadata
 * by scraping the channel page's HTML. Used as a non-yt-dlp alternative
 * for channel registration on cloud IPs.
 */
export async function resolveChannelHttp(handleOrUrl: string): Promise<ResolvedChannel | null> {
  const url = handleToUrl(handleOrUrl);
  const res = await fetch(url, {
    headers: {
      // Pretending to be a desktop browser keeps YouTube from serving the
      // mobile/cookieless variant which has slightly different markup.
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
      'accept-language': 'ko-KR,ko;q=0.9,en;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return null;
  const html = await res.text();

  // Channel id appears in multiple places; canonical link is the most stable.
  // <link rel="canonical" href="https://www.youtube.com/channel/UC...">
  const id =
    html.match(/<link\s+rel="canonical"\s+href="https?:\/\/[^"]+\/channel\/(UC[\w-]{20,})"/)?.[1] ||
    html.match(/"channelId":"(UC[\w-]{20,})"/)?.[1] ||
    html.match(/\/channel\/(UC[\w-]{20,})/)?.[1] ||
    null;
  if (!id) return null;

  // Title from <meta property="og:title"> with fallbacks
  const title =
    decodeHtml(html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/)?.[1] ?? '') ||
    decodeHtml(html.match(/<meta\s+name="title"\s+content="([^"]+)"/)?.[1] ?? '') ||
    decodeHtml(html.match(/<title>([^<]+)<\/title>/)?.[1] ?? '');

  const thumbnail =
    html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/)?.[1] ?? null;

  // Recover the actual handle from the resolved URL (handles redirects from
  // /c/legacy or /user/legacy URLs to the canonical /@handle form).
  const handle = handleToUrl(handleOrUrl).match(/\/@([^/?#]+)/)?.[1]
    ?? handleOrUrl.replace(/^@/, '').replace(/.*\//, '');

  return { id, title: title || handle || id, handle, thumbnail };
}

function handleToUrl(v: string): string {
  const t = v.trim();
  if (t.startsWith('http')) return t;
  if (/^UC[0-9A-Za-z_-]{20,}$/.test(t)) return `https://www.youtube.com/channel/${t}`;
  return `https://www.youtube.com/@${t.replace(/^@/, '')}`;
}

function decodeHtml(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

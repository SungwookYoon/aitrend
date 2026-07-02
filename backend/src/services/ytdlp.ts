import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type YtChannelInfo = {
  id: string;
  title: string;
  handle: string;
  thumbnail: string | null;
};

export type YtChannelMeta = {
  id: string;
  title: string;
  handle: string;
  description: string;
  subscriberCount: number;
  channelUrl: string;
  thumbnail: string;
};

export type YtVideoInfo = {
  id: string;
  channelId: string;
  channelTitle: string;
  title: string;
  description: string;
  thumbnail: string;
  publishedAt: string; // ISO YYYY-MM-DD
  durationSec: number;
  viewCount: number;
};

function run(args: string[], { timeoutMs = 60_000 }: { timeoutMs?: number } = {}): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve, reject) => {
    // Korean Windows defaults to cp949. yt-dlp ships as a frozen Python exe that
    // ignores PYTHONIOENCODING, so we must pass --encoding utf-8 explicitly.
    const finalArgs = args.includes('--encoding') ? args : ['--encoding', 'utf-8', ...args];
    const child = spawn('yt-dlp', finalArgs, { shell: false });
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    let stdout = '';
    let stderr = '';
    const to = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`yt-dlp timed out after ${timeoutMs}ms: ${args.join(' ')}`));
    }, timeoutMs);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (err) => {
      clearTimeout(to);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(to);
      resolve({ stdout, stderr, code: code ?? -1 });
    });
  });
}

function channelUrl(handleOrId: string): string {
  const v = handleOrId.trim();
  if (v.startsWith('http')) return v;
  if (/^UC[0-9A-Za-z_-]{20,}$/.test(v)) return `https://www.youtube.com/channel/${v}`;
  const stripped = v.replace(/^@/, '');
  return `https://www.youtube.com/@${stripped}`;
}

/** Resolve a handle (or URL) to channel id + display title. */
export async function resolveChannel(handleOrUrl: string): Promise<YtChannelInfo | null> {
  const url = channelUrl(handleOrUrl);
  const r = await run(
    [
      '--no-warnings',
      '--skip-download',
      '--playlist-end',
      '1',
      '--print',
      '%(channel)s\t%(channel_id)s\t%(channel_url)s\t%(thumbnail)s\t%(uploader_id)s\t%(uploader_url)s',
      url,
    ],
    { timeoutMs: 60_000 }
  );
  if (r.code !== 0) return null;
  const line = r.stdout.split('\n').find((l) => l.trim());
  if (!line) return null;
  const [title, id, , thumbnail, uploaderId, uploaderUrl] = line.split('\t');
  if (!id) return null;

  // Prefer the resolved uploader handle; fall back to a sanitized input.
  let handle = '';
  if (uploaderId && /^@/.test(uploaderId)) handle = uploaderId.replace(/^@/, '');
  else if (uploaderUrl) {
    const m = uploaderUrl.match(/@([^/?#]+)/);
    if (m) handle = m[1];
  }
  if (!handle) {
    const cleaned = handleOrUrl.replace(/^@/, '').replace(/^https?:\/\/[^/]+\//, '');
    // If the cleaned token still looks like a video URL fragment, drop it.
    handle = /^watch\?|^v=|^shorts\//.test(cleaned) ? '' : cleaned;
  }

  return {
    id,
    title: title || handle || id,
    handle: handle || id,
    thumbnail: thumbnail || null,
  };
}

/** Fetch rich channel metadata: description, subscriber count, etc. */
export async function fetchChannelMeta(handleOrIdOrUrl: string): Promise<YtChannelMeta | null> {
  const url = channelUrl(handleOrIdOrUrl);
  // --playlist-items 0 → emit only the playlist-level metadata, no entries.
  const r = await run(
    [
      '--no-warnings',
      '--skip-download',
      '--flat-playlist',
      '--dump-single-json',
      '--playlist-items',
      '0',
      url,
    ],
    { timeoutMs: 90_000 }
  );
  if (!r.stdout.trim()) return null;
  let json: any;
  try {
    json = JSON.parse(r.stdout);
  } catch {
    return null;
  }
  const id = String(json.channel_id ?? json.id ?? '');
  if (!id) return null;
  // best-effort handle: some channels expose it via uploader_id (e.g. "@codeold")
  let handle = '';
  if (json.uploader_id && /^@/.test(json.uploader_id)) handle = String(json.uploader_id).replace(/^@/, '');
  else if (json.uploader_url) {
    const m = String(json.uploader_url).match(/@([^/]+)/);
    if (m) handle = m[1];
  }
  if (!handle && /UC[0-9A-Za-z_-]{20,}/.test(handleOrIdOrUrl) === false) {
    handle = handleOrIdOrUrl.replace(/^@/, '').replace(/^https?:\/\/.*\/@?/, '');
  }
  const thumbs = (json.thumbnails ?? []) as Array<{ url: string; width?: number; height?: number }>;
  const thumbnail = thumbs.length ? thumbs[thumbs.length - 1].url : '';
  return {
    id,
    title: String(json.channel ?? json.title ?? ''),
    handle,
    description: String(json.description ?? ''),
    subscriberCount: Number(json.channel_follower_count ?? 0) | 0,
    channelUrl: String(json.channel_url ?? json.uploader_url ?? url),
    thumbnail,
  };
}

/** List videos uploaded within the last `sinceDays` days for a channel. */
export async function listRecentVideos(
  channelIdOrUrl: string,
  sinceDays = 7,
  fetchMax = 30
): Promise<YtVideoInfo[]> {
  const url = channelUrl(channelIdOrUrl).endsWith('/videos')
    ? channelUrl(channelIdOrUrl)
    : channelUrl(channelIdOrUrl) + '/videos';
  const dateAfter = formatYtDate(daysAgo(sinceDays));
  const r = await run(
    [
      '--no-warnings',
      '--skip-download',
      '--ignore-errors',
      '--playlist-end',
      String(fetchMax),
      '--dateafter',
      dateAfter,
      '--match-filters',
      `upload_date>=${dateAfter}`,
      '--print',
      '%(id)s\t%(channel_id)s\t%(channel)s\t%(title)s\t%(upload_date)s\t%(duration)s\t%(view_count)s\t%(thumbnail)s\t%(description)s',
      url,
    ],
    { timeoutMs: 180_000 }
  );
  if (r.code !== 0 && !r.stdout.trim()) return [];

  const out: YtVideoInfo[] = [];
  for (const line of r.stdout.split('\n')) {
    if (!line.trim()) continue;
    const [id, channelId, channel, title, uploadDate, duration, viewCount, thumbnail, description] = line.split('\t');
    if (!id || !channelId) continue;
    out.push({
      id,
      channelId,
      channelTitle: channel ?? '',
      title: title ?? '',
      description: (description ?? '').slice(0, 4000),
      thumbnail: thumbnail ?? '',
      publishedAt: ymdToIso(uploadDate),
      durationSec: Number(duration ?? 0) | 0,
      viewCount: Number(viewCount ?? 0) | 0,
    });
  }
  return out;
}

/** Fetch transcript text (ko preferred, falls back to auto/en). */
export async function fetchTranscript(videoId: string): Promise<string> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aitrend-sub-'));
  try {
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    // A missing yt-dlp binary (ENOENT) or a timeout rejects here. Treat that the
    // same as "no transcript available" — callers (summarization) already cope
    // with an empty string, so a missing optional dependency must not 500.
    let r: { stdout: string; stderr: string; code: number };
    try {
      r = await run(
        [
          '--no-warnings',
          '--skip-download',
          '--write-subs',
          '--write-auto-subs',
          '--sub-format',
          'vtt',
          '--sub-langs',
          'ko,ko-orig,en,en-orig',
          '--output',
          path.join(tmp, '%(id)s.%(ext)s'),
          url,
        ],
        { timeoutMs: 60_000 }
      );
    } catch (err) {
      console.warn(`[transcript] yt-dlp unavailable for ${videoId}: ${(err as Error).message}`);
      return '';
    }
    if (r.code !== 0 && !fs.existsSync(tmp)) return '';

    const files = fs
      .readdirSync(tmp)
      .filter((f) => f.endsWith('.vtt'))
      .sort((a, b) => {
        // Prefer ko, then ko-orig, then en
        const score = (n: string) =>
          n.includes('.ko.') ? 0 : n.includes('.ko-') ? 1 : n.includes('.en.') ? 2 : 3;
        return score(a) - score(b);
      });
    if (!files.length) return '';
    const vtt = fs.readFileSync(path.join(tmp, files[0]), 'utf8');
    return parseVtt(vtt);
  } finally {
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

/** Parse a VTT/WebVTT file into plain text, deduplicating overlapping cue lines. */
function parseVtt(vtt: string): string {
  const lines = vtt.split(/\r?\n/);
  const out: string[] = [];
  let last = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^WEBVTT/i.test(line)) continue;
    if (/^\d+$/.test(line)) continue; // cue index
    if (line.includes('-->')) continue; // timing
    if (/^(NOTE|STYLE|REGION)\b/i.test(line)) continue;
    // strip inline tags like <c.colorXXXXXX> and timestamp tags <00:00:00.000>
    const clean = line
      .replace(/<\/?[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();
    if (!clean) continue;
    if (clean === last) continue;
    out.push(clean);
    last = clean;
  }
  return out.join(' ');
}

function daysAgo(d: number): Date {
  const t = new Date();
  t.setUTCDate(t.getUTCDate() - d);
  return t;
}
function formatYtDate(d: Date): string {
  // yt-dlp accepts YYYYMMDD
  return (
    d.getUTCFullYear().toString() +
    String(d.getUTCMonth() + 1).padStart(2, '0') +
    String(d.getUTCDate()).padStart(2, '0')
  );
}
function ymdToIso(s: string | undefined): string {
  if (!s || !/^\d{8}$/.test(s)) return '';
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T00:00:00Z`;
}

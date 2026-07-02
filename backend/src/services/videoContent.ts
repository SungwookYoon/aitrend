// Reusable content-generation pipeline for a single video. Both the live
// HTTP routes (videos/:id/summary, videos/:id/learning-content) and the
// background generation queue (triggered when a user registers a channel)
// share this code so we don't drift between paths.
//
// Each step is idempotent: if the row already has the field, we skip the
// expensive Claude call. That makes it safe to call repeatedly without
// burning tokens.
//
// Inflight dedupe: when a popular new video gets hit by N concurrent
// requests before any has cached, we'd call Claude N times and only one
// result wins the INSERT — paying N× for a single row. The two inflight
// Maps below memoize the in-progress Promise per video id so siblings
// await the same call instead of duplicating it.

import { db } from '../db/index.js';
import { fetchTranscript } from './transcript.js';
import { summarizeTranscript, generateLearningContent } from './claude.js';
import { config } from '../config.js';

const summaryInflight = new Map<string, Promise<{ generated: boolean }>>();
const learningInflight = new Map<string, Promise<{ generated: boolean }>>();

type SummaryRow = {
  one_line: string | null;
  bullets_json: string | null;
  keywords_json: string | null;
  outline_json: string | null;
  steps_json: string | null;
  details_json: string | null;
  quiz_json: string | null;
  description: string | null;
  hashtags_json: string | null;
};

export type GenerationResult = {
  videoId: string;
  summaryGenerated: boolean;  // true = called Claude, false = cache hit
  learningGenerated: boolean;
  skipped: boolean;            // entire video skipped (no transcript, etc.)
  error?: string;
};

export function ensureSummary(videoId: string): Promise<{ generated: boolean }> {
  const existing = summaryInflight.get(videoId);
  if (existing) return existing;
  const p = doEnsureSummary(videoId).finally(() => summaryInflight.delete(videoId));
  summaryInflight.set(videoId, p);
  return p;
}

async function doEnsureSummary(videoId: string): Promise<{ generated: boolean }> {
  const cached = db
    .prepare('SELECT one_line FROM summaries WHERE video_id = ?')
    .get(videoId) as { one_line: string | null } | undefined;
  if (cached?.one_line) return { generated: false };

  const v = db
    .prepare(
      `SELECT v.title, c.title as channel_title FROM videos v
       LEFT JOIN channels c ON c.id = v.channel_id WHERE v.id = ?`
    )
    .get(videoId) as { title: string; channel_title: string } | undefined;
  if (!v) throw new Error(`video ${videoId} not found`);

  const transcript = await fetchTranscript(videoId);
  const result = await summarizeTranscript({
    title: v.title,
    channel: v.channel_title,
    transcript,
  });

  db.prepare(
    `INSERT OR REPLACE INTO summaries (video_id, one_line, bullets_json, keywords_json, model)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    videoId,
    result.oneLine,
    JSON.stringify(result.bullets),
    JSON.stringify(result.keywords),
    config.anthropicModel
  );
  return { generated: true };
}

export function ensureLearningContent(videoId: string): Promise<{ generated: boolean }> {
  const existing = learningInflight.get(videoId);
  if (existing) return existing;
  const p = doEnsureLearningContent(videoId).finally(() => learningInflight.delete(videoId));
  learningInflight.set(videoId, p);
  return p;
}

async function doEnsureLearningContent(videoId: string): Promise<{ generated: boolean }> {
  const readRow = () =>
    db
      .prepare(
        `SELECT one_line, bullets_json, keywords_json,
                outline_json, steps_json, details_json, quiz_json,
                description, hashtags_json
         FROM summaries WHERE video_id = ?`
      )
      .get(videoId) as SummaryRow | undefined;

  let row = readRow();

  // Learning content builds on the summary. If it isn't there yet (e.g. the
  // user opened a video that was never summarized), generate the summary first
  // instead of 500-ing. ensureSummary dedupes/caches, so this is cheap on a hit.
  if (!row?.one_line) {
    await ensureSummary(videoId);
    row = readRow();
    if (!row?.one_line) throw new Error(`summary required first for ${videoId}`);
  }

  // Strict completeness: each JSON column must parse to a NON-empty array.
  // Old code treated the literal string '[]' as truthy and marked the row
  // complete, leaving the StepsRemote / details panel permanently empty
  // when Claude happened to return an empty section.
  const isComplete =
    isNonEmptyJsonArray(row.outline_json) &&
    isNonEmptyJsonArray(row.steps_json) &&
    isNonEmptyJsonArray(row.details_json) &&
    isNonEmptyJsonArray(row.quiz_json);
  if (isComplete) return { generated: false };

  const v = db
    .prepare('SELECT v.title, c.title as channel_title FROM videos v LEFT JOIN channels c ON c.id=v.channel_id WHERE v.id = ?')
    .get(videoId) as { title: string; channel_title: string } | undefined;
  if (!v) throw new Error(`video ${videoId} not found`);

  const content = await generateLearningContent({
    title: v.title,
    channel: v.channel_title,
    oneLine: row.one_line,
    bullets: JSON.parse(row.bullets_json ?? '[]') as string[],
    keywords: JSON.parse(row.keywords_json ?? '[]') as string[],
  });

  db.prepare(
    `UPDATE summaries SET
       description = ?, hashtags_json = ?, outline_json = ?,
       steps_json = ?, details_json = ?, quiz_json = ?
     WHERE video_id = ?`
  ).run(
    content.description,
    JSON.stringify(content.hashtags),
    JSON.stringify(content.outline),
    JSON.stringify(content.steps),
    JSON.stringify(content.details),
    JSON.stringify(content.quiz),
    videoId
  );
  return { generated: true };
}

function isNonEmptyJsonArray(s: string | null): boolean {
  if (!s) return false;
  try {
    const parsed = JSON.parse(s);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
}

/** Full pipeline: summary then learning content. Each step skipped if cached. */
export async function generateAll(videoId: string): Promise<GenerationResult> {
  try {
    const s = await ensureSummary(videoId);
    const l = await ensureLearningContent(videoId);
    return {
      videoId,
      summaryGenerated: s.generated,
      learningGenerated: l.generated,
      skipped: false,
    };
  } catch (err) {
    return {
      videoId,
      summaryGenerated: false,
      learningGenerated: false,
      skipped: true,
      error: (err as Error).message,
    };
  }
}

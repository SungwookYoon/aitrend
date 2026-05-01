// Background generation queue. When a user registers a channel, we want to
// surface rich content (summary + learning packet) for the most recent videos
// without making them wait — and without burning tokens on stale/unwatched
// channels. This module owns:
//
//   - a per-process FIFO queue of (videoId, sourceLabel)
//   - a single worker loop that drains it sequentially (one Claude call at a
//     time keeps us well under Anthropic's per-minute rate limit and makes
//     debugging linear)
//   - in-memory state surfaced via /api/generation-queue/status
//
// We deliberately do NOT persist the queue. If the process restarts, anything
// still queued is forgotten — that's fine because each generation is
// idempotent (cache-hit on retry) and the user will revisit the channel
// anyway, which can re-trigger if needed. Persistence would add a table and
// failure modes for marginal value.

import { generateAll, type GenerationResult } from './videoContent.js';

type QueueItem = {
  videoId: string;
  source: string; // free-form label: "channel:UC..." | "manual:..." | "digest:..."
  enqueuedAt: number;
};

const queue: QueueItem[] = [];
let running = false;
let current: { videoId: string; source: string; startedAt: number } | null = null;
const recentResults: Array<GenerationResult & { source: string; finishedAt: string }> = [];
const MAX_RECENT = 30;
const seen = new Set<string>(); // dedupe — don't queue the same id twice while pending

export function enqueueVideo(videoId: string, source = 'unknown'): boolean {
  if (seen.has(videoId)) return false;
  if (current?.videoId === videoId) return false;
  seen.add(videoId);
  queue.push({ videoId, source, enqueuedAt: Date.now() });
  void tickWorker();
  return true;
}

export function enqueueMany(videoIds: string[], source = 'unknown'): number {
  let added = 0;
  for (const id of videoIds) {
    if (enqueueVideo(id, source)) added++;
  }
  return added;
}

export function getQueueStatus() {
  return {
    running,
    pending: queue.length,
    current: current
      ? {
          videoId: current.videoId,
          source: current.source,
          elapsedMs: Date.now() - current.startedAt,
        }
      : null,
    upcoming: queue.slice(0, 10).map((q) => ({ videoId: q.videoId, source: q.source })),
    recent: recentResults.slice(-10).reverse(),
  };
}

async function tickWorker() {
  if (running) return;
  running = true;
  try {
    while (queue.length > 0) {
      const next = queue.shift()!;
      seen.delete(next.videoId);
      current = { videoId: next.videoId, source: next.source, startedAt: Date.now() };
      const result = await generateAll(next.videoId);
      recentResults.push({
        ...result,
        source: next.source,
        finishedAt: new Date().toISOString(),
      });
      if (recentResults.length > MAX_RECENT) {
        recentResults.splice(0, recentResults.length - MAX_RECENT);
      }
      if (result.error) {
        console.warn(`[gen-queue] ${next.videoId} (${next.source}) error: ${result.error}`);
      } else if (result.summaryGenerated || result.learningGenerated) {
        console.log(
          `[gen-queue] ${next.videoId} done — summary=${result.summaryGenerated} learning=${result.learningGenerated}`
        );
      }
      current = null;
    }
  } finally {
    running = false;
    current = null;
  }
}

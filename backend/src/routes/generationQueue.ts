import { Router } from 'express';
import { enqueueVideo, getQueueStatus } from '../services/generationQueue.js';
import { requireUser } from '../middleware/auth.js';

export const generationQueueRouter = Router();

/** Public — small status snapshot for the UI to surface "generating now…" hints. */
generationQueueRouter.get('/status', (_req, res) => {
  res.json(getQueueStatus());
});

/**
 * Authenticated nudge — a logged-in user (typically the channel discoverer or
 * a Pro/admin) can manually queue a single video for content generation.
 * Anonymous viewers can't push the queue (rate-limit + cost-control).
 */
generationQueueRouter.post('/enqueue', requireUser, (req, res) => {
  const videoId = String(req.body?.videoId ?? '').trim();
  if (!videoId) return res.status(400).json({ error: 'videoId required' });
  const userId = req.userId ?? 'anon';
  const queued = enqueueVideo(videoId, `manual:${userId}`);
  res.json({ queued, videoId });
});

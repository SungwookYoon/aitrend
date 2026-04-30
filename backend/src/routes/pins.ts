import { Router } from 'express';
import { db } from '../db/index.js';

export const pinsRouter = Router();

pinsRouter.get('/', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT v.*, c.title as channel_title FROM pins p
       JOIN videos v ON v.id = p.video_id
       LEFT JOIN channels c ON c.id = v.channel_id
       ORDER BY p.pinned_at DESC`
    )
    .all();
  res.json({ pins: rows });
});

pinsRouter.post('/', (req, res) => {
  const id = String(req.body?.videoId ?? '');
  if (!id) return res.status(400).json({ error: 'videoId required' });
  db.prepare('INSERT OR IGNORE INTO pins (video_id) VALUES (?)').run(id);
  res.json({ ok: true });
});

pinsRouter.delete('/:videoId', (req, res) => {
  db.prepare('DELETE FROM pins WHERE video_id = ?').run(req.params.videoId);
  res.json({ ok: true });
});

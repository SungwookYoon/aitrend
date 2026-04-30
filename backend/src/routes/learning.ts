import { Router } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db/index.js';
import { generateLearningItems } from '../services/claude.js';
import { parseLang, translateCached, type Lang } from '../services/translate.js';

export const learningRouter = Router();

/**
 * Per-user filter:
 *  - Logged-in users see ONLY their own items (user_id = req.userId).
 *  - Anonymous users see ONLY anonymous items (user_id IS NULL).
 * This isolates progress between sessions and devices for guests, while
 * letting signed-in users sync across devices.
 */

async function localizeItems(
  videoId: string,
  items: Array<{ id: string; text: string }>,
  lang: Lang
) {
  if (lang === 'ko' || items.length === 0) return items;
  const payload = items.map((i) => ({ id: i.id, text: i.text }));
  try {
    const translated = await translateCached({
      scope: 'learning_items_text',
      refId: videoId,
      lang,
      payload,
    });
    const map = new Map(
      (translated as Array<{ id: string; text: string }>).map((t) => [t.id, t.text])
    );
    return items.map((i) => ({ ...i, text: map.get(i.id) ?? i.text }));
  } catch (err) {
    console.warn('[learning] translation failed:', (err as Error).message);
    return items;
  }
}

learningRouter.get('/videos/:id/learning', async (req, res) => {
  const userId = req.userId ?? null;
  const lang = parseLang(req.query.lang);
  const rows = (userId
    ? db
        .prepare(
          'SELECT * FROM learning_items WHERE video_id = ? AND user_id = ? ORDER BY updated_at'
        )
        .all(req.params.id, userId)
    : db
        .prepare(
          'SELECT * FROM learning_items WHERE video_id = ? AND user_id IS NULL ORDER BY updated_at'
        )
        .all(req.params.id)) as Array<{ id: string; text: string; [k: string]: unknown }>;
  const items = await localizeItems(req.params.id, rows, lang);
  res.json({ items });
});

learningRouter.post('/videos/:id/learning', async (req, res) => {
  try {
    const id = req.params.id;
    const userId = req.userId ?? null;
    const v = db.prepare('SELECT title FROM videos WHERE id = ?').get(id) as { title: string } | undefined;
    if (!v) return res.status(404).json({ error: 'video not found' });
    const sum = db.prepare('SELECT bullets_json FROM summaries WHERE video_id = ?').get(id) as { bullets_json: string } | undefined;
    if (!sum) return res.status(400).json({ error: 'summary required first' });
    const bullets = JSON.parse(sum.bullets_json) as string[];

    const gen = await generateLearningItems({ title: v.title, bullets });
    const stmt = db.prepare(
      "INSERT INTO learning_items (id, video_id, user_id, bullet_idx, text, status, difficulty, est_minutes) VALUES (?, ?, ?, ?, ?, 'todo', ?, ?)"
    );
    const tx = db.transaction(() => {
      for (const it of gen.items) {
        stmt.run(nanoid(), id, userId, it.bulletIdx ?? null, it.text, it.difficulty, it.estMinutes);
      }
    });
    tx();

    // New items invalidate the previous translation batch for this video.
    db.prepare(
      "DELETE FROM translations WHERE scope = 'learning_items_text' AND ref_id = ?"
    ).run(id);

    const lang = parseLang(req.query.lang);
    const rows = (userId
      ? db
          .prepare(
            'SELECT * FROM learning_items WHERE video_id = ? AND user_id = ? ORDER BY updated_at'
          )
          .all(id, userId)
      : db
          .prepare(
            'SELECT * FROM learning_items WHERE video_id = ? AND user_id IS NULL ORDER BY updated_at'
          )
          .all(id)) as Array<{ id: string; text: string; [k: string]: unknown }>;
    const items = await localizeItems(id, rows, lang);
    res.json({ items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

learningRouter.patch('/learning/:itemId', (req, res) => {
  const status = req.body?.status as string | undefined;
  if (!status || !['todo', 'studying', 'done'].includes(status)) {
    return res.status(400).json({ error: 'invalid status' });
  }
  const userId = req.userId ?? null;
  // Only update items owned by the caller (signed-in: by user; anon: only NULL rows).
  const stmt = userId
    ? db.prepare(
        'UPDATE learning_items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?'
      )
    : db.prepare(
        'UPDATE learning_items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id IS NULL'
      );
  const result = userId ? stmt.run(status, req.params.itemId, userId) : stmt.run(status, req.params.itemId);
  if (!result.changes) return res.status(404).json({ error: 'item not found or not yours' });
  res.json({ ok: true });
});

learningRouter.get('/learning/progress', (req, res) => {
  const userId = req.userId ?? null;
  const rows = userId
    ? db
        .prepare(
          `SELECT status, COUNT(*) as count FROM learning_items WHERE user_id = ? GROUP BY status`
        )
        .all(userId)
    : db
        .prepare(
          `SELECT status, COUNT(*) as count FROM learning_items WHERE user_id IS NULL GROUP BY status`
        )
        .all();
  const totals = { todo: 0, studying: 0, done: 0, total: 0 };
  (rows as Array<{ status: string; count: number }>).forEach((r) => {
    (totals as Record<string, number>)[r.status] = r.count;
    totals.total += r.count;
  });
  res.json(totals);
});

import { Router } from 'express';
import { db } from '../db/index.js';
import { fetchTranscript } from '../services/transcript.js';
import { summarizeTranscript } from '../services/claude.js';
import { translateCached, translateBatch, parseLang, type Lang } from '../services/translate.js';
import { requireAdmin, requirePro } from '../middleware/auth.js';
import { generateVideoPdf } from '../services/videoPdf.js';
import { config } from '../config.js';

export const videosRouter = Router();

async function localizeVideoTitles<T extends { id: string; title: string }>(
  rows: T[],
  lang: Lang
): Promise<T[]> {
  if (lang === 'ko' || rows.length === 0) return rows;
  const items = rows.map((r) => ({ id: r.id, text: r.title }));
  const translated = await translateBatch({ scope: 'video_title', lang, items });
  const map = new Map(translated.map((t) => [t.id, t.text]));
  return rows.map((r) => ({ ...r, title: map.get(r.id) ?? r.title }));
}

videosRouter.get('/', async (req, res) => {
  const channelId = req.query.channelId as string | undefined;
  const q = (req.query.q as string | undefined) ?? '';
  const limit = Number(req.query.limit ?? 50);
  const lang = parseLang(req.query.lang);

  const params: unknown[] = [];
  let sql = `SELECT v.*, c.title as channel_title FROM videos v
             LEFT JOIN channels c ON c.id = v.channel_id WHERE 1=1`;
  if (channelId) {
    sql += ' AND v.channel_id = ?';
    params.push(channelId);
  }
  if (q) {
    sql += ' AND (v.title LIKE ? OR v.description LIKE ?)';
    params.push(`%${q}%`, `%${q}%`);
  }
  sql += ' ORDER BY v.published_at DESC LIMIT ?';
  params.push(limit);

  const rows = db.prepare(sql).all(...params) as Array<{ id: string; title: string; [k: string]: unknown }>;
  const videos = await localizeVideoTitles(rows, lang);
  res.json({ videos });
});

videosRouter.get('/:id', async (req, res) => {
  const lang = parseLang(req.query.lang);
  const row = db
    .prepare(
      `SELECT v.*, c.title as channel_title, c.handle as channel_handle,
              u.name as discoverer_name, u.picture as discoverer_picture
       FROM videos v
       LEFT JOIN channels c ON c.id = v.channel_id
       LEFT JOIN users u ON u.id = v.discovered_by
       WHERE v.id = ?`
    )
    .get(req.params.id) as { id: string; title: string; [k: string]: unknown } | undefined;
  if (!row) return res.status(404).json({ error: 'not found' });
  const [video] = await localizeVideoTitles([row], lang);
  res.json({ video });
});

videosRouter.get('/:id/summary', async (req, res) => {
  try {
    const id = req.params.id;
    const lang = parseLang(req.query.lang);
    const cached = db.prepare('SELECT * FROM summaries WHERE video_id = ?').get(id) as
      | {
          one_line: string;
          bullets_json: string;
          keywords_json: string;
          model: string;
          curator_note: string | null;
          curator_note_at: string | null;
        }
      | undefined;
    if (cached) {
      const base = {
        oneLine: cached.one_line,
        bullets: JSON.parse(cached.bullets_json) as string[],
        keywords: JSON.parse(cached.keywords_json) as string[],
      };
      const localized = await translateCached({
        scope: 'summary',
        refId: id,
        lang,
        payload: base,
      });
      return res.json({
        videoId: id,
        ...localized,
        // Curator note is intentionally NOT translated — it's the human voice.
        curatorNote: cached.curator_note,
        curatorNoteAt: cached.curator_note_at,
        lang,
        model: cached.model,
        cached: true,
      });
    }

    const v = db
      .prepare(
        `SELECT v.*, c.title as channel_title FROM videos v
         LEFT JOIN channels c ON c.id = v.channel_id WHERE v.id = ?`
      )
      .get(id) as { title: string; channel_title: string } | undefined;
    if (!v) return res.status(404).json({ error: 'video not found' });

    const transcript = await fetchTranscript(id);
    const result = await summarizeTranscript({
      title: v.title,
      channel: v.channel_title,
      transcript,
    });

    db.prepare(
      'INSERT OR REPLACE INTO summaries (video_id, one_line, bullets_json, keywords_json, model) VALUES (?, ?, ?, ?, ?)'
    ).run(
      id,
      result.oneLine,
      JSON.stringify(result.bullets),
      JSON.stringify(result.keywords),
      config.anthropicModel
    );
    const localized = await translateCached({ scope: 'summary', refId: id, lang, payload: result });
    res.json({
      videoId: id,
      ...localized,
      lang,
      model: config.anthropicModel,
      cached: false,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

/**
 * Editorial layer — admin can pin a one-liner above the AI-generated summary.
 * Demonstrates real human curation alongside auto content (helps with AdSense
 * "originality" signals and gives readers an immediate take).
 */
videosRouter.put('/:id/curator-note', requireAdmin, (req, res) => {
  const id = req.params.id;
  const note = String(req.body?.note ?? '').slice(0, 1000).trim();

  // Ensure a summary row exists so we can attach the note.
  const exists = db.prepare('SELECT 1 as v FROM summaries WHERE video_id = ?').get(id);
  if (!exists) return res.status(404).json({ error: 'summary not found' });

  if (note.length === 0) {
    db.prepare(
      'UPDATE summaries SET curator_note = NULL, curator_note_at = NULL WHERE video_id = ?'
    ).run(id);
    return res.json({ ok: true, note: null });
  }
  db.prepare(
    'UPDATE summaries SET curator_note = ?, curator_note_at = CURRENT_TIMESTAMP WHERE video_id = ?'
  ).run(note, id);
  res.json({ ok: true, note });
});

/**
 * Pro/admin only — render this video's full learning packet (summary + outline +
 * steps + details + quiz + curator note) as a printable A4 PDF. Includes a QR
 * code in the header that links back to the YouTube source.
 */
videosRouter.get('/:id/pdf', requirePro, async (req, res) => {
  try {
    const lang = parseLang(req.query.lang);
    const videoId = String(req.params.id);
    const { buffer, filename } = await generateVideoPdf({ videoId, lang });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(filename)}"`
    );
    res.end(buffer);
  } catch (err) {
    console.error('[pdf]', err);
    res.status(500).json({ error: (err as Error).message });
  }
});

videosRouter.post('/:id/refresh-summary', async (req, res) => {
  try {
    const id = req.params.id;
    db.prepare('DELETE FROM summaries WHERE video_id = ?').run(id);

    const v = db
      .prepare(
        `SELECT v.*, c.title as channel_title FROM videos v
         LEFT JOIN channels c ON c.id = v.channel_id WHERE v.id = ?`
      )
      .get(id) as { title: string; channel_title: string } | undefined;
    if (!v) return res.status(404).json({ error: 'video not found' });

    const transcript = await fetchTranscript(id);
    const result = await summarizeTranscript({
      title: v.title,
      channel: v.channel_title,
      transcript,
    });
    db.prepare(
      'INSERT OR REPLACE INTO summaries (video_id, one_line, bullets_json, keywords_json, model) VALUES (?, ?, ?, ?, ?)'
    ).run(
      id,
      result.oneLine,
      JSON.stringify(result.bullets),
      JSON.stringify(result.keywords),
      config.anthropicModel
    );
    res.json({ videoId: id, ...result, model: config.anthropicModel, cached: false });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

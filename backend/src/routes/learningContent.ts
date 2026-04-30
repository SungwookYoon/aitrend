import { Router } from 'express';
import { db } from '../db/index.js';
import { generateLearningContent, type LearningContent } from '../services/claude.js';
import { translateCached, parseLang } from '../services/translate.js';
import { config } from '../config.js';

export const learningContentRouter = Router();

type SummaryRow = {
  one_line: string;
  bullets_json: string;
  keywords_json: string;
  description: string | null;
  hashtags_json: string | null;
  outline_json: string | null;
  steps_json: string | null;
  details_json: string | null;
  quiz_json: string | null;
};

learningContentRouter.get('/videos/:id/learning-content', async (req, res) => {
  try {
    const id = req.params.id;
    const lang = parseLang(req.query.lang);
    const row = db
      .prepare(
        `SELECT one_line, bullets_json, keywords_json,
                description, hashtags_json, outline_json, steps_json, details_json, quiz_json
         FROM summaries WHERE video_id = ?`
      )
      .get(id) as SummaryRow | undefined;
    if (!row) return res.status(404).json({ error: 'summary required first' });

    const v = db
      .prepare('SELECT v.title, c.title as channel_title FROM videos v LEFT JOIN channels c ON c.id=v.channel_id WHERE v.id = ?')
      .get(id) as { title: string; channel_title: string } | undefined;
    if (!v) return res.status(404).json({ error: 'video not found' });

    const isComplete =
      row.outline_json && row.steps_json && row.details_json && row.quiz_json;

    if (isComplete && req.query.refresh !== '1') {
      const base = parseRow(row);
      const localized = await translateCached({
        scope: 'learning',
        refId: id,
        lang,
        payload: base,
      });
      return res.json({ ...localized, lang });
    }

    const content = await generateLearningContent({
      title: v.title,
      channel: v.channel_title,
      oneLine: row.one_line,
      bullets: JSON.parse(row.bullets_json) as string[],
      keywords: JSON.parse(row.keywords_json) as string[],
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
      id
    );

    // Invalidate stale translations after a regenerate
    db.prepare("DELETE FROM translations WHERE scope = 'learning' AND ref_id = ?").run(id);
    db.prepare("DELETE FROM translations WHERE scope = 'summary' AND ref_id = ?").run(id);

    const localized = await translateCached({
      scope: 'learning',
      refId: id,
      lang,
      payload: content,
    });
    res.json({ ...localized, lang, model: config.anthropicModel, generated: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

learningContentRouter.post('/videos/:id/quiz/answer', (req, res) => {
  const id = req.params.id;
  const userId = req.userId ?? null;
  const qIdx = Number(req.body?.qIdx ?? -1);
  const selected = Number(req.body?.selectedIdx ?? -1);
  if (qIdx < 0 || selected < 0) return res.status(400).json({ error: 'invalid' });

  const row = db.prepare('SELECT quiz_json FROM summaries WHERE video_id = ?').get(id) as
    | { quiz_json: string }
    | undefined;
  if (!row?.quiz_json) return res.status(404).json({ error: 'quiz not found' });
  const quiz = JSON.parse(row.quiz_json) as Array<{ answerIdx: number; explanation: string }>;
  const q = quiz[qIdx];
  if (!q) return res.status(404).json({ error: 'question not found' });
  const correct = q.answerIdx === selected;

  // The legacy primary key on (video_id, q_idx) doesn't include user_id, so we
  // upsert per (video, q) — anonymous and signed-in users would collide. To keep
  // things simple while preserving the table, store separate rows by deleting
  // any existing match for this user scope first, then inserting.
  if (userId) {
    db.prepare(
      'DELETE FROM quiz_attempts WHERE video_id = ? AND q_idx = ? AND user_id = ?'
    ).run(id, qIdx, userId);
    db.prepare(
      'INSERT INTO quiz_attempts (video_id, q_idx, user_id, selected_idx, is_correct) VALUES (?, ?, ?, ?, ?)'
    ).run(id, qIdx, userId, selected, correct ? 1 : 0);
  } else {
    db.prepare(
      'INSERT OR REPLACE INTO quiz_attempts (video_id, q_idx, selected_idx, is_correct, user_id) VALUES (?, ?, ?, ?, NULL)'
    ).run(id, qIdx, selected, correct ? 1 : 0);
  }

  res.json({ correct, answerIdx: q.answerIdx, explanation: q.explanation });
});

learningContentRouter.get('/videos/:id/quiz/attempts', (req, res) => {
  const userId = req.userId ?? null;
  const rows = userId
    ? db
        .prepare(
          'SELECT q_idx, selected_idx, is_correct FROM quiz_attempts WHERE video_id = ? AND user_id = ? ORDER BY q_idx'
        )
        .all(req.params.id, userId)
    : db
        .prepare(
          'SELECT q_idx, selected_idx, is_correct FROM quiz_attempts WHERE video_id = ? AND user_id IS NULL ORDER BY q_idx'
        )
        .all(req.params.id);
  res.json({ attempts: rows });
});

function parseRow(row: SummaryRow): LearningContent {
  return {
    description: row.description ?? '',
    hashtags: row.hashtags_json ? (JSON.parse(row.hashtags_json) as string[]) : [],
    outline: row.outline_json ? JSON.parse(row.outline_json) : [],
    steps: row.steps_json ? JSON.parse(row.steps_json) : [],
    details: row.details_json ? JSON.parse(row.details_json) : [],
    quiz: row.quiz_json ? JSON.parse(row.quiz_json) : [],
  };
}

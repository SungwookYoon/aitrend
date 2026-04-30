import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { db } from '../db/index.js';
import { generateWebtoonScenes } from '../services/claude.js';
import { generateImage } from '../services/kie.js';
import { requirePro } from '../middleware/auth.js';
import { config } from '../config.js';

export const webtoonRouter = Router();

webtoonRouter.get('/videos/:id/webtoon', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM webtoon_panels WHERE video_id = ? ORDER BY panel_idx')
    .all(req.params.id) as Array<{ panel_idx: number; image_path: string; scene_prompt: string }>;
  const panels = rows.map((r) => ({
    panelIdx: r.panel_idx,
    scenePrompt: r.scene_prompt,
    url: `/api/webtoon/file/${path.basename(r.image_path)}`,
  }));
  res.json({ panels });
});

webtoonRouter.post('/videos/:id/webtoon', requirePro, async (req, res) => {
  try {
    const id = req.params.id;
    const panels = (req.body?.panels as 1 | 2 | 4) ?? 2;
    const style = (req.body?.style as 'webtoon' | 'manga' | 'sketch') ?? 'webtoon';

    const v = db.prepare('SELECT title FROM videos WHERE id = ?').get(id) as { title: string } | undefined;
    if (!v) return res.status(404).json({ error: 'video not found' });
    const sum = db.prepare('SELECT bullets_json FROM summaries WHERE video_id = ?').get(id) as { bullets_json: string } | undefined;
    if (!sum) return res.status(400).json({ error: 'summary required' });
    const bullets = JSON.parse(sum.bullets_json) as string[];

    const scenesRes = await generateWebtoonScenes({
      title: v.title,
      bullets,
      panels,
      style,
    });

    const out: Array<{ panelIdx: number; url: string }> = [];
    for (let i = 0; i < scenesRes.scenes.length; i++) {
      const scene = scenesRes.scenes[i];
      const filePath = path.join(config.webtoonDir, `${id}_p${i}.jpg`);
      const finalPath = await generateImage({ prompt: scene.prompt, outPath: filePath });
      db.prepare(
        'INSERT OR REPLACE INTO webtoon_panels (video_id, panel_idx, scene_prompt, image_path, model) VALUES (?, ?, ?, ?, ?)'
      ).run(id, i, scene.prompt, finalPath, config.kieModel);
      out.push({ panelIdx: i, url: `/api/webtoon/file/${path.basename(finalPath)}` });
    }
    res.json({ panels: out });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

webtoonRouter.get('/file/:name', (req, res) => {
  const safe = path.basename(req.params.name);
  const full = path.join(config.webtoonDir, safe);
  if (!fs.existsSync(full)) return res.status(404).end();
  if (full.endsWith('.svg')) res.type('image/svg+xml');
  res.sendFile(full);
});

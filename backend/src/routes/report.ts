import { Router } from 'express';
import { buildReport } from '../services/report.js';

export const reportRouter = Router();

reportRouter.post('/', async (req, res) => {
  try {
    const title = String(req.body?.title ?? 'AI 트렌드 보고서');
    const videoIds = (req.body?.videoIds ?? []) as string[];
    const format = (req.body?.format ?? 'md') as 'md' | 'pdf';
    const includeWebtoon = Boolean(req.body?.includeWebtoon);
    const panelsPerVideo = (req.body?.panelsPerVideo ?? 2) as 1 | 2 | 4;
    const style = (req.body?.style ?? 'webtoon') as 'webtoon' | 'manga' | 'sketch';

    if (!videoIds.length) return res.status(400).json({ error: 'videoIds required' });

    const result = await buildReport({
      title,
      videoIds,
      format,
      includeWebtoon,
      panelsPerVideo,
      style,
    });

    if (format === 'pdf' && result.pdf) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(title)}.pdf"`
      );
      return res.end(result.pdf);
    }
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(title)}.md"`
    );
    res.send(result.markdown);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

reportRouter.post('/preview', async (req, res) => {
  try {
    const title = String(req.body?.title ?? '미리보기');
    const videoIds = (req.body?.videoIds ?? []) as string[];
    const includeWebtoon = Boolean(req.body?.includeWebtoon);
    const panelsPerVideo = (req.body?.panelsPerVideo ?? 2) as 1 | 2 | 4;
    const style = (req.body?.style ?? 'webtoon') as 'webtoon' | 'manga' | 'sketch';
    if (!videoIds.length) return res.status(400).json({ error: 'videoIds required' });

    const result = await buildReport({
      title,
      videoIds,
      format: 'md',
      includeWebtoon,
      panelsPerVideo,
      style,
    });
    res.json({ markdown: result.markdown, assetMap: result.assetMap });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: (err as Error).message });
  }
});

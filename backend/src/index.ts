import express from 'express';
import cors from 'cors';
import { config, mockMode } from './config.js';
import { db } from './db/index.js';
import { seedIfEmpty } from './db/seed.js';
import { channelsRouter } from './routes/channels.js';
import { videosRouter } from './routes/videos.js';
import { learningRouter } from './routes/learning.js';
import { learningContentRouter } from './routes/learningContent.js';
import { trendsRouter } from './routes/trends.js';
import { pinsRouter } from './routes/pins.js';
import { reportRouter } from './routes/report.js';
import { webtoonRouter } from './routes/webtoon.js';
import { thumbRouter } from './routes/thumb.js';
import { crawlRouter } from './routes/crawl.js';
import { digestsRouter } from './routes/digests.js';
import { statsRouter } from './routes/stats.js';
import { authRouter } from './routes/auth.js';
import { discoverersRouter } from './routes/discoverers.js';
import { generationQueueRouter } from './routes/generationQueue.js';
import { attachUser } from './middleware/auth.js';
import { startWeeklyDigestCron } from './services/scheduler.js';

// Seeds real channels via yt-dlp on first boot. Don't block startup if it fails.
seedIfEmpty().catch((err) => console.warn('[seed] failed:', err.message));

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
// Soft auth: every request gets req.user if a valid Bearer token is present.
app.use(attachUser);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mock: mockMode,
    model: { llm: config.anthropicModel, image: config.kieModel },
  });
});

app.use('/api/channels', channelsRouter);
app.use('/api/videos', videosRouter);
app.use('/api', learningRouter);
app.use('/api', learningContentRouter);
app.use('/api/trends', trendsRouter);
app.use('/api/pins', pinsRouter);
app.use('/api/report', reportRouter);
app.use('/api/webtoon', webtoonRouter);
app.use('/api/thumb', thumbRouter);
app.use('/api/crawl', crawlRouter);
app.use('/api/digests', digestsRouter);
app.use('/api/stats', statsRouter);
app.use('/api/auth', authRouter);
app.use('/api/discoverers', discoverersRouter);
app.use('/api/generation-queue', generationQueueRouter);

startWeeklyDigestCron();

app.listen(config.port, () => {
  console.log(`[aitrend] backend on http://localhost:${config.port}`);
  console.log(`[mock]`, mockMode);
  console.log(`[db]`, config.dbPath);
});

process.on('SIGINT', () => {
  db.close();
  process.exit(0);
});

import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

// In production, serve the built SPA from this same port so a single tunnel /
// reverse-proxy hostname covers both the API (/api/*) and the static frontend.
// No-op in dev (dist absent) — Vite serves the frontend and proxies /api.
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

// Standalone teaching material (Gyeongbuk AI workshop). Self-contained static
// page served alongside the app so a computer lab can reach it by one URL.
// Mounted before the SPA fallback so /workshop/* isn't swallowed by index.html.
const workshopDir = path.join(repoRoot, 'workshop');
if (fs.existsSync(path.join(workshopDir, 'index.html'))) {
  console.log(`[static] serving workshop from ${workshopDir} at /workshop`);
  app.use('/workshop', express.static(workshopDir));
}

const frontendDist = path.join(repoRoot, 'frontend/dist');
if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
  console.log(`[static] serving SPA from ${frontendDist}`);
  app.use(express.static(frontendDist));
  // SPA fallback for client-side routes; never shadow the API.
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.listen(config.port, () => {
  console.log(`[aitrend] backend on http://localhost:${config.port}`);
  console.log(`[mock]`, mockMode);
  console.log(`[db]`, config.dbPath);
});

process.on('SIGINT', () => {
  db.close();
  process.exit(0);
});

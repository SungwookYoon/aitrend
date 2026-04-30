import 'dotenv/config';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PROJECT_ROOT = path.resolve(ROOT, '..');

// Load .env.local from project root and backend dir if present (override defaults)
for (const candidate of [
  path.join(PROJECT_ROOT, '.env.local'),
  path.join(ROOT, '.env.local'),
  path.join(ROOT, '.env'),
]) {
  if (fs.existsSync(candidate)) dotenv.config({ path: candidate, override: true });
}

const env = process.env;

// Accept both ANTHROPIC_* and CLAUDE_* names
const anthropicKey = env.ANTHROPIC_API_KEY || env.CLAUDE_API_KEY || '';
const anthropicModel = env.ANTHROPIC_MODEL || env.CLAUDE_MODEL || 'claude-sonnet-4-6';
// Translation is structurally constrained (preserve JSON keys, swap string values)
// — Haiku handles it well at ~1/5th the cost. Override via ANTHROPIC_TRANSLATE_MODEL.
const anthropicTranslateModel =
  env.ANTHROPIC_TRANSLATE_MODEL || 'claude-haiku-4-5-20251001';

// Normalize Kie base URL: docs use https://api.kie.ai (then "/api/v1/..."). Some env files
// use "https://api.kie.ai/v1" — strip trailing version segments to get a consistent base.
function normalizeKieBase(raw: string): string {
  if (!raw) return 'https://api.kie.ai';
  return raw.replace(/\/(api\/)?v\d+\/?$/i, '').replace(/\/$/, '');
}
const kieBase = normalizeKieBase(env.KIE_BASE_URL || env.KIE_API_URL || '');

export const config = {
  port: Number(env.PORT ?? 4100),
  youtubeApiKey: env.YOUTUBE_API_KEY ?? '',
  anthropicApiKey: anthropicKey,
  anthropicModel,
  anthropicTranslateModel,
  kieApiKey: env.KIE_API_KEY ?? '',
  kieBaseUrl: kieBase,
  kieModel: env.KIE_MODEL ?? 'flux-kontext-pro',
  dbPath: env.DB_PATH ?? path.join(ROOT, 'data', 'aitrend.db'),
  webtoonDir: env.WEBTOON_DIR ?? path.join(ROOT, 'data', 'webtoons'),
  // Auth
  googleClientId: env.GOOGLE_CLIENT_ID ?? '',
  sessionSecret: env.SESSION_SECRET ?? 'dev-only-change-me-in-production',
  sessionDays: Number(env.SESSION_DAYS ?? 14),
  // Admin is identified by email — sign up/in with this address to get admin rights.
  adminEmail: (env.ADMIN_EMAIL ?? env.ADMIN_PASSPHRASE ?? '').toLowerCase(),
  // Crawl uses yt-dlp instead of YouTube Data API; only flag mock when transcripts/Claude/Kie are missing.
};

// We use yt-dlp for video metadata + transcripts, so YouTube Data API key is no longer required.
export const mockMode = {
  youtube: false,
  claude: !config.anthropicApiKey,
  kie: !config.kieApiKey,
};

if (process.env.AITREND_LOG_CONFIG === '1') {
  console.log('[config]', {
    port: config.port,
    anthropic: config.anthropicApiKey ? `set (${config.anthropicModel})` : 'missing',
    kie: config.kieApiKey ? `set (${config.kieBaseUrl}, ${config.kieModel})` : 'missing',
    db: config.dbPath,
  });
}

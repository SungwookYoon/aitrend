import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
fs.mkdirSync(config.webtoonDir, { recursive: true });

const raw = new DatabaseSync(config.dbPath);
raw.exec('PRAGMA journal_mode = WAL');
raw.exec('PRAGMA foreign_keys = ON');

const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
raw.exec(schemaSql);

// Idempotent column migrations (older DBs may miss new columns)
function ensureColumn(table: string, column: string, decl: string) {
  const cols = raw.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    raw.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${decl}`);
  }
}
ensureColumn('summaries', 'outline_json', 'TEXT');
ensureColumn('summaries', 'steps_json', 'TEXT');
ensureColumn('summaries', 'details_json', 'TEXT');
ensureColumn('summaries', 'quiz_json', 'TEXT');
ensureColumn('summaries', 'description', 'TEXT');
ensureColumn('summaries', 'hashtags_json', 'TEXT');
ensureColumn('summaries', 'curator_note', 'TEXT');
ensureColumn('summaries', 'curator_note_at', 'TEXT');

// channel meta enrichment (filled lazily via yt-dlp)
ensureColumn('channels', 'description', 'TEXT');
ensureColumn('channels', 'subscriber_count', 'INTEGER');
ensureColumn('channels', 'channel_url', 'TEXT');
ensureColumn('channels', 'meta_updated_at', 'TEXT');

// On-demand translation cache (Claude-powered) keyed by (scope, ref_id, lang).
raw.exec(`CREATE TABLE IF NOT EXISTS translations (
  scope TEXT NOT NULL,
  ref_id TEXT NOT NULL,
  lang TEXT NOT NULL,
  payload_json TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (scope, ref_id, lang)
)`);

// Weekly digests (Mon → Sun in KST). Generated lazily or by a cron task.
raw.exec(`CREATE TABLE IF NOT EXISTS digests (
  id TEXT PRIMARY KEY,                 -- e.g., "2026-W18"
  week_start TEXT NOT NULL,            -- ISO date (Mon)
  week_end   TEXT NOT NULL,            -- ISO date (Sun)
  title TEXT NOT NULL,
  intro TEXT,
  topics_json TEXT,                    -- aggregated trend topics for the week
  video_ids_json TEXT,                 -- ordered list of included video ids
  channel_breakdown_json TEXT,         -- [{channelId, title, videos}]
  generated_at TEXT DEFAULT CURRENT_TIMESTAMP
)`);
raw.exec('CREATE INDEX IF NOT EXISTS idx_digests_week ON digests(week_start DESC)');

// API call ledger — one row per outbound call to a paid provider (Claude / Kie / etc.)
// Used by the sustainability dashboard to show cost vs traffic.
raw.exec(`CREATE TABLE IF NOT EXISTS api_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,           -- 'claude' | 'kie'
  operation TEXT NOT NULL,          -- 'summary' | 'learning' | 'translate' | 'webtoon' | 'topic_cluster'
  model TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  cost_usd REAL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
)`);
raw.exec('CREATE INDEX IF NOT EXISTS idx_api_calls_created ON api_calls(created_at DESC)');

// Lightweight page-view counter for the dashboard's PV vs cost ratio.
raw.exec(`CREATE TABLE IF NOT EXISTS page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
)`);
raw.exec('CREATE INDEX IF NOT EXISTS idx_page_views_created ON page_views(created_at DESC)');

// Users (Google SSO).
raw.exec(`CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,                  -- nanoid
  google_sub TEXT UNIQUE,               -- Google subject id from id_token
  email TEXT,
  name TEXT,
  picture TEXT,
  is_admin INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  last_login_at TEXT
)`);
raw.exec('CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub)');

// Make learning + quiz progress per-user. Older rows lacked user_id; allow NULL
// for back-compat (those rows will simply never match a logged-in user filter).
ensureColumn('learning_items', 'user_id', 'TEXT');
ensureColumn('quiz_attempts', 'user_id', 'TEXT');

// Email/password auth — password_hash is null for OAuth-only accounts.
ensureColumn('users', 'password_hash', 'TEXT');

// Pro tier flag. Free users have is_pro=0; payment integration flips to 1.
ensureColumn('users', 'is_pro', 'INTEGER DEFAULT 0');
ensureColumn('users', 'pro_until', 'TEXT'); // ISO date when subscription expires (null = lifetime/none)

// Discoverer attribution. Whoever first surfaced a channel/video on the platform
// gets permanent credit — used for the discoverer leaderboard and badges.
ensureColumn('channels', 'discovered_by', 'TEXT');   // user id, null = system seed
ensureColumn('channels', 'discovered_at', 'TEXT');
ensureColumn('videos',   'discovered_by', 'TEXT');
ensureColumn('videos',   'discovered_at', 'TEXT');
raw.exec('CREATE INDEX IF NOT EXISTS idx_channels_discoverer ON channels(discovered_by)');
raw.exec('CREATE INDEX IF NOT EXISTS idx_videos_discoverer ON videos(discovered_by)');

/**
 * Thin compatibility wrapper around node:sqlite that mirrors the small subset
 * of better-sqlite3 we actually use: prepare(...).run/get/all and a transaction
 * helper. node:sqlite returns null/undefined slightly differently and lacks a
 * transaction wrapping API, so we add it here.
 */
type PreparedRunResult = { changes: number; lastInsertRowid: number | bigint };
type AnyStmt = {
  run: (...args: any[]) => PreparedRunResult;
  get: (...args: any[]) => unknown;
  all: (...args: any[]) => unknown[];
};

class Prepared {
  constructor(private stmt: AnyStmt) {}
  run(...args: unknown[]): PreparedRunResult {
    return this.stmt.run(...args);
  }
  get<T = unknown>(...args: unknown[]): T | undefined {
    const r = this.stmt.get(...args);
    return r == null ? undefined : (r as T);
  }
  all<T = unknown>(...args: unknown[]): T[] {
    return this.stmt.all(...args) as T[];
  }
}

class DBWrap {
  constructor(private inner: DatabaseSync) {}
  prepare(sql: string) {
    return new Prepared(this.inner.prepare(sql) as unknown as AnyStmt);
  }
  exec(sql: string) {
    this.inner.exec(sql);
  }
  transaction<T extends (...args: any[]) => any>(fn: T): T {
    const wrapped = ((...args: unknown[]) => {
      this.inner.exec('BEGIN');
      try {
        const r = fn(...args);
        this.inner.exec('COMMIT');
        return r;
      } catch (e) {
        this.inner.exec('ROLLBACK');
        throw e;
      }
    }) as unknown as T;
    return wrapped;
  }
  close() {
    this.inner.close();
  }
}

export const db = new DBWrap(raw);

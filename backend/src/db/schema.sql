CREATE TABLE IF NOT EXISTS channels (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL,
  title TEXT NOT NULL,
  thumbnail TEXT,
  added_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  title TEXT NOT NULL,
  thumbnail TEXT,
  published_at TEXT,
  duration_sec INTEGER,
  description TEXT,
  FOREIGN KEY(channel_id) REFERENCES channels(id)
);

CREATE INDEX IF NOT EXISTS idx_videos_channel ON videos(channel_id);
CREATE INDEX IF NOT EXISTS idx_videos_published ON videos(published_at DESC);

CREATE TABLE IF NOT EXISTS summaries (
  video_id TEXT PRIMARY KEY,
  one_line TEXT,
  bullets_json TEXT,
  keywords_json TEXT,
  outline_json TEXT,    -- [{emoji, label, bullets[]}]
  steps_json TEXT,      -- [{n, title}]
  details_json TEXT,    -- [{n, title, oneLine, bullets[]}]
  quiz_json TEXT,       -- [{q, choices[4], answerIdx, explanation}]
  description TEXT,
  hashtags_json TEXT,
  model TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(video_id) REFERENCES videos(id)
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  video_id TEXT NOT NULL,
  q_idx INTEGER NOT NULL,
  selected_idx INTEGER,
  is_correct INTEGER,
  attempted_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (video_id, q_idx),
  FOREIGN KEY(video_id) REFERENCES videos(id)
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  title TEXT,
  video_ids_json TEXT,
  format TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pins (
  video_id TEXT PRIMARY KEY,
  pinned_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS learning_items (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL,
  bullet_idx INTEGER,
  text TEXT NOT NULL,
  status TEXT DEFAULT 'todo',
  difficulty TEXT,
  est_minutes INTEGER,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(video_id) REFERENCES videos(id)
);

CREATE INDEX IF NOT EXISTS idx_learning_video ON learning_items(video_id);

CREATE TABLE IF NOT EXISTS trend_topics (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT,
  week_start TEXT,
  video_ids_json TEXT,
  momentum REAL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS webtoon_panels (
  video_id TEXT NOT NULL,
  panel_idx INTEGER NOT NULL,
  scene_prompt TEXT,
  image_path TEXT NOT NULL,
  model TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (video_id, panel_idx),
  FOREIGN KEY(video_id) REFERENCES videos(id)
);

CREATE TABLE IF NOT EXISTS channel_scores (
  channel_id TEXT PRIMARY KEY,
  subs_score REAL,
  view_velocity_7d REAL,
  trending_keyword_match REAL,
  engagement_rate REAL,
  upload_recency REAL,
  external_buzz REAL,
  final_score REAL,
  computed_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(channel_id) REFERENCES channels(id)
);

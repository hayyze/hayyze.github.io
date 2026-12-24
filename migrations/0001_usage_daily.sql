CREATE TABLE IF NOT EXISTS usage_daily (
  day TEXT NOT NULL,
  page TEXT NOT NULL,
  event TEXT NOT NULL,
  event_count INTEGER NOT NULL DEFAULT 0,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (day, page, event)
);
CREATE INDEX IF NOT EXISTS idx_usage_daily_day ON usage_daily(day);

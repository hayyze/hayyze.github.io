-- Campaign-source aggregates for allowlisted utm_source/utm_medium/utm_campaign tags.
-- Apply to the production D1 database BEFORE deploying the collector/report change.
-- The once-daily cleanup touches this table on the first accepted event of each UTC
-- day (attributed or not), so without it that whole D1 batch fails with HTTP 503;
-- the report endpoint also fails closed until the table exists.
-- Rows are daily aggregates only: no visitor/account IDs, IP addresses, referrers,
-- or raw query strings are stored. medium/campaign are '' when absent so the
-- primary key stays total. Retention matches usage_daily (90-day cleanup).
CREATE TABLE IF NOT EXISTS usage_source_daily (
  day TEXT NOT NULL,
  source TEXT NOT NULL,
  medium TEXT NOT NULL DEFAULT '',
  campaign TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL,
  event TEXT NOT NULL,
  event_count INTEGER NOT NULL DEFAULT 0,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (day, source, medium, campaign, page, event)
);
CREATE INDEX IF NOT EXISTS idx_usage_source_daily_day ON usage_source_daily(day);

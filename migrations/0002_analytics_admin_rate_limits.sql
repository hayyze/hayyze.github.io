-- Short-lived, pseudonymous rate-limit counters for the private analytics report endpoint.
-- bucket values are either "global" or HMAC-like SHA-256 hashes of Cloudflare's client IP
-- salted with the server-side analytics admin token. Raw IP addresses are never stored.
CREATE TABLE IF NOT EXISTS analytics_admin_rate_limits (
  bucket TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0)
);
CREATE INDEX IF NOT EXISTS idx_analytics_admin_rate_limits_window
  ON analytics_admin_rate_limits(window_start);

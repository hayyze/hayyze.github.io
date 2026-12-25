-- Fixed global buckets: 1 = UTC day, 2 = UTC minute, 3 = daily cleanup claim.
-- INTEGER PRIMARY KEY aliases SQLite rowid, avoiding a secondary index and minimizing D1 writes.
CREATE TABLE IF NOT EXISTS analytics_ingest_rate_limits (
  bucket INTEGER PRIMARY KEY CHECK (bucket IN (1, 2, 3)),
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0)
);

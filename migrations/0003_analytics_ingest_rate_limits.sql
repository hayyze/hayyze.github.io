-- Two global counters only: 1 = UTC day, 2 = UTC minute.
-- INTEGER PRIMARY KEY aliases SQLite rowid, avoiding a secondary index and minimizing D1 writes.
CREATE TABLE IF NOT EXISTS analytics_ingest_rate_limits (
  bucket INTEGER PRIMARY KEY CHECK (bucket IN (1, 2)),
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0)
);

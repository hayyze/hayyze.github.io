-- Anonymous daily country counts. No IP, visitor ID, page or campaign is stored.
CREATE TABLE IF NOT EXISTS usage_country_daily (
  day TEXT NOT NULL,
  country TEXT NOT NULL,
  event TEXT NOT NULL,
  event_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, country, event)
);
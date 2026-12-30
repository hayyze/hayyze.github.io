-- Daily aggregate counts for new and returning visits.
-- No visitor identifier or last-visit date is stored in D1.
CREATE TABLE IF NOT EXISTS usage_visit_type_daily (
  day TEXT NOT NULL,
  visit_type TEXT NOT NULL CHECK (visit_type IN ('new', 'returning')),
  visit_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, visit_type)
);

-- Remove legacy HMAC-derived IP buckets from the private analytics dashboard limiter.
-- The current limiter uses only global minute/day counters and never creates IP-derived keys.
DELETE FROM analytics_admin_rate_limits
WHERE bucket LIKE 'ip:%';

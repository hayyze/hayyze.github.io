const assert = require('node:assert/strict');

(async () => {
  const source = require('node:fs').readFileSync('functions/api/analytics/report.js', 'utf8');
  const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
  const { onRequestGet } = await import(moduleUrl);
  const token = 'test-admin-token-' + 'x'.repeat(40);

  function database(seed = {}) {
    const buckets = new Map();
    const dayStart = Math.floor((Date.now() / 1000 + 10800) / 86400) * 86400 - 10800;
    if (seed.dailyCount !== undefined) {
      buckets.set('global-day', { window_start: dayStart, request_count: seed.dailyCount });
    }
    const db = {
      buckets,
      prepare(sql) {
        let args = [];
        return {
          bind(...values) { args = values; return this; },
          async first() {
            if (sql.includes('INSERT INTO analytics_admin_rate_limits')) {
              const [bucket, windowStart, limit] = args;
              const current = buckets.get(bucket);
              if (current && current.window_start === windowStart && current.request_count >= limit) return null;
              const count = current && current.window_start === windowStart
                ? current.request_count + 1 : 1;
              buckets.set(bucket, { window_start: windowStart, request_count: count });
              return { request_count: count };
            }
            if (sql.includes('SELECT COALESCE')) {
              return { page_views: 0, active_seconds: 0, actions: 0 };
            }
            throw new Error('Unexpected first() query: ' + sql);
          },
          async all() {
            if (sql.includes('FROM usage_source_daily')) return { results: [{ source: 'instagram', medium: 'organic', campaign: 'reel03', page: '/study-planner', event: 'page_view', event_count: 3, duration_seconds: 0 }] };
            if (sql.includes('FROM usage_daily')) return { results: [] };
            if (sql.includes('FROM usage_visit_type_daily')) return { results: [] };
            throw new Error('Unexpected all() query: ' + sql);
          },
          async run() {
            if (sql.includes('DELETE FROM analytics_admin_rate_limits')) {
              const [cutoff, limit] = args;
              const stale = [...buckets].filter(([key, value]) => key.startsWith('ip:') && value.window_start < cutoff).slice(0, limit);
              stale.forEach(([key]) => buckets.delete(key));
              return { success: true, meta: { rows_written: stale.length } };
            }
            throw new Error('Unexpected run() query: ' + sql);
          }
        };
      }
    };
    return db;
  }

  function context(db, ip, authorization = 'Bearer invalid-token', origin = 'https://hayyze.pages.dev') {
    return {
      request: new Request('https://hayyze.pages.dev/api/analytics/report', {
        headers: {
          Authorization: authorization,
          Origin: origin,
          'Sec-Fetch-Site': 'same-origin',
          'CF-Connecting-IP': ip
        }
      }),
      env: { ANALYTICS_ADMIN_TOKEN: token, USAGE_ANALYTICS: db }
    };
  }

  const db = database();
  const valid = await onRequestGet(context(db, '192.0.2.10', 'Bearer ' + token));
  assert.equal(valid.status, 200, 'Valid administrator token should return the report');
  assert.equal(valid.headers.get('Cache-Control'), 'no-store, private, max-age=0');
  assert.equal(valid.headers.get('Access-Control-Allow-Origin'), 'https://hayyze.pages.dev');
  assert.equal(db.buckets.size, 0, 'Valid administrator requests bypass all abuse counters');
  const validBody = await valid.json();
  assert.equal(validBody.source_rows[0].campaign, 'reel03', 'Report includes campaign source aggregates');

  const badDb = database();
  for (let i = 0; i < 8; i++) {
    const response = await onRequestGet(context(badDb, '192.0.2.20'));
    assert.equal(response.status, 401, 'Requests below the per-IP limit should be authenticated normally');
  }
  const blocked = await onRequestGet(context(badDb, '192.0.2.20'));
  assert.equal(blocked.status, 429, 'Ninth request from one IP in the same minute must be rate-limited');
  assert.ok(Number(blocked.headers.get('Retry-After')) > 0);
  assert.equal(blocked.headers.get('Access-Control-Allow-Origin'), 'https://hayyze.pages.dev', 'Per-IP 429 must retain the allowed origin');
  assert.ok(badDb.buckets.has('global-day'));
  assert.ok(badDb.buckets.has('global'));
  assert.ok(badDb.buckets.has('cleanup-day'));
  assert.ok([...badDb.buckets.keys()].some(key => key.startsWith('ip:')));
  assert.ok(![...badDb.buckets.keys()].some(key => key.includes('192.0.2.20')), 'Raw IP must not be stored');
  assert.equal([...badDb.buckets].find(([key]) => key.startsWith('ip:'))[1].request_count, 8, 'Per-IP counter stops writing at eight');
  assert.equal(badDb.buckets.get('global').request_count, 8, 'Per-IP rejections do not increment the minute-global counter');

  const singleIpDb = database();
  for (let i = 0; i < 120; i++) {
    const response = await onRequestGet(context(singleIpDb, '192.0.2.55'));
    assert.equal(response.status, i < 8 ? 401 : 429, 'One IP cannot consume the global budget beyond its per-IP allowance');
  }
  assert.equal(singleIpDb.buckets.get('global').request_count, 8);

  const globalDb = database();
  for (let i = 0; i < 120; i++) {
    const response = await onRequestGet(context(globalDb, '198.51.100.' + (i % 250 + 1)));
    assert.equal(response.status, 401);
  }
  const globalBlocked = await onRequestGet(context(globalDb, '203.0.113.99'));
  assert.equal(globalBlocked.status, 429, 'Global endpoint limit must stop distributed invalid requests');
  assert.equal(globalDb.buckets.get('global').request_count, 120, 'Global 429 does not write beyond the configured cap');
  const adminAfterFlood = await onRequestGet(context(globalDb, '203.0.113.100', 'Bearer ' + token));
  assert.equal(adminAfterFlood.status, 200, 'A valid administrator must bypass counters exhausted by invalid requests');

  const dailyDb = database({ dailyCount: 500 });
  const dailyBlocked = await onRequestGet(context(dailyDb, '203.0.113.101'));
  assert.equal(dailyBlocked.status, 429, 'Invalid dashboard attempts have a hard global daily cap');
  assert.equal(dailyDb.buckets.size, 1, 'Daily cap prevents further per-IP and minute-counter writes');

  const cleanupDb = database();
  const minuteStart = Math.floor(Date.now() / 60000) * 60;
  cleanupDb.buckets.set('ip:stale-pseudonym', { window_start: minuteStart - 300, request_count: 1 });
  const cleanupResponse = await onRequestGet(context(cleanupDb, '203.0.113.102'));
  assert.equal(cleanupResponse.status, 401);
  assert.equal(cleanupDb.buckets.has('ip:stale-pseudonym'), false, 'Daily bounded cleanup removes stale pseudonymous keys');
  assert(cleanupDb.buckets.has('cleanup-day'), 'Cleanup is claimed at most once per Riyadh day');

  const crossOrigin = await onRequestGet(context(database(), '192.0.2.30', 'Bearer ' + token, 'https://attacker.example'));
  assert.equal(crossOrigin.status, 403, 'Cross-origin report requests must be rejected');

  const shortConfiguredToken = await onRequestGet({
    request: new Request('https://hayyze.pages.dev/api/analytics/report', { headers: { Authorization: 'Bearer invalid-token', Origin: 'https://hayyze.pages.dev', 'CF-Connecting-IP': '192.0.2.40' } }),
    env: { ANALYTICS_ADMIN_TOKEN: 'short', USAGE_ANALYTICS: database() }
  });
  assert.equal(shortConfiguredToken.status, 503, 'Misconfigured short administrator secrets must fail closed');

  const noIp = await onRequestGet({
    request: new Request('https://hayyze.pages.dev/api/analytics/report', {
      headers: { Authorization: 'Bearer invalid-token', Origin: 'https://hayyze.pages.dev' }
    }),
    env: { ANALYTICS_ADMIN_TOKEN: token, USAGE_ANALYTICS: database() }
  });
  assert.equal(noIp.status, 503, 'Unauthenticated requests without a trusted Cloudflare client IP must fail closed');

  console.log('Private analytics endpoint tests passed: per-IP, global-minute, global-day caps and once-daily bounded cleanup.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

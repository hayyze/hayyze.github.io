// Anonymous country counts, kept apart from page and campaign data.
// Stores day + two-letter country (from Cloudflare) + event only.
const EVENTS = new Set(['page_view', 'study_plan_create', 'study_plan_share']);
// Countries with fewer views than this in 30 days are merged, so rare rows do not single anyone out.
const MIN_VIEWS = 5;

function riyadhDay(now = new Date()) {
  return new Date(now.getTime() + 10800000).toISOString().slice(0, 10);
}

function shiftDay(day, amount) {
  const date = new Date(day + 'T00:00:00.000Z');
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

async function record(db, request, country) {
  const data = await request.json();
  if (!EVENTS.has(data.event)) return;
  const code = /^[A-Z]{2}$/.test(country || '') && country !== 'XX' ? country : 'ZZ';
  await db.prepare('INSERT INTO usage_country_daily(day,country,event,event_count) VALUES(?,?,?,1) ON CONFLICT(day,country,event) DO UPDATE SET event_count=event_count+1')
    .bind(riyadhDay(), code, data.event).run();
}

async function countryRows(db) {
  const today = riyadhDay();
  const retentionCutoff = shiftDay(today, -90);
  const reportStart = shiftDay(today, -30);
  await db.prepare('DELETE FROM usage_country_daily WHERE day < ?').bind(retentionCutoff).run();
  const { results } = await db.prepare('SELECT country,event,SUM(event_count) event_count FROM usage_country_daily WHERE day>=? GROUP BY country,event').bind(reportStart).all();
  const views = new Map();
  for (const r of results || []) if (r.event === 'page_view') views.set(r.country, r.event_count);
  const merged = new Map();
  for (const r of results || []) {
    const country = (views.get(r.country) || 0) >= MIN_VIEWS ? r.country : 'OTHER';
    const key = country + '|' + r.event;
    const row = merged.get(key) || { country, event: r.event, event_count: 0 };
    row.event_count += r.event_count;
    merged.set(key, row);
  }
  return [...merged.values()];
}

export async function onRequest({ request, env, next, waitUntil }) {
  const path = new URL(request.url).pathname;
  const db = env.USAGE_ANALYTICS;
  if (db && request.method === 'POST' && path === '/api/analytics/collect') {
    const copy = request.clone();
    const response = await next();
    // 202 means the collector already validated origin, size, event and rate limits.
    if (response.status === 202) waitUntil(record(db, copy, request.cf?.country).catch(() => {}));
    return response;
  }
  const response = await next();
  // report.js answers 200 only after checking the admin token.
  if (db && request.method === 'GET' && path === '/api/analytics/report' && response.status === 200) {
    try {
      const data = await response.clone().json();
      data.country_rows = await countryRows(db);
      const headers = new Headers(response.headers);
      headers.delete('Content-Length');
      return new Response(JSON.stringify(data), { status: 200, headers });
    } catch (_) {
      return response;
    }
  }
  return response;
}
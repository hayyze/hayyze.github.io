const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const src = fs.readFileSync('functions/api/analytics/_middleware.js', 'utf8');
  const { onRequest } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const writes = [], pending = [];
  const db = { prepare: sql => ({
    bind: (...args) => ({ run: async () => writes.push(args) }),
    run: async () => {},
    all: async () => ({ results: [
      { country: 'SY', event: 'page_view', event_count: 9 },
      { country: 'OM', event: 'page_view', event_count: 2 },
      { country: 'OM', event: 'study_plan_create', event_count: 1 }] })
  }) };
  const call = async (url, init, status, body, country = 'EG') => {
    const request = new Request(url, init);
    Object.defineProperty(request, 'cf', { value: { country } });
    return onRequest({ request, env: { USAGE_ANALYTICS: db }, waitUntil: p => pending.push(p),
      next: async () => new Response(JSON.stringify(body), { status }) });
  };
  const post = event => ({ method: 'POST', body: JSON.stringify({ page: '/study-planner', event }) });
  const collect = 'https://hayyze.pages.dev/api/analytics/collect';
  await call(collect, post('study_plan_create'), 202, {});
  await call(collect, post('page_view'), 429, {});
  await call(collect, post('note_save'), 202, {});
  await Promise.all(pending);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].slice(1), ['EG', 'study_plan_create']);
  const report = 'https://hayyze.pages.dev/api/analytics/report';
  assert.equal((await (await call(report, {}, 401, {})).json()).country_rows, undefined);
  const rows = (await (await call(report, {}, 200, {})).json()).country_rows;
  assert.deepEqual(rows.map(r => r.country).sort(), ['OTHER', 'OTHER', 'SY']);
  console.log('Country counts tests passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
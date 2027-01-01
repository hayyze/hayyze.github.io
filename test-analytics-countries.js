const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const src = fs.readFileSync('functions/api/analytics/_middleware.js', 'utf8');
  const { onRequest } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const writes = [], queries = [], pending = [];
  const db = { prepare: sql => ({
    bind: (...args) => ({
      run: async () => { writes.push({ sql, args }); },
      all: async () => {
        queries.push({ sql, args });
        return { results: [
          { country: 'SY', event: 'page_view', event_count: 9 },
          { country: 'OM', event: 'page_view', event_count: 2 },
          { country: 'OM', event: 'study_plan_create', event_count: 1 }
        ] };
      }
    }),
    run: async () => {},
    all: async () => ({ results: [] })
  }) };
  const RealDate = Date;
  let fixedNow = '2027-01-01T20:59:59.999Z';
  class FixedDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [fixedNow])); }
    static now() { return new RealDate(fixedNow).getTime(); }
  }
  global.Date = FixedDate;
  const call = async (url, init, status, body, country = 'EG') => {
    const request = new Request(url, init);
    Object.defineProperty(request, 'cf', { value: { country } });
    return onRequest({ request, env: { USAGE_ANALYTICS: db }, waitUntil: p => pending.push(p),
      next: async () => new Response(JSON.stringify(body), { status }) });
  };
  const post = event => ({ method: 'POST', body: JSON.stringify({ page: '/study-planner', event }) });
  const collect = 'https://hayyze.pages.dev/api/analytics/collect';
  try {
    await call(collect, post('study_plan_create'), 202, {});
    fixedNow = '2027-01-01T21:00:00.000Z'; // 00:00 Riyadh on the next calendar day.
    await call(collect, post('study_plan_share'), 202, {});
    await Promise.all(pending);
    assert.equal(writes.length, 2);
    assert.equal(writes[0].args[0], '2027-01-01', '23:59 Riyadh remains on the previous day');
    assert.equal(writes[1].args[0], '2027-01-02', '00:00 Riyadh starts the next day');
    assert.deepEqual(writes[0].args.slice(1), ['EG', 'study_plan_create']);
    const report = 'https://hayyze.pages.dev/api/analytics/report';
    assert.equal((await (await call(report, {}, 401, {})).json()).country_rows, undefined);
    const rows = (await (await call(report, {}, 200, {})).json()).country_rows;
    assert.deepEqual(rows.map(r => r.country).sort(), ['OTHER', 'OTHER', 'SY']);
    const deletion = writes.find(item => item.sql.startsWith('DELETE FROM usage_country_daily'));
    assert.ok(deletion, 'Country rows are cleaned during report generation');
    assert.match(deletion.sql, /day < \\?/);
    assert.equal(deletion.args[0], '2026-10-04', '90-day deletion cutoff uses the Riyadh date');
    const deletion = writes.find(item => item.sql.startsWith('DELETE FROM usage_country_daily'));
    assert.ok(deletion, 'Country rows are cleaned during report generation');
    assert.match(deletion.sql, /day < \\?/);
    assert.equal(deletion.args[0], '2026-10-04', '90-day deletion cutoff uses the Riyadh date');
    assert.match(queries[0].sql, /day>=\\?/);
    assert.equal(queries[0].args[0], '2026-12-03', '30-day report window uses the Riyadh date');
    console.log('Country counts tests passed: Riyadh day boundary, 90-day retention and 30-day report window.');
  } finally {
    global.Date = RealDate;
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

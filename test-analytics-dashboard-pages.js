'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const collect = fs.readFileSync('functions/api/analytics/collect.js', 'utf8');
const dashboard = fs.readFileSync('analytics-dashboard.js', 'utf8');
const allowedMatch = collect.match(/export const ALLOWED_PAGES=new Set\(\[([^\]]+)\]\)/);
assert.ok(allowedMatch, 'ALLOWED_PAGES must remain an explicit Set');
const allowedPages = [...allowedMatch[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
for (const page of [...allowedPages]) {
  if (page.endsWith('.html')) allowedPages.push(page.slice(0, -5));
}
const labelsMatch = dashboard.match(/const labels=(\{[\s\S]*?\});table\('pages'/);
assert.ok(labelsMatch, 'dashboard must contain its own page labels');
const labels = JSON.parse(labelsMatch[1]);
const normalize = page => {
  const value = String(page || '/').replace(/\.html$/, '').replace(/\/+$/, '') || '/';
  return value === '/index' ? '/' : value;
};
const canonicalPages = [...new Set(allowedPages.map(normalize))];
for (const page of canonicalPages) {
  const label = labels[page];
  assert.ok(label && label !== 'صفحة أخرى' && /[\u0600-\u06FF]/.test(label),
    page + ' must have an Arabic dashboard label');
}

function element() {
  return {
    children: [], listeners: {}, hidden: false, value: '',
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
    addEventListener(name, callback) { this.listeners[name] = callback; },
    set textContent(value) { this._textContent = String(value); this.children = []; },
    get textContent() { return this._textContent || ''; }
  };
}
async function renderPageRows(rows, sourceRows) {
  const elements = Object.fromEntries(['token', 'status', 'report', 'views', 'time', 'actions', 'pages', 'events', 'days', 'sources', 'exclude-device', 'include-device', 'exclude-status', 'load', 'logout'].map(id => [id, element()]));
  elements.token.value = 'test-token';
  const document = {
    getElementById(id) { return elements[id] || (elements[id] = element()); },
    createElement() { return element(); }
  };
  const context = {
    document, Intl, Map, Number, String, Math, Error,
    fetch: async () => ({ ok: true, json: async () => ({ rows, source_rows: sourceRows || [], totals: { page_views: rows.length, active_seconds: 120, actions: 0 } }) })
  };
  vm.runInNewContext(dashboard, context);
  assert.equal(typeof elements.load.listeners.click, 'function', 'dashboard load handler must be registered');
  await elements.load.listeners.click();
  const pageTable = elements.pages.children[0];
  assert.ok(pageTable, 'pages table must render');
  renderPageRows.lastSources = elements.sources.children[0] ? elements.sources.children[0].children[1].children.map(row => row.children.map(cell => cell.textContent)) : [];
  return pageTable.children[1].children.map(row => row.children.map(cell => cell.textContent));
}

(async () => {
  // The dashboard deliberately displays at most 15 pages; render all allowed pages in batches.
  for (let offset = 0; offset < canonicalPages.length; offset += 15) {
    const batch = canonicalPages.slice(offset, offset + 15);
    const rows = batch.map((page, index) => ({
      page, event: 'page_view', event_count: batch.length - index,
      duration_seconds: 0, day: '2026-12-25'
    }));
    const renderedRows = await renderPageRows(rows);
    assert.equal(renderedRows.length, batch.length, 'every page in a test batch must be visible');
    for (const page of batch) {
      const label = labels[page];
      assert.ok(renderedRows.some(row => row[0] === label),
        page + ' must appear in the rendered table with its Arabic label');
      assert.notEqual(label, 'صفحة أخرى', page + ' must not use the fallback label');
    }
  }

  const mergedRows = await renderPageRows([
    { page: '/todo', event: 'page_view', event_count: 3, duration_seconds: 0, day: '2026-12-25' },
    { page: '/todo.html', event: 'page_view', event_count: 4, duration_seconds: 0, day: '2026-12-25' },
    { page: '/todo/', event: 'page_time', event_count: 1, duration_seconds: 120, day: '2026-12-25' },
    { page: '/todo.html', event: 'server_view', event_count: 2, duration_seconds: 0, day: '2026-12-25' },
    { page: '/', event: 'page_view', event_count: 2, duration_seconds: 0, day: '2026-12-25' },
    { page: '/index.html', event: 'page_view', event_count: 5, duration_seconds: 0, day: '2026-12-25' }
  ]);
  const todoRows = mergedRows.filter(row => row[0] === 'قائمة المهام');
  assert.equal(todoRows.length, 1, 'extensionless, .html and trailing-slash routes must merge into one row');
  assert.equal(todoRows[0][1], '٧', 'merged page views must be summed before ranking');
  assert.equal(todoRows[0][2], '٢', 'merged server views must be summed');
  assert.equal(todoRows[0][3], '2 د', 'merged active time must be summed');
  const homeRows = mergedRows.filter(row => row[0] === 'الرئيسية');
  assert.equal(homeRows.length, 1, '/ and /index.html must merge into one row');
  assert.equal(homeRows[0][1], '٧', 'home page views must be summed');
  await renderPageRows(
    [{ page: '/study-planner', event: 'page_view', event_count: 10, duration_seconds: 0, day: '2026-12-25' }],
    [
      { source: 'instagram', medium: 'organic', campaign: 'reel03', page: '/study-planner', event: 'page_view', event_count: 10, duration_seconds: 0 },
      { source: 'instagram', medium: 'organic', campaign: 'reel03', page: '/todo', event: 'page_view', event_count: 10, duration_seconds: 0 },
      { source: 'instagram', medium: 'organic', campaign: 'reel03', page: '/study-planner', event: 'study_plan_create', event_count: 4, duration_seconds: 0 },
      { source: 'instagram', medium: 'organic', campaign: 'reel03', page: '/study-planner', event: 'study_plan_share', event_count: 1, duration_seconds: 0 },
      { source: 'share', medium: 'share', campaign: 'study_plan_card', page: '/todo', event: 'page_view', event_count: 2, duration_seconds: 0 }
    ]
  );
  const sourceRows = renderPageRows.lastSources;
  assert.equal(sourceRows.length, 2, 'campaigns aggregate into one row per source/medium/campaign');
  assert.equal(sourceRows[0][0], 'إنستغرام', 'source label is Arabic');
  assert.equal(sourceRows[0][2], 'reel03');
  assert.equal(sourceRows[0][3], '٢٠', 'views column sums all pages');
  assert.equal(sourceRows[0][4], '٤', 'campaign plan creations are summed');
  assert.equal(sourceRows[0][6], '٤٠٪', 'conversion denominator is study-planner views only (4/10, not 4/20)');
  assert.equal(sourceRows[1][3], '٢', 'non-planner views still show in the views column');
  assert.equal(sourceRows[1][6], '—', 'conversion is an em dash when planner views are zero');
  console.log('Analytics dashboard Arabic labels and normalized page aggregation PASSED');
})().catch(error => { console.error(error); process.exitCode = 1; });

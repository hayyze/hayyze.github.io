'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const original = fs.readFileSync('functions/_middleware.js', 'utf8');
  const importLine = "import { ALLOWED_PAGES, recordUsageEvent } from './api/analytics/collect.js';";
  assert.ok(original.includes(importLine), 'middleware analytics import remains explicit');
  const source = original.replace(importLine, `
    const ALLOWED_PAGES = new Set(['/']);
    globalThis.__analyticsMiddlewarePayloads = [];
    const recordUsageEvent = async (_db, payload) => {
      globalThis.__analyticsMiddlewarePayloads.push(payload);
      return { status: 202 };
    };
  `);
  const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
  const { onRequest } = await import(moduleUrl);

  async function request(url, headers = {}) {
    let scheduled = 0;
    const waits = [];
    const response = await onRequest({
      request: new Request(url, { headers }),
      next: async () => new Response('<!doctype html><title>test</title>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      }),
      env: { USAGE_ANALYTICS: {} },
      waitUntil(promise) { scheduled++; waits.push(promise); }
    });
    await Promise.all(waits);
    return { response, scheduled };
  }

  const baseHeaders = { 'Sec-Fetch-Dest': 'document', 'User-Agent': 'Mozilla/5.0' };
  const allowedKeys = 'utm_source=x&utm_medium=social&utm_campaign=reel03&utm_content=tile&utm_term=study&fbclid=a&igsh=b&igshid=c&gclid=d&ttclid=e';
  const accepted = await request('https://hayyze.pages.dev/?' + allowedKeys, baseHeaders);
  assert.equal(accepted.scheduled, 1, 'All explicitly allowed query keys still permit server_view');
  assert.deepEqual(globalThis.__analyticsMiddlewarePayloads.at(-1), { page: '/', event: 'server_view' }, 'No query key or value enters the stored event');

  const unknown = await request('https://hayyze.pages.dev/?task=private', baseHeaders);
  assert.equal(unknown.scheduled, 0, 'Unapproved query keys suppress server_view');
  const preview = await request('https://abc123.hayyze.pages.dev/', baseHeaders);
  assert.equal(preview.scheduled, 0, 'Preview hostnames never contribute server_view');
  const excluded = await request('https://hayyze.pages.dev/', { ...baseHeaders, Cookie: 'theme=dark; hz_exclude=1' });
  assert.equal(excluded.scheduled, 0, 'hz_exclude=1 suppresses server_view');
  const unexcluded = await request('https://hayyze.pages.dev/', { ...baseHeaders, Cookie: 'theme=dark; hz_exclude=0' });
  assert.equal(unexcluded.scheduled, 1, 'Other cookie values do not suppress server_view');
  const notDocument = await request('https://hayyze.pages.dev/', { 'User-Agent': 'Mozilla/5.0' });
  assert.equal(notDocument.scheduled, 0, 'Requests without Sec-Fetch-Dest=document remain excluded');
  const bot = await request('https://hayyze.pages.dev/', { ...baseHeaders, 'User-Agent': 'Googlebot' });
  assert.equal(bot.scheduled, 0, 'Obvious bots remain excluded');

  console.log('Analytics middleware tests passed: production host, query-key allowlist without values, exclusion cookie, document destination and bot filtering.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

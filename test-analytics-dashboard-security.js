'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

const middleware = fs.readFileSync('functions/_middleware.js', 'utf8');
const headers = fs.readFileSync('_headers', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');
const dashboard = fs.readFileSync('analytics-dashboard.html', 'utf8');

const routes = ['/analytics-dashboard', '/analytics-dashboard.html'];
for (const route of routes) {
    assert.match(middleware, new RegExp("'" + route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'"), route + ' must be recognized by middleware');
    assert.match(middleware, /AUTH_ONLY_PATHS\.has\(pathname\)/, 'Dashboard route must use the auth-only/no-ads bypass');
    assert.match(middleware, /pathname === '\/analytics-dashboard' \|\| pathname === '\/analytics-dashboard\.html'/, 'Both route forms must enter the private dashboard header branch');
    assert.match(middleware, /headers\.set\('Cache-Control', 'no-store'\)/, 'Dashboard responses must be no-store');
    assert.match(middleware, /headers\.set\('Referrer-Policy', 'no-referrer'\)/, 'Dashboard responses must suppress referrers');
    assert.match(middleware, /headers\.delete\('Access-Control-Allow-Origin'\)/, 'Dashboard responses must not expose wildcard CORS');
    assert.match(middleware, /headers\.set\('Content-Security-Policy', dashboardCsp\.policy\)/, 'Dashboard response must use its own strict CSP');
}
const strictScriptPolicy = /script-src\s+'self'(?:\s*;|\s*$)/;
assert.match(dashboard, /http-equiv="Content-Security-Policy"/, 'Dashboard must define its own CSP');
const csp = dashboard.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] || '';
assert.match(csp, strictScriptPolicy, 'Dashboard CSP must restrict scripts to self');
assert.doesNotMatch(csp, /https:|unsafe-eval/, 'Dashboard CSP must not allow https: or unsafe-eval');

for (const route of routes) {
    const block = headers.split(route + '\\n')[1]?.split(/\\n\\n|$/)[0] || '';
    assert.match(block, /Cache-Control: no-store/, route + ' _headers must set no-store');
    assert.match(block, /Referrer-Policy: no-referrer/, route + ' _headers must set no-referrer');
    assert.match(block, /X-Robots-Tag: noindex, nofollow, noarchive/, route + ' _headers must prevent indexing');
}

assert.match(serviceWorker, /pathname === '\/analytics-dashboard' \|\| pathname === '\/analytics-dashboard\.html'/, 'Both dashboard routes must bypass Service Worker caching');
assert.match(serviceWorker, /pathname\.startsWith\('\/api\/analytics\/'\)/, 'Analytics API responses must bypass Service Worker caching');
assert.match(serviceWorker, /if \(isDocument\) return/, 'Live HTML must not overwrite precached shells');

console.log('Private analytics dashboard route security checks passed.');

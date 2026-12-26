'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

const middleware = fs.readFileSync('functions/_middleware.js', 'utf8');
const headers = fs.readFileSync('_headers', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');
const dashboard = fs.readFileSync('analytics-dashboard.html', 'utf8');

const routes = ['/analytics-dashboard', '/analytics-dashboard.html'];
const authPaths = middleware.match(/const AUTH_ONLY_PATHS = new Set\(\[([\s\S]*?)\]\);/)?.[1] || '';
for (const route of routes) {
    assert.ok(authPaths.includes("'" + route + "'"), route + ' must be in AUTH_ONLY_PATHS');
}
assert.ok(
    middleware.includes("if (pathname === '/analytics-dashboard' || pathname === '/analytics-dashboard.html') {"),
    'Both route forms must enter the private dashboard header branch'
);
assert.match(middleware, /headers\.set\('Cache-Control', 'no-store'\)/, 'Dashboard responses must be no-store');
assert.match(middleware, /headers\.set\('Referrer-Policy', 'no-referrer'\)/, 'Dashboard responses must suppress referrers');
assert.match(middleware, /headers\.delete\('Access-Control-Allow-Origin'\)/, 'Dashboard responses must not expose CORS headers');
assert.match(middleware, /headers\.set\('Content-Security-Policy', dashboardCsp\.policy\)/, 'Dashboard response must use its own strict CSP');

const csp = dashboard.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] || '';
assert.ok(csp, 'Dashboard must define its own CSP');
assert.match(csp, /(?:^|;)\s*script-src\s+'self'(?:\s|;|$)/, 'Dashboard CSP must restrict scripts to self');
assert.doesNotMatch(csp, /https:|unsafe-eval/, 'Dashboard CSP must not allow https: or unsafe-eval');

const headerLines = headers.split(/\r?\n/);
for (const route of routes) {
    const routeIndex = headerLines.indexOf(route);
    assert.notEqual(routeIndex, -1, route + ' must have an exact _headers block');
    const block = [];
    for (let i = routeIndex + 1; i < headerLines.length && headerLines[i].trim(); i++) block.push(headerLines[i]);
    const text = block.join('\n');
    assert.match(text, /Cache-Control: no-store/, route + ' _headers must set no-store');
    assert.match(text, /Referrer-Policy: no-referrer/, route + ' _headers must set no-referrer');
    assert.match(text, /X-Robots-Tag: noindex, nofollow, noarchive/, route + ' _headers must prevent indexing');
}

assert.ok(
    serviceWorker.includes("if (pathname === '/analytics-dashboard' || pathname === '/analytics-dashboard.html' ||"),
    'Both dashboard routes must bypass Service Worker caching'
);
assert.ok(serviceWorker.includes("pathname.startsWith('/api/analytics/')"), 'Analytics API responses must bypass Service Worker caching');
assert.match(serviceWorker, /if \(isDocument\) return/, 'Live HTML must not overwrite precached shells');

console.log('Private analytics dashboard route security checks passed.');

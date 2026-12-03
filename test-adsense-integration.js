'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

const middleware = fs.readFileSync('functions/_middleware.js', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');
const adsTxt = fs.readFileSync('ads.txt', 'utf8');
const homepage = fs.readFileSync('index.html', 'utf8');

assert.match(middleware, /crypto\.getRandomValues/, 'CSP nonce must be generated cryptographically per response');
assert.match(middleware, /'strict-dynamic'/, 'AdSense CSP must use strict-dynamic');
assert.match(middleware, /'nonce-" \+ nonce \+ "'/, 'CSP must bind its policy to the response nonce');
assert.match(middleware, /element\.setAttribute\('nonce', nonce\)/, 'Every page script must receive the matching nonce');
assert.match(middleware, /headers\.set\('Content-Security-Policy'/, 'The combined CSP must be sent as a single HTTP response header');
assert.match(middleware, /X-Hayyiz-Offline-CSP/, 'Middleware must expose the static CSP for offline cache reconstruction');
assert.match(middleware, /X-Hayyiz-Offline-Shell/, 'Middleware must support clean precache requests');
assert.match(middleware, /GLOBAL_STATIC_CSP/, 'Middleware must retain the static global CSP from _headers');
assert.match(middleware, /X-Content-Type-Options', 'nosniff'/, 'Middleware must preserve nosniff');
assert.match(middleware, /Referrer-Policy', 'strict-origin-when-cross-origin'/, 'Middleware must preserve Referrer-Policy');
assert.match(middleware, /X-Frame-Options', 'DENY'/, 'Middleware must preserve frame protection');
assert.match(middleware, /Strict-Transport-Security', 'max-age=31536000'/, 'Middleware must preserve HSTS');
assert.match(middleware, /Permissions-Policy', 'camera=\(\), microphone=\(\), geolocation=\(\)'/, 'Middleware must preserve Permissions-Policy');
assert.match(middleware, /X-Robots-Tag', 'noindex'/, 'Preview deployments must remain noindex');
assert.match(middleware, /AUTH_ONLY_PATHS/, 'Password recovery pages must be excluded from ads');
assert.match(middleware, /\.on\('script'/, 'Middleware must nonce existing page scripts');
assert.doesNotMatch(middleware, /\.append\(adsScript/, 'Middleware must not inject ad markup as raw HTML');

const common = fs.readFileSync('common.js', 'utf8');
assert.match(common, /ca-pub-2025962823813270/, 'Common loader must use the supplied publisher ID');
assert.match(homepage, /<meta name="google-adsense-account" content="ca-pub-2025962823813270">/, 'Homepage must expose the AdSense publisher verification meta tag');
assert.ok(common.includes("loader.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2025962823813270';"), 'AdSense script URL must be a fixed publisher URL');
assert.match(common, /loader\.async = true/, 'AdSense loader must be asynchronous');
assert.match(common, /loader\.crossOrigin = 'anonymous'/, 'AdSense loader must use anonymous CORS');
assert.match(common, /loader\.nonce = nonce/, 'AdSense script must inherit the page nonce');
assert.match(common, /window\.location\.hostname !== 'hayyze\.pages\.dev'/, 'Ads must load only on the production hostname');
assert.match(common, /document\.head\.appendChild\(loader\)/, 'AdSense loader must be attached to the document head');

assert.match(serviceWorker, /heez-v1\.11\.17/, 'Service Worker cache must be versioned for the offline-shell migration');
assert.ok(serviceWorker.includes("X-Hayyiz-Offline-Shell"), 'Precached HTML must bypass nonce and ad injection');
assert.ok(serviceWorker.includes("offlineDocumentCopy"), 'Live document responses must be sanitized before caching');
assert.ok(serviceWorker.includes("adsbygoogle\\.js"), 'The AdSense loader-removal expression must target the adsbygoogle script');
assert.ok(serviceWorker.includes("headers.set('Content-Security-Policy', offlineCsp)"), 'Offline HTML must use its static CSP');
assert.ok(serviceWorker.includes("nonce\\s*="), 'Per-response script nonces must be removed from offline HTML');

assert.equal(
    adsTxt.trim(),
    'google.com, pub-2025962823813270, DIRECT, f08c47fec0942fa0',
    'ads.txt must declare the supplied publisher ID'
);

console.log('AdSense and offline Service Worker checks passed.');

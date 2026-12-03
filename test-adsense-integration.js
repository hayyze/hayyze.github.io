'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const middleware = fs.readFileSync('functions/_middleware.js', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');
const adsTxt = fs.readFileSync('ads.txt', 'utf8');

assert.match(middleware, /ca-pub-2025962823813270/, 'AdSense publisher ID must match the supplied code');
assert.match(middleware, /crypto\.getRandomValues/, 'CSP nonce must be generated cryptographically per response');
assert.match(middleware, /'strict-dynamic'/, 'AdSense CSP must use strict-dynamic');
assert.match(middleware, /'nonce-" \+ nonce \+ "'/, 'CSP must bind its policy to the response nonce');
assert.match(middleware, /element\.setAttribute\('nonce', nonce\)/, 'Every page script must receive the matching nonce');
assert.match(middleware, /element\.append\(adsScript, \{ html: true \}\)/, 'AdSense loader must be injected inside head');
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
assert.match(middleware, /url\.hostname === 'hayyze\.pages\.dev'/, 'Ads must only load on the production Pages hostname');

assert.match(serviceWorker, /heez-v1\.11\.16/, 'Service Worker cache must be versioned for the offline-shell migration');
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

// Evaluate the actual Service Worker helpers in an isolated Node context.
const listeners = new Map();
const sandbox = {
    self: {
        location: { href: 'https://hayyze.pages.dev/sw.js' },
        addEventListener(type, listener) { listeners.set(type, listener); }
    },
    URL,
    Request,
    Response,
    Headers,
    Uint8Array,
    console,
    caches: {},
    fetch
};
vm.runInNewContext(
    serviceWorker + '\nglobalThis.__hayyizTest = { offlineDocumentCopy, precacheRequest };',
    sandbox
);

(async () => {
    const request = sandbox.__hayyizTest.precacheRequest('./index.html');
    assert.equal(request.headers.get('X-Hayyiz-Offline-Shell'), '1', 'HTML precache request must bypass live AdSense injection');
    assert.equal(sandbox.__hayyizTest.precacheRequest('./style.css').headers.has('X-Hayyiz-Offline-Shell'), false, 'Static assets must not receive the HTML bypass header');

    const baseCsp = "default-src 'self'; script-src 'self' 'sha256-static'";
    const liveCsp = "default-src 'self'; script-src 'self' 'nonce-old' 'strict-dynamic' https:";
    const liveHtml = '<!doctype html><html><head>' +
        '<script async nonce="old" src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2025962823813270"></script>' +
        '<script nonce="old">window.hayyizShellReady = true;</script>' +
        '</head><body>Hayyiz</body></html>';

    const liveResponse = new Response(liveHtml, {
        headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Security-Policy': liveCsp,
            'X-Hayyiz-Offline-CSP': baseCsp
        }
    });
    const offline = await sandbox.__hayyizTest.offlineDocumentCopy(liveResponse);
    assert.ok(offline, 'A live document with the offline CSP must yield a cacheable shell');
    const offlineHtml = await offline.text();

    assert.equal(offline.headers.get('Content-Security-Policy'), baseCsp, 'Offline shell must restore the static CSP');
    assert.equal(offline.headers.has('X-Hayyiz-Offline-CSP'), false, 'Internal CSP metadata must not be cached');
    assert.doesNotMatch(offlineHtml, /adsbygoogle\.js/, 'Offline shell must not retain AdSense loader');
    assert.doesNotMatch(offlineHtml, /\bnonce\s*=/, 'Offline shell must not retain stale script nonces');
    assert.match(offlineHtml, /window\.hayyizShellReady = true/, 'Offline shell must preserve the page scripts');

    assert.equal(await sandbox.__hayyizTest.offlineDocumentCopy(new Response('<html></html>')), null, 'Documents without the offline CSP must not be cached');
    console.log('AdSense and offline Service Worker checks passed.');
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});

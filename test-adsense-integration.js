'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

const middleware = fs.readFileSync('functions/_middleware.js', 'utf8');
const adsTxt = fs.readFileSync('ads.txt', 'utf8');

assert.match(middleware, /ca-pub-2025962823813270/, 'AdSense publisher ID must match the supplied code');
assert.match(middleware, /crypto\\.getRandomValues/, 'CSP nonce must be generated cryptographically per response');
assert.match(middleware, /'strict-dynamic'/, 'AdSense CSP must use strict-dynamic');
assert.match(middleware, /'nonce-\\s*"?\\s*\\+ nonce/, 'CSP must bind its policy to the response nonce');
assert.match(middleware, /element\\.setAttribute\\('nonce', nonce\\)/, 'Every page script must receive the matching nonce');
assert.match(middleware, /element\\.append\\(adsScript, \\{ html: true \\}\\)/, 'AdSense loader must be injected inside head');
assert.match(middleware, /headers\\.append\\('Content-Security-Policy'/, 'The strict CSP must be sent as an HTTP response header');
assert.match(middleware, /AUTH_ONLY_PATHS/, 'Password recovery pages must be excluded from ads');
assert.match(middleware, /url\\.hostname === 'hayyze\\.pages\\.dev'/, 'Ads must only load on the production Pages hostname');

assert.equal(
    adsTxt.trim(),
    'google.com, pub-2025962823813270, DIRECT, f08c47fec0942fa0',
    'ads.txt must declare the supplied publisher ID'
);

console.log('AdSense integration checks passed.');

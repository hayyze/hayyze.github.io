const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = __dirname;
const draw = fs.readFileSync(path.join(root, 'draw.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const corePath = path.join(root, 'pdf.min.mjs');
const workerPath = path.join(root, 'pdf.worker.min.mjs');
const core = fs.readFileSync(corePath, 'utf8');
const worker = fs.readFileSync(workerPath, 'utf8');
const cspMatch = draw.match(/<meta\s+http-equiv=["']Content-Security-Policy["']\s+content=["']([\s\S]*?)["']\s*\/?>/i);
const csp = cspMatch?.[1] || '';

assert.match(draw, /PDFJS_VERSION\s*=\s*['"]6\.4\.299['"]/, 'the vendored PDF.js release must be pinned');
assert.match(draw, /PDFJS_LOCAL_SRC\s*=\s*['"]\.\/pdf\.min\.mjs['"]/, 'the local core must use the ESM artifact');
assert.match(draw, /PDFJS_LOCAL_WORKER\s*=\s*['"]\.\/pdf\.worker\.min\.mjs['"]/, 'the local worker must use the ESM artifact');
assert.match(draw, /import\s*\(\s*PDFJS_LOCAL_SRC\s*\)/, 'the local core must be loaded as an ES module');
assert.match(draw, /GlobalWorkerOptions\.workerSrc\s*=\s*PDFJS_LOCAL_WORKER/, 'core and worker must always use the same-origin local pair');
assert.match(draw, /pdfjsModule\.version\s*!==\s*PDFJS_VERSION/, 'runtime must reject a mismatched core version');
assert.match(draw, /disableAutoFetch\s*:\s*true/, 'PDF prefetching remains disabled');
assert.match(draw, /disableStream\s*:\s*true/, 'PDF streaming remains disabled when auto-fetch is disabled');
assert.equal((draw.match(/\.getDocument\s*\(/g) || []).length, 1, 'the local runtime has one document-loading path');
assert.doesNotMatch(draw, /PDFJS_CDN|cdn\.jsdelivr\.net|isEvalSupported\s*:|enableScripting\s*:|disableScripting\s*:/i, 'no CDN or unsupported legacy getDocument flags remain');
assert.doesNotMatch(csp, /cdn\.jsdelivr\.net/i, 'draw CSP no longer authorizes jsDelivr');
assert.match(csp, /worker-src\s+['"]?self['"]?\s+blob:/i, 'workers are restricted to same-origin and blob URLs');

assert.match(sw, /const\s+CACHE_NAME\s*=\s*['"]heez-v1\.11\.19['"]/, 'the Service Worker cache version is bumped');
assert.match(sw, /['"]\.\/pdf\.min\.mjs['"]/, 'Service Worker precaches the local core');
assert.match(sw, /['"]\.\/pdf\.worker\.min\.mjs['"]/, 'Service Worker precaches the local worker');
assert.doesNotMatch(sw, /pdf\.min\.js|pdf\.worker\.min\.js/, 'Service Worker no longer references classic vulnerable filenames');

assert.match(core, /6\.4\.299/, 'vendored legacy core must be PDF.js 6.4.299');
assert.match(worker, /6\.4\.299/, 'vendored legacy worker must be PDF.js 6.4.299');
assert.equal(fs.statSync(corePath).size, 523774, 'legacy core bytes must match the verified release artifact');
assert.equal(fs.statSync(workerPath).size, 1321307, 'legacy worker bytes must match the verified release artifact');
assert.ok(fs.existsSync(path.join(root, 'pdfjs.LICENSE.txt')), 'PDF.js Apache-2.0 licence must be present');
assert.ok(!fs.existsSync(path.join(root, 'pdf.min.js')), 'vulnerable classic core must be removed');
assert.ok(!fs.existsSync(path.join(root, 'pdf.worker.min.js')), 'vulnerable classic worker must be removed');

const faLink = draw.match(/<link\b(?=[^>]*cdnjs\.cloudflare\.com\/ajax\/libs\/font-awesome)[^>]*>/i)?.[0] || '';
assert.match(faLink, /integrity\s*=\s*["']sha384-iw3OoTErCYJJB9mCa8LNS2hbsQ7M3C0EpIsO\/H5+EGAkPGc6rk+V8i04oW\/K5xq0["']/i, 'cdnjs CSS integrity remains pinned');
assert.match(faLink, /crossorigin\s*=\s*["']anonymous["']/i, 'cdnjs CSS uses anonymous CORS for SRI');
console.log('PDF.js legacy ESM security/offline regression checks passed.');

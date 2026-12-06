const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = __dirname;
const draw = fs.readFileSync(path.join(root, 'draw.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

assert.ok(draw.includes("PDFJS_CDN_VERSION = '6.4.299'"), 'CDN release must match vendored release');
assert.ok(draw.includes("PDFJS_LOCAL_SRC = './pdf.min.mjs'"), 'local core must be ESM');
assert.ok(draw.includes("PDFJS_LOCAL_WORKER = './pdf.worker.min.mjs'"), 'local worker must be ESM');
assert.ok(draw.includes('import(PDFJS_CDN_SRC)'), 'CDN core must use dynamic import');
assert.ok(draw.includes('import(PDFJS_LOCAL_SRC)'), 'offline core must use dynamic import');
assert.ok(draw.includes('workerSrc = useLocalWorker\n                ? PDFJS_LOCAL_WORKER\n                : PDFJS_CDN_WORKER'), 'core and worker must use matching origins');
assert.ok(draw.includes('isEvalSupported: false'), 'eval support must remain disabled');
assert.ok(draw.includes('enableScripting: false'), 'PDF scripting must remain disabled');
assert.ok(draw.includes('disableScripting: true'), 'PDF JavaScript must remain explicitly disabled');
assert.equal(draw.split('.getDocument(').length - 1, 2, 'initial and retry getDocument calls are both expected');
assert.ok(draw.includes('Object.assign({}, getDocParams'), 'worker retry must preserve hardened params');
assert.ok(!draw.includes('loadScript('), 'PDF.js fallback must not use a classic script loader');

assert.ok(sw.includes("'./pdf.min.mjs'"), 'service worker must precache local core');
assert.ok(sw.includes("'./pdf.worker.min.mjs'"), 'service worker must precache local worker');
assert.ok(!sw.includes('pdf.min' + '.js'), 'service worker must not precache classic core');
assert.ok(!sw.includes('pdf.worker.min' + '.js'), 'service worker must not precache classic worker');
assert.ok(sw.includes("const CACHE_NAME = 'heez-v1.11.19'"), 'service worker cache version must be bumped');

assert.ok(fs.existsSync(path.join(root, 'pdf.min.mjs')), 'vendored PDF.js core must exist');
assert.ok(fs.existsSync(path.join(root, 'pdf.worker.min.mjs')), 'vendored PDF.js worker must exist');
assert.ok(fs.existsSync(path.join(root, 'pdfjs.LICENSE.txt')), 'PDF.js Apache-2.0 licence must be present');
assert.ok(!fs.existsSync(path.join(root, 'pdf.min' + '.js')), 'vulnerable classic core must be removed');
assert.ok(!fs.existsSync(path.join(root, 'pdf.worker.min' + '.js')), 'vulnerable classic worker must be removed');

assert.ok(draw.includes('integrity="sha384-iw3OoTErCYJJB9mCa8LNS2hbsQ7M3C0EpIsO/H5+EGAkPGc6rk+V8i04oW/K5xq0" crossorigin="anonymous"'), 'cdnjs CSS must have verified SRI and CORS');
const updatedInlineHash = "'sha256-lYopE3L388HjIFFXS0hMip/bKN2dd/z3gC/8gm3WS8Y='";
assert.equal(draw.split(updatedInlineHash).length - 1, 2, 'updated inline script hash must be in script-src and script-src-elem');
console.log('PDF.js ESM security/offline regression checks passed.');

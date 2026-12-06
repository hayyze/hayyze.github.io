const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = __dirname;
const draw = fs.readFileSync(path.join(root, 'draw.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

assert.match(draw, /PDFJS_CDN_VERSION\\s*=\\s*'6\\.4\\.299'/, 'CDN release must match vendored release');
assert.match(draw, /PDFJS_LOCAL_SRC\\s*=\\s*'\\.\\/pdf\\.min\\.mjs'/, 'local core must be ESM');
assert.match(draw, /PDFJS_LOCAL_WORKER\\s*=\\s*'\\.\\/pdf\\.worker\\.min\\.mjs'/, 'local worker must be ESM');
assert.match(draw, /import\\(PDFJS_CDN_SRC\\)/, 'CDN core must use dynamic import');
assert.match(draw, /import\\(PDFJS_LOCAL_SRC\\)/, 'local core must use dynamic import');
assert.match(draw, /GlobalWorkerOptions\\.workerSrc\\s*=\\s*useLocalWorker\\s*\\?\\s*PDFJS_LOCAL_WORKER\\s*:\\s*PDFJS_CDN_WORKER/, 'core and worker must use matching origins');
assert.match(draw, /isEvalSupported:\\s*false/, 'eval support must remain disabled');
assert.match(draw, /enableScripting:\\s*false/, 'PDF scripting must remain disabled');
assert.match(draw, /disableScripting:\\s*true/, 'PDF JavaScript must remain explicitly disabled');
assert.equal((draw.match(/\\.getDocument\\(/g) || []).length, 2, 'initial and retry getDocument calls are both expected');
assert.match(draw, /const retryParams\\s*=\\s*Object\\.assign\\(\\{\\},\\s*getDocParams/, 'retry must preserve hardened params');

assert.match(sw, /\\.\\/pdf\\.min\\.mjs/);
assert.match(sw, /\\.\\/pdf\\.worker\\.min\\.mjs/);
assert.ok(!sw.includes('pdf.min' + '.js'), 'service worker must not precache classic core');
assert.ok(!sw.includes('pdf.worker.min' + '.js'), 'service worker must not precache classic worker');
assert.match(sw, /heez-v1\\.11\\.19/, 'service worker cache version must be bumped');

assert.ok(fs.existsSync(path.join(root, 'pdf.min.mjs')), 'vendored PDF.js core must exist');
assert.ok(fs.existsSync(path.join(root, 'pdf.worker.min.mjs')), 'vendored PDF.js worker must exist');
assert.ok(fs.existsSync(path.join(root, 'pdfjs.LICENSE.txt')), 'PDF.js Apache-2.0 licence must be present');
assert.ok(!fs.existsSync(path.join(root, 'pdf.min' + '.js')), 'vulnerable classic core must be removed');
assert.ok(!fs.existsSync(path.join(root, 'pdf.worker.min' + '.js')), 'vulnerable classic worker must be removed');

assert.match(draw, /cdnjs\\.cloudflare\\.com\\/ajax\\/libs\\/font-awesome\\/6\\.4\\.0\\/css\\/all\\.min\\.css[^>]*integrity="sha384-iw3OoTErCYJJB9mCa8LNS2hbsQ7M3C0EpIsO\\/H5\\+EGAkPGc6rk\\+V8i04oW\\/K5xq0"[^>]*crossorigin="anonymous"/, 'cdnjs CSS link must have verified SRI and CORS');
console.log('PDF.js ESM security/offline regression checks passed.');

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const ORIGIN = 'https://hayyze.pages.dev';
const htmlFiles = fs.readdirSync('.').filter(file => file.endsWith('.html') && file !== '404.html' && !file.startsWith('google'));

for (const file of htmlFiles) {
    const html = fs.readFileSync(file, 'utf8');
    const canonicalTags = [...html.matchAll(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/gi)];
    const ogTags = [...html.matchAll(/<meta\b[^>]*property=["']og:url["'][^>]*content=["']([^"']+)["'][^>]*>/gi)];
    assert.equal(canonicalTags.length, 1, file + ': expected exactly one canonical tag');
    assert.equal(ogTags.length, 1, file + ': expected exactly one og:url tag');
    const cleanPath = file === 'index.html' ? '/' : '/' + file.replace(/\.html$/i, '');
    const expected = ORIGIN + cleanPath;
    assert.equal(canonicalTags[0][1], expected, file + ': canonical must use the Cloudflare clean URL');
    assert.equal(ogTags[0][1], expected, file + ': og:url must match canonical');
}

const sitemap = fs.readFileSync('sitemap.xml', 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
assert.ok(urls.length > 0, 'sitemap.xml must contain URLs');
assert.equal(new Set(urls).size, urls.length, 'sitemap.xml must not contain duplicate URLs');

for (const value of urls) {
    const url = new URL(value);
    assert.equal(url.origin, ORIGIN, 'sitemap URL must use production origin');
    assert.equal(url.search, '', 'sitemap URL must not contain a query');
    assert.equal(url.hash, '', 'sitemap URL must not contain a fragment');
    assert.ok(!url.pathname.endsWith('.html'), 'sitemap must use Cloudflare clean URLs: ' + value);
    const relative = url.pathname === '/' ? 'index.html' : url.pathname.slice(1) + '.html';
    assert.ok(fs.existsSync(path.resolve(relative)), 'sitemap URL must resolve to an HTML source file: ' + value);
}

const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
assert.equal(manifest.lang, 'ar');
assert.equal(manifest.dir, 'rtl');
assert.ok(manifest.start_url && manifest.scope);
for (const icon of manifest.icons || []) {
    const iconPath = path.resolve('.' + icon.src);
    assert.ok(fs.existsSync(iconPath), 'manifest icon must exist: ' + icon.src);
}
for (const shortcut of manifest.shortcuts || []) {
    assert.ok(shortcut.url, 'PWA shortcut must have a URL');
}
const sw = fs.readFileSync('sw.js', 'utf8');
const common = fs.readFileSync('common.js', 'utf8');
assert.match(sw, /manifest\.webmanifest/, 'Service Worker must precache the existing manifest');
assert.match(common, /serviceWorker\.register\(['"]\.\/sw\.js['"]\)/, 'existing Service Worker registration must remain present');

assert.ok(fs.existsSync('404.html'), 'Cloudflare Pages requires a root 404.html to disable SPA fallback');
const notFound = fs.readFileSync('404.html', 'utf8');
assert.match(notFound, /الصفحة غير موجودة/);
assert.match(notFound, /noindex, nofollow/);

console.log('PASS: canonical and og:url consistency across ' + htmlFiles.length + ' HTML pages.');
console.log('PASS: sitemap.xml contains ' + urls.length + ' unique clean URLs mapped to existing HTML files.');
console.log('PASS: manifest.webmanifest JSON, icon paths, shortcuts, and Service Worker references.');
console.log('PASS: Arabic root 404.html exists and is marked noindex.');

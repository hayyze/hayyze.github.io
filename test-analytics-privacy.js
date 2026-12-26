const fs=require('node:fs');
const assert=require('node:assert/strict');
const pages=fs.readdirSync('.').filter(name=>name.endsWith('.html'));
const forbidden=[['gt','ag'].join(''),['google','-analytics'].join(''),['googletag','manager'].join('')];
assert.equal(fs.existsSync('analytics.js'),false,'The former third-party analytics loader is deleted');
for(const file of pages){
 const html=fs.readFileSync(file,'utf8');
 assert.doesNotMatch(html,/analytics\.js/i,file+' must not load the removed analytics entry point');
 for(const token of forbidden)assert.equal(html.toLowerCase().includes(token),false,file+' must not contain third-party analytics references');
}
const sw=fs.readFileSync('sw.js','utf8');
assert.doesNotMatch(sw,/analytics\.js/i,'The service worker no longer precaches the removed script');
assert.match(sw,/heez-v1\.11\.23/,'The service-worker cache version is advanced');
const privacy=fs.readFileSync('privacy.html','utf8');
assert.doesNotMatch(privacy,/Google Analytics|hayyiz-analytics-consent-v1|hayyiz-analytics-preferences/);
assert.match(privacy,/server_view/);
assert.match(privacy,/page_time/);
const index=fs.readFileSync('index.html','utf8');
assert.match(index,/name="google-site-verification"/,'Search Console meta verification remains present');
assert.match(fs.readFileSync('google0a782fcea85d8e7e.html','utf8'),/google-site-verification:/,'Search Console HTML verification file remains present');
const middleware=fs.readFileSync('functions/_middleware.js','utf8');
assert.match(middleware,/event:\s*'server_view'/,'Server-side page counting remains wired to the internal collector');
const collector=fs.readFileSync('functions/api/analytics/collect.js','utf8');
assert.match(collector,/ALLOWED_EVENTS/,'The internal D1 collector remains present');
console.log('Third-party analytics removal and internal counter preservation checks passed.');

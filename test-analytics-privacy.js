const fs=require('node:fs');
const assert=require('node:assert/strict');
const pages=fs.readdirSync('.').filter(name=>name.endsWith('.html'));
const trackedPages=['contact.html','blog.html','game.html','blog-2.html','gpa.html','blog-5.html','about.html','blog-4.html','blog-8.html','todo.html','blog-7.html','index.html','habits.html','blog-1.html','blog-6.html','blog-3.html','founder.html','blog-9.html','blog-11.html','notes.html','blog-12.html','blog-10.html','blog-16.html','draw.html','pomodoro.html','blog-14.html','weighted.html','blog-13.html','privacy.html','blog-15.html','secondary.html','university.html','cumulative.html','calculator.html','intermediate.html','study-planner.html','first-secondary.html','required-score.html','third-secondary.html','second-secondary.html','third-intermediate.html','first-intermediate.html','second-intermediate.html','assistant.html','subject.html','workspaces.html'];
const forbidden=[['gt','ag'].join(''),['google','-analytics'].join(''),['googletag','manager'].join(''),['analytics','.google.com'].join('')];
assert.equal(fs.existsSync('analytics.js'),false,'The former third-party analytics loader is deleted');
for(const file of pages){
 const html=fs.readFileSync(file,'utf8');
 assert.doesNotMatch(html,/<script\b[^>]*\bsrc=["'](?:\.\/)?analytics\.js["']/i,file+' must not load the removed analytics entry point');
 for(const token of forbidden)assert.equal(html.toLowerCase().includes(token),false,file+' must not contain third-party analytics references');
}
for(const file of trackedPages)assert.match(fs.readFileSync(file,'utf8'),/usage-analytics\.js/,file+' keeps the first-party collector loaded');
for(const file of ['assistant.html','subject.html','workspaces.html']){
 const html=fs.readFileSync(file,'utf8');
 assert.match(html,/<script\b[^>]*src=["']usage-analytics\.js["'][^>]*defer/i,file+' loads the first-party collector deferred');
 const csp=html.match(/<meta\s+http-equiv=["']Content-Security-Policy["']\s+content=["']([\s\S]*?)["']\s*\/?>/i)?.[1]||'';
 assert.match(csp,/script-src(?:-elem)?[^;]*'self'/i,file+' CSP permits the same-origin analytics script');
 assert.match(csp,/connect-src[^;]*'self'/i,file+' CSP permits the same-origin collection endpoint');
}
const sw=fs.readFileSync('sw.js','utf8');
assert.doesNotMatch(sw,/['"]\.\/analytics\.js['"]/i,'The service worker no longer precaches the removed script');
assert.match(sw,/heez-v1\.11\.33/,'The service-worker cache version is advanced');
const privacy=fs.readFileSync('privacy.html','utf8');
assert.doesNotMatch(privacy,/Google Analytics|hayyiz-analytics-consent-v1|hayyiz-analytics-preferences/);
assert.match(privacy,/server_view/);
assert.match(privacy,/page_time/);
assert.match(privacy,/utm_source/,'Privacy page discloses campaign-tag attribution');
assert.match(privacy,/sessionStorage/,'Privacy page discloses session-only attribution storage');
assert.match(privacy,/hz_exclude=1/,'Privacy page discloses the opt-out preference cookie');
assert.match(privacy,/أعداد مجمعة لمشاهدات الصفحات وإنشاء خطط المذاكرة ومشاركتها/,'Privacy policy discloses the country-counted event categories');
assert.match(privacy,/رمز الدولة التقريبي الذي توفره Cloudflare/,'Privacy policy identifies approximate Cloudflare country codes');
assert.match(privacy,/ولا تُربط بصفحة محددة أو حملة/,'Country counts are explicitly separated from page and campaign attribution');
assert.match(privacy,/تُحذف سجلات الدول الأقدم من 90 يومًا عند عرض تقرير الإدارة/,'Privacy policy discloses country-row retention and report-time deletion');
assert.doesNotMatch(privacy,/تُحذف سجلات الدول الأقدم من 90 يومًا عند عرض تقرير الإدارة \(90 يوماً\)/,'Country retention period is not repeated in parentheses');
assert.match(privacy,/privacy-analytics-controls\.js/,'Public privacy page loads the external opt-out controls');
assert.match(privacy,/id="privacy-exclude-device"/,'Visitors can exclude this browser without an admin token');
assert.match(privacy,/id="privacy-include-device"/,'Visitors can undo the exclusion without an admin token');

assert.match(privacy,/توقيت الرياض/,'Privacy page discloses Riyadh-time analytics dates');
assert.match(privacy,/HMAC-SHA-256/,'Privacy policy discloses the separate admin abuse limiter pseudonym');
assert.match(sw,/'\.\/study-plan-share-image\.js'/,'Service worker precaches the plan share card module');
const index=fs.readFileSync('index.html','utf8');
assert.match(index,/name="google-site-verification"/,'Search Console meta verification remains present');
assert.match(fs.readFileSync('google0a782fcea85d8e7e.html','utf8'),/google-site-verification:/,'Search Console HTML verification file remains present');
const middleware=fs.readFileSync('functions/_middleware.js','utf8');
assert.match(middleware,/event:\s*'server_view'/,'Server-side page counting remains wired to the internal collector');
const collector=fs.readFileSync('functions/api/analytics/collect.js','utf8');
const sourceFiles=[];
function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){if(entry.name==='.git'||entry.name==='node_modules')continue;const full=require('node:path').join(dir,entry.name);if(entry.isDirectory())walk(full);else if(/\.(html|js|cjs|css|md|json|yml|yaml|txt|sql|toml)$/.test(entry.name))sourceFiles.push(full);}}
walk('.');
if(fs.existsSync('_headers'))sourceFiles.push('_headers');
for(const file of sourceFiles){const source=fs.readFileSync(file,'utf8').toLowerCase();for(const token of forbidden)assert.equal(source.includes(token),false,file+' contains a removed third-party analytics identifier');}
assert.equal(sourceFiles.some(file=>fs.readFileSync(file,'utf8').includes(['G','-F94Z3H2D3S'].join(''))),false,'The old measurement ID is absent');
assert.match(collector,/ALLOWED_EVENTS/,'The internal D1 collector remains present');
console.log('Third-party analytics removal and internal counter preservation checks passed.');

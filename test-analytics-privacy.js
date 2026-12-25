const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const analytics = fs.readFileSync('analytics.js','utf8');
const common = fs.readFileSync('common.js','utf8');
function device(href='https://hayyze.pages.dev/pomodoro.html', options={}) {
    const scripts=[], timers=[], listeners={}, headNodes=[], cookieWrites=[];
    const byId=new Map();
    function makeElement(tag) {
        const node={tagName:String(tag).toUpperCase(),children:[],listeners:{},dataset:{},textContent:'',className:'',type:'',parentNode:null,
            setAttribute(){},
            addEventListener(name,fn){(this.listeners[name]||(this.listeners[name]=[])).push(fn);},
            appendChild(child){this.children.push(child);child.parentNode=this;return child;},
            append(...children){children.forEach(child=>this.appendChild(child));},
            remove(){if(this.id)byId.delete(this.id);if(this.parentNode){const i=this.parentNode.children.indexOf(this);if(i>=0)this.parentNode.children.splice(i,1);}},
            click(){(this.listeners.click||[]).forEach(fn=>fn());}
        };
        Object.defineProperty(node,'id',{get(){return this._id||'';},set(value){if(this._id)byId.delete(this._id);this._id=value;if(value)byId.set(value,this);}});
        return node;
    }
    const body=makeElement('body');
    const head=makeElement('head');
    head.appendChild=function(node){this.children.push(node);node.parentNode=this;if(node.tagName==='SCRIPT')scripts.push(node);else headNodes.push(node);return node;};
    const document={title:'عنوان الصفحة الثابت',referrer:options.referrer||'https://hayyze.pages.dev/notes.html?title=PRIVATE&taskId=PRIVATE_ID#PRIVATE',
        readyState:'complete',body,head,createElement:makeElement,addEventListener(){},
        getElementById(id){
            function attached(node) {
                if (!node) return false;
                if (node.id === id) return true;
                return (node.children || []).some(attached);
            }
            return attached(body) || attached(head) ? (byId.get(id)||null) : null;
        },
        querySelectorAll(){return [];},
        cookieWrites,_cookie:options.cookie||'',
        get cookie(){return this._cookie;},set cookie(value){this.cookieWrites.push(String(value));}};
    const c=vm.createContext({console,Date,URL,URLSearchParams,Event,CustomEvent:class CustomEvent{constructor(type,init={}){this.type=type;this.detail=init.detail}},
        setTimeout(fn){timers.push(fn);},clearTimeout(){},
        navigator:{doNotTrack:options.dnt||'0',globalPrivacyControl:!!options.gpc},
        location:new URL(href),document,
        localStorage:{data:{},getItem(k){return this.data[k]??null;},setItem(k,v){this.data[k]=String(v);},removeItem(k){delete this.data[k];}}
    });
    c.window=c;c.dispatchEvent=event=>{if(listeners[event.type])listeners[event.type](event);return true};c.addEventListener=(name,fn)=>listeners[name]=fn;
    if(options.optIn)c.localStorage.setItem('hayyiz-planning-metrics','enabled');
    if(options.consent)c.localStorage.setItem('hayyiz-analytics-consent-v1',options.consent);
    if(options.legacy)c.gtag=options.legacy;
    if(options.analytics!==false)vm.runInContext(analytics,c);
    vm.runInContext(common,c);
    return {c,scripts,headNodes,body,cookieWrites,load(){timers.splice(0).forEach(fn=>fn());},ready(){scripts.forEach(script=>script.onload?.());}};
}
const events=c=>(c.dataLayer||[]).filter(args=>args[0]==='event');
const pending=c=>JSON.parse(c.localStorage.getItem('hayyiz-planning-pending-events')||'[]');

// Internal aggregate measurement is independent of Google Analytics consent.
const firstVisit=device(undefined,{optIn:true});
firstVisit.load();
assert.equal(firstVisit.scripts.length,1,'Internal analytics loads without consent');
assert.equal(firstVisit.scripts[0].src,'/usage-analytics.js');
const firstBanner=firstVisit.body.children.find(node=>node.className==='hayyiz-consent-banner');
assert(firstBanner,'A first-time visitor receives a consent choice');
const consentCss=firstVisit.headNodes.find(node=>node.id==='hayyiz-analytics-consent-style')?.textContent||'';
assert.match(consentCss,/\.hayyiz-consent-accept,.hayyiz-consent-reject|\.hayyiz-consent-actions button/,'Consent actions share the same visual treatment');
firstBanner.children[1].children[0].click();
assert.equal(firstVisit.c.localStorage.getItem('hayyiz-analytics-consent-v1'),'granted');
assert.equal(firstVisit.scripts.length,2,'Accepting consent adds Google Analytics without duplicating internal analytics');
assert(firstVisit.scripts.some(script=>script.src.startsWith('https://www.googletagmanager.com/gtag/js?id=')));

// Rejecting after a prior grant withdraws consent and expires host-only and site-host cookies.
const rejected=device(undefined,{optIn:true,consent:'granted',cookie:'_ga=GA1; _gid=GA2; _gat=1; keep=1'});
rejected.load();
rejected.c.hayyizOpenAnalyticsPreferences();
const rejectBanner=rejected.body.children.find(node=>node.className==='hayyiz-consent-banner');
assert(rejectBanner,'Visitors can reopen analytics preferences');
rejectBanner.children[1].children[1].click();
assert.equal(rejected.c.localStorage.getItem('hayyiz-analytics-consent-v1'),'denied');
assert(rejected.cookieWrites.some(value=>/^_ga=;/.test(value)),'Reject expires the _ga cookie');
assert(rejected.cookieWrites.some(value=>/Domain=\.?hayyze\.pages\.dev/i.test(value)),'Reject expires cookies scoped to the Hayyiz host');
assert(!rejected.cookieWrites.some(value=>/;\s*Domain=\.?pages\.dev(?:;|$)/i.test(value)),'Reject does not alter cookies for other pages.dev tenants');
assert(!rejected.cookieWrites.some(value=>/^keep=;/.test(value)),'Reject leaves unrelated cookies untouched');

const alreadyDenied=device(undefined,{consent:'denied',cookie:'_ga=GA1'});
assert(alreadyDenied.cookieWrites.some(value=>/^_ga=;/.test(value)),'A stored denial also clears previously set analytics cookies');

const sensitive=[
    'pomodoro.html?task=PRIVATE&taskId=PRIVATE_ID&sessionMinutes=10',
    'notes.html?title=PRIVATE&task=PRIVATE',
    'todo.html?taskId=PRIVATE_ID',
    'index.html?code=PRIVATE',
    'index.html?q=PRIVATE',
    'index.html?utm_source=PRIVATE',
    'index.html#access_token=PRIVATE',
    'index.html#daily-summary',
    'pomodoro?task=PRIVATE&taskId=PRIVATE_ID',
    'notes?title=PRIVATE',
    'index?code=PRIVATE',
    'index#access_token=PRIVATE',
    'PRIVATE.html',
    'PRIVATE'
];
for(const path of sensitive) {
    const d=device('https://hayyze.pages.dev/'+path,{optIn:true,consent:'granted'}); d.load();
    d.c.hayyizTrackPlanningEvent('focus_started');
    assert.equal(d.scripts.length,0,'SDK must not load on '+path);
    assert.equal(events(d.c).length,0);
    assert.deepEqual(pending(d.c),['focus_started'],'Keep only the allowlisted action, never its source URL');
    assert.equal(d.c.location.href,'https://hayyze.pages.dev/'+path,'Do not alter task, navigation or OAuth parameters');
    // Removing parameters later must not unexpectedly start analytics in the sensitive document.
    d.c.location=new URL(d.c.location.origin+d.c.location.pathname);
    d.load();assert.equal(d.c.hayyizSendPlanningEvent('focus_started'),false);
}
for(const path of ['pomodoro','todo','index','blog-1']) {
    const alias=device('https://hayyze.pages.dev/'+path,{optIn:true,consent:'granted'});alias.load();
    assert.equal(alias.scripts.length,2,'Known Cloudflare Pages routes load internal analytics and the guarded SDK after consent: '+path);
    assert.equal(events(alias.c).filter(e=>e[1]==='page_view').length,1);
    assert.equal(events(alias.c)[0][2].page_location,'https://hayyze.pages.dev/'+path);
    alias.ready();alias.c.hayyizTrackPlanningEvent('focus_started');
    assert.equal(events(alias.c).at(-1)[1],'planning_focus_started');
    assert(!JSON.stringify(alias.c.dataLayer).includes('PRIVATE'));
}
let legacyCalls=0;
const legacy=device('https://hayyze.pages.dev/pomodoro.html?task=PRIVATE',{optIn:true,analytics:false,legacy(){legacyCalls++;}});
legacy.c.hayyizTrackPlanningEvent('focus_started'); assert.equal(legacyCalls,0,'Never use a legacy unsanitized gtag');
assert.deepEqual(pending(legacy.c),['focus_started']);
for(const prefs of [{dnt:'1'},{gpc:true}]) {
    const d=device(undefined,{...prefs,optIn:true,consent:'granted'});d.load();d.c.hayyizTrackPlanningEvent('focus_started');
    assert.equal(d.scripts.length,0);assert.equal(events(d.c).length,0);assert.deepEqual(pending(d.c),[]);
}
const d=device(undefined,{optIn:true,consent:'granted'});
d.c.hayyizTrackPlanningEvent('focus_started'); assert.deepEqual(pending(d.c),['focus_started']);
d.load();assert.equal(d.scripts.length,2);assert(d.scripts.some(script=>script.src==='/usage-analytics.js'),'Internal analytics loads independently of consent');
assert(d.scripts.every(script=>script.referrerPolicy==='no-referrer'));
const googleScript=d.scripts.find(script=>script.src.startsWith('https://www.googletagmanager.com/gtag/js?id='));
assert(googleScript,'Google Analytics SDK loads only after consent');
assert(d.scripts.some(script=>script.src==='/usage-analytics.js'),'First-party usage collector loads without consent');
const config=d.c.dataLayer.find(args=>args[0]==='config')[2];
assert.equal(config.send_page_view,false,'Only one explicit page view per document');
assert.equal(config.page_location,'https://hayyze.pages.dev/pomodoro.html');
assert.equal(config.page_referrer,'https://hayyze.pages.dev/');
assert.equal(events(d.c).filter(e=>e[1]==='page_view').length,1);
assert.deepEqual(pending(d.c),['focus_started'],'Do not discard queued actions before the SDK loads');
d.ready();assert.deepEqual(pending(d.c),[]);
assert.equal(events(d.c).filter(e=>e[1]==='planning_focus_started').length,1);
d.c.document.title='PRIVATE';
d.c.gtag('event','planning_focus_completed',{page_location:'PRIVATE',page_referrer:'PRIVATE',task:'PRIVATE',user_id:'PRIVATE_ID'});
d.c.gtag('config','other-stream',{page_location:'PRIVATE'});
d.c.gtag('event','arbitrary_private_event',{text:'PRIVATE'});
assert.equal(events(d.c).at(-1)[1],'planning_focus_completed');
assert.equal(events(d.c).at(-1)[2].page_title,'عنوان الصفحة الثابت');
assert(!JSON.stringify(d.c.dataLayer).includes('PRIVATE'),'Page context and arbitrary fields must not expose private content');
d.c.localStorage.setItem('hayyiz-planning-metrics','disabled');
const count=events(d.c).length;d.c.hayyizTrackPlanningEvent('focus_started');d.c.gtag('event','planning_focus_started');assert.equal(events(d.c).length,count);
vm.runInContext(analytics,d.c);d.load();assert.equal(d.scripts.length,2,'Duplicate imports never duplicate either analytics script');
const failed=device(undefined,{optIn:true,consent:'granted'});failed.load();failed.c.hayyizTrackPlanningEvent('focus_started');
failed.c.hayyizFlushPlanningEvents();assert.deepEqual(pending(failed.c),['focus_started'],'An unavailable SDK keeps names for a later safe visit');
failed.c.localStorage.setItem('hayyiz-planning-pending-events',JSON.stringify(['PRIVATE',{title:'PRIVATE'},'focus_completed']));
failed.ready();assert.deepEqual(pending(failed.c),[]);assert(!JSON.stringify(failed.c.dataLayer).includes('PRIVATE'));
const bounded=device('https://hayyze.pages.dev/pomodoro.html?task=PRIVATE',{optIn:true,consent:'granted'});
for(let i=0;i<75;i++)bounded.c.hayyizTrackPlanningEvent('focus_started');assert.equal(pending(bounded.c).length,50);
const delayed=device('https://hayyze.pages.dev/index.html',{optIn:true,consent:'granted'});delayed.c.location=new URL('https://hayyze.pages.dev/pomodoro.html?task=PRIVATE');delayed.load();assert.equal(delayed.scripts.length,1,'Only the first-party script was injected while the original URL was safe');assert.equal(delayed.scripts[0].src,'/usage-analytics.js','Google Analytics must recheck privacy before loading');
const credential=device('https://PRIVATE:PRIVATE@hayyze.pages.dev/pomodoro.html',{optIn:true,consent:'granted'});credential.load();assert.equal(credential.scripts.length,0);
let imports=0;
for(const file of fs.readdirSync('.').filter(f=>f.endsWith('.html'))) {
    const html=fs.readFileSync(file,'utf8');
    assert(!/<script[^>]*src=["']https:\/\/www\.googletagmanager\.com\/gtag\//.test(html),file+' has an unguarded SDK');
    assert(!/gtag\(['"]config['"]/.test(html),file+' bypasses the shared initialization');
    const count=(html.match(/<script src="analytics\.js"><\/script>/g)||[]).length;
    assert(count<=1,file+' duplicates the analytics loader');
    if(count){imports++;assert(analytics.includes('/'+file),file+' must be explicitly allowlisted');}
}
assert.equal(imports,43);assert(fs.readFileSync('sw.js','utf8').includes("'./analytics.js'"),'Privacy guard is available offline');
console.log('Analytics privacy PASSED: internal collection without consent, Google opt-in, sensitive URLs/OAuth, DNT/GPC, buffering and no duplicate scripts.');

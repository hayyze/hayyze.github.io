const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('usage-analytics.js','utf8');
function run(options={}){
 let now=options.now??Date.parse('2026-12-30T12:00:00Z'),nextTimer=0,requests=[],documentListeners={},windowListeners={},intervals=new Map();
 class FakeDate extends Date{constructor(...args){super(...(args.length?args:[now]))}static now(){return now}}
 const document={visibilityState:'visible',cookie:options.cookie||'',querySelector(selector){return selector==='#mode-break.active'&&options.breakActive?{}:null},addEventListener(name,fn){documentListeners[name]=fn}};
 const navigator={doNotTrack:options.dnt||'0',globalPrivacyControl:!!options.gpc};
 const location=new URL(options.url||'https://hayyze.pages.dev/pomodoro.html');
 const storageData=options.storageData||new Map();
 const sessionStorage={getItem(k){return storageData.has(k)?storageData.get(k):null},setItem(k,v){storageData.set(k,String(v))}};const localStorage=options.localStorageDisabled?{getItem(){throw Error('disabled')},setItem(){throw Error('disabled')}}:{getItem(k){if(k==='hz_last_visit'&&options.onVisitRead)options.onVisitRead(document);return storageData.has(k)?storageData.get(k):null},setItem(k,v){if(options.localStorageWriteDisabled)throw Error('disabled');storageData.set(k,String(v))},removeItem(k){storageData.delete(k)}};
 const context=vm.createContext({
  window:null,location,navigator,document,Date:FakeDate,URL,sessionStorage,localStorage,
  fetch(url,init){requests.push({url,init});return Promise.resolve({ok:options.fetchOk!==false})},
  setInterval(fn,delay){const id=++nextTimer;intervals.set(id,{fn,delay});return id},
  clearInterval(id){intervals.delete(id)},
  addEventListener(name,fn,listenerOptions){windowListeners[name]={fn,options:listenerOptions}},
  console
 });
 context.window=context;vm.runInContext(source,context);
 return{
  requests,location,document,documentListeners,windowListeners,intervals,storageData,
  tick(){for(const timer of [...intervals.values()])timer.fn()},
  advance(seconds){now+=seconds*1000},
  fireWindow(name,event={}){windowListeners[name]?.fn(event)},
  click(id){documentListeners.click({target:{closest(){return{id}}}})},
  events(){return requests.map(r=>JSON.parse(r.init.body)).filter(v=>v.event)},visitRequests(){return requests.map(r=>JSON.parse(r.init.body)).filter(v=>v.visit_type)}
 };
}
(()=>{
 const rootPage=run({url:'https://hayyze.pages.dev/'});assert.equal(rootPage.events()[0].page,'/','Root page path is normalized and tracked');
 const d=run();assert.equal(d.events().length,1,'First page_view is sent without consent or browser storage');
 for(let i=0;i<12;i++){d.advance(5);d.tick()}let events=d.events();
 assert.equal(events[1].event,'page_time');assert.equal(events[1].duration_seconds,60);
 d.advance(10);d.tick();d.advance(7);d.document.visibilityState='hidden';d.documentListeners.visibilitychange();
 events=d.events();assert.equal(events[2].duration_seconds,17,'The remainder is sent when the page becomes hidden');
 const dynamic=run();dynamic.location.search='?task=private';dynamic.advance(60);dynamic.tick();assert.equal(dynamic.events().length,1,'Adding sensitive query data after load suppresses later events');
 const subject=run({url:'https://hayyze.pages.dev/subject.html?id=123'});
 assert.deepEqual(subject.events()[0],{page:'/subject',event:'page_view'},'Subject query parameters are allowed but only the normalized page and event are sent');
 assert.equal(subject.requests[0].url,'/api/analytics/collect','Subject analytics uses only the first-party collector endpoint');
 assert.equal(Object.keys(subject.events()[0]).sort().join(','),'event,page','No subject ID or other URL parameter is included in page_view');
 for(let i=0;i<4;i++){subject.advance(15);subject.tick()}
 assert.deepEqual(subject.events()[1],{page:'/subject',event:'page_time',duration_seconds:60},'Subject page_time contains only normalized page and duration');
 const subjectHash=run({url:'https://hayyze.pages.dev/subject.html?id=123#sp2-form-card'});
 assert.equal(subjectHash.events().length,1,'Ordinary subject anchor hashes are allowed');
 const tokenHash=run({url:'https://hayyze.pages.dev/pomodoro.html#access_token=secret'});
 assert.equal(tokenHash.events().length,0,'Token-like hash parameters remain excluded');
 const tokenNameHash=run({url:'https://hayyze.pages.dev/pomodoro.html#access_token'});
 assert.equal(tokenNameHash.events().length,0,'Bare authentication token hash names remain excluded');
 const ordinaryHash=run({url:'https://hayyze.pages.dev/study-planner.html#sp2-form-card'});
 assert.equal(ordinaryHash.events().length,1,'Ordinary internal anchor hashes do not suppress tracking');
 for(const path of ['assistant.html','workspaces.html']){
  const queryBlocked=run({url:'https://hayyze.pages.dev/'+path+'?private=1'});
  assert.equal(queryBlocked.events().length,0,path+' remains excluded when the URL contains a private query');
  const anchorAllowed=run({url:'https://hayyze.pages.dev/'+path+'#section-one'});
  assert.equal(anchorAllowed.events().length,1,path+' permits an ordinary anchor');
 }
 const closing=run();closing.advance(23);closing.fireWindow('pagehide');
 const closeEvents=closing.events();assert.equal(closeEvents[1].duration_seconds,15,'A delayed pagehide tick is capped at 15 seconds');
 for(const request of d.requests.concat(closing.requests)){
  assert.equal(request.init.credentials,'omit','Internal analytics requests must never send cookies or HTTP credentials');
  assert.equal(request.init.keepalive,true,'Small event requests can finish during page exit');
  assert.equal(request.init.referrerPolicy,'no-referrer');
 }
 const sleeping=run();sleeping.advance(8*60*60);sleeping.tick();
 assert.equal(sleeping.events().length,1,'No burst after an eight-hour gap');
 sleeping.fireWindow('pagehide');
 assert.equal(sleeping.events().length,2,'An eight-hour suspended-tab gap must produce one bounded request, not a burst');
 assert.equal(sleeping.events()[1].event,'page_time');
 assert.equal(sleeping.events()[1].duration_seconds,15,'A single delayed tick can contribute at most 15 seconds');

 const restored=run();const initialTimerCount=restored.intervals.size;
 restored.advance(12);restored.fireWindow('pagehide');
 assert.equal(restored.intervals.size,0,'pagehide stops the interval while the page is in bfcache');
 const beforeRestore=restored.events().length;
 restored.advance(8*60*60);
 restored.document.visibilityState='visible';restored.fireWindow('pageshow',{persisted:true});
 assert.equal(restored.intervals.size,initialTimerCount,'pageshow restarts the interval after bfcache restoration');
 restored.tick();
 assert.equal(restored.events().length,beforeRestore,'The suspended bfcache interval is not counted on restore');
 restored.advance(5);restored.tick();restored.fireWindow('pagehide');
 restored.fireWindow('pageshow',{persisted:true});
 const restoredEvents=restored.events();
 assert.equal(restoredEvents.length,beforeRestore+1,'The restored interval resumes normal active-time reporting');
 assert.equal(restoredEvents.at(-1).duration_seconds,5,'The restored timer starts from a fresh timestamp');
 assert.equal(restored.windowListeners.pagehide.options?.once,undefined,'pagehide listener must remain registered for repeated bfcache cycles');
 restored.fireWindow('pagehide');
 assert.equal(restored.intervals.size,0,'A second pagehide still stops the restarted interval');
 restored.fireWindow('pageshow',{persisted:true});
 assert.equal(restored.intervals.size,initialTimerCount,'A second pageshow can restart the interval again');

 for(const options of [{dnt:'1'},{gpc:true},{url:'https://hayyze.pages.dev/login.html'},{url:'https://hayyze.pages.dev/forgot-password.html'},{url:'https://hayyze.pages.dev/reset-password.html'},{url:'https://user:pass@hayyze.pages.dev/pomodoro.html'},{url:'https://hayyze.pages.dev/pomodoro.html?task=secret'},{url:'https://hayyze.pages.dev/pomodoro.html#access_token=secret'},{url:'https://hayyze.pages.dev/subject.html?id=123',dnt:'1'},{url:'https://hayyze.pages.dev/subject.html?id=123',gpc:true}]){
  const blocked=run(options);assert.equal(blocked.events().length,0,'No event is sent for DNT/GPC or a sensitive URL');
 }

 // Exercise the real analytics script and click delegation on both Pages URL forms.
 const buttonCases=[
  ['/draw','btnExportDrawing','drawing_export'],
  ['/draw','btnExportUnsaved','drawing_export'],
  ['/study-planner','sp2-export-json','study_plan_export'],
  ['/study-planner','sp2-export-calendar','study_plan_export'],
 ];
 for(const [path,id,event] of buttonCases){
  for(const suffix of ['', '.html']){
   const page=run({url:'https://hayyze.pages.dev'+path+suffix});
   assert.equal(page.events()[0].event,'page_view',path+suffix+' should be accepted');
   page.click(id);
   assert.equal(page.events().at(-1).event,event,path+suffix+' should emit '+event+' for '+id);
   assert.equal(page.events().filter(item=>item.event===event).length,1,path+suffix+' should emit exactly one button event');
  }
 }

 const breakStarted=run({breakActive:true});
 breakStarted.fireWindow('hayyiz:pomodoro-started');
 assert.equal(breakStarted.events().filter(item=>item.event==='pomodoro_start').length,0,'Starting a break must not be counted as a focus pomodoro start');
 const focusStarted=run();
 focusStarted.fireWindow('hayyiz:pomodoro-started');
 assert.equal(focusStarted.events().filter(item=>item.event==='pomodoro_start').length,1,'Starting a focus session remains counted');

 const eventDriven=run();
 for(const name of ['hayyiz:gpa-calculated','hayyiz:calendar-event-created','hayyiz:pomodoro-started']){
  eventDriven.fireWindow(name);
  assert.equal(eventDriven.events().at(-1).event, name==='hayyiz:gpa-calculated'?'gpa_calculate':name==='hayyiz:calendar-event-created'?'calendar_event_create':'pomodoro_start');
 }
 assert.equal(eventDriven.events().filter(item=>item.event==='gpa_calculate').length,1,'One successful GPA hook produces one event');
 const liveOptOut=run();
 assert.equal(liveOptOut.events().length,1,'The initial page view is sent before opt-out');
 liveOptOut.document.cookie='hz_exclude=1';
 liveOptOut.fireWindow('hayyiz:study-plan-created');
 assert.equal(liveOptOut.events().length,1,'Changing the opt-out cookie after load immediately suppresses later action events without reload');
 for(let i=0;i<4;i++){liveOptOut.advance(15);liveOptOut.tick()}
 assert.equal(liveOptOut.events().length,1,'Changing the opt-out cookie after load suppresses later page-time events');
 const excludedBeforeVisitSend=run({onVisitRead(doc){doc.cookie='hz_exclude=1'}});await Promise.resolve();await Promise.resolve();
 assert.equal(excludedBeforeVisitSend.visitRequests().length,0,'Opt-out is rechecked immediately before the new/returning visit classification is sent');
 assert.equal(excludedBeforeVisitSend.events().length,0,'Opt-out enabled during visit classification also suppresses page events');
 const excluded=run({cookie:'hz_exclude=1'});
 assert.equal(excluded.events().length,0,'The exclusion cookie suppresses browser page and action events');
 assert.equal(excluded.visitRequests().length,0,'The exclusion cookie suppresses daily visit classification');
 const preview=run({url:'https://abc123.hayyze.pages.dev/pomodoro.html'});
 assert.equal(preview.events().length,0,'Preview hostnames never send analytics');
 const allowedQuery=run({url:'https://hayyze.pages.dev/pomodoro.html?utm_source=instagram&utm_content=x&utm_term=y&fbclid=a&igsh=b&igshid=c&gclid=d&ttclid=e'});
 assert.equal(allowedQuery.events().length,1,'All approved query keys remain trackable');
 assert.equal(JSON.stringify(allowedQuery.events()).includes('fbclid'),false,'Query keys and values are never sent');

 // Campaign attribution: allowlisted utm tags only, first-touch per tab session.
 const attributed=run({url:'https://hayyze.pages.dev/study-planner?utm_source=Instagram&utm_medium=organic&utm_campaign=Reel03'});
 assert.deepEqual(attributed.events()[0],{page:'/study-planner',event:'page_view',source:'instagram',medium:'organic',campaign:'reel03'},'Allowlisted utm tags are lowercased and sent with page_view');
 attributed.fireWindow('hayyiz:study-plan-created');
 assert.equal(attributed.events().at(-1).event,'study_plan_create','Planner creation event is forwarded');
 assert.equal(attributed.events().at(-1).source,'instagram','Creation keeps campaign attribution');
 attributed.fireWindow('hayyiz:study-plan-shared');
 assert.equal(attributed.events().at(-1).event,'study_plan_share','Planner share event is forwarded');
 const navigated=run({url:'https://hayyze.pages.dev/todo',storageData:attributed.storageData});
 assert.deepEqual(navigated.events()[0],{page:'/todo',event:'page_view',source:'instagram',medium:'organic',campaign:'reel03'},'First-touch attribution persists across in-site navigation in the same tab');
 const retagged=run({url:'https://hayyze.pages.dev/todo?utm_source=youtube&utm_medium=organic&utm_campaign=shorts01',storageData:attributed.storageData});
 assert.equal(retagged.events()[0].source,'instagram','Later utm tags do not overwrite first-touch attribution');
 const invalid=run({url:'https://hayyze.pages.dev/study-planner?utm_source=evil-network&utm_medium=organic&utm_campaign=Bad Campaign!'});
 assert.deepEqual(invalid.events()[0],{page:'/study-planner',event:'page_view'},'Invalid utm values are dropped, never sent raw');
 assert.equal(invalid.storageData.size,0,'Invalid attribution is not stored');
 const partial=run({url:'https://hayyze.pages.dev/study-planner?utm_source=tiktok&utm_medium=carrier-pigeon&utm_campaign=profile'});
 assert.deepEqual(partial.events()[0],{page:'/study-planner',event:'page_view',source:'tiktok',campaign:'profile'},'Invalid medium is dropped while valid source/campaign remain');
 const arbitraryCampaign=run({url:'https://hayyze.pages.dev/study-planner?utm_source=instagram&utm_medium=organic&utm_campaign=ok_campaign-1'});
 assert.deepEqual(arbitraryCampaign.events()[0],{page:'/study-planner',event:'page_view',source:'instagram',medium:'organic'},'Campaign names outside the allowlist pattern are dropped');
 const platformParam=run({url:'https://hayyze.pages.dev/study-planner?utm_source=instagram&igsh=abc'});
 assert.equal(platformParam.events().length,1,'Platform click IDs do not suppress analytics');
 assert.equal(platformParam.events()[0].source,'instagram','Attribution still works alongside igsh');
 assert.ok(!JSON.stringify(platformParam.events()).includes('abc'),'igsh value is never sent');
 platformParam.location.search='?utm_source=instagram&fbclid=xyz789';
 platformParam.fireWindow('hayyiz:study-plan-created');
 assert.equal(platformParam.events().at(-1).event,'study_plan_create','Platform param added after load does not suppress later events');
 assert.ok(!JSON.stringify(platformParam.events()).includes('xyz789'),'fbclid value is never sent');
 const mixedQuery=run({url:'https://hayyze.pages.dev/study-planner?utm_source=instagram&task=private'});
 assert.equal(mixedQuery.events().length,0,'A non-utm query parameter still suppresses analytics');
 assert.equal(mixedQuery.storageData.size,0,'Suppressed pages store no attribution');
 for(const options of [{dnt:'1'},{gpc:true}]){
  const blocked=run({url:'https://hayyze.pages.dev/study-planner?utm_source=instagram&utm_medium=organic&utm_campaign=reel03',...options});
  assert.equal(blocked.events().length,0,'DNT/GPC suppress attributed page_view');
  assert.equal(blocked.storageData.size,0,'DNT/GPC store no attribution');
 }
 const shareLanding=run({url:'https://hayyze.pages.dev/study-planner?utm_source=share&utm_medium=share&utm_campaign=study_plan_card'});
 assert.equal(shareLanding.events()[0].source,'share','Plan-card share links are attributable');

 console.log('Usage analytics client tests passed: 15-second tick cap, eight-hour suspension, bfcache resume, no consent/cookies, session-only first-touch campaign attribution, hidden/pagehide remainder, DNT/GPC and sensitive URLs.');
})();

(async()=>{
 const first=run();await Promise.resolve();await Promise.resolve();
 assert.deepEqual(first.visitRequests(),[{visit_type:'new'}],'First visit sends only new');
 const today=first.storageData.get('hz_last_visit');
 assert.match(today,/^\d{4}-\d{2}-\d{2}$/,'Stored local date uses YYYY-MM-DD');
 const riyadhBoundary=run({now:Date.parse('2026-12-31T22:00:00Z')});await Promise.resolve();await Promise.resolve();
 assert.equal(riyadhBoundary.storageData.get('hz_last_visit'),'2027-01-01','Daily visit date uses Riyadh time at UTC midnight boundary');
 const same=run({storageData:new Map([['hz_last_visit',today]])});await Promise.resolve();await Promise.resolve();
 assert.equal(same.visitRequests().length,0,'Same-day visit sends nothing');
 const later=run({now:Date.parse(today+'T12:00:00Z')+86400000,storageData:new Map([['hz_last_visit',today]])});await Promise.resolve();await Promise.resolve();
 assert.deepEqual(later.visitRequests(),[{visit_type:'returning'}],'Later-day visit sends returning');
 const disabled=run({localStorageDisabled:true});await Promise.resolve();await Promise.resolve();
 assert.equal(disabled.visitRequests().length,0,'Disabled localStorage sends nothing');
 const writeDisabled=run({localStorageWriteDisabled:true});await Promise.resolve();await Promise.resolve();
 assert.equal(writeDisabled.visitRequests().length,0,'Read-only/unwritable localStorage sends nothing');
 const failed=run({fetchOk:false});await Promise.resolve();await Promise.resolve();
 assert.equal(failed.storageData.has('hz_last_visit'),false,'A failed send must not update the local date');
 console.log('New/returning visit client tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1});

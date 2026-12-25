const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('usage-analytics.js','utf8');
function run(options={}){
 let now=100000,interval,requests=[],documentListeners={},windowListeners={};
 class FakeDate extends Date{static now(){return now}}
 const document={visibilityState:'visible',addEventListener(name,fn){documentListeners[name]=fn}};
 const navigator={doNotTrack:options.dnt||'0',globalPrivacyControl:!!options.gpc};
 const location=new URL(options.url||'https://hayyze.pages.dev/pomodoro.html');
 const context=vm.createContext({window:null,location,navigator,document,Date:FakeDate,URL,fetch(url,init){requests.push({url,init});return Promise.resolve({ok:true})},setInterval(fn){interval=fn;return 1},clearInterval(){},addEventListener(name,fn){windowListeners[name]=fn},console});
 context.window=context;vm.runInContext(source,context);
 return{requests,location,document,documentListeners,windowListeners,tick(){interval?.()},advance(seconds){now+=seconds*1000},events(){return requests.map(r=>JSON.parse(r.init.body))}};
}
(()=>{
 const rootPage=run({url:'https://hayyze.pages.dev/'});assert.equal(rootPage.events()[0].page,'/','Root page path is normalized and tracked');
 const d=run();assert.equal(d.events().length,1,'First page_view is sent without consent or browser storage');
 d.advance(60);d.tick();let events=d.events();
 assert.equal(events[1].event,'page_time');assert.equal(events[1].duration_seconds,60);
 d.advance(17);d.document.visibilityState='hidden';d.documentListeners.visibilitychange();
 events=d.events();assert.equal(events[2].duration_seconds,17,'The remainder is sent when the page becomes hidden');
 const dynamic=run();dynamic.location.search='?task=private';dynamic.advance(60);dynamic.tick();assert.equal(dynamic.events().length,1,'Adding sensitive query data after load suppresses later events');
 const closing=run();closing.advance(23);closing.windowListeners.pagehide();
 const closeEvents=closing.events();assert.equal(closeEvents[1].duration_seconds,23,'The remainder is sent on pagehide');
 for(const request of d.requests.concat(closing.requests)){
  assert.equal(request.init.credentials,'omit','Internal analytics requests must never send cookies or HTTP credentials');
  assert.equal(request.init.keepalive,true,'Small event requests can finish during page exit');
  assert.equal(request.init.referrerPolicy,'no-referrer');
 }
 for(const options of [{dnt:'1'},{gpc:true},{url:'https://hayyze.pages.dev/login.html'},{url:'https://hayyze.pages.dev/forgot-password.html'},{url:'https://hayyze.pages.dev/reset-password.html'},{url:'https://user:pass@hayyze.pages.dev/pomodoro.html'},{url:'https://hayyze.pages.dev/pomodoro.html?task=secret'},{url:'https://hayyze.pages.dev/pomodoro.html#access_token=secret'}]){
  const blocked=run(options);assert.equal(blocked.events().length,0,'No event is sent for DNT/GPC or a sensitive URL');
 }
 console.log('Usage analytics client tests passed: no consent/cookies/storage, 60-second chunks, hidden/pagehide remainder, DNT/GPC and sensitive URLs.');
})()

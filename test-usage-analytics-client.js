const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('usage-analytics.js','utf8');
function run(options={}){
 let now=100000,interval,beacons=[],documentListeners={},windowListeners={};
 class FakeDate extends Date{static now(){return now}}
 const document={visibilityState:'visible',addEventListener(name,fn){documentListeners[name]=fn}};
 const navigator={doNotTrack:options.dnt||'0',globalPrivacyControl:!!options.gpc,sendBeacon(url,blob){beacons.push({url,blob});return true}};
 const context=vm.createContext({window:null,location:new URL(options.url||'https://hayyze.pages.dev/pomodoro.html'),navigator,document,Date:FakeDate,Blob,fetch(){throw new Error('fetch fallback should not run')},setInterval(fn){interval=fn;return 1},clearInterval(){},addEventListener(name,fn){windowListeners[name]=fn},console});
 context.window=context;vm.runInContext(source,context);
 return{beacons,document,documentListeners,windowListeners,tick(){interval?.()},advance(seconds){now+=seconds*1000},async events(){const out=[];for(const b of beacons)out.push(JSON.parse(await b.blob.text()));return out}};
}
(async()=>{
 const d=run();assert.equal((await d.events()).length,1,'First page_view is sent without consent or browser storage');
 d.advance(60);d.tick();let events=await d.events();
 assert.equal(events[1].event,'page_time');assert.equal(events[1].duration_seconds,60);
 d.advance(17);d.document.visibilityState='hidden';d.documentListeners.visibilitychange();
 events=await d.events();assert.equal(events[2].duration_seconds,17,'The remainder is sent when the page becomes hidden');
 const closing=run();closing.advance(23);closing.windowListeners.pagehide();
 const closeEvents=await closing.events();assert.equal(closeEvents[1].duration_seconds,23,'The remainder is sent on pagehide');
 for(const options of [{dnt:'1'},{gpc:true},{url:'https://hayyze.pages.dev/login.html'},{url:'https://hayyze.pages.dev/pomodoro.html?task=secret'},{url:'https://hayyze.pages.dev/pomodoro.html#access_token=secret'}]){
  const blocked=run(options);assert.equal((await blocked.events()).length,0,'No event is sent for DNT/GPC or a sensitive URL');
 }
 console.log('Usage analytics client tests passed: no consent/storage, 60-second chunks, hidden/pagehide remainder, DNT/GPC and sensitive URLs.');
})().catch(error=>{console.error(error);process.exitCode=1});

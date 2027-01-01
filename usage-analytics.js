(function(){
'use strict';
if(window.__hayyizUsageAnalyticsLoaded)return;
window.__hayyizUsageAnalyticsLoaded=true;
const endpoint='/api/analytics/collect';
const normalizePath=path=>(path.replace(/\/$/,'')||'/').replace(/\.html$/,'')||'/';
const page=normalizePath(location.pathname);
const pages=new Set(['/','/index.html','/about.html','/blog.html','/blog-1.html','/blog-2.html','/blog-3.html','/blog-4.html','/blog-5.html','/blog-6.html','/blog-7.html','/blog-8.html','/blog-9.html','/blog-10.html','/blog-11.html','/blog-12.html','/blog-13.html','/blog-14.html','/blog-15.html','/blog-16.html','/calculator.html','/cumulative.html','/draw.html','/gpa.html','/habits.html','/notes.html','/pomodoro.html','/required-score.html','/study-planner.html','/todo.html','/weighted.html','/assistant.html','/subject.html','/workspaces.html','/game.html','/secondary.html','/intermediate.html','/university.html','/first-intermediate.html','/second-intermediate.html','/third-intermediate.html','/first-secondary.html','/second-secondary.html','/third-secondary.html','/privacy.html','/terms.html','/contact.html','/founder.html']);
for(const path of Array.from(pages))if(path.endsWith('.html'))pages.add(path.slice(0,-5));
const events=new Set(['page_view','page_time','pomodoro_start','pomodoro_complete','task_create','task_complete','note_save','study_plan_export','study_plan_create','study_plan_share','gpa_calculate','drawing_export','habit_create','calendar_event_create']);
function privacySignal(){return navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true}
function isExcluded(){return /(?:^|;\\s*)hz_exclude=1(?:;|$)/.test(document.cookie||'')}
// Campaign attribution: only allowlisted utm_source/utm_medium/utm_campaign values are
// ever read or sent. Known platform click IDs (fbclid, igsh, ...) and utm_content/utm_term
// are ignored entirely: never read, never sent, and they do not suppress analytics. Any
// other query parameter still suppresses analytics (except the pre-existing /subject
// behavior). Invalid utm values are dropped, never stored raw.
const sources=new Set(['instagram','youtube','tiktok','x','reddit','google','whatsapp','share','direct']);
const mediums=new Set(['organic','social','profile','bio','share','search','referral']);
const campaignPattern=/^(?:(?:reel|story|post|shorts)\d{2}|study_plan_card|profile)$/;
const attributionKey='hayyiz_attribution_v1';
function cleanAttribution(value){
 if(!value||typeof value!=='object')return null;
 const source=String(value.source||'').toLowerCase();
 if(!sources.has(source))return null;
 const medium=String(value.medium||'').toLowerCase();
 const campaign=String(value.campaign||'').toLowerCase();
 const result={source};
 if(mediums.has(medium))result.medium=medium;
 if(campaignPattern.test(campaign))result.campaign=campaign;
 return result;
}
const allowedParams=new Set(['utm_source','utm_medium','utm_campaign','utm_content','utm_term','fbclid','igsh','igshid','gclid','ttclid']);
function queryAllowed(url){
 const hash=url.hash.slice(1);
 const simpleAnchor=/^[A-Za-z][A-Za-z0-9_-]*$/.test(hash);
 const authHash=/^(?:access_token|refresh_token|id_token|token|code|state|session|auth)$/i.test(hash);
 if((url.hash&&(!simpleAnchor||authHash))||url.username||url.password)return false;
 if(page==='/subject')return true;
 for(const key of url.searchParams.keys())if(!allowedParams.has(key))return false;
 return true;
}
function storedAttribution(){
 try{return cleanAttribution(JSON.parse(sessionStorage.getItem(attributionKey)||'null'))}catch(_){return null}
}
const currentUrl=new URL(location.href);
if(location.hostname!=='hayyze.pages.dev'||!pages.has(page)||!queryAllowed(currentUrl)||privacySignal()||/(?:^|;\s*)hz_exclude=1(?:;|$)/.test(document.cookie||''))return;
function sendVisitType(){
 if(isExcluded())return;
 let previous,storage;
 try{storage=window.localStorage;previous=storage.getItem('hz_last_visit')}catch(_){return}
 const date=new Date(Date.now()+10800000),today=date.getUTCFullYear()+'-'+String(date.getUTCMonth()+1).padStart(2,'0')+'-'+String(date.getUTCDate()).padStart(2,'0');
 if(previous===today)return;
 const probeKey='hz_last_visit_probe';
 try{
  const probePrevious=storage.getItem(probeKey);
  storage.setItem(probeKey,'1');
  if(probePrevious===null)storage.removeItem(probeKey);else storage.setItem(probeKey,probePrevious);
 }catch(_){return}
 const visitType=previous===null?'new':'returning';
 if(isExcluded())return;
 fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({visit_type:visitType}),keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'}).then(response=>{if(response&&response.ok){try{storage.setItem('hz_last_visit',today)}catch(_){}}}).catch(()=>{});
}
sendVisitType();
// First-touch within this tab session only (sessionStorage only, no cookie or visitor ID):
// a stored attribution wins over later utm tags so in-site navigation keeps the source.
let attribution=storedAttribution();
if(!attribution){
 attribution=cleanAttribution({source:currentUrl.searchParams.get('utm_source'),medium:currentUrl.searchParams.get('utm_medium'),campaign:currentUrl.searchParams.get('utm_campaign')});
 if(attribution){try{sessionStorage.setItem(attributionKey,JSON.stringify(attribution))}catch(_){}}
}
function send(event,seconds){
 if(isExcluded())return;
 if(event==='pomodoro_start'&&document.querySelector?.('#mode-break.active'))return;
 const activeUrl=new URL(location.href);
 if(privacySignal()||!events.has(event)||normalizePath(activeUrl.pathname)!==page||!queryAllowed(activeUrl))return;
 const data={page,event};
 if(attribution){data.source=attribution.source;if(attribution.medium)data.medium=attribution.medium;if(attribution.campaign)data.campaign=attribution.campaign}
 if(event==='page_time')data.duration_seconds=seconds;
 const body=JSON.stringify(data);
 fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'}).catch(()=>{});
}
send('page_view');
let active=0,last=Date.now(),visible=document.visibilityState!=='hidden';
function tick(){
 const now=Date.now();
 if(visible)active+=Math.min(15,Math.max(0,Math.floor((now-last)/1000)));
 last=now;
 while(active>=60){active-=60;send('page_time',60)}
}
function flushRemainder(){
 tick();
 if(active>0){const seconds=Math.min(60,active);active-=seconds;send('page_time',seconds)}
}
let timer=setInterval(tick,5000);
function stopTimer(){if(timer!==null){clearInterval(timer);timer=null}}
function startTimer(){if(timer===null)timer=setInterval(tick,5000)}
document.addEventListener('visibilitychange',()=>{
 tick();
 visible=document.visibilityState!=='hidden';
 if(!visible&&active>0){const seconds=Math.min(60,active);active-=seconds;send('page_time',seconds)}
 last=Date.now();
});
addEventListener('pagehide',()=>{flushRemainder();stopTimer()});
addEventListener('pageshow',()=>{last=Date.now();visible=document.visibilityState!=='hidden';startTimer()});
document.addEventListener('click',e=>{
 const b=e.target&&e.target.closest?e.target.closest('button,[role=button]'):null;
 if(!b)return;
 if(page==='/draw'&&['btnExportDrawing','btnExportUnsaved'].includes(b.id))send('drawing_export');
 if(page==='/study-planner'&&['sp2-export-json','sp2-export-calendar'].includes(b.id))send('study_plan_export');
},true);
addEventListener('hayyiz:task-created',()=>send('task_create'));
addEventListener('hayyiz:task-completed',()=>send('task_complete'));
addEventListener('hayyiz:note-saved',()=>send('note_save'));
addEventListener('hayyiz:habit-created',()=>send('habit_create'));
addEventListener('hayyiz:focus-completed',()=>send('pomodoro_complete'));
addEventListener('hayyiz:gpa-calculated',()=>send('gpa_calculate'));
addEventListener('hayyiz:calendar-event-created',()=>send('calendar_event_create'));
addEventListener('hayyiz:pomodoro-started',()=>send('pomodoro_start'));
addEventListener('hayyiz:study-plan-created',()=>send('study_plan_create'));
addEventListener('hayyiz:study-plan-shared',()=>send('study_plan_share'));
})();

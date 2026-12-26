(function(){
'use strict';
if(window.__hayyizUsageAnalyticsLoaded)return;
window.__hayyizUsageAnalyticsLoaded=true;
const endpoint='/api/analytics/collect';
const normalizePath=path=>(path.replace(/\/$/,'')||'/').replace(/\.html$/,'')||'/';
const page=normalizePath(location.pathname);
const pages=new Set(['/','/index.html','/about.html','/blog.html','/blog-1.html','/blog-2.html','/blog-3.html','/blog-4.html','/blog-5.html','/blog-6.html','/blog-7.html','/blog-8.html','/blog-9.html','/blog-10.html','/blog-11.html','/blog-12.html','/blog-13.html','/blog-14.html','/blog-15.html','/blog-16.html','/calculator.html','/cumulative.html','/draw.html','/gpa.html','/habits.html','/notes.html','/pomodoro.html','/required-score.html','/study-planner.html','/todo.html','/weighted.html','/assistant.html','/subject.html','/workspaces.html','/game.html','/secondary.html','/intermediate.html','/university.html','/first-intermediate.html','/second-intermediate.html','/third-intermediate.html','/first-secondary.html','/second-secondary.html','/third-secondary.html','/privacy.html','/terms.html','/contact.html','/founder.html']);
for(const path of Array.from(pages))if(path.endsWith('.html'))pages.add(path.slice(0,-5));
const events=new Set(['page_view','page_time','pomodoro_start','pomodoro_complete','task_create','task_complete','note_save','study_plan_export','gpa_calculate','drawing_export','habit_create','calendar_event_create']);
function privacySignal(){return navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true}
const currentUrl=new URL(location.href);
if(!pages.has(page)||(currentUrl.search&&page!=='/subject')||currentUrl.hash||currentUrl.username||currentUrl.password||privacySignal())return;
function send(event,seconds){
 const activeUrl=new URL(location.href);
 if(privacySignal()||!events.has(event)||normalizePath(activeUrl.pathname)!==page||(activeUrl.search&&page!=='/subject')||activeUrl.hash||activeUrl.username||activeUrl.password)return;
 const data={page,event};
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
 if(page==='/pomodoro'&&b.id==='timer-start-btn')send('pomodoro_start');
 if(page==='/draw'&&['btnExportDrawing','btnExportUnsaved'].includes(b.id))send('drawing_export');
 if(['/weighted','/cumulative','/required-score'].includes(page)&&['weighted-calculate-btn','cum-calculate-btn','req-calculate-btn'].includes(b.id))send('gpa_calculate');
 if(page==='/study-planner'&&['sp2-export-json','sp2-export-calendar'].includes(b.id))send('study_plan_export');
 if(page==='/calculator'&&b.id==='save-event-submit-btn')send('calendar_event_create');
 if(['/first-intermediate','/second-intermediate','/third-intermediate','/first-secondary','/second-secondary','/third-secondary'].includes(page)&&b.id==='calculate-btn')send('gpa_calculate');
},true);
addEventListener('hayyiz:task-created',()=>send('task_create'));
addEventListener('hayyiz:task-completed',()=>send('task_complete'));
addEventListener('hayyiz:note-saved',()=>send('note_save'));
addEventListener('hayyiz:habit-created',()=>send('habit_create'));
addEventListener('hayyiz:focus-completed',()=>send('pomodoro_complete'));
addEventListener('hayyiz:gpa-calculated',()=>send('gpa_calculate'));
})();

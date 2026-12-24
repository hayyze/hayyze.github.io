(function(){
'use strict';if(window.__hayyizUsageAnalyticsLoaded)return;window.__hayyizUsageAnalyticsLoaded=true;
const endpoint='/api/analytics/collect',page=location.pathname.replace(/\/$/,'')||'/';
function consented(){try{return window.localStorage.getItem('hayyiz-analytics-consent-v1')==='granted'}catch(_){return false}}
const pages=new Set(['/','/index.html','/about.html','/blog.html','/blog-1.html','/blog-2.html','/blog-3.html','/blog-4.html','/blog-5.html','/blog-6.html','/blog-7.html','/blog-8.html','/blog-9.html','/blog-10.html','/blog-11.html','/blog-12.html','/blog-13.html','/blog-14.html','/blog-15.html','/blog-16.html','/calculator.html','/cumulative.html','/draw.html','/gpa.html','/habits.html','/notes.html','/pomodoro.html','/required-score.html','/study-planner.html','/todo.html','/weighted.html','/assistant.html','/subject.html','/workspaces.html','/game.html','/secondary.html','/intermediate.html','/university.html','/first-intermediate.html','/second-intermediate.html','/third-intermediate.html','/first-secondary.html','/second-secondary.html','/third-secondary.html','/privacy.html','/terms.html','/contact.html','/founder.html']);
for(const path of Array.from(pages))if(path.endsWith('.html'))pages.add(path.slice(0,-5));
const events=new Set(['page_view','page_time','pomodoro_start','pomodoro_complete','task_create','task_complete','note_save','study_plan_export','gpa_calculate','drawing_export','habit_create','calendar_event_create']);
if(!pages.has(page)||!consented()||navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true)return;
function send(event,seconds){if(!consented()||navigator.doNotTrack==='1'||navigator.globalPrivacyControl===true||!events.has(event)||location.pathname!==page)return;const data={page,event};if(event==='page_time')data.duration_seconds=seconds;const body=JSON.stringify(data);try{if(navigator.sendBeacon&&navigator.sendBeacon(endpoint,new Blob([body],{type:'application/json'})))return}catch(_){}fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'}).catch(()=>{})}
send('page_view');let active=0,last=Date.now(),visible=document.visibilityState!=='hidden';
function tick(){const now=Date.now();if(!consented()){active=0;last=now;return}if(visible)active+=Math.max(0,Math.min(15,Math.floor((now-last)/1000)));last=now;if(active>=15)flush()}
function flush(){if(!consented()){active=0;return}if(active>0){const n=Math.min(30,active);active-=n;send('page_time',n)}}
const timer=setInterval(tick,5000);
window.addEventListener('hayyiz:analytics-consent',e=>{if(e.detail&&e.detail.choice==='denied')active=0;last=Date.now()});
window.addEventListener('storage',e=>{if(e.key!=='hayyiz-analytics-consent-v1')return;if(!consented())active=0;last=Date.now()});
document.addEventListener('visibilitychange',()=>{tick();visible=document.visibilityState!=='hidden';if(!visible)flush();last=Date.now()});
addEventListener('pagehide',()=>{tick();flush();clearInterval(timer)},{once:true});
document.addEventListener('click',e=>{const b=e.target&&e.target.closest?e.target.closest('button,[role=button]'):null;if(!b)return;if(page==='/pomodoro.html'&&b.id==='timer-start-btn')send('pomodoro_start');if(page==='/draw.html'&&['btnExportDrawing','btnExportUnsaved'].includes(b.id))send('drawing_export');
if(['/weighted.html','/cumulative.html','/required-score.html'].includes(page)&&['weighted-calculate-btn','cum-calculate-btn','req-calculate-btn'].includes(b.id))send('gpa_calculate');if(page==='/study-planner.html'&&['sp2-export-json','sp2-export-calendar'].includes(b.id))send('study_plan_export');if(page==='/calculator.html'&&b.id==='save-event-submit-btn')send('calendar_event_create')},true);
addEventListener('hayyiz:task-created',()=>send('task_create'));
addEventListener('hayyiz:task-completed',()=>send('task_complete'));
addEventListener('hayyiz:note-saved',()=>send('note_save'));
addEventListener('hayyiz:habit-created',()=>send('habit_create'));
addEventListener('hayyiz:focus-completed',()=>send('pomodoro_complete'));
addEventListener('hayyiz:gpa-calculated',()=>send('gpa_calculate'));
})();

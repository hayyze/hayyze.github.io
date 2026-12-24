const PAGES=new Set(['/','/index.html','/about.html','/blog.html','/calculator.html','/cumulative.html','/draw.html','/gpa.html','/habits.html','/notes.html','/pomodoro.html','/required-score.html','/study-planner.html','/todo.html','/weighted.html','/assistant.html','/subject.html','/workspaces.html','/game.html','/secondary.html','/intermediate.html','/university.html','/first-intermediate.html','/second-intermediate.html','/third-intermediate.html','/first-secondary.html','/second-secondary.html','/third-secondary.html','/privacy.html','/terms.html','/contact.html','/founder.html']);
const EVENTS=new Set(['page_view','page_time','pomodoro_start','pomodoro_complete','task_create','task_complete','note_save','study_plan_export','gpa_calculate','pdf_export','habit_create','calendar_event_create']);
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})}
export async function onRequestPost({request,env}){
 if(!env.USAGE_ANALYTICS)return json({error:'unavailable'},503);
 const origin=request.headers.get('Origin');let parsed;
 try{parsed=new URL(origin)}catch(_){return json({error:'origin_required'},403)}
 const own=new URL(request.url);
 if(parsed.origin!==own.origin||!(own.hostname==='hayyze.pages.dev'||own.hostname.endsWith('.hayyze.pages.dev')))return json({error:'origin_denied'},403);
 const size=Number(request.headers.get('Content-Length')||0);if(size>2048)return json({error:'too_large'},413);
 let data;try{data=await request.json()}catch(_){return json({error:'bad_json'},400)}
 if(!data||!PAGES.has(data.page)||!EVENTS.has(data.event))return json({error:'invalid_event'},400);
 const seconds=data.event==='page_time'?Number(data.duration_seconds):0;
 if(data.event==='page_time'&&(!Number.isInteger(seconds)||seconds<1||seconds>30))return json({error:'invalid_duration'},400);
 try{
  await env.USAGE_ANALYTICS.batch([env.USAGE_ANALYTICS.prepare('INSERT INTO usage_daily(day,page,event,event_count,duration_seconds,updated_at) VALUES(?,?,?,1,?,CURRENT_TIMESTAMP) ON CONFLICT(day,page,event) DO UPDATE SET event_count=event_count+1,duration_seconds=duration_seconds+excluded.duration_seconds,updated_at=CURRENT_TIMESTAMP').bind(new Date().toISOString().slice(0,10),data.page,data.event,seconds),env.USAGE_ANALYTICS.prepare(\"DELETE FROM usage_daily WHERE day < date('now','-90 days')\")]);
  return json({ok:true},202);
 }catch(_){return json({error:'storage_failed'},503)}
}

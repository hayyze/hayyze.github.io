const ALLOWED_PAGES=new Set(['/','/index.html','/about.html','/blog.html','/blog-1.html','/blog-2.html','/blog-3.html','/blog-4.html','/blog-5.html','/blog-6.html','/blog-7.html','/blog-8.html','/blog-9.html','/blog-10.html','/blog-11.html','/blog-12.html','/blog-13.html','/blog-14.html','/blog-15.html','/blog-16.html','/calculator.html','/cumulative.html','/draw.html','/gpa.html','/habits.html','/notes.html','/pomodoro.html','/required-score.html','/study-planner.html','/todo.html','/weighted.html','/assistant.html','/subject.html','/workspaces.html','/game.html','/secondary.html','/intermediate.html','/university.html','/first-intermediate.html','/second-intermediate.html','/third-intermediate.html','/first-secondary.html','/second-secondary.html','/third-secondary.html','/privacy.html','/terms.html','/contact.html','/founder.html']);
for(const page of Array.from(ALLOWED_PAGES))if(page.endsWith('.html'))ALLOWED_PAGES.add(page.slice(0,-5));
const ALLOWED_EVENTS=new Set(['page_view','page_time','pomodoro_start','pomodoro_complete','task_create','task_complete','note_save','study_plan_export','gpa_calculate','drawing_export','habit_create','calendar_event_create']);
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})}
async function readBody(request){const reader=request.body?.getReader();if(!reader)return null;const chunks=[];let size=0;try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>2048){await reader.cancel();return null}chunks.push(part.value)}}catch(_){return null}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}try{return JSON.parse(new TextDecoder().decode(bytes))}catch(_){return undefined}}
export async function onRequestPost({request,env}){
 if(!env.USAGE_ANALYTICS)return json({error:'unavailable'},503);
 const origin=request.headers.get('Origin');let parsed;
 try{parsed=new URL(origin)}catch(_){return json({error:'origin_required'},403)}
 const own=new URL(request.url);
 if(parsed.origin!==own.origin||!(own.hostname==='hayyze.pages.dev'||own.hostname.endsWith('.hayyze.pages.dev')))return json({error:'origin_denied'},403);
 const size=Number(request.headers.get('Content-Length')||0);if(size>2048)return json({error:'too_large'},413);
 const data=await readBody(request);if(data===null)return json({error:'too_large_or_unreadable'},413);if(data===undefined)return json({error:'bad_json'},400);
 if(!data||!ALLOWED_PAGES.has(data.page)||!ALLOWED_EVENTS.has(data.event))return json({error:'invalid_event'},400);
 const seconds=data.event==='page_time'?Number(data.duration_seconds):0;
 if(data.event==='page_time'&&(!Number.isInteger(seconds)||seconds<1||seconds>30))return json({error:'invalid_duration'},400);
 try{
  await env.USAGE_ANALYTICS.batch([env.USAGE_ANALYTICS.prepare('INSERT INTO usage_daily(day,page,event,event_count,duration_seconds,updated_at) VALUES(?,?,?,1,?,CURRENT_TIMESTAMP) ON CONFLICT(day,page,event) DO UPDATE SET event_count=event_count+1,duration_seconds=duration_seconds+excluded.duration_seconds,updated_at=CURRENT_TIMESTAMP').bind(new Date().toISOString().slice(0,10),data.page,data.event,seconds),env.USAGE_ANALYTICS.prepare(`DELETE FROM usage_daily WHERE day < date('now','-90 days')`)]);
  return json({ok:true},202);
 }catch(_){return json({error:'storage_failed'},503)}
}

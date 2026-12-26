const LIMITS=Object.freeze({minute:120,day:15000,maxBodyBytes:2048,maxDurationSeconds:60,cleanupRowsPerDay:1200});
export const ALLOWED_PAGES=new Set(['/','/index.html','/about.html','/blog.html','/blog-1.html','/blog-2.html','/blog-3.html','/blog-4.html','/blog-5.html','/blog-6.html','/blog-7.html','/blog-8.html','/blog-9.html','/blog-10.html','/blog-11.html','/blog-12.html','/blog-13.html','/blog-14.html','/blog-15.html','/blog-16.html','/calculator.html','/cumulative.html','/draw.html','/gpa.html','/habits.html','/notes.html','/pomodoro.html','/required-score.html','/study-planner.html','/todo.html','/weighted.html','/assistant.html','/subject.html','/workspaces.html','/game.html','/secondary.html','/intermediate.html','/university.html','/first-intermediate.html','/second-intermediate.html','/third-intermediate.html','/first-secondary.html','/second-secondary.html','/third-secondary.html','/privacy.html','/terms.html','/contact.html','/founder.html']);
for(const page of Array.from(ALLOWED_PAGES))if(page.endsWith('.html'))ALLOWED_PAGES.add(page.slice(0,-5));
export const PAGE_LABELS=Object.freeze({
  "/": "الرئيسية",
  "/about": "عن حيز",
  "/blog": "مدونة حيز",
  "/blog-1": "مقال: تقنية بومودورو",
  "/blog-2": "مقال: تنظيم المهام الدراسية",
  "/blog-3": "مقال: المعدل التراكمي",
  "/blog-4": "مقال: تدوين الملاحظات",
  "/blog-5": "مقال: العادات الدراسية",
  "/blog-6": "مقال: الاستراحة الذهنية",
  "/blog-7": "مقال: منظومة حيز الدراسية",
  "/blog-8": "مقال: خصوصية البيانات",
  "/blog-9": "مقال: بداية استخدام حيز",
  "/blog-10": "مقال: المذاكرة للاختبارات",
  "/blog-11": "مقال: التغلب على التشتت",
  "/blog-12": "مقال: تنظيم الأسبوع الدراسي",
  "/blog-13": "مقال: الذكاء الاصطناعي والمذاكرة",
  "/blog-14": "مقال: تقوية الذاكرة",
  "/blog-15": "مقال: زيادة التركيز",
  "/blog-16": "مقال: النسبة الموزونة",
  "/calculator": "تقويم الطالب",
  "/cumulative": "حاسبة المعدل التراكمي",
  "/draw": "مساحة الكتابة الحرة",
  "/gpa": "حاسبات المعدل والقبول",
  "/habits": "متتبع العادات",
  "/notes": "دفتر الملاحظات",
  "/pomodoro": "مؤقت بومودورو",
  "/required-score": "حاسبة الدرجة المطلوبة",
  "/study-planner": "منظم المذاكرة",
  "/todo": "قائمة المهام",
  "/weighted": "حاسبة النسبة الموزونة",
  "/assistant": "المساعد الدراسي",
  "/subject": "المواد الدراسية",
  "/workspaces": "المساحات الدراسية",
  "/game": "لعبة جماد حيوان نبات",
  "/secondary": "حاسبات المرحلة الثانوية",
  "/intermediate": "حاسبات المرحلة المتوسطة",
  "/university": "حاسبات القبول الجامعي",
  "/first-intermediate": "حاسبة أول متوسط",
  "/second-intermediate": "حاسبة ثاني متوسط",
  "/third-intermediate": "حاسبة ثالث متوسط",
  "/first-secondary": "حاسبة أول ثانوي",
  "/second-secondary": "حاسبة ثاني ثانوي",
  "/third-secondary": "حاسبة ثالث ثانوي",
  "/privacy": "سياسة الخصوصية",
  "/terms": "شروط الاستخدام",
  "/contact": "تواصل معنا",
  "/founder": "عن مؤسس حيز"
});
const ALLOWED_EVENTS=new Set(['page_view','page_time','pomodoro_start','pomodoro_complete','task_create','task_complete','note_save','study_plan_export','gpa_calculate','drawing_export','habit_create','calendar_event_create']);

function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})}
async function readBody(request){
 const reader=request.body?.getReader();if(!reader)return null;
 const chunks=[];let size=0;
 try{
  while(true){
   const part=await reader.read();if(part.done)break;
   size+=part.value.byteLength;
   if(size>LIMITS.maxBodyBytes){await reader.cancel();return null}
   chunks.push(part.value);
  }
 }catch(_){return null}
 const bytes=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 try{return JSON.parse(new TextDecoder().decode(bytes))}catch(_){return undefined}
}
function rowsWritten(result){
 const value=Number(result?.meta?.rows_written);
 if(!Number.isFinite(value)||value<0)throw new Error('d1_write_metadata_unavailable');
 return value;
}
function returnedRow(result){
 if(!Array.isArray(result?.results))throw new Error('d1_counter_result_unavailable');
 return result.results[0]||null;
}
async function incrementCounter(db,bucket,windowStart,limit){
 const result=await db.prepare(`
  INSERT INTO analytics_ingest_rate_limits(bucket,window_start,request_count)
  VALUES(?,?,1)
  ON CONFLICT(bucket) DO UPDATE SET
   window_start=excluded.window_start,
   request_count=CASE
    WHEN analytics_ingest_rate_limits.window_start=excluded.window_start
    THEN analytics_ingest_rate_limits.request_count+1
    ELSE 1
   END
  WHERE analytics_ingest_rate_limits.window_start<>excluded.window_start
     OR analytics_ingest_rate_limits.request_count<?
  RETURNING request_count
 `).bind(bucket,windowStart,limit).all();
 return {row:returnedRow(result),rowsWritten:rowsWritten(result)};
}
async function claimDailyCleanup(db,dayStart){
 const result=await db.prepare(`
  INSERT INTO analytics_ingest_rate_limits(bucket,window_start,request_count)
  VALUES(3,?,1)
  ON CONFLICT(bucket) DO UPDATE SET window_start=excluded.window_start,request_count=1
  WHERE analytics_ingest_rate_limits.window_start<>excluded.window_start
  RETURNING request_count
 `).bind(dayStart).all();
 return {claimed:!!returnedRow(result),rowsWritten:rowsWritten(result)};
}

export async function recordUsageEvent(db,data,now=new Date()){
 const timestamp=now instanceof Date?now.getTime():Number(now);
 if(!Number.isFinite(timestamp))throw new Error('invalid_analytics_timestamp');
 const minuteStart=Math.floor(timestamp/60000)*60;
 const dayStart=Math.floor(timestamp/86400000)*86400;
 const dayCounter=await incrementCounter(db,1,dayStart,LIMITS.day);
 if(!dayCounter.row)return {status:429,rowsWritten:dayCounter.rowsWritten,counterRowsWritten:dayCounter.rowsWritten,dayCounterRowsWritten:dayCounter.rowsWritten,minuteCounterRowsWritten:0,cleanupClaimRowsWritten:0,usageRowsWritten:0,usageUpsertRowsWritten:0,cleanupRowsWritten:0};
 const minuteCounter=await incrementCounter(db,2,minuteStart,LIMITS.minute);
 const baseCounterRowsWritten=dayCounter.rowsWritten+minuteCounter.rowsWritten;
 if(!minuteCounter.row)return {status:429,rowsWritten:baseCounterRowsWritten,counterRowsWritten:baseCounterRowsWritten,dayCounterRowsWritten:dayCounter.rowsWritten,minuteCounterRowsWritten:minuteCounter.rowsWritten,cleanupClaimRowsWritten:0,usageRowsWritten:0,usageUpsertRowsWritten:0,cleanupRowsWritten:0};
 const cleanup=await claimDailyCleanup(db,dayStart);
 const counterRowsWritten=baseCounterRowsWritten+cleanup.rowsWritten;
 const day=new Date(timestamp).toISOString().slice(0,10);
 const seconds=data.event==='page_time'?Number(data.duration_seconds):0;
 const statements=[
  db.prepare('INSERT INTO usage_daily(day,page,event,event_count,duration_seconds,updated_at) VALUES(?,?,?,1,?,CURRENT_TIMESTAMP) ON CONFLICT(day,page,event) DO UPDATE SET event_count=event_count+1,duration_seconds=duration_seconds+excluded.duration_seconds,updated_at=CURRENT_TIMESTAMP').bind(day,data.page,data.event,seconds)
 ];
 if(cleanup.claimed){
  statements.push(db.prepare("DELETE FROM usage_daily WHERE rowid IN (SELECT rowid FROM usage_daily WHERE day < date('now','-90 days') LIMIT ?)").bind(LIMITS.cleanupRowsPerDay));
 }
 const results=await db.batch(statements);
 if(!Array.isArray(results)||results.length!==statements.length)throw new Error('d1_aggregate_result_unavailable');
 const usageUpsertRowsWritten=rowsWritten(results[0]);
 const cleanupRowsWritten=cleanup.claimed?rowsWritten(results[1]):0;
 const usageRowsWritten=usageUpsertRowsWritten+cleanupRowsWritten;
 return {status:202,rowsWritten:counterRowsWritten+usageRowsWritten,counterRowsWritten,dayCounterRowsWritten:dayCounter.rowsWritten,minuteCounterRowsWritten:minuteCounter.rowsWritten,cleanupClaimRowsWritten:cleanup.rowsWritten,usageRowsWritten,usageUpsertRowsWritten,cleanupRowsWritten};
}

export async function onRequestPost({request,env}){
 if(!env.USAGE_ANALYTICS)return json({error:'unavailable'},503);
 const origin=request.headers.get('Origin');let parsed;
 try{parsed=new URL(origin)}catch(_){return json({error:'origin_required'},403)}
 const own=new URL(request.url);
 if(parsed.origin!==own.origin||!(own.hostname==='hayyze.pages.dev'||own.hostname.endsWith('.hayyze.pages.dev')))return json({error:'origin_denied'},403);
 const size=Number(request.headers.get('Content-Length')||0);
 if(size>LIMITS.maxBodyBytes)return json({error:'too_large'},413);
 const data=await readBody(request);
 if(data===null)return json({error:'too_large_or_unreadable'},413);
 if(data===undefined)return json({error:'bad_json'},400);
 if(!data||!ALLOWED_PAGES.has(data.page)||!ALLOWED_EVENTS.has(data.event))return json({error:'invalid_event'},400);
 const seconds=data.event==='page_time'?Number(data.duration_seconds):0;
 if(data.event==='page_time'&&(!Number.isInteger(seconds)||seconds<1||seconds>LIMITS.maxDurationSeconds))return json({error:'invalid_duration'},400);
 try{
  const result=await recordUsageEvent(env.USAGE_ANALYTICS,data);
  return result.status===429?json({error:'rate_limited'},429):json({ok:true},202);
 }catch(_){return json({error:'storage_unavailable'},503)}
}

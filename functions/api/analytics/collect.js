const LIMITS=Object.freeze({minute:300,day:15000,maxBodyBytes:2048,maxDurationSeconds:60,cleanupRowsPerDay:1200});
export const ALLOWED_PAGES=new Set(['/','/index.html','/about.html','/blog.html','/blog-1.html','/blog-2.html','/blog-3.html','/blog-4.html','/blog-5.html','/blog-6.html','/blog-7.html','/blog-8.html','/blog-9.html','/blog-10.html','/blog-11.html','/blog-12.html','/blog-13.html','/blog-14.html','/blog-15.html','/blog-16.html','/calculator.html','/cumulative.html','/draw.html','/gpa.html','/habits.html','/notes.html','/pomodoro.html','/required-score.html','/study-planner.html','/todo.html','/weighted.html','/assistant.html','/subject.html','/workspaces.html','/game.html','/secondary.html','/intermediate.html','/university.html','/first-intermediate.html','/second-intermediate.html','/third-intermediate.html','/first-secondary.html','/second-secondary.html','/third-secondary.html','/privacy.html','/terms.html','/contact.html','/founder.html']);
for(const page of Array.from(ALLOWED_PAGES))if(page.endsWith('.html'))ALLOWED_PAGES.add(page.slice(0,-5));
const ALLOWED_EVENTS=new Set(['page_view','page_time','pomodoro_start','pomodoro_complete','task_create','task_complete','note_save','study_plan_export','study_plan_create','study_plan_share','gpa_calculate','drawing_export','habit_create','calendar_event_create']);

// Campaign attribution allowlists mirror usage-analytics.js. Only these exact values
// may be stored; anything else is rejected rather than persisted as an arbitrary string.
export const ALLOWED_SOURCES=new Set(['instagram','youtube','tiktok','x','reddit','google','whatsapp','share','direct']);
export const ALLOWED_MEDIUMS=new Set(['organic','social','profile','bio','share','search','referral']);
const CAMPAIGN_PATTERN=/^(?:(?:reel|story|post|shorts)\d{2}|study_plan_card|profile)$/;
// Returns null when no attribution is present, false when malformed, else the clean object.
export function parseAttribution(data){
 const hasSource=data.source!==undefined,hasMedium=data.medium!==undefined,hasCampaign=data.campaign!==undefined;
 if(!hasSource&&!hasMedium&&!hasCampaign)return null;
 if(!hasSource||typeof data.source!=='string'||!ALLOWED_SOURCES.has(data.source))return false;
 const result={source:data.source,medium:'',campaign:''};
 if(hasMedium){if(typeof data.medium!=='string'||!ALLOWED_MEDIUMS.has(data.medium))return false;result.medium=data.medium}
 if(hasCampaign){if(typeof data.campaign!=='string'||!CAMPAIGN_PATTERN.test(data.campaign))return false;result.campaign=data.campaign}
 return result;
}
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
 const dayStart=Math.floor((timestamp+10800000)/86400000)*86400-10800;
 const dayCounter=await incrementCounter(db,1,dayStart,LIMITS.day);
 if(!dayCounter.row)return {status:429,rowsWritten:dayCounter.rowsWritten,counterRowsWritten:dayCounter.rowsWritten,dayCounterRowsWritten:dayCounter.rowsWritten,minuteCounterRowsWritten:0,cleanupClaimRowsWritten:0,usageRowsWritten:0,usageUpsertRowsWritten:0,cleanupRowsWritten:0};
 const minuteCounter=await incrementCounter(db,2,minuteStart,LIMITS.minute);
 const baseCounterRowsWritten=dayCounter.rowsWritten+minuteCounter.rowsWritten;
 if(!minuteCounter.row)return {status:429,rowsWritten:baseCounterRowsWritten,counterRowsWritten:baseCounterRowsWritten,dayCounterRowsWritten:dayCounter.rowsWritten,minuteCounterRowsWritten:minuteCounter.rowsWritten,cleanupClaimRowsWritten:0,usageRowsWritten:0,usageUpsertRowsWritten:0,cleanupRowsWritten:0};
 const cleanup=await claimDailyCleanup(db,dayStart);
 const counterRowsWritten=baseCounterRowsWritten+cleanup.rowsWritten;
 const day=new Date(timestamp+10800000).toISOString().slice(0,10);
 const seconds=data.event==='page_time'?Number(data.duration_seconds):0;
 const attribution=parseAttribution(data);
 const statements=[
  db.prepare('INSERT INTO usage_daily(day,page,event,event_count,duration_seconds,updated_at) VALUES(?,?,?,1,?,CURRENT_TIMESTAMP) ON CONFLICT(day,page,event) DO UPDATE SET event_count=event_count+1,duration_seconds=duration_seconds+excluded.duration_seconds,updated_at=CURRENT_TIMESTAMP').bind(day,data.page,data.event,seconds)
 ];
 // Attributed events (except page_time, which would inflate the source table with
 // duration chunks) also land in usage_source_daily. Migration 0004 must be applied
 // before deploy: the once-daily cleanup below touches that table on the first
 // accepted event of the day, so without it the whole batch fails.
 const writeSource=attribution&&data.event!=='page_time';
 if(writeSource){
  statements.push(db.prepare('INSERT INTO usage_source_daily(day,source,medium,campaign,page,event,event_count,duration_seconds,updated_at) VALUES(?,?,?,?,?,?,1,?,CURRENT_TIMESTAMP) ON CONFLICT(day,source,medium,campaign,page,event) DO UPDATE SET event_count=event_count+1,duration_seconds=duration_seconds+excluded.duration_seconds,updated_at=CURRENT_TIMESTAMP').bind(day,attribution.source,attribution.medium,attribution.campaign,data.page,data.event,seconds));
 }
 if(cleanup.claimed){
  // Each aggregate table gets the full 1,200-row daily cleanup cap.
  statements.push(db.prepare("DELETE FROM usage_daily WHERE rowid IN (SELECT rowid FROM usage_daily WHERE day < date('now','+3 hours','-90 days') LIMIT ?)").bind(LIMITS.cleanupRowsPerDay));
  statements.push(db.prepare("DELETE FROM usage_source_daily WHERE rowid IN (SELECT rowid FROM usage_source_daily WHERE day < date('now','+3 hours','-90 days') LIMIT ?)").bind(LIMITS.cleanupRowsPerDay));
  statements.push(db.prepare("DELETE FROM usage_visit_type_daily WHERE rowid IN (SELECT rowid FROM usage_visit_type_daily WHERE day < date('now','+3 hours','-90 days') LIMIT ?)").bind(LIMITS.cleanupRowsPerDay));
 }
 const results=await db.batch(statements);
 if(!Array.isArray(results)||results.length!==statements.length)throw new Error('d1_aggregate_result_unavailable');
 const usageUpsertRowsWritten=rowsWritten(results[0]);
 const sourceRowsWritten=writeSource?rowsWritten(results[1]):0;
 const cleanupStart=writeSource?2:1;
 const cleanupRowsWritten=cleanup.claimed?rowsWritten(results[cleanupStart])+rowsWritten(results[cleanupStart+1])+rowsWritten(results[cleanupStart+2]):0;
 const usageRowsWritten=usageUpsertRowsWritten+sourceRowsWritten+cleanupRowsWritten;
 return {status:202,rowsWritten:counterRowsWritten+usageRowsWritten,counterRowsWritten,dayCounterRowsWritten:dayCounter.rowsWritten,minuteCounterRowsWritten:minuteCounter.rowsWritten,cleanupClaimRowsWritten:cleanup.rowsWritten,usageRowsWritten,usageUpsertRowsWritten,sourceRowsWritten,cleanupRowsWritten};
}

export async function recordVisitType(db,visitType,now=new Date()){
 if(visitType!=='new'&&visitType!=='returning')return {status:400};
 const timestamp=now instanceof Date?now.getTime():Number(now);
 if(!Number.isFinite(timestamp))throw new Error('invalid_analytics_timestamp');
 const minuteStart=Math.floor(timestamp/60000)*60;
 const dayStart=Math.floor((timestamp+10800000)/86400000)*86400-10800;
 const dayCounter=await incrementCounter(db,1,dayStart,LIMITS.day);
 if(!dayCounter.row)return {status:429};
 const minuteCounter=await incrementCounter(db,2,minuteStart,LIMITS.minute);
 if(!minuteCounter.row)return {status:429};
 const cleanup=await claimDailyCleanup(db,dayStart);
 const day=new Date(timestamp+10800000).toISOString().slice(0,10);
 if(cleanup.claimed){
  await db.prepare("DELETE FROM usage_visit_type_daily WHERE rowid IN (SELECT rowid FROM usage_visit_type_daily WHERE day < date('now','+3 hours','-90 days') LIMIT ?)").bind(LIMITS.cleanupRowsPerDay).run();
 }
 await db.prepare("INSERT INTO usage_visit_type_daily(day,visit_type,visit_count) VALUES(?,?,1) ON CONFLICT(day,visit_type) DO UPDATE SET visit_count=visit_count+1").bind(day,visitType).run();
 return {status:202};
}

export async function onRequestPost({request,env}){
 if(!env.USAGE_ANALYTICS)return json({error:'unavailable'},503);
 const origin=request.headers.get('Origin');let parsed;
 try{parsed=new URL(origin)}catch(_){return json({error:'origin_required'},403)}
 const own=new URL(request.url);
 if(parsed.origin!==own.origin||own.hostname!=='hayyze.pages.dev')return json({error:'origin_denied'},403);
 const size=Number(request.headers.get('Content-Length')||0);
 if(size>LIMITS.maxBodyBytes)return json({error:'too_large'},413);
 const data=await readBody(request);
 if(data===null)return json({error:'too_large_or_unreadable'},413);
 if(data===undefined)return json({error:'bad_json'},400);
 if(data&&Object.prototype.hasOwnProperty.call(data,'visit_type')){
  if(Object.keys(data).length!==1||(data.visit_type!=='new'&&data.visit_type!=='returning'))return json({error:'invalid_visit_type'},400);
  try{const result=await recordVisitType(env.USAGE_ANALYTICS,data.visit_type);return result.status===429?json({error:'rate_limited'},429):json({ok:true},202)}catch(_){return json({error:'storage_unavailable'},503)}
 }
 if(!data||!ALLOWED_PAGES.has(data.page)||!ALLOWED_EVENTS.has(data.event))return json({error:'invalid_event'},400);
 const seconds=data.event==='page_time'?Number(data.duration_seconds):0;
 if(data.event==='page_time'&&(!Number.isInteger(seconds)||seconds<1||seconds>LIMITS.maxDurationSeconds))return json({error:'invalid_duration'},400);
 if(parseAttribution(data)===false)return json({error:'invalid_attribution'},400);
 try{
  const result=await recordUsageEvent(env.USAGE_ANALYTICS,data);
  return result.status===429?json({error:'rate_limited'},429):json({ok:true},202);
 }catch(_){return json({error:'storage_unavailable'},503)}
}

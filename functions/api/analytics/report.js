const LIMITS=Object.freeze({invalidPerIpMinute:8,invalidGlobalMinute:120,invalidGlobalDay:500,cleanupRowsPerDay:500});

function json(data,status=200,extra={}) {
 const headers=new Headers({
  'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':'no-store, private, max-age=0',
  'Pragma':'no-cache',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Vary':'Origin',
  ...extra
 });
 return new Response(JSON.stringify(data),{status,headers});
}

async function equal(a,b) {
 if(typeof a!=='string'||typeof b!=='string')return false;
 const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
 const [left,right]=await Promise.all([digest(a),digest(b)]);
 let diff=0;
 for(let i=0;i<left.length;i++)diff|=left[i]^right[i];
 return diff===0;
}

async function hashClientIp(secret,ip) {
 const key=await crypto.subtle.importKey(
  'raw',
  new TextEncoder().encode(secret),
  {name:'HMAC',hash:'SHA-256'},
  false,
  ['sign']
 );
 const digest=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(ip));
 return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function incrementWindow(db,bucket,windowStart,limit) {
 const row=await db.prepare(`
  INSERT INTO analytics_admin_rate_limits (bucket,window_start,request_count)
  VALUES (?, ?, 1)
  ON CONFLICT(bucket) DO UPDATE SET
   request_count=CASE
    WHEN analytics_admin_rate_limits.window_start=excluded.window_start
    THEN analytics_admin_rate_limits.request_count+1
    ELSE 1
   END,
   window_start=excluded.window_start
  WHERE analytics_admin_rate_limits.window_start<>excluded.window_start
     OR analytics_admin_rate_limits.request_count<?
  RETURNING request_count
 `).bind(bucket,windowStart,limit).first();
 if(!row)return null;
 if(!Number.isFinite(Number(row.request_count)))throw new Error('rate_limit_unavailable');
 return Number(row.request_count);
}

function tooMany(retryAfter,origin) {
 return json({error:'rate_limited'},429,{'Retry-After':String(retryAfter),'Access-Control-Allow-Origin':origin});
}

export async function onRequestGet({request,env}) {
 const origin=request.headers.get('Origin');
 const requestUrl=new URL(request.url);
 if((origin&&origin!==requestUrl.origin)||request.headers.get('Sec-Fetch-Site')==='cross-site') {
  return json({error:'forbidden'},403,{'Access-Control-Allow-Origin':requestUrl.origin});
 }

 const expected=env.ANALYTICS_ADMIN_TOKEN;
 const authorization=request.headers.get('Authorization')||'';
 const match=/^Bearer ([^\s]{24,512})$/i.exec(authorization);
 const supplied=match?match[1]:'';
 if(typeof expected!=='string'||expected.length<24||expected.length>512||/\s/.test(expected)||!env.USAGE_ANALYTICS) {
  return json({error:'unavailable'},503,{'Access-Control-Allow-Origin':requestUrl.origin});
 }

 // A valid administrator credential bypasses abuse counters.
 const authenticated=!!match&&await equal(supplied,expected);
 if(!authenticated) {
  const clientIp=request.headers.get('CF-Connecting-IP');
  if(!clientIp||clientIp.length>64) return json({error:'unavailable'},503,{'Access-Control-Allow-Origin':requestUrl.origin});

  const now=Math.floor(Date.now()/1000);
  const windowStart=Math.floor(now/60)*60;
  const dayStart=Math.floor((now+10800)/86400)*86400-10800;
  const retryAfter=Math.max(1,60-(now-windowStart));
  const retryAfterDay=Math.max(1,86400-(now-dayStart));
  try {
   // Bound total invalid-credential writes account-wide before touching per-IP buckets.
   const dayCount=await incrementWindow(env.USAGE_ANALYTICS,'global-day',dayStart,LIMITS.invalidGlobalDay);
   if(dayCount===null)return tooMany(retryAfterDay,requestUrl.origin);

   const ipHash=await hashClientIp(expected,clientIp);
   const ipCount=await incrementWindow(env.USAGE_ANALYTICS,'ip:'+ipHash,windowStart,LIMITS.invalidPerIpMinute);
   if(ipCount===null)return tooMany(retryAfter,requestUrl.origin);

   const globalCount=await incrementWindow(env.USAGE_ANALYTICS,'global',windowStart,LIMITS.invalidGlobalMinute);
   if(globalCount===null)return tooMany(retryAfter,requestUrl.origin);

   // Clean stale pseudonymous IP buckets once per Riyadh day (UTC+3), with a hard row cap.
   const cleanupClaim=await incrementWindow(env.USAGE_ANALYTICS,'cleanup-day',dayStart,1);
   if(cleanupClaim!==null) {
    await env.USAGE_ANALYTICS.prepare(`
     DELETE FROM analytics_admin_rate_limits
     WHERE rowid IN (
      SELECT rowid FROM analytics_admin_rate_limits
      WHERE bucket LIKE 'ip:%' AND window_start<?
      LIMIT ?
     )
    `).bind(windowStart-120,LIMITS.cleanupRowsPerDay).run();
   }
  } catch(_) {
   return json({error:'temporarily_unavailable'},503,{'Access-Control-Allow-Origin':requestUrl.origin});
  }
  return json({error:'unauthorized'},401,{'Access-Control-Allow-Origin':requestUrl.origin});
 }

 try {
  const [rows,totals,sourceRows,visitRows]=await Promise.all([
   env.USAGE_ANALYTICS.prepare("SELECT day,page,event,event_count,duration_seconds FROM usage_daily WHERE day>=date('now','+3 hours','-30 days') ORDER BY day DESC,event_count DESC").all(),
   env.USAGE_ANALYTICS.prepare("SELECT COALESCE(SUM(CASE WHEN event='page_view' THEN event_count ELSE 0 END),0) page_views,COALESCE(SUM(CASE WHEN event='page_time' THEN duration_seconds ELSE 0 END),0) active_seconds,COALESCE(SUM(CASE WHEN event NOT IN ('page_view','page_time','server_view') THEN event_count ELSE 0 END),0) actions FROM usage_daily WHERE day>=date('now','+3 hours','-30 days')").first(),
   // Requires migration 0004; without it the report fails closed (503) by design.
   env.USAGE_ANALYTICS.prepare("SELECT source,medium,campaign,page,event,SUM(event_count) event_count,SUM(duration_seconds) duration_seconds FROM usage_source_daily WHERE day>=date('now','+3 hours','-30 days') GROUP BY source,medium,campaign,page,event ORDER BY event_count DESC LIMIT 2000").all(),
   env.USAGE_ANALYTICS.prepare("SELECT day,visit_type,visit_count FROM usage_visit_type_daily WHERE day>=date('now','+3 hours','-30 days') ORDER BY day DESC,visit_type").all()
  ]);
  return json({range_days:30,totals,rows:rows.results||[],source_rows:sourceRows.results||[],visit_rows:visitRows.results||[]},200,{'Access-Control-Allow-Origin':requestUrl.origin});
 } catch(_) {
  return json({error:'report_failed'},503,{'Access-Control-Allow-Origin':requestUrl.origin});
 }
}

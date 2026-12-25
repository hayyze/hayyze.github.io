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

function equal(a,b) {
 if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
 let diff=0;
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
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

async function incrementWindow(db,bucket,windowStart) {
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
  RETURNING request_count
 `).bind(bucket,windowStart).first();
 if(!row||!Number.isFinite(Number(row.request_count)))throw new Error('rate_limit_unavailable');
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
 const match=/^Bearer ([^\\s]{24,512})$/i.exec(authorization);
 const supplied=match?match[1]:'';
 if(typeof expected!=='string'||expected.length<24||expected.length>512||/\\s/.test(expected)||!env.USAGE_ANALYTICS) {
  return json({error:'unavailable'},503,{'Access-Control-Allow-Origin':requestUrl.origin});
 }

 // A valid administrator credential bypasses abuse counters so invalid requests
 // cannot consume the administrator's global request budget.
 const authenticated=!!match&&equal(supplied,expected);
 if(!authenticated) {
  const clientIp=request.headers.get('CF-Connecting-IP');
  if(!clientIp||clientIp.length>64) return json({error:'unavailable'},503,{'Access-Control-Allow-Origin':requestUrl.origin});

  const now=Math.floor(Date.now()/1000);
  const windowStart=Math.floor(now/60)*60;
  const retryAfter=Math.max(1,60-(now-windowStart));
  try {
   const ipHash=await hashClientIp(expected,clientIp);
   const globalCount=await incrementWindow(env.USAGE_ANALYTICS,'global',windowStart);
   if(globalCount>120) return tooMany(retryAfter,requestUrl.origin);
   const ipCount=await incrementWindow(env.USAGE_ANALYTICS,'ip:'+ipHash,windowStart);
   if(ipCount>8) return tooMany(retryAfter,requestUrl.origin);

   if(Math.random()<0.02) {
    await env.USAGE_ANALYTICS.prepare('DELETE FROM analytics_admin_rate_limits WHERE window_start < ?')
     .bind(windowStart-120).run();
   }
  } catch(_) {
   return json({error:'temporarily_unavailable'},503,{'Access-Control-Allow-Origin':requestUrl.origin});
  }
  return json({error:'unauthorized'},401,{'Access-Control-Allow-Origin':requestUrl.origin});
 }

 try {
  const [rows,totals]=await Promise.all([
   env.USAGE_ANALYTICS.prepare("SELECT day,page,event,event_count,duration_seconds FROM usage_daily WHERE day>=date('now','-30 days') ORDER BY day DESC,event_count DESC").all(),
   env.USAGE_ANALYTICS.prepare("SELECT COALESCE(SUM(CASE WHEN event='page_view' THEN event_count ELSE 0 END),0) page_views,COALESCE(SUM(CASE WHEN event='page_time' THEN duration_seconds ELSE 0 END),0) active_seconds,COALESCE(SUM(CASE WHEN event NOT IN ('page_view','page_time') THEN event_count ELSE 0 END),0) actions FROM usage_daily WHERE day>=date('now','-30 days')").first()
  ]);
  return json({range_days:30,totals,rows:rows.results||[]},200,{'Access-Control-Allow-Origin':requestUrl.origin});
 } catch(_) {
  return json({error:'report_failed'},503,{'Access-Control-Allow-Origin':requestUrl.origin});
 }
}

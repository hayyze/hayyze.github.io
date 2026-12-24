function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})}
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
export async function onRequestGet({request,env}){
 const expected=env.ANALYTICS_ADMIN_TOKEN,supplied=(request.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'');
 if(!expected||!equal(supplied,expected))return json({error:'unauthorized'},401);
 if(!env.USAGE_ANALYTICS)return json({error:'unavailable'},503);
 try{
  const [rows,totals]=await Promise.all([
   env.USAGE_ANALYTICS.prepare("SELECT day,page,event,event_count,duration_seconds FROM usage_daily WHERE day>=date('now','-30 days') ORDER BY day DESC,event_count DESC").all(),
   env.USAGE_ANALYTICS.prepare("SELECT COALESCE(SUM(CASE WHEN event='page_view' THEN event_count ELSE 0 END),0) page_views,COALESCE(SUM(CASE WHEN event='page_time' THEN duration_seconds ELSE 0 END),0) active_seconds,COALESCE(SUM(CASE WHEN event NOT IN ('page_view','page_time') THEN event_count ELSE 0 END),0) actions FROM usage_daily WHERE day>=date('now','-30 days')").first()
  ]);
  return json({range_days:30,totals,rows:rows.results||[]});
 }catch(_){return json({error:'report_failed'},503)}
}

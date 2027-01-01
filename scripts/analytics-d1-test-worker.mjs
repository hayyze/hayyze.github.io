import { onRequestPost, recordUsageEvent } from '../functions/api/analytics/collect.js';

function response(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}})}
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname==='/__health')return new Response('ok');
  if(url.pathname==='/__record'&&request.method==='POST'){
   try{const input=await request.json();const result=await recordUsageEvent(env.USAGE_ANALYTICS,input.data,new Date(input.now));return response(result)}
   catch(_){return response({error:'local_d1_test_failed'},500)}
  }
  if(url.pathname==='/__collect-limit-test'&&request.method==='POST'){
   const input=await request.json(),body=JSON.stringify({page:'/',event:'page_time',duration_seconds:input.seconds});
   const simulated=new Request('https://hayyze.pages.dev/api/analytics/collect',{method:'POST',headers:{Origin:'https://hayyze.pages.dev','Content-Type':'application/json','Content-Length':String(body.length)},body});
   const result=await onRequestPost({request:simulated,env});
   return response({status:result.status,body:await result.json()});
  }
  if(url.pathname==='/__seed-old'&&request.method==='POST'){
   const result=await env.USAGE_ANALYTICS.prepare("INSERT INTO usage_daily(day,page,event,event_count,duration_seconds,updated_at) VALUES('2000-01-01','/','pomodoro_start',1,0,CURRENT_TIMESTAMP)").run();
   return response({rows_written:result.meta?.rows_written});
  }
  if(url.pathname==='/__seed-counters'&&request.method==='POST'){
   const input=await request.json(),timestamp=new Date(input.now).getTime(),dayStart=Math.floor((timestamp+10800000)/86400000)*86400-10800,minuteStart=Math.floor(timestamp/60000)*60;
   const results=await env.USAGE_ANALYTICS.batch([
    env.USAGE_ANALYTICS.prepare('INSERT INTO analytics_ingest_rate_limits(bucket,window_start,request_count) VALUES(1,?,?) ON CONFLICT(bucket) DO UPDATE SET window_start=excluded.window_start,request_count=excluded.request_count').bind(dayStart,input.dayCount),
    env.USAGE_ANALYTICS.prepare('INSERT INTO analytics_ingest_rate_limits(bucket,window_start,request_count) VALUES(2,?,?) ON CONFLICT(bucket) DO UPDATE SET window_start=excluded.window_start,request_count=excluded.request_count').bind(minuteStart,input.minuteCount)
   ]);
   return response({rows_written:results.reduce((n,r)=>n+Number(r.meta?.rows_written||0),0)});
  }
  return response({error:'not_found'},404);
 }
};

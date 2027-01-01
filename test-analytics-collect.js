const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const source=fs.readFileSync('functions/api/analytics/collect.js','utf8');
 const {onRequestPost,recordUsageEvent,recordVisitType}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 function database(seed={}){
  const counters=new Map([[1,seed.dayCount||0],[2,seed.minuteCount||0]]);
  const usage=new Map();const sourceUsage=new Map();const visitUsage=new Map();let usageWrites=0,fail=false;
  const db={counters,usage,sourceUsage,visitUsage,get usageWrites(){return usageWrites},set fail(value){fail=value},
   prepare(sql){let args=[];const statement={sql,args,bind(...values){args=values;this.args=values;return this},async all(){
    if(fail)throw new Error('D1 unavailable');
    if(!sql.includes('analytics_ingest_rate_limits'))throw new Error('Unexpected query '+sql);
    const [bucket,windowStart,limit]=args,current=counters.get(bucket)||0;
    if(current>=limit)return{results:[],meta:{rows_written:0}};
    const next=current+1;counters.set(bucket,next);
    return{results:[{request_count:next}],meta:{rows_written:1}};
   },async run(){if(fail)throw new Error('D1 unavailable');if(sql.includes('INSERT INTO usage_visit_type_daily')){const key=args[0]+'|'+args[1];visitUsage.set(key,(visitUsage.get(key)||0)+1);return{meta:{rows_written:1}}}if(sql.includes('DELETE FROM usage_visit_type_daily'))return{meta:{rows_written:0}};throw new Error('Unexpected run '+sql)}};return statement},
   async batch(statements){
    if(fail)throw new Error('D1 unavailable');
    return statements.map(statement=>{
     if(statement.sql.includes('INSERT INTO usage_source_daily')){
      const key=statement.args.slice(1,7).join('|');usageWrites++;
      const existed=sourceUsage.has(key);sourceUsage.set(key,(sourceUsage.get(key)||0)+1);
      return{results:[],meta:{rows_written:existed?1:3}};
     }
     if(statement.sql.includes('INSERT INTO usage_daily')){
      const key=statement.args[0]+'|'+statement.args[1]+'|'+statement.args[2];usageWrites++;
      const existed=usage.has(key);usage.set(key,(usage.get(key)||0)+1);
      return{results:[],meta:{rows_written:existed?1:3}};
     }
     return{results:[],meta:{rows_written:0}};
    });
   }
  };return db;
 }
 function request(data,options={}){
  const headers=new Headers();if(options.origin!==null)headers.set('Origin',options.origin||'https://hayyze.pages.dev');
  headers.set('Content-Type','application/json');
  return new Request(options.url||'https://hayyze.pages.dev/api/analytics/collect',{method:'POST',headers,body:options.raw??JSON.stringify(data)});
 }
 const visitDb=database();
 const visitAccepted=await onRequestPost({request:request({visit_type:'new'}),env:{USAGE_ANALYTICS:visitDb}});
 assert.equal(visitAccepted.status,202,'Valid new classification is accepted');
 assert.deepEqual([...visitDb.visitUsage.values()],[1],'Visit classification writes one aggregate count');
 const invalidVisit=await onRequestPost({request:request({visit_type:'visitor-123'}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(invalidVisit.status,400,'Invalid classification is rejected');
 const mixedVisit=await onRequestPost({request:request({visit_type:'new',page:'/'}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(mixedVisit.status,400,'Visit classification cannot be linked to a page');
 const accepted=await onRequestPost({request:request({page:'/pomodoro.html',event:'page_time',duration_seconds:60}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(accepted.status,202,'A 60-second active-time event is accepted');
 const tooLong=await onRequestPost({request:request({page:'/pomodoro.html',event:'page_time',duration_seconds:61}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(tooLong.status,400,'Durations above 60 seconds are rejected');
 const invalidPage=await onRequestPost({request:request({page:'/login.html',event:'page_view'}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(invalidPage.status,400,'Sensitive login routes are not allowlisted');
 const recoveryPage=await onRequestPost({request:request({page:'/forgot-password.html',event:'page_view'}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(recoveryPage.status,400,'Password recovery routes are not allowlisted');
 const missingOrigin=await onRequestPost({request:request({page:'/',event:'page_view'},{origin:null}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(missingOrigin.status,403);
 const foreignOrigin=await onRequestPost({request:request({page:'/',event:'page_view'},{origin:'https://attacker.example'}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(foreignOrigin.status,403);
 const previewHost=await onRequestPost({request:request({page:'/',event:'page_view'},{url:'https://abc123.hayyze.pages.dev/api/analytics/collect',origin:'https://abc123.hayyze.pages.dev'}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(previewHost.status,403,'Preview Pages hosts cannot submit events');
 const oversized=await onRequestPost({request:request({},{raw:JSON.stringify({page:'/',event:'page_view',padding:'x'.repeat(2100)})}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(oversized.status,413,'Bodies larger than 2 KB are rejected');
 const base={page:'/',event:'page_view',padding:''};
 const padding='x'.repeat(2048-Buffer.byteLength(JSON.stringify(base)));
 const exactBody=JSON.stringify({...base,padding});
 assert.equal(Buffer.byteLength(exactBody),2048);
 const exactLimit=await onRequestPost({request:request({}, {raw:exactBody}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(exactLimit.status,202,'A body exactly 2 KB is accepted');
 const invalidEvent=await onRequestPost({request:request({page:'/',event:'private_payload'}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(invalidEvent.status,400,'Events outside the allowlist are rejected');
 const minuteDb=database({dayCount:0,minuteCount:300});
 const minuteBlocked=await onRequestPost({request:request({page:'/',event:'page_view'}),env:{USAGE_ANALYTICS:minuteDb}});
 assert.equal(minuteBlocked.status,429);
 assert.equal(minuteDb.usageWrites,0,'Minute limit rejection does not write usage_daily');
 const dayDb=database({dayCount:15000,minuteCount:0});
 const dayBlocked=await onRequestPost({request:request({page:'/',event:'page_view'}),env:{USAGE_ANALYTICS:dayDb}});
 assert.equal(dayBlocked.status,429);
 assert.equal(dayDb.usageWrites,0,'Daily limit rejection does not write usage_daily');
 const failedDb=database();failedDb.fail=true;
 const failed=await onRequestPost({request:request({page:'/',event:'page_view'}),env:{USAGE_ANALYTICS:failedDb}});
 assert.equal(failed.status,503,'Collector fails closed when D1 counters are unavailable');
 const write=await recordUsageEvent(database(),{page:'/',event:'page_view'},new Date('2026-12-25T12:00:00Z'));
 assert.equal(write.status,202);
 assert.equal(write.rowsWritten,write.counterRowsWritten+write.usageRowsWritten);
 assert.equal(write.usageRowsWritten,write.usageUpsertRowsWritten+write.cleanupRowsWritten);
 assert.equal(write.sourceRowsWritten,0,'Unattributed events do not write the source table');
 const attributedDb=database();
 const attributed=await onRequestPost({request:request({page:'/study-planner',event:'study_plan_create',source:'instagram',medium:'organic',campaign:'reel03'}),env:{USAGE_ANALYTICS:attributedDb}});
 assert.equal(attributed.status,202,'Allowlisted campaign attribution is accepted');
 assert.equal([...attributedDb.sourceUsage.values()][0],1,'Attributed event writes one source aggregate');
 assert.match([...attributedDb.sourceUsage.keys()][0],/instagram\|organic\|reel03\|\/study-planner\|study_plan_create/);
 const shared=await onRequestPost({request:request({page:'/study-planner',event:'study_plan_share',source:'share',medium:'share',campaign:'study_plan_card'}),env:{USAGE_ANALYTICS:database()}});
 assert.equal(shared.status,202,'Plan-card share event is accepted');
 const profileDb=database();
 const profile=await onRequestPost({request:request({page:'/study-planner',event:'page_view',source:'instagram',medium:'profile',campaign:'profile'}),env:{USAGE_ANALYTICS:profileDb}});
 assert.equal(profile.status,202,'Live bio/profile campaign name is accepted');
 const pageTimeDb=database();
 const attributedPageTime=await onRequestPost({request:request({page:'/study-planner',event:'page_time',duration_seconds:60,source:'instagram',medium:'organic',campaign:'reel03'}),env:{USAGE_ANALYTICS:pageTimeDb}});
 assert.equal(attributedPageTime.status,202,'Attributed page_time is accepted');
 assert.equal(pageTimeDb.sourceUsage.size,0,'Attributed page_time is not stored in the source table');
 assert.equal([...pageTimeDb.usage.values()][0],1,'Attributed page_time still counts in usage_daily');
 for(const bad of [{source:'evil'},{source:'instagram',medium:'carrier-pigeon'},{source:'instagram',campaign:'Bad Campaign!'},{source:'instagram',campaign:'ok_campaign-1'},{source:'instagram',campaign:'x'.repeat(41)},{medium:'organic'},{campaign:'reel03'},{source:123}]){
  const rejected=await onRequestPost({request:request({page:'/study-planner',event:'page_view',...bad}),env:{USAGE_ANALYTICS:database()}});
  assert.equal(rejected.status,400,'Malformed attribution is rejected: '+JSON.stringify(bad));
 }
 const boundaryDb=database();
 await recordUsageEvent(boundaryDb,{page:'/',event:'page_view'},new Date('2026-12-31T21:00:00Z'));
 assert.ok([...boundaryDb.usage.keys()][0].startsWith('2027-01-01|'),'Event aggregate day uses Riyadh time at UTC+3 midnight');
 const riyadhVisitDb=database();
 await recordVisitType(riyadhVisitDb,'new',new Date('2026-12-31T21:00:00Z'));
 assert.ok([...riyadhVisitDb.visitUsage.keys()][0].startsWith('2027-01-01|'),'Visit aggregate day uses Riyadh time');
 console.log('Analytics collector tests passed: origin, preview rejection, 2 KB, allowlists, 1–60 seconds, Riyadh dates, global limits, campaign attribution and fail-closed behavior.');
})().catch(error=>{console.error(error);process.exitCode=1});

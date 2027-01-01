const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

const root=path.resolve(__dirname,'..');
const config=path.join(root,'wrangler.analytics-test.jsonc');
const persist=fs.mkdtempSync(path.join(os.tmpdir(),'hayyiz-analytics-d1-'));
const port=8799;
const wranglerArgs=['--yes','wrangler@4.177.0'];
function runWrangler(args){
 const result=spawnSync('npx',[...wranglerArgs,...args],{cwd:root,encoding:'utf8',timeout:240000});
 if(result.status!==0)throw new Error((result.stdout||'')+'\n'+(result.stderr||'')+'\nWrangler command failed: '+args.join(' '));
 return result.stdout||'';
}
(async()=>{
 let server;
 try{
  runWrangler(['d1','migrations','apply','USAGE_ANALYTICS','--local','--config',config ,'--persist-to',persist,'--force']);
  server=spawn('npx',[...wranglerArgs,'dev','--local','--config',config,'--ip','127.0.0.1','--port',String(port),'--persist-to',persist],{cwd:root,stdio:'ignore'});
  const base='http://127.0.0.1:'+port;let ready=false;
  for(let i=0;i<90;i++){
   if(server.exitCode!==null)throw new Error('Local Wrangler worker exited before becoming ready.');
   try{const r=await fetch(base+'/__health');if(r.ok){ready=true;break}}catch(_){}
   await new Promise(resolve=>setTimeout(resolve,500));
  }
  assert(ready,'Local D1 worker should become ready');
  async function post(pathname,data){
   const r=await fetch(base+pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
   assert(r.ok,'Local worker request '+pathname+' should succeed: '+r.status);
   return r.json();
  }
  const now=new Date().toISOString(),data={page:'/',event:'page_view'};
  const seeded=await post('/__seed-old',{});
  assert(Number(seeded.rows_written)>0,'Seeding an expired aggregate must report actual D1 writes');
  const first=await post('/__record',{data,now});
  assert.equal(first.status,202);
  assert.equal(first.rowsWritten,first.counterRowsWritten+first.usageRowsWritten);
  assert.equal(first.usageRowsWritten,first.usageUpsertRowsWritten+first.sourceRowsWritten+first.cleanupRowsWritten);
  assert.equal(first.dayCounterRowsWritten,1,'Daily INTEGER PRIMARY KEY counter costs one D1 row write');
  assert.equal(first.minuteCounterRowsWritten,1,'Minute INTEGER PRIMARY KEY counter costs one D1 row write');
  assert.equal(first.cleanupClaimRowsWritten,1,'The once-daily cleanup claim costs one D1 row write');
  assert.equal(first.usageUpsertRowsWritten,3,'A new aggregate writes one table row and two index entries');
  assert.equal(first.rowsWritten,7,'First event includes both counters, cleanup claim, aggregate and one cleanup delete');
  assert.equal(first.cleanupRowsWritten,1,'D1 meta.rows_written counts one deleted aggregate row');
  const second=await post('/__record',{data,now});
  assert.equal(second.status,202);
  assert.equal(second.usageUpsertRowsWritten,1,'Updating an existing aggregate writes its table row only');
  assert.equal(second.rowsWritten,3,'Repeated event writes two counters and one aggregate row');
  assert.equal(first.usageUpsertRowsWritten-second.usageUpsertRowsWritten,2,'A new aggregate key adds its primary-key and day-index writes');
  assert.equal(second.cleanupRowsWritten,0,'Cleanup runs at most once per Riyadh day (UTC+3)');
  const attributed=await post('/__record',{data:{page:'/study-planner',event:'study_plan_create',source:'instagram',medium:'organic',campaign:'reel03'},now});
  assert.equal(attributed.status,202,'Attributed event is accepted against local D1 with migration 0004');
  assert(attributed.sourceRowsWritten>=1,'Attributed event writes the source aggregate table');
  assert.equal(attributed.usageRowsWritten,attributed.usageUpsertRowsWritten+attributed.sourceRowsWritten+attributed.cleanupRowsWritten);
  const tooLong=await post('/__collect-limit-test',{seconds:61});
  assert.equal(tooLong.status,400,'Collector rejects page_time above 60 seconds');
  const maxDuration=await post('/__collect-limit-test',{seconds:60});
  assert.equal(maxDuration.status,202,'Collector accepts a 60-second page_time');
  const counters=await post('/__seed-counters',{dayCount:14999,minuteCount:1,now});
  assert(Number(counters.rows_written)>0);
  const lastDailySlot=await post('/__record',{data,now});
  assert.equal(lastDailySlot.status,202,'The 15,000th valid event of the Riyadh day is allowed');
  const dayBlocked=await post('/__record',{data,now});
  assert.equal(dayBlocked.status,429,'The 15,001st valid event is rejected');
  assert.equal(dayBlocked.usageRowsWritten,0,'Daily limit rejection must not write usage_daily');
  const minuteReset=await post('/__seed-counters',{dayCount:10,minuteCount:300,now});
  assert(Number(minuteReset.rows_written)>0);
  const minuteBlocked=await post('/__record',{data,now});
  assert.equal(minuteBlocked.status,429,'The 301st event in a minute is rejected');
  assert.equal(minuteBlocked.usageRowsWritten,0,'Minute limit rejection must not write usage_daily');
  console.log('Local D1 meta.rows_written verified:');
  console.log(JSON.stringify({
   first:{dayCounter:first.dayCounterRowsWritten,minuteCounter:first.minuteCounterRowsWritten,cleanupClaim:first.cleanupClaimRowsWritten,aggregateTableAndIndexes:first.usageUpsertRowsWritten,expiredDeleteRows:first.cleanupRowsWritten,total:first.rowsWritten},
   repeated:{dayCounter:second.dayCounterRowsWritten,minuteCounter:second.minuteCounterRowsWritten,cleanupClaim:second.cleanupClaimRowsWritten,aggregateTableOnly:second.usageUpsertRowsWritten,total:second.rowsWritten},
   derivedIndexWrites:{newAggregateInsertIndexes:first.usageUpsertRowsWritten-second.usageUpsertRowsWritten},expiredDeleteRows:first.cleanupRowsWritten
  },null,2));
  console.log('Local D1 analytics limits and 1–60 second collector validation passed.');
 }finally{
  if(server)server.kill('SIGTERM');
  fs.rmSync(persist,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1});

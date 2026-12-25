const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

const root=path.resolve(__dirname,'..');
const config=path.join(root,'wrangler.analytics-test.jsonc');
const persist=fs.mkdtempSync(path.join(os.tmpdir(),'hayyiz-analytics-d1-'));
const port=8799;
const wranglerArgs=['--yes','wrangler@4.55.0'];
function runWrangler(args){
 const result=spawnSync('npx',[...wranglerArgs,...args],{cwd:root,encoding:'utf8',timeout:240000});
 if(result.status!==0)throw new Error((result.stdout||'')+'\n'+(result.stderr||'')+'\nWrangler command failed: '+args.join(' '));
 return result.stdout||'';
}
(async()=>{
 let server;
 try{
  runWrangler(['d1','migrations','apply','USAGE_ANALYTICS','--local','--config',config,'--persist-to',persist,'--yes']);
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
  const first=await post('/__record',{data,now});
  assert.equal(first.status,202);
  assert.equal(first.rowsWritten,first.counterRowsWritten+first.usageRowsWritten);
  assert.equal(first.usageRowsWritten,first.usageUpsertRowsWritten+first.cleanupRowsWritten);
  assert(first.counterRowsWritten>0&&first.usageUpsertRowsWritten>0);
  const second=await post('/__record',{data,now});
  assert.equal(second.status,202);
  assert(second.usageUpsertRowsWritten<first.usageUpsertRowsWritten,'Updating an existing aggregate should avoid its insert-index writes');
  const seeded=await post('/__seed-old',{});
  assert(Number(seeded.rows_written)>0,'Seeding an expired aggregate must report actual D1 writes');
  const cleanup=await post('/__record',{data,now});
  assert.equal(cleanup.status,202);
  assert(cleanup.cleanupRowsWritten>=3,'Deleting an expired aggregate must count its table and index writes');
  assert.equal(cleanup.rowsWritten,cleanup.counterRowsWritten+cleanup.usageUpsertRowsWritten+cleanup.cleanupRowsWritten);
  const counters=await post('/__seed-counters',{dayCount:14999,minuteCount:0,now});
  assert(Number(counters.rows_written)>0);
  const lastDailySlot=await post('/__record',{data,now});
  assert.equal(lastDailySlot.status,202,'The 15,000th valid event of the UTC day is allowed');
  const dayBlocked=await post('/__record',{data,now});
  assert.equal(dayBlocked.status,429,'The 15,001st valid event is rejected');
  assert.equal(dayBlocked.usageRowsWritten,0,'Daily limit rejection must not write usage_daily');
  const minuteReset=await post('/__seed-counters',{dayCount:10,minuteCount:120,now});
  assert(Number(minuteReset.rows_written)>0);
  const minuteBlocked=await post('/__record',{data,now});
  assert.equal(minuteBlocked.status,429,'The 121st event in a UTC minute is rejected');
  assert.equal(minuteBlocked.usageRowsWritten,0,'Minute limit rejection must not write usage_daily');
  const tooLong=await post('/__collect-limit-test',{seconds:61});
  assert.equal(tooLong.status,400,'Collector rejects page_time above 60 seconds');
  const maxDuration=await post('/__collect-limit-test',{seconds:60});
  assert.equal(maxDuration.status,202,'Collector accepts a 60-second page_time');
  console.log('Local D1 meta.rows_written verified:');
  console.log(JSON.stringify({
   first:{counter:first.counterRowsWritten,aggregate:first.usageUpsertRowsWritten,cleanup:first.cleanupRowsWritten,total:first.rowsWritten},
   repeated:{counter:second.counterRowsWritten,aggregate:second.usageUpsertRowsWritten,cleanup:second.cleanupRowsWritten,total:second.rowsWritten},
   cleanup:{counter:cleanup.counterRowsWritten,aggregate:cleanup.usageUpsertRowsWritten,deleted:cleanup.cleanupRowsWritten,total:cleanup.rowsWritten}
  },null,2));
  console.log('Local D1 analytics limits and 1–60 second collector validation passed.');
 }finally{
  if(server)server.kill('SIGTERM');
  fs.rmSync(persist,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1});

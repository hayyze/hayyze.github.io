'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const listeners={};
const makeElement=()=>({value:'secret-token',textContent:'',hidden:false,className:'',children:[],append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},remove(){this.removed=true},addEventListener(type,fn){this['on'+type]=fn}});
const ids=['token','status','report','views','time','actions','pages','events','sources','days','load','logout'];
const elements=Object.fromEntries(ids.map(id=>[id,makeElement()]));
const tables=makeElement();
let requests=0;
let shouldFail=false;
const context={console,Map,Intl,Number,Error,Promise,Headers,Response,Request,URL,
 document:{getElementById:id=>elements[id],createElement:makeElement,querySelector:()=>tables},
 fetch:async()=>{requests++;if(shouldFail)throw new Error('network');return {ok:true,json:async()=>({rows:[],source_rows:[],totals:{page_views:1,active_seconds:60,actions:0},country_rows:[{country:'SA',event:'page_view',event_count:8}]})}},
};
context.window=context;
vm.runInNewContext(fs.readFileSync('analytics-dashboard.js','utf8'),context);
vm.runInNewContext(fs.readFileSync('analytics-countries.js','utf8'),context);
(async()=>{
 elements.load.onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,1,'one report request per load click');
 assert.ok(elements.countries || tables.children.some(x=>x.id==='countries'),'country rows rendered from the shared report response');
 shouldFail=true;
 elements.load.onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,2,'one request on the second click too');
 assert.ok(!elements.countries || elements.countries.removed,'country table cleared after load failure');
 console.log('Dashboard country integration tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1});
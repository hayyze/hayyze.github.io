'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const listeners={};
const makeElement=()=>({value:'secret-token',textContent:'',hidden:false,className:'',children:[],parent:null,append(...items){items.forEach(item=>{item.parent=this;this.children.push(item)})},replaceChildren(...items){this.children=items;items.forEach(item=>{item.parent=this})},remove(){this.removed=true;if(this.parent)this.parent.children=this.parent.children.filter(item=>item!==this);for(const [key,value] of Object.entries(elements))if(value===this)delete elements[key]},addEventListener(type,fn){this['on'+type]=fn}});
const ids=['token','status','report','views','time','actions','pages','events','sources','days','visitor-types','exclude-device','include-device','exclude-status','load','logout'];
const elements=Object.fromEntries(ids.map(id=>[id,makeElement()]));
const tables=makeElement();
let requests=0;
let shouldFail=false;
const windowObject={};
const context={console,Map,Intl,Number,Error,Promise,Headers,Response,Request,URL,window:windowObject,
 document:{getElementById:id=>elements[id],createElement:()=>{const el=makeElement();let id='';Object.defineProperty(el,'id',{get:()=>id,set:value=>{id=value;elements[value]=el}});return el},querySelector:()=>tables},
 fetch:async()=>{requests++;if(shouldFail)throw new Error('network');return {ok:true,json:async()=>({rows:[],source_rows:[],totals:{page_views:1,active_seconds:60,actions:0},country_rows:[{country:'SA',event:'page_view',event_count:8}]})}},
};
const vmContext=vm.createContext(context);
vm.runInContext(fs.readFileSync('analytics-countries.js','utf8'),vmContext);
vm.runInContext(fs.readFileSync('analytics-dashboard.js','utf8'),vmContext);
(async()=>{
 elements.load.onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,1,'one report request per load click');
 assert.ok(elements.countries || tables.children.some(x=>x.id==='countries'),'country rows rendered from the shared report response');
 shouldFail=true;
 elements.load.onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,2,'one request on the second click too');
 assert.equal(elements.countries,undefined,'country table cleared after load failure');
 console.log('Dashboard country integration tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1});
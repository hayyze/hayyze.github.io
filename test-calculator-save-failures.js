'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class Element {
  constructor() { this.value=''; this.style={}; this.listeners={}; this.hidden=false; this.children=[]; this.className=''; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  async fire(type, extra={}) { for (const fn of this.listeners[type] || []) await fn({ preventDefault(){}, target:this, ...extra }); }
  reset() {}
  setAttribute() {}
  querySelectorAll() { return []; }
  querySelector() { return null; }
}
function makePage({ initial={}, failKey=null, invalidReadKey=null }={}) {
  const nodes = Object.fromEntries([
    'add-event-form','event-edit-id','event-storage-key','event-name-input','event-type-input',
    'event-date-input','event-time-input','event-subject-input','event-form-card',
    'form-card-title','save-btn-text'
  ].map(id=>[id,new Element()]));
  nodes['event-edit-id'].value='event-1';
  nodes['event-storage-key'].value='hayyiz-custom-events';
  nodes['event-name-input'].value='موعد تم تعديله';
  nodes['event-type-input'].value='exam';
  nodes['event-date-input'].value='2027-02-01';
  const values = new Map(Object.entries(initial));
  const writes=[];
  const alerts=[];
  const callbacks=[];
  const storage={
    getItem(key) {
      if (key===invalidReadKey) throw new Error('read failed');
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key,value) {
      writes.push(key);
      if (key===failKey) throw new Error('quota exceeded');
      values.set(key,String(value));
      return true;
    }
  };
  const document={
    hidden:false,
    addEventListener(type,fn){if(type==='DOMContentLoaded')callbacks.push(fn);},
    getElementById(id){return nodes[id]||null;},
    querySelectorAll(){return [];},
    querySelector(){return null;}
  };
  const window={hayyizStorage:storage,addEventListener(){},dispatchEvent(){}};
  const context=vm.createContext({window,document,localStorage:storage,console,Date,Event:class Event{constructor(type){this.type=type;}},URLSearchParams,setInterval(){return 1;},clearInterval(){},alert:message=>alerts.push(message)});
  vm.runInContext(fs.readFileSync('calculator.js','utf8'),context,{filename:'calculator.js'});
  callbacks.forEach(fn=>fn());
  return {nodes,values,writes,alerts,storage,submit:()=>nodes['add-event-form'].fire('submit')};
}
(async()=>{
  const oldEvent={id:'event-1',name:'الموعد القديم',date:'2020-01-01',type:'personal'};
  const original=[oldEvent,{id:'keep-me',name:'حدث آخر',date:'2020-01-02',type:'personal'}];
  {
    const page=makePage({initial:{
      'hayyiz-custom-events':JSON.stringify(original),
      'hayyiz-student-exams':JSON.stringify([{id:'existing-exam',name:'لا تحذفه',date:'2020-01-03'}])
    },failKey:'hayyiz-student-exams'});
    await page.submit();
    assert.deepEqual(JSON.parse(page.values.get('hayyiz-custom-events')),original,'Failed destination save must leave the old event and all other events intact');
    assert.deepEqual(JSON.parse(page.values.get('hayyiz-student-exams')),[{id:'existing-exam',name:'لا تحذفه',date:'2020-01-03'}],'Failed save must not replace the destination list with only the edited event');
    assert.deepEqual(page.writes,['hayyiz-student-exams'],'The old list is not deleted before the destination save succeeds');
    assert.match(page.alerts[0],/تعذر حفظ الموعد/,'The user is told that saving failed');
  }
  {
    const page=makePage({initial:{'hayyiz-custom-events':JSON.stringify(original),'hayyiz-student-exams':'[]'}});
    page.storage.setItem = (key, value) => {
      page.writes.push(key);
      if (key==='hayyiz-student-exams') return false;
      page.values.set(key,String(value));
      return true;
    };
    await page.submit();
    assert.deepEqual(JSON.parse(page.values.get('hayyiz-custom-events')),original,'A false write result preserves the old list');
    assert.deepEqual(JSON.parse(page.values.get('hayyiz-student-exams')),[],'A false write result does not replace the destination list');
    assert.match(page.alerts[0],/تعذر حفظ الموعد/);
  }
  {
    const page=makePage({initial:{'hayyiz-custom-events':JSON.stringify(original)},invalidReadKey:'hayyiz-student-exams'});
    await page.submit();
    assert.deepEqual(JSON.parse(page.values.get('hayyiz-custom-events')),original,'Read failure preserves the original list');
    assert.equal(page.writes.length,0,'Read failure does not trigger a destructive fallback write');
    assert.match(page.alerts[0],/تعذر حفظ الموعد/);
  }
  {
    const page=makePage({initial:{'hayyiz-custom-events':JSON.stringify(original),'hayyiz-student-exams':'[]'}});
    await page.submit();
    assert.equal(page.writes[0],'hayyiz-student-exams','Destination list is saved first');
    assert.equal(page.writes[1],'hayyiz-custom-events','Original list is deleted only after destination save');
    assert.equal(JSON.parse(page.values.get('hayyiz-student-exams'))[0].id,'event-1');
    assert.deepEqual(JSON.parse(page.values.get('hayyiz-custom-events')),[original[1]]);
  }
  console.log('Calculator storage-failure tests passed: no event loss, clear failure notice, destination-first move.');
})().catch(error=>{console.error(error);process.exitCode=1;});

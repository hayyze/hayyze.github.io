(function(){'use strict';
const $=id=>document.getElementById(id);
const fmt=n=>new Intl.NumberFormat('ar-SA').format(Number(n||0));
const names=new Intl.DisplayNames(['ar'],{type:'region'});
const label=code=>code==='OTHER'?'دول أخرى':code==='ZZ'?'غير معروف':names.of(code);
function cell(tr,tag,text){const el=document.createElement(tag);el.textContent=text;tr.append(el)}
window.hayyizRenderCountryRows=function(rows){
  let section=$('countries');
  if(!Array.isArray(rows)){if(section)section.remove();return}
  if(!section){section=document.createElement('section');section.id='countries';section.className='wide';document.querySelector('.tables').append(section)}
  const by=new Map();
  rows.forEach(r=>{const c=by.get(r.country)||{page_view:0,study_plan_create:0,study_plan_share:0};c[r.event]=Number(r.event_count||0);by.set(r.country,c)});
  const title=document.createElement('h2');title.textContent='الدول (آخر 30 يوماً)';
  const table=document.createElement('table');table.className='data';
  const head=document.createElement('tr');['الدولة','المشاهدات','خطط منشأة','مشاركة خطة'].forEach(v=>cell(head,'th',v));table.append(head);
  [...by].sort((a,b)=>b[1].page_view-a[1].page_view).forEach(([code,c])=>{const tr=document.createElement('tr');cell(tr,'td',label(code));[c.page_view,c.study_plan_create,c.study_plan_share].forEach(v=>cell(tr,'td',fmt(v)));table.append(tr)});
  section.replaceChildren(title,table);
};
})();
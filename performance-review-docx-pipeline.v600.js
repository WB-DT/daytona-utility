/* Performance Review DOCX single authoritative pipeline v600
   Matches Billy Boles - October 2026 (80).docx output structure. */
(function(){
'use strict';
if(window.__docxPipelineV600)return;window.__docxPipelineV600=true;
const C={blue:'1F4E78',slate:'44546A',light:'F2F2F2',white:'FFFFFF',black:'111111',red:'9C0006'};
const el=id=>document.getElementById(id);
const val=id=>{const n=el(id);if(!n)return'';if(n.tagName==='SELECT'){const o=n.options?.[n.selectedIndex];return String(o?.value?o.textContent:'').replace(/\s+/g,' ').trim()}return String(n.value||n.textContent||'').trim()};
const hex=v=>/^[0-9A-F]{6}$/i.test(String(v||'').replace('#',''))?String(v).replace('#','').toUpperCase():C.white;
function clean(v){return String(v??'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim()}
function field(id){const n=el(id);if(!n)return'';if(n.tagName==='SELECT'){const o=n.options?.[n.selectedIndex];return clean(o?.value?o.textContent:'')}return clean(n.value||n.textContent||'')}
function longField(id){const n=el(id);if(!n)return'';if(n.tagName==='IFRAME'){try{return String(n.contentDocument?.body?.innerText||n.contentDocument?.body?.textContent||'').trim()}catch(_){return''}}return String(n.value||n.innerText||n.textContent||'').replace(/\r\n?/g,'\n').trim()}
function firstLong(ids){for(const id of ids){const v=longField(id);if(v)return v}return''}
function optionText(node){if(!node)return'';if(node.tagName==='SELECT'){const o=node.options?.[node.selectedIndex];return clean(o?.value?o.textContent:'')}return clean(node.value||node.dataset?.rating||node.dataset?.statusCode||node.textContent||'')}
function ratingCode(v){const s=(' '+clean(v).toUpperCase().replace(/[^A-Z]+/g,' ')+' ');if(/ EE | EXCEED | GREEN | ABOVE /.test(s))return'EE';if(/ BE | BELOW | RED | MISS /.test(s))return'BE';if(/ ME | MEET | YELLOW | SAME | FLAT /.test(s))return'ME';return''}
function collectReviewModelV600(){
 const d={'employee-name':field('employee-name'),'job-title':field('job-title'),department:field('department'),'manager-name':field('manager-name'),'sr-manager-name':field('sr-manager-name'),'reviewer-name':field('reviewer-name'),'review-date':field('review-date'),'review-period':field('review-period'),expectation:firstLong(['eom-expectations','summary-expectations'])||'Performance results and coaching summary.',opportunitiesLastMonth:firstLong(['eom-opportunities-last-month']),opportunitiesThisMonth:firstLong(['eom-opportunities-month']),ongoingOpportunities:firstLong(['eom-opportunities-year']),smart:firstLong(['eom-smart-plan']),bestPractices:firstLong(['eom-best-practices']),voice:firstLong(['eom-employee-voice']),overall:field('eom-overall-rating'),attendance:field('eom-attendance-rating')};
 const roots=[...document.querySelectorAll('#page2-side-by-side-table tbody tr,#page2-sbs-grid tbody tr')],seen=new Set(),kpis=[];
 for(const row of roots){
  const label=clean(row.querySelector('.sbs-kpi-label-input')?.value||row.querySelector('.sbs-kpi-label')?.textContent||row.cells?.[0]?.textContent).replace(/\bAss\s+igned\b/gi,'Assigned');if(!label)continue;const key=(row.dataset.columnKey||row.dataset.kpiKey||label).toLowerCase();if(seen.has(key))continue;seen.add(key);
  const read=(selectors,cell)=>{for(const q of selectors.split(',')){const n=row.querySelector(q.trim());const v=optionText(n);if(v)return v}const c=row.cells?.[cell];return optionText(c?.querySelector('input,textarea,select')||c)};
  const previous=read('.sbs-parsed-value-input,.sbs-parsed-value,.sbs-previous-value,[data-previous-value]',1),previousStatus=read('.sbs-parsed-rating,.sbs-previous-rating,[data-rating-key^="parsed:"]',2),current=read('.sbs-current-value,.sbs-current-input,[data-current-value]',3),currentStatus=read('.sbs-current-rating,[data-rating-key^="current:"]',4);
  kpis.push({name:label,previous,previousStatus,current,currentStatus});
 }
 const cur=d['review-period']||'Current Month';let prev='Previous Month',m=cur.match(/^([A-Za-z]+)\s+(\d{4})$/);if(m){const dt=new Date(Date.parse(m[1]+' 1, '+m[2]));if(!isNaN(dt)){dt.setMonth(dt.getMonth()-1);prev=dt.toLocaleString('en-US',{month:'long',year:'numeric'})}}
 return Object.freeze({version:'v600',collectedAt:new Date().toISOString(),fields:Object.freeze(d),metadata:Object.freeze({employeeName:d['employee-name'],reviewPeriod:cur}),periods:Object.freeze({previous:prev,current:cur}),kpis:Object.freeze(kpis.map(x=>Object.freeze(x)))});
}
function getReviewModel(){return collectReviewModelV600()}

const border=(color='777777')=>({style:'single',size:6,color});
const shade=fill=>({fill:hex(fill),type:'clear'});
function cell(text,opt={}){const x=window.docx;return new x.TableCell({columnSpan:opt.span||undefined,width:opt.width?{size:opt.width,type:x.WidthType.PERCENTAGE}:undefined,shading:shade(opt.fill||C.white),verticalAlign:x.VerticalAlign.CENTER,borders:{top:border(),bottom:border(),left:border(),right:border()},margins:{top:35,bottom:35,left:90,right:90},children:[new x.Paragraph({alignment:opt.center?x.AlignmentType.CENTER:x.AlignmentType.LEFT,spacing:{before:0,after:0},children:[new x.TextRun({text:String(text??''),font:'Arial',size:opt.size||16,bold:!!opt.bold,color:opt.color||C.black})]})]})}
const row=cells=>new window.docx.TableRow({cantSplit:true,children:cells});
function para(text,opt={}){const x=window.docx;return new x.Paragraph({spacing:{before:opt.before||0,after:opt.after??60,line:240},alignment:opt.center?x.AlignmentType.CENTER:x.AlignmentType.LEFT,children:[new x.TextRun({text:String(text||''),font:'Arial',size:opt.size||16,bold:!!opt.bold,color:opt.color||C.black})]})}
function band(text,fill=C.blue,color=C.white){const x=window.docx;return new x.Table({width:{size:100,type:x.WidthType.PERCENTAGE},layout:x.TableLayoutType.FIXED,rows:[row([cell(text,{fill,color,bold:true,size:17,width:100})])]})}
function textBox(text,opt={}){const x=window.docx;const lines=String(text??'').replace(/\r\n?/g,'\n').split('\n');return new x.Table({width:{size:100,type:x.WidthType.PERCENTAGE},layout:x.TableLayoutType.FIXED,rows:[row([new x.TableCell({width:{size:100,type:x.WidthType.PERCENTAGE},shading:shade(opt.fill||C.white),verticalAlign:x.VerticalAlign.TOP,borders:{top:border(),bottom:border(),left:border(),right:border()},margins:{top:70,bottom:70,left:90,right:90},children:lines.map((line,i)=>new x.Paragraph({spacing:{before:0,after:i===lines.length-1?0:60,line:240},children:[new x.TextRun({text:line||' ',font:'Arial',size:opt.size||15,bold:!!opt.bold,color:opt.color||C.black})]}))})])]})}
function code(status){return ratingCode(status)}
function metric(value,status){const c=code(status),arrow=c==='EE'?'↑':c==='BE'?'↓':c==='ME'?'→':'',v=String(value||'').trim(),missing=!v||!v.replace(/[-–—]/g,'').trim();return c?(missing?'':v+' ')+arrow+' ('+c+')':missing?'—':v}
function metricStyle(status){const c=code(status);return c==='EE'?{fill:'DCFCE7',color:'14532D'}:c==='BE'?{fill:'FEE2E2',color:'7F1D1D'}:c==='ME'?{fill:'FEF3C7',color:'713F12'}:{fill:C.white,color:C.black}}
function periodTable(model){
 const x=window.docx,kpis=(model.kpis||[]).filter(k=>!(/^Optional KPI \d+$/i.test(String(k.name||''))&&!String(k.previous||'').trim()&&!String(k.current||'').trim())),out=[];
 if(!kpis.length)return[para('No KPI values were available at export time.',{color:C.red})];
 const PAGE_DXA=15000,GROUP_SIZE=8;
 function cleanLabel(value){return String(value||'KPI').replace(/\bAss\s+igned\b/gi,'Assigned').replace(/\s*\/\s*/g,' / ').replace(/\s+/g,' ').trim()}
 function dxaCell(text,opt={}){return new x.TableCell({
  columnSpan:opt.span||undefined,
  width:{size:opt.width,type:x.WidthType.DXA},
  shading:shade(opt.fill||C.white),verticalAlign:x.VerticalAlign.CENTER,
  borders:{top:border(),bottom:border(),left:border(),right:border()},margins:{top:55,bottom:55,left:55,right:55},
  children:[new x.Paragraph({alignment:opt.center?x.AlignmentType.CENTER:x.AlignmentType.LEFT,spacing:{before:0,after:0},children:[new x.TextRun({text:String(text??''),font:'Arial',size:opt.size||14,bold:!!opt.bold,color:opt.color||C.black})]})]
 })}
 for(let offset=0;offset<kpis.length;offset+=GROUP_SIZE){
  const group=kpis.slice(offset,offset+GROUP_SIZE),count=group.length,colWidth=Math.floor(PAGE_DXA/count),grid=Array(count).fill(colWidth);grid[grid.length-1]+=PAGE_DXA-grid.reduce((a,b)=>a+b,0);
  function monthRow(label){return new x.TableRow({cantSplit:true,children:[dxaCell(label,{span:count,width:PAGE_DXA,fill:C.light,color:C.red,bold:true,center:true,size:17})]})}
  function headerRow(){return new x.TableRow({cantSplit:true,children:group.map((k,i)=>dxaCell(cleanLabel(k.name),{width:grid[i],fill:C.slate,color:C.white,bold:true,center:true,size:12}))})}
  function valueRow(current){return new x.TableRow({cantSplit:true,children:group.map((k,i)=>{const st=current?(k.currentStatus||k.status):k.previousStatus,sty=metricStyle(st);return dxaCell(metric(current?k.current:k.previous,st),{width:grid[i],fill:sty.fill,color:sty.color,bold:!!code(st),center:true,size:13})})})}
  out.push(new x.Table({
   width:{size:PAGE_DXA,type:x.WidthType.DXA},
   layout:x.TableLayoutType.FIXED,
   columnWidths:grid,
   rows:[monthRow('Last month - '+model.periods.previous),headerRow(),valueRow(false),monthRow('This month - '+model.periods.current),headerRow(),valueRow(true)]
  }));
 }
 return out;
}
function reviewSection(model){const x=window.docx,d=model.fields,children=[];
 children.push(para('WB Mason | Daytona One on One / End of Month Document',{size:17,after:20}));
 children.push(para('INSIDE SALES REP END OF MONTH & PERFORMANCE ACTION PLAN',{center:true,bold:true,size:23,after:60}));
 const meta=[['Agent Name',d['employee-name'],'Job Title',d['job-title']],['Department',d.department,'Manager/Supervisor',d['manager-name']],['Senior Manager',d['sr-manager-name'],'Reviewer',d['reviewer-name']],['Date',d['review-date'],'Review Period',d['review-period']]];
 children.push(new x.Table({width:{size:100,type:x.WidthType.PERCENTAGE},layout:x.TableLayoutType.FIXED,rows:meta.map(m=>row([cell(m[0],{fill:C.light,bold:true,width:25}),cell(m[1],{width:25}),cell(m[2],{fill:C.light,bold:true,width:25}),cell(m[3],{width:25})]))}));
 children.push(band('SUBJECT / DRIVING FACTOR: PRODUCTIVITY AND QUALITY PERFORMANCE OVERVIEW'));
 children.push(band('SUMMARY OF EXPECTATIONS',C.light,C.black));children.push(textBox(d.expectation||'Performance results and coaching summary.'));
 periodTable(model).forEach(t=>children.push(t));
 [['OPPORTUNITIES LAST MONTH',d.opportunitiesLastMonth],['OPPORTUNITIES THIS MONTH',d.opportunitiesThisMonth],['ONGOING OPPORTUNITIES',d.ongoingOpportunities],['SMART ACTION PLAN',d.smart],['BEST PRACTICES & TIPS',d.bestPractices],['EOM EMPLOYEE VOICE / COMMITMENT',d.voice],['OVERALL RATING',d.overall],['ATTENDANCE RATING',d.attendance]].forEach(a=>{children.push(band(a[0]));children.push(textBox(a[1]||' '))});
 children.push(band('STATEMENT OF UNDERSTANDING',C.light,C.black));children.push(textBox('I understand this is not corrective action; this is an overview of my monthly performance based on set expectations. I agree to work with management to improve on any performance opportunities using the outlined action plan in this document.',{size:14}));
 children.push(new x.Table({width:{size:100,type:x.WidthType.PERCENTAGE},layout:x.TableLayoutType.FIXED,rows:['Employee Signature','Manager Signature','Witness Signature'].map(label=>row([cell(label,{fill:C.light,bold:true,width:25}),cell('',{width:25}),cell('Date',{fill:C.light,bold:true,width:25}),cell('',{width:25})]))}));
 return{properties:{page:{size:{width:15840,height:12240},margin:{top:420,right:420,bottom:420,left:420}}},children};
}
function findReport(type){const sels=type==='login'?['[data-report-table="login"]','#page3-login-report-v224 table','#page3-pbi-login table','#login-logout-container table','#login-report-output table','table.login-report-table']:['[data-report-table="avaya"]','#page3-avaya-report-v224 table','#page3-pbi-avaya table','#lunch-break-container table','#avaya-report-output table','table.avaya-print-table'];for(const s of sels){for(const t of document.querySelectorAll(s))if(t.rows?.length)return t}return null}
function reportSection(type,title){const x=window.docx,t=findReport(type),children=[para(title,{bold:true,size:18,after:80})];if(!t){children.push(para('No report data was loaded at export time.',{color:'7F1D1D'}));return{properties:{page:{size:{width:15840,height:12240},margin:{top:300,right:300,bottom:300,left:300}}},children}}const matrix=[...t.rows].map((r,ri)=>({r,ri,cells:[...r.cells].filter(c=>!c.classList.contains('print-hide-column')&&getComputedStyle(c).display!=='none')})).filter(x=>x.cells.length),max=Math.max(...matrix.map(x=>x.cells.length));const rows=matrix.map(item=>{const cs=item.cells.map(c=>cell(c.innerText.trim(),{fill:item.ri===0?C.slate:C.white,color:item.ri===0?C.white:C.black,bold:item.ri===0,size:12,center:true}));while(cs.length<max)cs.push(cell('',{size:12}));return row(cs)});children.push(new x.Table({width:{size:100,type:x.WidthType.PERCENTAGE},layout:x.TableLayoutType.FIXED,rows}));return{properties:{page:{size:{width:15840,height:12240},margin:{top:300,right:300,bottom:300,left:300}}},children}}
function included(id,type){const b=el(id);return !!(b?.checked||findReport(type))}
async function exportReferenceDocx(){if(window.__reviewDocxExportPromise)return window.__reviewDocxExportPromise;window.__reviewDocxExportPromise=(async()=>{if(typeof window.syncDataverseDocxContent==='function')await window.syncDataverseDocxContent();const model=getReviewModel();window.__lastReviewDocumentModel=model;const x=window.docx;if(!x?.Document)throw new Error('Embedded DOCX generator is unavailable.');const sections=[reviewSection(model)];if(included('include-login-report','login'))sections.push(reportSection('login','LOGIN / LOGOUT REPORT'));if(included('include-avaya-report','avaya'))sections.push(reportSection('avaya','AVAYA REPORT'));const doc=new x.Document({creator:'Performance Review Submission Portal',title:'Completed Performance Review',description:'WB Mason Daytona One on One / End of Month Document',sections});const blob=await x.Packer.toBlob(doc);if(!(blob instanceof Blob)||blob.size<1024)throw new Error('Generated DOCX is incomplete.');const name=(model.metadata.employeeName||'Employee').replace(/[^a-z0-9 _-]/gi,'').trim()+' - '+(model.metadata.reviewPeriod||'Performance Review').replace(/[^a-z0-9 _-]/gi,'').trim()+'.docx';window.__reviewDocxBlob=blob;window.__reviewDocxName=name;const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode.apply(null,bytes.subarray(i,i+32768));window.__reviewDocxAttachment={name,contentType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',contentBytes:btoa(binary)};const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);window.dispatchEvent(new CustomEvent('review-docx-ready',{detail:{name,size:blob.size}}));return{blob,name,attachment:window.__reviewDocxAttachment};})().finally(()=>window.__reviewDocxExportPromise=null);return window.__reviewDocxExportPromise}
window.collectReviewDocumentModelV600=collectReviewModelV600;
window.exportReviewDocxV600=exportReferenceDocx;
window.exportCompletedReviewDocx=exportReferenceDocx;
window.__reviewDocxPipeline={version:'v600',collect:collectReviewModelV600,export:exportReferenceDocx,reviewSection,periodTable,reportSection};
function bind(){
 const ids=['btn-docx-v600-top','btn-docx-v600-review','btn-docx-v600-full'];
 for(const id of ids){const old=el(id);if(!old||old.dataset.v600Bound)return;const button=old.cloneNode(true);button.dataset.v600Bound='true';old.replaceWith(button);button.addEventListener('click',async event=>{event.preventDefault();event.stopPropagation();button.disabled=true;const original=button.innerHTML;button.textContent='Building Word document...';try{await exportReferenceDocx()}catch(error){console.error('[DOCX v600]',error);alert('Word export failed: '+(error?.message||error))}finally{button.disabled=false;button.innerHTML=original}},false)}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();

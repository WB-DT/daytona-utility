/* Performance Review Portal v523 component-authority asset.
   Loads after core. Owns KPI, Page 3, comparison, completion, DOCX, and diagnostics authorities. */
'use strict';
if (!window) { throw new Error('Browser runtime required.'); }

/* v524.100: the single KPI label reader, shared by the DOCX snapshot, the aggregation maths and the
   label repair paths. The label cell itself carries class .sbs-kpi-label and comes before its input,
   so a plain `.sbs-kpi-label-input,.sbs-kpi-label` lookup resolved to the <td> and read an empty
   label, which silently dropped every row from the DOCX payload. Read the input first (live value,
   then the rendered attribute), then the cell text. */
function kpiLabelV524100(row){
 if(!row)return '';
 const input=row.querySelector?.('.sbs-kpi-label-input');
 const norm=value=>String(value??'').replace(/\s+/g,' ').trim();
 const typed=norm(input?.value)||norm(input?.getAttribute?.('value'));
 if(typed)return typed;
 const fallback=norm(row.querySelector?.('.sbs-kpi-label')?.textContent)||norm(row.cells?.[0]?.textContent);
 if(fallback)return fallback;
 const placeholder=norm(input?.getAttribute?.('placeholder'));
 return /^Optional KPI$/i.test(placeholder)?'':placeholder;
}

/* ===== source-script: v399-single-kpi-controller ===== */
(()=>{
'use strict';
if(window.__v399SingleKpiController)return;window.__v399SingleKpiController=true;
const ROOT='https://org23279050.crm.dynamics.com/api/data/v9.2';
const MODE_KEY='performanceReview.kpiAggregationMode.v399';
let runId=0,inFlight=null,lastContext='',lastResult=null;
const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
const seconds=v=>{const p=clean(v).match(/^(\d+):(\d{1,2}):(\d{1,2})$/);return p?(+p[1]*3600)+(+p[2]*60)+(+p[3]):0};
const mmss=n=>{n=Math.max(0,Math.round(n||0));return`${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`};
const hhmm=n=>{n=Math.max(0,Math.round(n||0));return`${String(Math.floor(n/3600)).padStart(2,'0')}:${String(Math.floor((n%3600)/60)).padStart(2,'0')}`};
const zeroLike=v=>/^(?:[+-]?0+(?:\.0+)?%?|0+(?::0+){1,2}|0+(?:\s*\/\s*0+){1,2}(?:\s*\/\s*0+(?::0+){1,2})?)$/i.test(clean(v));
function toYm(raw){raw=clean(raw);let m=raw.match(/(20\d{2})-(0[1-9]|1[0-2])/);if(m)return`${m[1]}-${m[2]}`;const names=['january','february','march','april','may','june','july','august','september','october','november','december'],n=raw.match(/([A-Za-z]+)\s+(20\d{2})/);if(!n)return'';const i=names.indexOf(n[1].toLowerCase());return i<0?'':`${n[2]}-${String(i+1).padStart(2,'0')}`}
function period(){const e=document.getElementById('review-period');return toYm(e?.value||e?.selectedOptions?.[0]?.textContent||document.documentElement.dataset.selectedReviewPeriod||document.documentElement.dataset.currentDataPeriod)}
function employee(){const e=document.getElementById('employee-name');return clean(e?.selectedOptions?.[0]?.dataset?.repname||e?.selectedOptions?.[0]?.dataset?.agentname||e?.selectedOptions?.[0]?.textContent||e?.value)}
function canonicalName(v){let a=clean(v).toLowerCase().replace(/[^a-z0-9, ]/g,' ').replace(/\s+/g,' ').trim();if(a.includes(',')){const [last,first]=a.split(',').map(clean);a=`${first} ${last}`}return a.split(' ').filter(Boolean).sort().join(' ')}
function sameEmployee(row){const wanted=canonicalName(employee()),actual=canonicalName(row?.cr714_agentname);return !!wanted&&wanted===actual}
function page2Active(){return !!document.getElementById('page2-sbs-grid')}
function context(){return`${period()}|${canonicalName(employee())}`}
function mode(){return sessionStorage.getItem(MODE_KEY)==='total'?'total':'daily-average'}
function setMode(next){next=next==='daily-average'?'daily-average':'total';sessionStorage.setItem(MODE_KEY,next);document.documentElement.dataset.kpiAggregationMode=next;const b=document.getElementById('sbs-aggregation-mode');if(b){const average=next==='daily-average';b.setAttribute('aria-pressed',String(average));b.innerHTML=average?'<i aria-hidden="true" class="fas fa-calculator"></i> Use Monthly Totals':'<i aria-hidden="true" class="fas fa-calculator"></i> Use Daily Averages'}return next}
function rows(){return [...document.querySelectorAll('#page2-sbs-grid tbody tr:not(.sbs-loading-row)')]}
function rowLabel(row){return kpiLabelV524100(row)}
function currentInput(row){return row.querySelector('.sbs-current-value')}
function findRow(re){return rows().find(row=>re.test(rowLabel(row)))}
function setValue(re,value,source='dataverse-avaya'){const row=findRow(re);if(!row)return false;const input=currentInput(row);if(!input||input.dataset.userEdited==='true'||input.dataset.currentSource==='manager')return false;const raw=clean(value);if(!raw)return false;const display=zeroLike(raw)?'—':raw;input.value=display;input.setAttribute('value',display);input.placeholder='';input.dataset.sourceValue=raw;input.dataset.effectiveValue=display;input.dataset.currentSource=source;input.dataset.userEdited='false';delete input.dataset.managerValue;delete input.dataset.dirty;return true}
function clearMappedPlaceholders(){const mapped=/^(?:inbound|outbound|availability per shift|average break|average lunch|average personal)/i;for(const row of rows()){if(!mapped.test(rowLabel(row)))continue;const input=currentInput(row);if(!input||input.dataset.userEdited==='true'||input.dataset.currentSource==='manager')continue;const v=clean(input.value),source=clean(input.dataset.sourceValue);if((v==='—'&&!zeroLike(source))||/^enter value$/i.test(v)){input.value='';input.removeAttribute('value');input.placeholder='Loading current-month value';input.dataset.currentSource='pending';input.dataset.effectiveValue='';delete input.dataset.sourceValue}}}
function weekdays(ym){const [y,m]=ym.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate();let n=0;for(let d=1;d<=last;d++){const day=new Date(Date.UTC(y,m-1,d)).getUTCDay();if(day!==0&&day!==6)n++}return n}
function calculate(avaya,ym){const count=avaya.length;if(!count)return{count:0,values:{}};const sumNum=f=>avaya.reduce((n,r)=>n+(Number(r?.[f])||0),0),sumTime=f=>avaya.reduce((n,r)=>n+seconds(r?.[f]),0),countValue=f=>{const total=sumNum(f);return String(Math.round((mode()==='daily-average'?total/count:total)*100)/100)},avgTime=f=>mmss(sumTime(f)/count),staffed=hhmm(sumTime('cr714_staffedtime')/count);return{count,values:{inbound:countValue('cr714_extincalls'),outbound:countValue('cr714_extoutcalls'),availability:`${weekdays(ym)} / ${count} / ${staffed}`,break:avgTime('cr714_timeinbreak'),lunch:avgTime('cr714_timeinlunch'),personal:avgTime('cr714_timeinpersonalmisc')}}}
function normalizeKpiLabel(value){return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").replace(/[–—]/g,'-').replace(/&/g,' and ').replace(/#/g,' number ').replace(/[/\\|()[\]{}:_-]+/g,' ').replace(/[^a-zA-Z0-9' ]+/g,' ').toLowerCase().replace(/\s+/g,' ').trim()}
const KPI_LABEL_ALIASES={
 inbound:['inbound','inbound calls','number of chats','avg daily chats','average daily chats','chat volume'],
 outbound:['outbound','outbound calls','outbound calls made','number of calls made','avg daily outbound calls','average daily outbound calls','calls made'],
 availability:['availability','availability per shift','availability staffed time','average staffed time','staffed time'],
 break:['average break','average break time','average break minutes','break time','break minutes'],
 lunch:['average lunch','average lunch time','average lunch minutes','lunch time','lunch minutes'],
 personal:['average personal','average personal time','average personal misc','personal time','personal misc','personal minutes']
};
const KPI_ALIAS_INDEX=Object.fromEntries(Object.entries(KPI_LABEL_ALIASES).map(([key,values])=>[key,new Set(values.map(normalizeKpiLabel))]));
function canonicalKpiKey(value){const normalized=normalizeKpiLabel(value);if(!normalized)return'';for(const [key,aliases] of Object.entries(KPI_ALIAS_INDEX)){if(aliases.has(normalized))return key}return''}
function activeKpiRows(){const selectors=['#page2-sbs-grid tbody tr','#page3-connected-kpi-host tbody tr','#page2-side-by-side-table tbody tr'];const found=[];const seen=new Set();for(const selector of selectors){for(const row of document.querySelectorAll(selector)){if(seen.has(row))continue;seen.add(row);found.push(row)}}return found}
function rowKpiLabel(row){return clean(row?.dataset?.kpiOriginalLabel||row?.querySelector?.('.sbs-kpi-label-input')?.dataset?.originalValue||row?.querySelector?.('.sbs-kpi-label-input')?.dataset?.kpiOriginalValue||row?.querySelector?.('.sbs-kpi-label-input')?.value||row?.dataset?.columnKey||'')}
function repairKpiLabel(row){const label=row?.dataset?.kpiOriginalLabel||row?.querySelector?.('.sbs-kpi-label-input')?.dataset?.originalValue||'';const input=row?.querySelector?.('.sbs-kpi-label-input');if(input&&label&&input.value!==label){input.value=label;input.setAttribute('value',label);input.dataset.effectiveValue=label;delete input.dataset.currentSource}return label}
function setCanonicalKpiValue(key,value){for(const row of activeKpiRows()){repairKpiLabel(row);const rowKey=canonicalKpiKey(row?.dataset?.columnKey||rowKpiLabel(row));if(rowKey!==key)continue;const input=row.querySelector('.sbs-current-value,input[data-current-value],.sbs-current-input');const cell=row.cells?.[3]||row.querySelector('[data-current-value],.sbs-current');if(input){input.value=value;input.setAttribute('value',value);input.dataset.currentSource='avaya';input.dataset.effectiveValue=value;input.dataset.sourceValue=value;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))}else if(cell){cell.textContent=value}return true}return false}
function apply(calculated){const v=calculated.values||{},values={inbound:v.inbound,outbound:v.outbound,availability:v.availability,break:v.break,lunch:v.lunch,personal:v.personal},applied=[],unmatched=[];for(const [key,value] of Object.entries(values)){if(value===undefined||value===null||value===''){unmatched.push(key);continue}if(setCanonicalKpiValue(key,value))applied.push(key);else unmatched.push(key)}const rows=activeKpiRows(),observed=rows.map(row=>rowKpiLabel(row)).filter(Boolean),departmentRows=rows.map(row=>({label:rowKpiLabel(row),canonicalKey:canonicalKpiKey(rowKpiLabel(row))||null,preserved:!canonicalKpiKey(rowKpiLabel(row))}));window.__v501KpiMatchDiagnostic={source:'v503-six-main-kpi-prefill',renderedRowCount:observed.length,observedLabels:observed,matched:applied,unmatched,calculatedKeys:Object.keys(values),departmentRows,preservedDepartmentRows:departmentRows.filter(row=>row.preserved).map(row=>row.label)};return applied}
async function token(){const t=await window.getToken?.('https://org23279050.crm.dynamics.com/user_impersonation');if(!t)throw new Error('Dataverse token was not available.');return t}
function range(ym){const [y,m]=ym.split('-').map(Number),next=new Date(Date.UTC(y,m,1));return{start:`${ym}-01T00:00:00Z`,end:`${next.getUTCFullYear()}-${String(next.getUTCMonth()+1).padStart(2,'0')}-01T00:00:00Z`}}
function xhrJson(url,bearer){return new Promise((resolve,reject)=>{const x=new XMLHttpRequest();x.open('GET',url,true);x.setRequestHeader('Authorization',`Bearer ${bearer}`);x.setRequestHeader('Accept','application/json');x.setRequestHeader('OData-MaxVersion','4.0');x.setRequestHeader('OData-Version','4.0');x.timeout=30000;x.onload=()=>{if(x.status>=200&&x.status<300){try{resolve(JSON.parse(x.responseText||'{}'))}catch(e){reject(e)}}else reject(new Error(`Dataverse request failed: ${x.status} ${x.statusText}`))};x.onerror=()=>reject(new Error('Dataverse network request failed. Check the Dataverse connection and sign-in token.'));x.ontimeout=()=>reject(new Error('Dataverse request timed out after 30 seconds.'));x.send()})}
async function requestJson(url,bearer){const options={headers:{Authorization:`Bearer ${bearer}`,Accept:'application/json','OData-MaxVersion':'4.0','OData-Version':'4.0'}};try{const response=await fetch(url,options);if(!response.ok)throw new Error(`Dataverse request failed: ${response.status} ${response.statusText}`);return await response.json()}catch(firstError){console.warn('[v483 KPI fetch] fetch failed; retrying with XMLHttpRequest.',firstError);return xhrJson(url,bearer)}}
async function fetchAll(entity,ym,bearer){const responseFixture=window.__v496ResponseData;if(responseFixture?.period===ym){if(entity==='cr714_avayacalldata_eoms')return responseFixture.avayaRows||[];if(entity==='cr714_loginlogouteomapptables')return responseFixture.loginRows||[]}const fixture=window.__v490HarKpiData;if(fixture&&fixture.period===ym){if(entity==='cr714_avayacalldata_eoms'&&fixture.avayaRows?.length)return fixture.avayaRows;if(entity==='cr714_loginlogouteomapptables'&&Array.isArray(fixture.loginRows))return fixture.loginRows}const r=range(ym),filter=encodeURIComponent(`cr714_reportdate ge ${r.start} and cr714_reportdate lt ${r.end}`);let url=`${ROOT}/${entity}?$filter=${filter}&$orderby=cr714_reportdate asc`,all=[];while(url){const json=await requestJson(url,bearer);all=all.concat(Array.isArray(json.value)?json.value:[]);url=json['@odata.nextLink']||''}return all}
function publish(login,avaya,ym){window.pbiCache=window.pbiCache||{};window.pbiCache.loginLogoutData=login;window.pbiCache.loginData=login;window.pbiCache.avayaData=avaya;window.__latestLoginLogoutRows=login;window.__latestAvayaRows=avaya;const detail={source:'v399-single-kpi-controller',period:ym,loginRows:login,avayaRows:avaya,loginCount:login.length,avayaCount:avaya.length};window.dispatchEvent(new CustomEvent('dataverse-daily-data-loaded',{detail}));window.dispatchEvent(new CustomEvent('current-month-data-ready',{detail}));for(const fn of ['generateMetrics','renderAbbreviatedCards','renderVisibleReportTables']){try{if(typeof window[fn]==='function')window[fn](detail)}catch(error){console.warn(`[v399] ${fn} skipped`,error)}}}
async function load(reason='page2-entry',force=false){if(!page2Active())return{ok:false,reason:'page2-not-active'};const key=context();if(!key.includes('|')||key.startsWith('|')||key.endsWith('|'))return{ok:false,reason:'missing-context',context:key};if(inFlight)return inFlight;const id=++runId;clearMappedPlaceholders();document.documentElement.dataset.kpiRenderPhase='v399-loading';document.documentElement.dataset.kpiDataReady='false';inFlight=(async()=>{try{const ym=period(),fixture=window.__v496ResponseData,bearer=fixture?.period===ym?'RESPONSE_FIXTURE':await token(),[loginAll,avayaAll]=await Promise.all([fetchAll('cr714_loginlogouteomapptables',ym,bearer),fetchAll('cr714_avayacalldata_eoms',ym,bearer)]);if(id!==runId||context()!==key)return{ok:false,reason:'context-changed'};const login=loginAll.filter(sameEmployee),avaya=avayaAll.filter(sameEmployee),calculated=calculate(avaya,ym);publish(login,avaya,ym);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));let applied=apply(calculated);if(avaya.length&&applied.length===0){await new Promise(r=>setTimeout(r,200));applied=apply(calculated)}const ok=avaya.length>0&&applied.length>0;lastContext=key;lastResult={ok,reason:ok?'loaded':(avaya.length?'mapped-kpi-rows-not-found':'no-matching-avaya-rows'),trigger:reason,context:key,period:ym,employee:employee(),loginCount:login.length,avayaCount:avaya.length,mode:mode(),calculated,applied,completedAt:new Date().toISOString()};window.__v399LastLoad=lastResult;document.documentElement.dataset.kpiRenderPhase=ok?'v399-rendered':'v399-no-values';document.documentElement.dataset.kpiDataReady=String(ok);document.documentElement.dataset.kpiDataReadyReason=ok?'matched-avaya-rows-applied':avaya.length?'mapped-kpi-rows-not-found':'no-matching-avaya-rows';return lastResult}catch(error){lastResult={ok:false,reason,error:String(error?.message||error),context:key};window.__v399LastLoad=lastResult;document.documentElement.dataset.kpiRenderPhase='v399-error';document.documentElement.dataset.kpiDataReady='false';document.documentElement.dataset.kpiDataReadyReason='load-error';console.error('[v399 KPI load]',lastResult.error,error);window.showError?.(lastResult.error);return lastResult}finally{inFlight=null}})();return inFlight}
function bind(){setMode(mode());window.__v416Aggregation={toggle:async()=>{setMode(mode()==='daily-average'?'total':'daily-average');const cached=(window.__latestAvayaRows||window.pbiCache?.avayaData||[]).filter(sameEmployee),calculated=calculate(cached,period()),applied=apply(calculated);window.__v399LastModeChange={mode:mode(),count:cached.length,calculated,applied};if(!cached.length)await load('mode-no-cache',true);window.dispatchEvent(new CustomEvent('kpi-table-ready',{detail:{source:'v416-aggregation'}}));return window.__v399LastModeChange;},refresh:async()=>{const result=await load('sbs-refresh',true);window.dispatchEvent(new CustomEvent('kpi-table-ready',{detail:{source:'v416-refresh'}}));return result;}}}
function schedule(reason){setTimeout(()=>load(reason),60)}
window.loadPage2CurrentMonthV399=load;window.auditPage2CurrentMonthV399=()=>({page2Active:page2Active(),context:context(),mode:mode(),renderPhase:document.documentElement.dataset.kpiRenderPhase||'',dataReady:document.documentElement.dataset.kpiDataReady==='true',reason:document.documentElement.dataset.kpiDataReadyReason||'',lastLoad:lastResult,values:rows().map(row=>({label:rowLabel(row),value:clean(currentInput(row)?.value),sourceValue:clean(currentInput(row)?.dataset.sourceValue),source:currentInput(row)?.dataset.currentSource||''}))});
window.addEventListener('workflow-panel-changed',event=>{if(Number(event?.detail?.panel)===2)schedule('workflow-panel-changed')},true);window.addEventListener('page2-opened',()=>schedule('page2-opened'),true);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{bind();if(page2Active())schedule('dom-ready')},{once:true});else{bind();if(page2Active())schedule('script-ready')}
document.documentElement.dataset.kpiController='v399-single-controller';
})();


/* ===== source-script: v429-docx-xml-authority ===== */
(()=>{'use strict';if(window.__v429DocxXmlAuthority)return;window.__v429DocxXmlAuthority=true;
const MASTHEAD='WB Mason | Daytona One on One / End of Month Document';
const AVAILABILITY='Availability Per Shift Total Working Days / Days Worked / Average Hours';
// Header wording of the exported KPI table, keyed by the normalised metric name (v449Key), so the
// lookup does not depend on the exact case or punctuation of the row label.
const KPI_DISPLAY_LABELS={
 inbound:'Inbound',
 outbound:'Outbound',
 'percent call linking':'% Call Linking',
 'percent call notes':'% Call Notes',
 acw:'ACW',
 'availability per shift':'Availability Per Shift\nTotal Working Days / Days Worked / Average Hours',
 'aux accuracy':'AUX Accuracy',
 'average break':'Average Break - Minutes',
 'average lunch':'Average Lunch - Minutes',
 'average personal':'Average Personal\nless than or equal to 10 Minutes'
};
function kpiDisplayLabel(item){const key=v449Key(item.label);if(key.indexOf('availability')===0)return 'Availability Per Shift\nTotal Working Days / Days Worked / Average Hours';return KPI_DISPLAY_LABELS[item.key]||KPI_DISPLAY_LABELS[key]||item.label}
const v449Arrows={EE:'↑',ME:'→',BE:'↓'};
function v449Key(value){return clean(value).toLowerCase().replace(/%/g,' percent ').replace(/[^a-z0-9]+/g,' ').trim()}
function snapshotLiveKpisV449(){const unique=new Map();document.querySelectorAll('#page2-sbs-grid tbody tr:not(.sbs-loading-row)').forEach(row=>{const label=kpiLabelV524100(row);if(!label||/^(?:Days Worked|Average Hours|Total Working Days(?:\/.*|\s.*)?)$/i.test(label))return;const item={label,key:v449Key(label),previous:clean(row.cells?.[1]?.querySelector('input,textarea')?.value||row.cells?.[1]?.textContent)||'—',current:clean(row.cells?.[3]?.querySelector('input,textarea')?.value||row.cells?.[3]?.textContent)||'—',previousRating:clean(row.querySelector('.sbs-parsed-rating')?.value).toUpperCase(),currentRating:clean(row.querySelector('.sbs-current-rating')?.value).toUpperCase(),manual:row.dataset.manualKpi==='true'||row.dataset.manualKpiRow==='true'||row.dataset.customKpi==='true'};const blank=value=>!value||/^[—–-]$/.test(clean(value));if(/^Optional KPI \d+$/i.test(clean(label))&&blank(item.previous)&&blank(item.current))return;if(item.key&&!unique.has(item.key))unique.set(item.key,item)});return[...unique.values()]}
window.__kpiSnapshotV524100=snapshotLiveKpisV449;
const kpiCellColorsV524105={EE:'166534',ME:'854d0e',BE:'991b1b'};
const kpiMakeV524=(doc,ns)=>{
 const node=name=>doc.createElementNS(ns,'w:'+name);
 return{
  node,
  sized:(name,attrs)=>{const el=node(name);for(const [key,value] of Object.entries(attrs))el.setAttributeNS(ns,'w:'+key,String(value));return el}
 };
};
// Template formatting of a table cell: its paragraph properties (alignment) and run properties
// (font size, bold, colour). Rebuilt cells reuse these so the rebuilt table keeps the Word look.
function kpiCellStyleV524(cell,ns){
 const children=(node,name)=>[...node.children].filter(child=>child.localName===name);
 const paragraph=children(cell,'p')[0],run=paragraph&&[...paragraph.getElementsByTagNameNS(ns,'r')][0];
 return{pPr:paragraph&&children(paragraph,'pPr')[0],rPr:run&&children(run,'rPr')[0]};
}
function kpiNormalizeRunV524(props,doc,ns,size,bold){
 const {sized}=kpiMakeV524(doc,ns);
 // Remove visual effects inherited from template runs. Bold and rating colour are added
 // deliberately by the caller; all other effects must be neutral and predictable.
 const reset=['rFonts','sz','szCs','rStyle','highlight','shd','u','strike','dstrike','caps','smallCaps','outline','shadow','emboss','imprint','vanish','position','vertAlign','w','kern','lang','rtl','cs'];
 for(const name of reset)[...props.children].filter(child=>child.localName===name).forEach(child=>props.removeChild(child));
 props.insertBefore(sized('rFonts',{ascii:'Aptos',hAnsi:'Aptos',eastAsia:'Aptos',cs:'Aptos'}),props.firstChild);
 props.appendChild(sized('lang',{val:'en-US',eastAsia:'en-US',bidi:'en-US'}));
 props.appendChild(sized('sz',{val:size}));
 props.appendChild(sized('szCs',{val:size}));
 if(bold&&![...props.children].some(child=>child.localName==='b'))props.appendChild(sized('b',{}));
 return props;
}
function kpiFormatCellBoxV524(cell,ns){
 const doc=cell.ownerDocument,{sized}=kpiMakeV524(doc,ns);
 let props=[...cell.children].find(child=>child.localName==='tcPr');
 if(!props){props=doc.createElementNS(ns,'w:tcPr');cell.insertBefore(props,cell.firstChild)}
 [...props.children].filter(child=>['tcMar','vAlign','textDirection','noWrap','fitText','hideMark'].includes(child.localName)).forEach(child=>props.removeChild(child));
 const margins=doc.createElementNS(ns,'w:tcMar');
 for(const [name,width] of [['top',70],['left',90],['bottom',70],['right',90]])margins.appendChild(sized(name,{w:width,type:'dxa'}));
 props.appendChild(margins);props.appendChild(sized('vAlign',{val:'center'}));
}
function kpiSetCellWidthV524(cell,ns,percent){
 const props=[...cell.children].find(child=>child.localName==='tcPr');
 if(!props)return;
 const {node,sized}=kpiMakeV524(cell.ownerDocument,ns);
 [...props.children].filter(child=>child.localName==='tcW').forEach(child=>props.removeChild(child));
 props.insertBefore(sized('tcW',{type:'pct',w:percent}),props.firstChild);
}
// Shared cell setup: drop the old paragraph(s), (optionally) all non-tcPr children, set the
// width, and return a fresh paragraph carrying the template's pPr/rPr so both writers reuse it.
function kpiPrepareCellV524(cell,ns,percent,removeAll){
 const doc=cell.ownerDocument;
 const {node}=kpiMakeV524(doc,ns);
 const {pPr,rPr}=kpiCellStyleV524(cell,ns);
 if(removeAll)[...cell.children].forEach(child=>{if(child.localName!=='tcPr')cell.removeChild(child)});
 else [...cell.children].filter(child=>child.localName==='p').forEach(child=>cell.removeChild(child));
 if(percent!==undefined)kpiSetCellWidthV524(cell,ns,percent);
 kpiFormatCellBoxV524(cell,ns);
 const paragraph=node('p');
 const paragraphProps=pPr?pPr.cloneNode(true):node('pPr');
 [...paragraphProps.children].filter(child=>child.localName==='spacing').forEach(child=>paragraphProps.removeChild(child));
 paragraphProps.appendChild(kpiMakeV524(doc,ns).sized('spacing',{before:0,after:0,line:240,lineRule:'auto'}));
 paragraph.appendChild(paragraphProps);
 return {doc,node,paragraph,rPr,commit:()=>cell.appendChild(paragraph)};
}
function kpiWriteCellV524(cell,ns,lines,percent,sizes){
 const {node,paragraph,rPr,commit}=kpiPrepareCellV524(cell,ns,percent,false);
 lines.forEach((line,index)=>{
  if(index){const gap=node('r');gap.appendChild(node('br'));paragraph.appendChild(gap)}
  const run=node('r');
  const props=rPr?rPr.cloneNode(true):node('rPr');
  const size=sizes&&sizes[index];
  kpiNormalizeRunV524(props,cell.ownerDocument,ns,size===undefined?18:size,false);
  run.appendChild(props);
  const text=node('t');text.textContent=line;run.appendChild(text);
  paragraph.appendChild(run);
 });
 commit();
}
function setKpiCellV449(cell,value,rating,ns,percent){
 const doc=cell.ownerDocument,code=/^(EE|ME|BE)$/.test(rating)?rating:'',hex=kpiCellColorsV524105[code];
 const {node,paragraph,rPr,commit}=kpiPrepareCellV524(cell,ns,percent,true);
 const props=rPr?rPr.cloneNode(true):node('rPr');
 kpiNormalizeRunV524(props,doc,ns,14,false);
 [...props.children].filter(child=>child.localName==='color').forEach(child=>props.removeChild(child));
 if(hex)props.appendChild(kpiMakeV524(doc,ns).sized('color',{val:hex}));
 const paint=(run,bold)=>{const own=props.cloneNode(true);if(bold&&![...own.children].some(child=>child.localName==='b'))own.appendChild(node('b'));run.insertBefore(own,run.firstChild)};
 // Line 1: value + arrow; Line 2: rating code below
 const valueRun=node('r'),valueText=node('t');
 const arrow=v449Arrows[code];
 valueText.textContent=clean(value||'—')+(arrow?' '+arrow:'');valueRun.appendChild(valueText);paint(valueRun,false);
 paragraph.appendChild(valueRun);
 if(code){const ratingRun=node('r');ratingRun.appendChild(node('br'));const ratingText=node('t');ratingText.textContent=`(${code})`;ratingRun.appendChild(ratingText);paint(ratingRun,true);paragraph.appendChild(ratingRun)}
 commit();
}
window.__setKpiCellColorV524105=setKpiCellV449;
window.__applyLiveKpisToDocxV524107=applyLiveKpisToDocxV449;
// v524.107: the KPI block is rebuilt as one column per metric, matching the Word sample: a merged
// month band, a multiline header row and a value row. Widths are split evenly across the page
// (percentage cells and twip grid columns) so the table cannot overflow the page.
function applyLiveKpisToDocxV449(doc,ns,snapshot){
 if(!snapshot?.length)return 0;
 const children=(node,name)=>[...node.children].filter(child=>child.localName===name);
 const text=node=>clean([...node.getElementsByTagNameNS(ns,'t')].map(x=>x.textContent).join(' '));
 const {node:make,sized}=kpiMakeV524(doc,ns);
 const rebuildBand=(row,count,title)=>{
  const cell=children(row,'tc')[0];
  if(!cell)return;
  children(row,'tc').forEach(other=>row.removeChild(other));
  kpiWriteCellV524(cell,ns,Array.isArray(title)?title:[title],5000);
  const props=children(cell,'tcPr')[0];
  if(props){
   for(const mergeName of ['gridSpan','vMerge','hMerge'])children(props,mergeName).forEach(other=>props.removeChild(other));
   const width=children(props,'tcW')[0];
   props.insertBefore(sized('gridSpan',{val:count}),width?width.nextSibling:props.firstChild);
  }
  row.appendChild(cell);
 };
 const candidates=[...doc.getElementsByTagNameNS(ns,'tbl')].filter(table=>{const value=text(table);return /(?:Last|Previous) month/i.test(value)&&/This month/i.test(value)&&(snapshot.some(item=>new RegExp(item.label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i').test(value))||/Availability Per Shift|Inbound|Outbound/i.test(value))});
 const table=candidates[0];
 if(!table)return 0;
 const rows=children(table,'tr'),rowText=rows.map(text);
 const previousBand=rowText.findIndex(value=>/^(?:Last|Previous) month\b/i.test(value));
 const currentBand=rowText.findIndex(value=>/^This month\b/i.test(value));
 if(previousBand<0||currentBand<0)return 0;
 const previousHeader=rows[previousBand+1],previousValues=rows[previousBand+2],currentHeader=rows[currentBand+1],currentValues=rows[currentBand+2];
 if(!previousHeader||!previousValues||!currentHeader||!currentValues)return 0;
 const previousTitle=text(rows[previousBand])||'Last month',currentTitle=text(rows[currentBand])||'This month';
 const count=snapshot.length,pagePercent=5000;
 // Match the attached sample's portrait letter page so the KPI table fits the same way.
 [...doc.getElementsByTagNameNS(ns,'sectPr')].forEach(section=>{
  const pgSz=children(section,'pgSz')[0],pgMar=children(section,'pgMar')[0];
  if(pgSz){pgSz.setAttributeNS(ns,'w:w','12240');pgSz.setAttributeNS(ns,'w:h','15840');pgSz.setAttributeNS(ns,'w:orient','portrait')}
  if(pgMar){pgMar.setAttributeNS(ns,'w:top','420');pgMar.setAttributeNS(ns,'w:right','420');pgMar.setAttributeNS(ns,'w:bottom','420');pgMar.setAttributeNS(ns,'w:left','420')}
 });
 const section=[...doc.getElementsByTagNameNS(ns,'sectPr')].slice(-1)[0];
 const pageSize=section&&children(section,'pgSz')[0],pageMargins=section&&children(section,'pgMar')[0];
 const attr=(node,name,fallback)=>{const value=Number(node?.getAttributeNS(ns,name)||node?.getAttribute('w:'+name)||node?.getAttribute(name));return Number.isFinite(value)&&value>0?value:fallback};
 const pageWidth=attr(pageSize,'w',12240),marginLeft=attr(pageMargins,'left',1440),marginRight=attr(pageMargins,'right',1440);
 const pageTwips=Math.max(5000,pageWidth-marginLeft-marginRight);
 // Widen the Availability Per Shift column so its header and value fit on fewer lines.
 const availabilityIndex=-1;
 // Keep every KPI column on the same width so no single column is pulled away from the rest.
 const hasAvailability=false;
 const reservedPercent=0,reservedTwips=0;
 const otherCount=count;
 const basePercent=Math.floor((pagePercent-reservedPercent)/otherCount);
 const baseTwips=Math.floor((pageTwips-reservedTwips)/otherCount);
 const columnPercent=index=>hasAvailability&&index===availabilityIndex?reservedPercent:index===count-1?pagePercent-reservedPercent-basePercent*(otherCount-1):basePercent;
 const columnTwips=index=>hasAvailability&&index===availabilityIndex?reservedTwips:index===count-1?pageTwips-reservedTwips-baseTwips*(otherCount-1):baseTwips;
 const ungroupKpiCell=(cell)=>{
  const props=children(cell,'tcPr')[0];
  if(props)for(const mergeName of ['gridSpan','vMerge','hMerge'])children(props,mergeName).forEach(node=>props.removeChild(node));
  return cell;
 };
 const buildRow=(row,write)=>{
  const template=children(row,'tc')[0];
  if(!template)return;
  children(row,'tc').forEach(cell=>row.removeChild(cell));
  snapshot.forEach((item,index)=>{const cell=ungroupKpiCell(template.cloneNode(true));write(cell,item,index);row.appendChild(cell)});
 };
 const header=(cell,item,index)=>{const lines=kpiDisplayLabel(item).split('\n');kpiWriteCellV524(cell,ns,lines,columnPercent(index),lines.map(()=>13))};
 rebuildBand(rows[previousBand],count,previousTitle);
 buildRow(previousHeader,header);
 buildRow(previousValues,(cell,item,index)=>setKpiCellV449(cell,item.previous,item.previousRating,ns,columnPercent(index)));
 rebuildBand(rows[currentBand],count,currentTitle);
 buildRow(currentHeader,header);
 buildRow(currentValues,(cell,item,index)=>setKpiCellV449(cell,item.current,item.currentRating,ns,columnPercent(index)));
 const grid=children(table,'tblGrid')[0];
 if(grid){
  const template=children(grid,'gridCol')[0];
  if(template){
   children(grid,'gridCol').forEach(column=>grid.removeChild(column));
   snapshot.forEach((item,index)=>{const column=template.cloneNode(true);column.setAttributeNS(ns,'w:w',String(columnTwips(index)));grid.appendChild(column)});
  }
 }
 const tableProps=children(table,'tblPr')[0];
 if(tableProps){
  // Use one deterministic border model. Template leftovers can otherwise produce doubled,
  // missing, or mismatched edges after cells are cloned and the grid is resized.
  for(const name of ['tblW','tblLayout','jc','tblInd','tblCellSpacing','tblBorders','tblLook'])children(tableProps,name).forEach(item=>tableProps.removeChild(item));
  tableProps.insertBefore(sized('tblW',{type:'pct',w:pagePercent}),tableProps.firstChild);
  tableProps.appendChild(sized('jc',{val:'center'}));
  tableProps.appendChild(sized('tblInd',{w:0,type:'dxa'}));
  tableProps.appendChild(sized('tblCellSpacing',{w:0,type:'dxa'}));
  tableProps.appendChild(sized('tblLayout',{type:'fixed'}));
  // Disable conditional Word table-style banding/first-column effects. The KPI table is styled
  // explicitly, so theme-level tblLook overrides would make results vary by template or machine.
  tableProps.appendChild(sized('tblLook',{val:'0000',firstRow:0,lastRow:0,firstColumn:0,lastColumn:0,noHBand:1,noVBand:1}));
  const borders=make('tblBorders');
  for(const edge of ['top','left','bottom','right'])borders.appendChild(sized(edge,{val:'single',sz:8,space:0,color:'7F8C8D'}));
  for(const edge of ['insideH','insideV'])borders.appendChild(sized(edge,{val:'single',sz:4,space:0,color:'B8C2CC'}));
  tableProps.appendChild(borders);
 }
 // Clear per-cell borders so the table-level outside/inside rules are the sole border source.
 children(table,'tr').forEach(row=>children(row,'tc').forEach(cell=>{
  const props=children(cell,'tcPr')[0];
  if(props)children(props,'tcBorders').forEach(item=>props.removeChild(item));
 }));
 // Center every KPI paragraph explicitly rather than inheriting alignment from whichever
 // template cell was cloned first.
 [...table.getElementsByTagNameNS(ns,'p')].forEach(paragraph=>{
  let props=children(paragraph,'pPr')[0];
  if(!props){props=make('pPr');paragraph.insertBefore(props,paragraph.firstChild)}
  for(const name of ['jc','ind','tabs','textAlignment','bidi','pageBreakBefore','keepNext'])children(props,name).forEach(item=>props.removeChild(item));
  props.appendChild(sized('jc',{val:'center'}));
  props.appendChild(sized('textAlignment',{val:'center'}));
 });
 // Normalize row geometry after rebuilding. Any template trHeight values are removed first,
 // because an inherited exact height can clip wrapped KPI headings or leave oversized blank rows.
 const rowHeights=new Map([
  [rows[previousBand],360],[rows[currentBand],360],
  [previousHeader,480],[currentHeader,480],
  [previousValues,420],[currentValues,420]
 ]);
 children(table,'tr').forEach(row=>{
  let props=children(row,'trPr')[0];
  if(!props){props=make('trPr');row.insertBefore(props,row.firstChild)}
  children(props,'trHeight').forEach(item=>props.removeChild(item));
  const minimum=rowHeights.get(row);
  if(minimum)props.appendChild(sized('trHeight',{val:minimum,hRule:'atLeast'}));
  if(!children(props,'cantSplit').length)props.appendChild(make('cantSplit'));
 });
 // Eliminate paragraph-level spacing variants inherited from title/header/value templates.
 // Header text may wrap naturally, while zero before/after spacing prevents artificial row growth.
 [...table.getElementsByTagNameNS(ns,'p')].forEach(paragraph=>{
  let props=children(paragraph,'pPr')[0];
  if(!props){props=make('pPr');paragraph.insertBefore(props,paragraph.firstChild)}
  children(props,'spacing').forEach(item=>props.removeChild(item));
  children(props,'contextualSpacing').forEach(item=>props.removeChild(item));
  props.appendChild(sized('spacing',{before:0,after:0,line:240,lineRule:'auto'}));
 });
 candidates.slice(1).forEach(extra=>extra.remove());
 const bandRows=new Set([rows[previousBand],rows[currentBand]]);
 children(table,'tr').forEach(row=>children(row,'tc').forEach(cell=>{
  const props=children(cell,'tcPr')[0];if(!props)return;
  for(const mergeName of ['vMerge','hMerge'])children(props,mergeName).forEach(node=>props.removeChild(node));
  if(!bandRows.has(row))children(props,'gridSpan').forEach(node=>props.removeChild(node));
 }));
 // Keep month-band shading and apply a deliberate dark-blue fill to KPI header rows.
 // Header runs are forced to white so template fill changes can never make the labels disappear.
 const headerRows=new Set([previousHeader,currentHeader]);
 children(table,'tr').forEach(row=>{
  children(row,'tc').forEach(tc=>{
   const pr=children(tc,'tcPr')[0];if(!pr)return;
   children(pr,'shd').forEach(child=>pr.removeChild(child));
   if(headerRows.has(row))pr.appendChild(sized('shd',{val:'clear',color:'auto',fill:'255A84'}));
   if(headerRows.has(row))[...tc.getElementsByTagNameNS(ns,'r')].forEach(run=>{
    let rPr=children(run,'rPr')[0];if(!rPr){rPr=make('rPr');run.insertBefore(rPr,run.firstChild)}
    children(rPr,'color').forEach(node=>rPr.removeChild(node));rPr.appendChild(sized('color',{val:'FFFFFF'}));
   });
  });
 });
 return count*2;
}

const ratingArrows={EE:'↑',ME:'→',BE:'↓'};
function stageKpiRatingCells(){const undo=[];document.querySelectorAll('#page2-sbs-grid tbody tr:not(.sbs-loading-row)').forEach(row=>{for(const period of ['previous','current']){const select=row.querySelector(period==='previous'?'.sbs-parsed-rating':'.sbs-current-rating'),code=clean(select?.value).toUpperCase();if(!select||!/^(EE|ME|BE)$/.test(code))continue;const option=select.selectedOptions?.[0],cell=row.cells?.[period==='previous'?1:3],value=clean(cell?.querySelector('input,textarea')?.value||cell?.textContent)||'—';if(!option)continue;const old=option.textContent;option.textContent=`${value} ${ratingArrows[code]} (${code})`;undo.push(()=>option.textContent=old)}});return()=>undo.reverse().forEach(fn=>fn())}
const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
function availability(){const row=[...document.querySelectorAll('#page2-sbs-grid tbody tr')].find(r=>/availability per shift/i.test(kpiLabelV524100(r)));const prev=clean(row?.cells?.[1]?.querySelector('input,textarea')?.value||row?.cells?.[1]?.textContent)||'—',current=clean(row?.cells?.[3]?.querySelector('input,textarea')?.value||row?.cells?.[3]?.textContent)||'—';return{previous:prev,current}}
function textOf(node){return clean([...node.getElementsByTagNameNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main','t')].map(n=>n.textContent).join(' '))}
function setText(cell,value){const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main',texts=[...cell.getElementsByTagNameNS(ns,'t')];if(texts.length){texts[0].textContent=value;texts.slice(1).forEach(n=>n.textContent='')}else{const p=cell.ownerDocument.createElementNS(ns,'w:p'),r=cell.ownerDocument.createElementNS(ns,'w:r'),t=cell.ownerDocument.createElementNS(ns,'w:t');t.textContent=value;r.appendChild(t);p.appendChild(r);cell.appendChild(p)}}
function styleShiftTypeStatusesV52424(doc,ns){
 const rules=[
  {test:/^(extended|over|above|long)$/i,symbol:'▲',color:'1B5E20'},
  {test:/^(under|short|shortened|below)$/i,symbol:'▼',color:'9C1C1C'},
  {test:/^(even|normal|on time|standard)$/i,symbol:'◆',color:'333333'}
 ];
 const children=(node,name)=>[...node.children].filter(child=>child.localName===name);
 let tables=0,cells=0;
 [...doc.getElementsByTagNameNS(ns,'tbl')].forEach(table=>{
  const rows=children(table,'tr');if(!rows.length)return;
  const headerCells=children(rows[0],'tc');
  const headers=headerCells.map(cell=>textOf(cell).trim().toLowerCase());
  const index=headers.findIndex(value=>value==='shift type'||value.includes('shift type'));
  if(index<0)return;
  let changed=false;
  rows.slice(1).forEach(row=>{
   const cell=children(row,'tc')[index];if(!cell)return;
   const raw=textOf(cell).replace(/[▲▼◆]/g,'').trim();
   const rule=rules.find(item=>item.test.test(raw));if(!rule)return;
   const runs=[...cell.getElementsByTagNameNS(ns,'r')];
   const texts=[...cell.getElementsByTagNameNS(ns,'t')];if(!texts.length)return;
   texts[0].textContent=rule.symbol+' '+raw;texts.slice(1).forEach(node=>node.textContent='');
   runs.forEach(run=>{
    let props=children(run,'rPr')[0];if(!props){props=doc.createElementNS(ns,'w:rPr');run.insertBefore(props,run.firstChild)}
    let color=children(props,'color')[0];if(!color){color=doc.createElementNS(ns,'w:color');props.appendChild(color)}
    color.setAttributeNS(ns,'w:val',rule.color);
    if(!children(props,'b').length)props.appendChild(doc.createElementNS(ns,'w:b'));
   });
   changed=true;cells++;
  });
  if(changed)tables++;
 });
 return{tables,cells};
}
function optionalReportSelectionV52431(){
 const login=document.getElementById('include-login-report'),avaya=document.getElementById('include-avaya-report');
 return{login:login?login.checked===true:true,avaya:avaya?avaya.checked===true:true};
}
function removeUncheckedReportTablesV52431(doc,ns,selection){
 const result={loginRemoved:0,avayaRemoved:0};
 const isLogin=text=>/Login(?:\s*\/\s*Logout|\s+Time)/i.test(text)&&/Logout(?:\s+Time)?/i.test(text)&&/(?:Hours\s+Worked|Worked|Scheduled\s+Shift|Short\s*\/\s*EXT)/i.test(text);
 const isAvaya=text=>/(?:ACD\s+Calls|Extn\s+In\s+Calls|Inbound)/i.test(text)&&/(?:ACD\s+Time|AUX\s+Time|Available\s+Time|Staffed\s+Time|Extn\s+Out\s+Calls|Outbound)/i.test(text);
 [...doc.getElementsByTagNameNS(ns,'tbl')].forEach(table=>{
  const text=clean(textOf(table));
  // KPI tables are part of the completed review and must stay even when the optional
  // dataverse report tables are unchecked: their metric names can otherwise trip the
  // avaya report heuristic (Inbound/Outbound).
  if(/Last month/i.test(text)&&/This month/i.test(text))return;
  if(selection.login===false&&isLogin(text)){table.remove();result.loginRemoved++;return}
  if(selection.avaya===false&&isAvaya(text)){table.remove();result.avayaRemoved++}
 });
 const titlePatterns=[];
 if(selection.login===false)titlePatterns.push(/Login\s*\/\s*Logout\s+Report/i,/Login and Logout Report/i);
 if(selection.avaya===false)titlePatterns.push(/Avaya(?: Phone Activity)? Report/i,/Lunch\s*\/\s*Break and Avaya Activity Report/i);
 if(titlePatterns.length)[...doc.getElementsByTagNameNS(ns,'p')].forEach(paragraph=>{
  const text=clean(textOf(paragraph));
  if(titlePatterns.some(pattern=>pattern.test(text)))paragraph.remove();
 });
 return result;
}
// v524.102: exports were arriving with the title block repeated (template heading plus the inserted
// masthead), which shrank the KPI tables below it. Collapse adjacent duplicate heading paragraphs and
// make sure every table keeps the full page width.
function hasDocumentTitleV524102(body,ns){
 const titlePattern=/END OF MONTH|PERFORMANCE ACTION PLAN|ONE ON ONE|WB MASON/i;
 let seen=0;
 for(const node of [...body.children]){
  if(node.localName!=='p')continue;
  const text=clean(textOf(node));
  if(!text)continue;
  if(titlePattern.test(text))return true;
  if(++seen>=3)break;
 }
 return false;
}
function collapseDuplicateHeadingsV524102(doc,ns){
 const body=doc.getElementsByTagNameNS(ns,'body')[0];if(!body)return 0;
 let removed=0,previous='';
 for(const node of [...body.children]){
  if(node.localName!=='p'){previous='';continue}
  const text=clean(textOf(node));
  if(!text){previous='';continue}
  if(text===previous&&text.length<=140){node.remove();removed++;continue}
  previous=text;
 }
 return removed;
}
function ensureFullWidthTablesV524102(doc,ns){
 const props=table=>[...table.children].find(child=>child.localName==='tblPr');
 let fixed=0;
 for(const table of doc.getElementsByTagNameNS(ns,'tbl')){
  const tblPr=props(table);if(!tblPr)continue;
  const widths=[...tblPr.children].filter(child=>child.localName==='tblW');
  const width=widths[widths.length-1];
  const type=width?.getAttributeNS(ns,'type'),value=Number(width?.getAttributeNS(ns,'w'));
  const full=width&&((type==='pct'&&value>=100)||(type==='dxa'&&value>=9000)||value>=5000);
  if(!full){
   widths.forEach(node=>tblPr.removeChild(node));
   const tblW=doc.createElementNS(ns,'w:tblW');
   tblW.setAttributeNS(ns,'w:w','5000');tblW.setAttributeNS(ns,'w:type','pct');
   tblPr.insertBefore(tblW,tblPr.firstChild);
   fixed++;
  }
  if(![...tblPr.children].some(child=>child.localName==='tblLayout')){
   const layout=doc.createElementNS(ns,'w:tblLayout');layout.setAttributeNS(ns,'w:type','autofit');tblPr.appendChild(layout);
  }
 }
 return fixed;
}
// v525: exports were ending with reserved blank pages (trailing empty paragraphs and page
// breaks, often left over from the Dataverse/print tables). Trim anything that cannot print
// content, collapse double page breaks, and keep one legal closing paragraph after a table.
function trimTrailingBlankPagesV525(doc,ns){
 const body=doc.getElementsByTagNameNS(ns,'body')[0];if(!body)return 0;
 const text=node=>clean([...node.getElementsByTagNameNS(ns,'t')].map(t=>t.textContent).join(''));
 const hasVisual=node=>node.getElementsByTagNameNS(ns,'drawing').length>0||node.getElementsByTagNameNS(ns,'pict').length>0||node.getElementsByTagNameNS(ns,'object').length>0;
 const breakOnly=node=>node.localName==='p'&&!text(node)&&!hasVisual(node)&&[...node.getElementsByTagNameNS(ns,'br')].some(br=>br.getAttributeNS(ns,'type')==='page');
 let removed=0;
 let nodes=[...body.children];
 for(let i=nodes.length-1;i>=0;i--){
  const node=nodes[i];
  if(node.localName==='sectPr')continue;
  if(node.localName==='p'){
   if(text(node)||hasVisual(node))break;
   node.remove();removed++;continue;
  }
  if(node.localName==='tbl'){
   if(text(node))break;
   node.remove();removed++;continue;
  }
  break;
 }
 nodes=[...body.children];
 for(let i=nodes.length-1;i>0;i--){
  if(breakOnly(nodes[i])&&breakOnly(nodes[i-1])){nodes[i].remove();removed++;}
 }
 const last=[...body.children].filter(node=>node.localName!=='sectPr').pop();
 if(last&&last.localName==='tbl'){
  const p=doc.createElementNS(ns,'w:p'),r=doc.createElementNS(ns,'w:r');p.appendChild(r);body.insertBefore(p,body.lastElementChild?.localName==='sectPr'?body.lastElementChild:null);
 }
 return removed;
}
function normalizeSectionsV524111(doc,ns,selection){
 const body=doc.getElementsByTagNameNS(ns,'body')[0];if(!body)return{removedBreaks:0,clearedHeaderFooterMargins:0};
 let removedBreaks=0,clearedHeaderFooterMargins=0;
 // When both optional report appendices are excluded, their landscape section-break paragraphs
 // become blank pages. Remove only those embedded section paragraphs; preserve the final body sectPr.
 if(selection?.login===false&&selection?.avaya===false){
  [...body.children].forEach(node=>{
   if(node.localName!=='p')return;
   const hasSection=node.getElementsByTagNameNS(ns,'sectPr').length>0;
   const hasText=[...node.getElementsByTagNameNS(ns,'t')].some(t=>clean(t.textContent));
   if(hasSection&&!hasText){node.remove();removedBreaks++}
  });
 }
 // These exports have no real header/footer relationships. Remove the unused reserved offsets so
 // Word does not hold blank header/footer space on every section.
 const hasReferences=doc.getElementsByTagNameNS(ns,'headerReference').length||doc.getElementsByTagNameNS(ns,'footerReference').length;
 if(!hasReferences)[...doc.getElementsByTagNameNS(ns,'pgMar')].forEach(margin=>{
  margin.setAttributeNS(ns,'w:header','0');margin.setAttributeNS(ns,'w:footer','0');clearedHeaderFooterMargins++;
 });
 return{removedBreaks,clearedHeaderFooterMargins};
}
function sanitizeDocumentXml(xml,v449Snapshot,reportSelection){const parser=new DOMParser(),doc=parser.parseFromString(xml,'application/xml'),ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main',body=doc.getElementsByTagNameNS(ns,'body')[0],a=availability(),optionalReports=removeUncheckedReportTablesV52431(doc,ns,reportSelection||{login:true,avaya:true});let tablesChanged=optionalReports.loginRemoved+optionalReports.avayaRemoved;
 [...doc.getElementsByTagNameNS(ns,'tbl')].forEach(table=>{const tableText=textOf(table);const obsolete=/Average Lunch/i.test(tableText)&&/Average Personal/i.test(tableText)&&/(?:Availability Per Shift|Days Worked|Average Hours)/i.test(tableText)&&!/\bInbound\b/i.test(tableText)&&!/\bOutbound\b/i.test(tableText)&&!/% Call Linking/i.test(tableText);if(obsolete){table.remove();tablesChanged++}});
 const allText=textOf(body),ownTitle=hasDocumentTitleV524102(body,ns);let mastheadAdded=false;if(!allText.includes(MASTHEAD)&&!ownTitle){const p=doc.createElementNS(ns,'w:p'),r=doc.createElementNS(ns,'w:r'),t=doc.createElementNS(ns,'w:t');t.textContent=MASTHEAD;r.appendChild(t);p.appendChild(r);body.insertBefore(p,body.firstChild);mastheadAdded=true}
 const runs=[...doc.getElementsByTagNameNS(ns,'t')];for(let i=0;i<runs.length;i++){if(!/^Days Worked$/i.test(clean(runs[i].textContent)))continue;const avg=runs.slice(i+1,i+5).findIndex(n=>/^Average Hours$/i.test(clean(n.textContent)));if(avg<0)continue;const avgIndex=i+1+avg;runs[i].textContent=AVAILABILITY;runs[avgIndex].textContent='';const values=[];for(let k=avgIndex+1;k<runs.length&&values.length<2;k++){if(clean(runs[k].textContent))values.push(runs[k])}if(values[0])values[0].textContent=(tablesChanged===0?a.previous:a.current);if(values[1])values[1].textContent='';tablesChanged++}[...doc.getElementsByTagNameNS(ns,'tbl')].forEach(tbl=>{const rows=[...tbl.getElementsByTagNameNS(ns,'tr')];if(!rows.length)return;const headers=[...rows[0].children].filter(n=>n.localName==='tc').map(textOf),bad=headers.map((h,i)=>/^(?:Days Worked|Average Hours)$/i.test(clean(h))?i:-1).filter(i=>i>=0);bad.sort((a,b)=>b-a).forEach(index=>rows.forEach(row=>{const cells=[...row.children].filter(n=>n.localName==='tc');cells[index]?.remove()}))});
 const candidates=[...doc.getElementsByTagNameNS(ns,'tbl')].filter(tbl=>{const x=textOf(tbl);return /Days Worked/i.test(x)&&/Average Hours/i.test(x)});
 candidates.forEach((tbl,tableIndex)=>{const rows=[...tbl.getElementsByTagNameNS(ns,'tr')];if(!rows.length)return;const headerCells=[...rows[0].children].filter(n=>n.localName==='tc'),labels=headerCells.map(textOf),day=labels.findIndex(x=>/^Days Worked$/i.test(x)),avg=labels.findIndex(x=>/^Average Hours$/i.test(x));if(day<0||avg<0)return;rows.forEach((row,rowIndex)=>{const cells=[...row.children].filter(n=>n.localName==='tc');if(!cells[day]||!cells[avg])return;if(rowIndex===0)setText(cells[day],AVAILABILITY);else setText(cells[day],tableIndex===0?a.previous:a.current);cells[avg].remove()});tablesChanged++});
 // Replace any remaining short combined availability header with the full sample label.
 // First try individual t elements.
 [...doc.getElementsByTagNameNS(ns,'t')].forEach(t=>{const value=clean(t.textContent);if(!/days\s*\/\s*worked|avg\s*hrs/i.test(value))return;if(/availability per shift/i.test(value))t.textContent=AVAILABILITY;else t.textContent='Total Working Days / Days Worked / Average Hours'});
 // Then try paragraphs whose combined text contains the short header (handles split runs).
 [...doc.getElementsByTagNameNS(ns,'p')].forEach(p=>{const texts=[...p.getElementsByTagNameNS(ns,'t')];const combined=clean(texts.map(t=>t.textContent).join(' '));if(!/days\s*\/\s*worked|avg\s*hrs/i.test(combined))return;if(!texts.length)return;if(/availability per shift/i.test(combined))texts[0].textContent=AVAILABILITY;else texts[0].textContent='Total Working Days / Days Worked / Average Hours';for(let i=1;i<texts.length;i++)texts[i].textContent=''});
 // Then try table cells whose combined text contains the short header.
 [...doc.getElementsByTagNameNS(ns,'tc')].forEach(tc=>{const texts=[...tc.getElementsByTagNameNS(ns,'t')];const combined=clean(texts.map(t=>t.textContent).join(' '));if(!/days\s*\/\s*worked|avg\s*hrs/i.test(combined))return;if(!texts.length)return;if(/availability per shift/i.test(combined))texts[0].textContent=AVAILABILITY;else texts[0].textContent='Total Working Days / Days Worked / Average Hours';for(let i=1;i<texts.length;i++)texts[i].textContent=''});
 const patchedLiveKpis=applyLiveKpisToDocxV449(doc,ns,v449Snapshot),shiftTypes=styleShiftTypeStatusesV52424(doc,ns),duplicateHeadings=collapseDuplicateHeadingsV524102(doc,ns),fullWidthTables=ensureFullWidthTablesV524102(doc,ns),blankPagesTrimmed=trimTrailingBlankPagesV525(doc,ns),sections=normalizeSectionsV524111(doc,ns,reportSelection||{login:true,avaya:true});return{xml:new XMLSerializer().serializeToString(doc),tablesChanged,masthead:mastheadAdded,patchedLiveKpis,shiftTypes,optionalReports,duplicateHeadings,fullWidthTables,blankPagesTrimmed,sections}}
window.__sanitizeDocxXmlV524102=sanitizeDocumentXml;
async function sanitize(blob,v449Snapshot,reportSelection){if(!(blob instanceof Blob))return blob;if(!window.JSZip)throw new Error('JSZip is unavailable for DOCX sanitization.');const zip=await window.JSZip.loadAsync(blob),file=zip.file('word/document.xml');if(!file)throw new Error('word/document.xml is missing.');const result=sanitizeDocumentXml(await file.async('string'),v449Snapshot,reportSelection);zip.file('word/document.xml',result.xml);const output=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'});output.__v429Audit={tablesChanged:result.tablesChanged,optionalReports:result.optionalReports,sections:result.sections,blankPagesTrimmed:result.blankPagesTrimmed};return output}
let installed=false,original=null;
function install(){const candidate=window.exportCompletedReviewDocx;if(typeof candidate!=='function'||candidate.__v429Wrapped)return false;original=candidate;const wrapped=async function(){console.info('[v429] sanitizer wrapper invoked');const v449Snapshot=snapshotLiveKpisV449(),reportSelection=optionalReportSelectionV52431(),restoreKpiCells=stageKpiRatingCells(),livePreview=document.getElementById('summary-preview'),previewSnapshot=livePreview?.innerHTML||'';let captured=null,capturedName='Performance Review.docx';const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;URL.createObjectURL=function(blob){if(blob instanceof Blob)captured=blob;return create.call(URL,blob)};HTMLAnchorElement.prototype.click=function(){if(this.download&&/\.docx$/i.test(this.download)){capturedName=this.download;return}return click.call(this)};try{window.__reviewDocxBlob=null;const result=await original.apply(this,arguments);const source=(result instanceof Blob?result:(captured||window.__reviewDocxBlob));if(!(source instanceof Blob))throw new Error('The completed DOCX builder did not return a document blob.');const fixed=await sanitize(source,v449Snapshot,reportSelection);console.info('[v429] sanitized docx',fixed?.size, 'tablesChanged=',fixed?.__v429Audit?.tablesChanged);window.__reviewDocxBlob=fixed;window.__reviewDocxAttachment=fixed;const finalName=(typeof window.canonicalReviewFileNameV525==='function'?window.canonicalReviewFileNameV525(capturedName):'')||capturedName;window.__reviewDocxFileName=finalName;const url=create.call(URL,fixed),a=document.createElement('a');a.href=url;a.download=finalName;document.body.appendChild(a);click.call(a);a.remove();setTimeout(()=>URL.revokeObjectURL(url),0);window.__v429LastExport={size:fixed.size,name:finalName,tablesChanged:fixed.__v429Audit?.tablesChanged||0,liveKpis:v449Snapshot,optionalReports:fixed.__v429Audit?.optionalReports||null,reportSelection};window.__v449LastSnapshot=v449Snapshot;return fixed}finally{restoreKpiCells();URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;if(livePreview&&previewSnapshot)livePreview.innerHTML=previewSnapshot;requestAnimationFrame(()=>{window.syncCanonicalPage3KpisV445?.('post-export');window.removeOrphanKpiPreviewV447?.('post-export')})}};wrapped.__v429Wrapped=true;wrapped.__v429Original=original;window.exportCompletedReviewDocx=wrapped;window.generateCompletedReviewDocx=wrapped;installed=true;return true}
window.sanitize=sanitize;
window.auditDocxXmlAuthorityV429=()=>({installed,publicSame:window.exportCompletedReviewDocx===window.generateCompletedReviewDocx,lastExport:window.__v429LastExport||null});
window.__installDocxSanitizerV429=install;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{setTimeout(install,0);setTimeout(install,500)},{once:true});else{setTimeout(install,0);setTimeout(install,500)}window.addEventListener('load',install,{once:true});setInterval(install,500);

(async()=>{
 const auditDocxKpiGeometryV524110=(blob,preferLiveSnapshot)=>{
  if(!preferLiveSnapshot||!window.JSZip)return Promise.resolve(null);
  return Promise.resolve().then(()=>{try{const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
   const zip=window.JSZip.loadAsync(blob);
   return zip.then(zip=>{const file=zip.file('word/document.xml');if(!file)return null;return file.async('string').then(xml=>{const doc=new DOMParser().parseFromString(xml,'application/xml');const body=doc.getElementsByTagNameNS(ns,'body')[0];if(!body)return null;
    const liveSnapshot=window.__kpiSnapshotV524100?.()||[];if(!liveSnapshot.length)return null;
    const kpiTables=[...body.getElementsByTagNameNS(ns,'tbl')].filter(t=>{const rows=[...t.children].filter(r=>r.localName==='tr');if(rows.length<4)return false;
     const band0=[...rows[0].children].find(c=>c.localName==='tc');if(!band0)return false;const text0=[...band0.getElementsByTagNameNS(ns,'t')].map(t=>t.textContent).join(' ');
     return /(?:Last|Previous) month/i.test(text0)&&/This month/i.test(text0)});
    if(!kpiTables.length)return null;
    const table=kpiTables[0],rows=[...table.children].filter(r=>r.localName==='tr');
    const headerRow=rows[1],valueRow=rows[2];
    const grid=[...table.getElementsByTagNameNS(ns,'gridCol')].map(c=>Number(c.getAttributeNS(ns,'w')));
    const headerCells=[...headerRow.children].filter(c=>c.localName==='tc');
    const valueCells=[...valueRow.children].filter(c=>c.localName==='tc');
    const widths=headerCells.map(c=>Number(c.getElementsByTagNameNS(ns,'tcW')[0]?.getAttributeNS(ns,'w')));
    const labels=[...headerCells].map(c=>[...c.getElementsByTagNameNS(ns,'t')].map(t=>t.textContent).join('')).map(s=>s.split('\n').map(l=>l.trim()).filter(Boolean).join(' / '));
    const valueTexts=[...valueCells].map(c=>[...c.getElementsByTagNameNS(ns,'t')].map(t=>t.textContent).join('')).map(s=>s.split('\n')[0].trim());
    const totals={grid,widths,labels,valueTexts,totalWidth:grid.reduce((a,b)=>a+b,0)};
    return Promise.resolve({ok:totals.totalWidth<=9500&&totals.grid.length===liveSnapshot.length&&widths.every(w=>w>=1&&w<=9500),totals,liveSnapshot})
   }).catch(()=>null)})
  }catch(e){return Promise.resolve(null)}});
 };
 window.__auditDocxKpiGeometryV524110=auditDocxKpiGeometryV524110;
})();
})();


/* ===== source-script: v439-single-renderer-authority ===== */
(()=>{'use strict';if(window.PerformanceReviewWorkflow?.version==='v439')return;
const legacy={
 buildSummaryPreview:typeof window.__legacyV439BuildSummaryPreview==='function'?window.__legacyV439BuildSummaryPreview:null,
 goToPanel3:typeof window.__legacyV439GoToPanel3==='function'?window.__legacyV439GoToPanel3:null,
 submitReview:typeof window.__legacyV439SubmitReview==='function'?window.__legacyV439SubmitReview:null,
 renderCachedReport:typeof window.__legacyV439RenderCachedReport==='function'?window.__legacyV439RenderCachedReport:null,
 buildCurrentEomDocument:typeof window.__legacyV439BuildCurrentEomDocument==='function'?window.__legacyV439BuildCurrentEomDocument:null
};
let previewFlight=null,panelFlight=null,submitFlight=null,reportFlight=null;
function invoke(name,args){const fn=legacy[name];if(typeof fn!=='function')throw new Error(name+' renderer is unavailable');return Reflect.apply(fn,window,args)}
function buildSummaryPreview(){if(previewFlight)return previewFlight;const result=invoke('buildSummaryPreview',arguments);if(result&&typeof result.then==='function'){previewFlight=Promise.resolve(result).finally(()=>previewFlight=null);return previewFlight}return result}
function goToPanel3(){if(panelFlight)return panelFlight;window.PerformanceReviewController?.finalize?.();const result=invoke('goToPanel3',arguments);if(result&&typeof result.then==='function'){panelFlight=Promise.resolve(result).finally(()=>panelFlight=null);return panelFlight}return result}
function submitReview(){if(submitFlight)return submitFlight;submitFlight=Promise.resolve().then(()=>invoke('submitReview',arguments)).finally(()=>submitFlight=null);return submitFlight}
function renderCachedReport(){if(reportFlight)return reportFlight;const result=invoke('renderCachedReport',arguments);if(result&&typeof result.then==='function'){reportFlight=Promise.resolve(result).finally(()=>reportFlight=null);return reportFlight}return result}
function buildCurrentEomDocument(){return invoke('buildCurrentEomDocument',arguments)}
function toggleComparisonModal(show){return show===false?window.PerformanceReviewController?.closeComparison?.():window.PerformanceReviewController?.openComparison?.()}
const api={version:'v439',buildSummaryPreview,goToPanel3,submitReview,renderCachedReport,buildCurrentEomDocument,toggleComparisonModal,audit(){return{version:this.version,publicFunctions:{buildSummaryPreview:window.buildSummaryPreview===buildSummaryPreview,goToPanel3:window.goToPanel3===goToPanel3,submitReview:window.submitReview===submitReview,renderCachedReport:window.renderCachedReport===renderCachedReport,buildCurrentEomDocument:window.buildCurrentEomDocument===buildCurrentEomDocument,toggleComparisonModal:window.toggleComparisonModal===toggleComparisonModal},legacyAvailable:Object.fromEntries(Object.entries(legacy).map(([k,v])=>[k,typeof v==='function'])),inFlight:{preview:!!previewFlight,panel3:!!panelFlight,submit:!!submitFlight,report:!!reportFlight}}}};
window.PerformanceReviewWorkflow=api;
window.buildSummaryPreview=buildSummaryPreview;
window.goToPanel3=goToPanel3;
window.submitReview=submitReview;
window.renderCachedReport=renderCachedReport;
window.buildCurrentEomDocument=buildCurrentEomDocument;
window.toggleComparisonModal=toggleComparisonModal;
document.documentElement.dataset.workflowController='v439-single-renderer-authority';
})();


/* ===== source-script: v456-kpi-mode-calculation-authority ===== */
(()=>{'use strict';if(window.__v456KpiModeAuthority)return;window.__v456KpiModeAuthority=true;
const MODE_KEY='performanceReview.kpiAggregationMode.v399',clean=v=>String(v??'').replace(/\s+/g,' ').trim();
const mode=()=>sessionStorage.getItem(MODE_KEY)==='total'?'total':'daily-average';
const rows=()=>[...document.querySelectorAll('#page2-sbs-grid tbody tr:not(.sbs-loading-row)')];
const label=row=>kpiLabelV524100(row);
const input=row=>row?.querySelector('.sbs-current-value')||row?.cells?.[3]?.querySelector('input,textarea');
const find=pattern=>rows().find(row=>pattern.test(label(row)));
const toSeconds=value=>{const raw=clean(value);let m=raw.match(/^(\d+):(\d{1,2}):(\d{1,2})$/);if(m)return +m[1]*3600 + +m[2]*60 + +m[3];m=raw.match(/^(\d+):(\d{1,2})$/);if(m)return +m[1]*60 + +m[2];const n=Number(raw);return Number.isFinite(n)?Math.round(n*60):0};
const mmss=value=>{const n=Math.max(0,Math.round(Number(value)||0));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`};
const hhmm=value=>{const n=Math.max(0,Math.round(Number(value)||0));return `${String(Math.floor(n/3600)).padStart(2,'0')}:${String(Math.floor(n%3600/60)).padStart(2,'0')}`};
const number=value=>Number(String(value??'').replace(/,/g,''))||0;
const round2=value=>String(Math.round(value*100)/100);
function period(){const raw=clean(document.getElementById('review-period')?.value||document.getElementById('review-period')?.selectedOptions?.[0]?.textContent);let m=raw.match(/(20\d{2})-(0[1-9]|1[0-2])/);if(m)return`${m[1]}-${m[2]}`;const names=['january','february','march','april','may','june','july','august','september','october','november','december'],n=raw.match(/([A-Za-z]+)\s+(20\d{2})/);const index=n?names.indexOf(n[1].toLowerCase()):-1;return index<0?'':`${n[2]}-${String(index+1).padStart(2,'0')}`}
function weekdays(ym){if(!ym)return 0;const [year,month]=ym.split('-').map(Number),last=new Date(Date.UTC(year,month,0)).getUTCDate();let total=0;for(let day=1;day<=last;day++){const weekday=new Date(Date.UTC(year,month-1,day)).getUTCDay();if(weekday!==0&&weekday!==6)total++}return total}
function sourceRows(){let list=window.__latestAvayaRows||window.pbiCache?.avayaData||window.__latestDataverseDailyData?.avayaRows||window.__latestDataverseDailyData?.rawAvayaRows||[];return Array.isArray(list)?list:[]}
function distinctDays(list){const values=new Set(list.map(row=>clean(row?.cr714_reportdate||row?.reportDate||row?.date).slice(0,10)).filter(Boolean));return values.size||list.length}
function calculate(){const source=sourceRows(),login=Array.isArray(window.__latestLoginLogoutRows)?window.__latestLoginLogoutRows:[],availabilityWorked=Number((clean(input(find(/^availability per shift/i))?.value).match(/^\s*\d+\s*\/\s*(\d+)/)||[])[1])||0,days=distinctDays(login)||availabilityWorked||distinctDays(source),total=f=>source.reduce((sum,row)=>sum+number(row?.[f]),0),time=f=>source.reduce((sum,row)=>sum+toSeconds(row?.[f]),0),divide=value=>mode()==='daily-average'&&days?value/days:value;return{sourceCount:source.length,days,values:{inbound:round2(divide(total('cr714_extincalls'))),outbound:round2(divide(total('cr714_extoutcalls'))),availability:source.length?`${String(weekdays(period())||Number((clean(input(find(/^availability per shift/i))?.value).match(/^(\d{1,2})/)||[])[1])||0).padStart(2,'0')} / ${String(days).padStart(2,'0')} / ${hhmm(days?time('cr714_staffedtime')/days:0)}`:'',break:source.length?mmss(days?time('cr714_timeinbreak')/days:0):'',lunch:source.length?mmss(days?time('cr714_timeinlunch')/days:0):'',personal:source.length?mmss(days?time('cr714_timeinpersonalmisc')/days:0):''}}}
function set(pattern,value,source){if(value===''||value==null)return false;const row=find(pattern),field=input(row);if(!row||!field)return false;field.value=clean(value);field.setAttribute('value',field.value);field.dataset.sourceValue=clean(value);field.dataset.effectiveValue=clean(value);field.dataset.currentSource=source;field.dataset.userEdited='false';field.dataset.v456Format='authoritative';return true}
function normalizeExisting(){for(const row of rows()){const name=label(row),field=input(row);if(!field)continue;let value=clean(field.value);if(/availability per shift/i.test(name)){const m=value.match(/^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{1,2}):(\d{1,2})/);if(m)value=`${m[1].padStart(2,'0')} / ${m[2].padStart(2,'0')} / ${m[3].padStart(2,'0')}:${m[4].padStart(2,'0')}`}else if(/^(?:acw|average break|average lunch|average personal)/i.test(name))value=mmss(toSeconds(value));field.value=value;field.setAttribute('value',value)}}
function apply(reason){const result=calculate();/* v524.101: Restore Rows puts back rows; it must not recompute or reformat what is already on screen. Recomputing overwrote typed availability values, and normalizeExisting() re-spaced them ("9/21/7:32" became "09 / 21 / 07:32"), so repeated restores drifted. */const restoring=reason==='restore';if(result.sourceCount&&!restoring){set(/^(?:inbound|#\s*of\s*chats|avg\s*daily\s*chats)$/i,result.values.inbound,'v456-'+reason);set(/^(?:outbound|#\s*of\s*calls\s*made)$/i,result.values.outbound,'v456-'+reason);set(/^availability per shift/i,result.values.availability,'v456-'+reason)}if(!restoring)normalizeExisting();syncButton();window.syncAttendanceRatingsV453?.();window.__v456Last={reason,mode:mode(),calculated:result,at:new Date().toISOString()};return result}
function syncButton(){const button=document.getElementById('sbs-aggregation-mode');if(!button)return;const daily=mode()==='daily-average';button.setAttribute('aria-pressed',String(daily));button.innerHTML=`<i class="fas fa-calculator" aria-hidden="true"></i> ${daily?'Use Monthly Totals':'Use Daily Averages'}`;button.title=daily?'Currently showing daily averages for Inbound and Outbound. Click for monthly totals.':'Currently showing monthly totals for Inbound and Outbound. Click for daily averages.'}
function install(){const aggregation=window.__v416Aggregation,renderer=window.__v415KpiRenderer;if(!aggregation||aggregation.__v456Wrapped)return false;const oldRefresh=aggregation.refresh?.bind(aggregation),oldRestore=renderer?.restoreRows?.bind(renderer);aggregation.toggle=async()=>{sessionStorage.setItem(MODE_KEY,mode()==='daily-average'?'total':'daily-average');return apply('toggle')};aggregation.refresh=async()=>{const result=await oldRefresh?.();apply('refresh');return result};if(renderer&&oldRestore)renderer.restoreRows=async()=>{const result=await oldRestore();apply('restore');return result};aggregation.__v456Wrapped=true;apply('install');return true}
function boot(){if(!install())setTimeout(boot,100)}
window.applyKpiModeV456=apply;window.auditKpiModeV456=()=>({installed:!!window.__v416Aggregation?.__v456Wrapped,mode:mode(),button:clean(document.getElementById('sbs-aggregation-mode')?.textContent),last:window.__v456Last||null,values:rows().map(row=>({label:label(row),value:clean(input(row)?.value),source:input(row)?.dataset.currentSource||''}))});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();


/* ===== source-script: v506-refresh-error-log-controller ===== */
(()=>{'use strict';
const entries=[];const MAX=25;
const text=v=>String(v?.message||v?.reason?.message||v?.reason||v||'Unknown refresh error').trim();
function host(){return document.querySelector('#page2-sbs-grid')?.parentElement||document.querySelector('#page3-stable-shell')||document.querySelector('#panel-3')||document.querySelector('main')||document.body}
function ensure(){let panel=document.getElementById('refresh-error-log-panel');if(panel)return panel;panel=document.createElement('section');panel.id='refresh-error-log-panel';panel.hidden=true;panel.setAttribute('role','alert');panel.setAttribute('aria-live','polite');panel.innerHTML='<div class="refresh-error-log-head"><h4>Refresh Error Log <span id="refresh-error-log-count"></span></h4><div class="refresh-error-log-actions"><button type="button" id="refresh-error-log-export">Export .txt</button><button type="button" id="refresh-error-log-copy">Copy log</button><button type="button" id="refresh-error-log-clear">Clear</button></div></div><p id="refresh-error-log-empty">No refresh errors recorded.</p><ol id="refresh-error-log-list"></ol>';host().prepend(panel);panel.querySelector('#refresh-error-log-clear').addEventListener('click',clear);panel.querySelector('#refresh-error-log-copy').addEventListener('click',copy);panel.querySelector('#refresh-error-log-export').addEventListener('click',exportText);return panel}
function render(){const panel=ensure(),list=panel.querySelector('#refresh-error-log-list'),empty=panel.querySelector('#refresh-error-log-empty'),count=panel.querySelector('#refresh-error-log-count');panel.hidden=entries.length===0;count.textContent=entries.length?`(${entries.length})`:'';empty.hidden=entries.length>0;list.replaceChildren(...entries.map(item=>{const li=document.createElement('li');li.textContent=`${item.time} | ${item.source} | ${item.message}`;return li}))}
function add(error,source='refresh'){const message=text(error);if(!message)return;entries.unshift({time:new Date().toLocaleString(),source:String(source),message});if(entries.length>MAX)entries.length=MAX;render();return entries[0]}
function clear(){entries.length=0;render()}
function payload(){return ['Performance Review Portal Refresh Error Log',`Exported: ${new Date().toLocaleString()}`,`Build: ${document.documentElement.dataset.build||'unknown'}`,'',...(entries.length?entries.map(x=>`${x.time} | ${x.source} | ${x.message}`):['No refresh errors recorded.'])].join('\r\n')}
function exportText(){const blob=new Blob([payload()],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a'),stamp=new Date().toISOString().replace(/[:.]/g,'-');a.href=url;a.download=`PerformanceReviewPortal-refresh-errors-${stamp}.txt`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function copy(){const payloadText=payload();try{await navigator.clipboard.writeText(payloadText)}catch(_){const a=document.createElement('textarea');a.value=payloadText;document.body.appendChild(a);a.select();document.execCommand('copy');a.remove()}}
window.addEventListener('error',e=>{const stack=String(e.error?.stack||'').toLowerCase();const message=text(e.error||e.message);if(/refresh|kpi|page3|preview/.test(`${message} ${stack}`))add(e.error||e.message,'window error')});
window.addEventListener('unhandledrejection',e=>{const message=text(e.reason),stack=String(e.reason?.stack||'').toLowerCase();if(/refresh|kpi|page3|preview/.test(`${message} ${stack}`))add(e.reason,'unhandled refresh rejection')});
for(const eventName of ['refresh-error','kpi-refresh-error','page3-refresh-error'])window.addEventListener(eventName,e=>add(e.detail?.error||e.detail?.message||e.detail,eventName));
const oldConsoleError=console.error.bind(console);console.error=function(...args){oldConsoleError(...args);const joined=args.map(text).join(' ');if(/\[(?:v\d+ )?(?:page 3 )?(?:preview )?refresh\]|refresh failed|kpi refresh/i.test(joined))add(joined,'refresh console')};
document.addEventListener('click',e=>{if(e.target.closest?.('#sbs-refresh,#btn-refresh-page3-preview')){ensure()}},true);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ensure,{once:true});else ensure();
window.refreshErrorLogV506={add,clear,exportText,entries:()=>entries.slice(),show:()=>{const p=ensure();p.hidden=false}};
})();


/* ===== source-script: v521-unified-page3-family-controller ===== */
(()=>{'use strict';
if(window.PerformanceReviewFamily?.version==='v520')return;
const $=s=>document.querySelector(s), wait=ms=>new Promise(r=>setTimeout(r,ms));
const buttons=['sbs-add-manual-row','sbs-refresh','sbs-aggregation-mode','sbs-restore-rows','sbs-export-diagnostic'];
let busy=false,busyAction='',busySince=0;
const setBusy=(on,action='')=>{busy=on;busyAction=on?action:'';busySince=on?Date.now():0;buttons.forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=on});document.documentElement.dataset.kpiBusy=String(on)};
const timeout=(promise,ms=15000)=>Promise.race([Promise.resolve(promise),new Promise((_,reject)=>setTimeout(()=>{const e=new Error('KPI refresh timed out after 15 seconds.');e.code='KPI_REFRESH_TIMEOUT';reject(e)},ms))]);
const status=(m,k='info')=>{const n=$('#sbs-status');if(n){n.textContent=m;n.dataset.kind=k;n.hidden=false}};
function ensureSinglePreview(){const shell=$('#page3-stable-shell'),keep=shell?.querySelector(':scope > #summary-preview');if(!shell||!keep)return false;document.querySelectorAll('#panel-3 #summary-preview').forEach(n=>{if(n!==keep)n.remove()});keep.querySelectorAll(':scope > .print-confirmation').forEach(n=>n.remove());return true}
async function refresh(){if(busy)return{ok:false,reason:'busy'};setBusy(true,'refresh');status('Refreshing KPI data...');try{const engine=window.loadPage2CurrentMonthV399;if(typeof engine!=='function')throw new Error('KPI data engine unavailable.');const r=await timeout(engine('v520-unified-refresh',true),15000);if(!r?.ok)throw new Error('KPI refresh failed: '+(r?.reason||'unknown'));window.applyKpiModeV456?.('v520-refresh');window.dispatchEvent(new CustomEvent('kpi-refresh-complete',{detail:r}));status('KPI data refreshed.','success');return r}catch(e){status(e.message,'error');window.refreshErrorLogV506?.add?.(e,'KPI refresh');console.error('[v520 KPI refresh]',e);return{ok:false,reason:e.code||e.message,error:e}}finally{setBusy(false)}}
async function action(id,target){if(id==='sbs-refresh')return refresh();if(busy)return{ok:false,reason:'busy'};setBusy(true,id);try{const r=window.__v415KpiRenderer;if(id==='sbs-add-manual-row')return r?.addManual?.();if(id==='sbs-aggregation-mode')return window.KpiRuntimeAuthorityV52422?.toggle?.()||window.__v416Aggregation?.toggle?.();if(id==='sbs-restore-rows')return window.KpiRuntimeAuthorityV52422?.restoreRows?.()||r?.restoreRows?.();if(id==='sbs-export-diagnostic')return window.exportKpiDiagnosticV506?.()||window.KpiTableApi?.exportDiagnostic?.();if(target?.closest?.('.sbs-remove-row'))return window.KpiRuntimeAuthorityV52422?.removeRow?.(target.closest('tr'))||r?.removeRow?.(target.closest('tr'));}finally{setBusy(false)}}
let comparisonDelegate=null,pendingComparisonDelegate=null,comparisonRuns=0;
async function finishComparison(invoke){const result=await invoke();comparisonRuns++;ensureSinglePreview();window.dispatchEvent(new CustomEvent('page3-comparison-rendered',{detail:{runs:comparisonRuns}}));return result}
async function renderComparison(...args){
 const candidates=[comparisonDelegate,window.renderBinaryComparison,window.renderPage3Comparison,window.renderComparison,window.__renderComparisonPage3].filter(f=>typeof f==='function'&&f!==renderComparison&&f!==renderPendingComparison);
 if(!candidates.length){window.dispatchEvent(new CustomEvent('page3-comparison-requested',{detail:{args}}));return false}
 return finishComparison(()=>candidates[0](...args));
}
async function renderPendingComparison(...args){
 if(typeof pendingComparisonDelegate==='function'&&pendingComparisonDelegate!==renderPendingComparison)return pendingComparisonDelegate(...args);
 return renderComparison(...args);
}
function installComparisonBridge(){
 try{
  Object.defineProperty(window,'__binaryComparisonRender',{configurable:true,get:()=>renderComparison,set:fn=>{comparisonDelegate=typeof fn==='function'&&fn!==renderComparison?fn:null}});
  Object.defineProperty(window,'__pendingComparisonRender',{configurable:true,get:()=>renderPendingComparison,set:fn=>{pendingComparisonDelegate=typeof fn==='function'&&fn!==renderPendingComparison?fn:null}});
 }catch(_){window.__binaryComparisonRender=renderComparison;window.__pendingComparisonRender=renderPendingComparison}
}
function completion(show=true){const n=$('#success-screen');if(!n)return false;n.hidden=!show;n.style.display=show?'block':'none';n.toggleAttribute('inert',!show);n.setAttribute('aria-hidden',String(!show));return true}
const family={version:'v520',kpi:{refresh,action,getState:()=>({busy,busyAction,busySince,busyDurationMs:busy?Date.now()-busySince:0,timeoutMs:15000})},preview:{enforce:ensureSinglePreview},comparison:{render:renderComparison,getState:()=>({ready:!!(comparisonDelegate||pendingComparisonDelegate),runs:comparisonRuns})},completion:{show:()=>completion(true),hide:()=>completion(false)}};
installComparisonBridge();window.PerformanceReviewFamily=family;window.KpiTableApi={version:'v520',refresh,add:()=>action('sbs-add-manual-row'),toggle:()=>action('sbs-aggregation-mode'),restore:()=>action('sbs-restore-rows'),getState:family.kpi.getState};window.refreshKpisV499=refresh;
document.addEventListener('click',e=>{const b=e.target.closest?.('#sbs-add-manual-row,#sbs-refresh,#sbs-aggregation-mode,#sbs-restore-rows,#sbs-export-diagnostic,.sbs-remove-row');if(!b)return;e.preventDefault();e.stopImmediatePropagation();void action(b.id,e.target)},true);
for(const e of ['page3-rendered','page3-preview-updated','kpi-table-ready','kpi-refresh-complete'])window.addEventListener(e,ensureSinglePreview,true);
const boot=()=>{ensureSinglePreview();document.documentElement.dataset.controllerFamily='v520-unified'};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot,{once:true}):boot();
})();


/* ===== source-script: v522-component-authority-registry ===== */
(()=>{'use strict';if(window.ComponentAuthorityRegistry)return;const authorities=Object.freeze({workflow:'performance-review-portal-app-v300',kpiData:'v399-single-kpi-controller',kpiCalculation:'v456-kpi-mode-calculation-authority',kpiRenderer:'v461-kpi-renderer-bootstrap',page3Family:'v521-unified-page3-family-controller',reviewRenderSubmit:'v439-single-renderer-authority',docx:'v429-docx-xml-authority',diagnostics:'v506-refresh-error-log-controller'});window.ComponentAuthorityRegistry={version:'v522',authorities,get:(name)=>authorities[name]||null};document.documentElement.dataset.componentAuthorityRegistry='v522'})();


/* ===== source-script: v52422-definitive-kpi-authority ===== */
(()=>{'use strict';
if(window.KpiRuntimeAuthorityV52422)return;
const MODE_KEY='performanceReview.kpiAggregationMode.v399',MIGRATION_KEY='performanceReview.kpiModeDefault.v52412';
const clean=v=>String(v??'').trim(),number=v=>{const raw=clean(v);if(raw==='')return null;const n=Number(raw.replace(/,/g,''));return Number.isFinite(n)?n:null},precise=n=>Math.round((n+Math.sign(n||1)*Number.EPSILON)*1e9)/1e9,format=n=>{const rounded=Math.round((n+Math.sign(n||1)*Number.EPSILON)*100)/100;return Number.isInteger(rounded)?String(rounded):String(rounded).replace(/\.0+$/,'')},isIncompleteNumeric=raw=>/^(?:[+-]|[+-]?\.|[+-]?\d+\.)$/.test(String(raw??'').trim()),isBlankNumeric=raw=>String(raw??'').trim()==='';
const rows=()=>[...document.querySelectorAll('#page2-sbs-grid tbody tr:not(.sbs-loading-row)')],key=row=>(row?.dataset?.columnKey||'').toLowerCase(),find=k=>rows().find(r=>key(r)===k||key(r).startsWith(k)),aggKey=row=>{const k=key(row);return k.startsWith('inbound')?'inbound':k.startsWith('outbound')?'outbound':''};
function normalizeRows(){let created=0;for(const row of rows()){
 const cells=row.cells;if(cells?.[3]&&!cells[3].querySelector('.sbs-current-value')){let value=clean(cells[3].textContent);if(/^(?:—|-|enter value\.\.\.)$/i.test(value))value='';const input=document.createElement('input');input.type='text';input.className='sbs-current-value';input.value=value;input.setAttribute('value',value);input.placeholder='enter value...';input.autocomplete='off';input.dataset.valueKey=key(row);cells[3].replaceChildren(input);created++}
 for(const el of row.querySelectorAll('input,select,textarea')){el.disabled=false;el.readOnly=false;el.removeAttribute('disabled');el.removeAttribute('readonly');el.removeAttribute('aria-disabled');el.tabIndex=0}row.dataset.editable='true'}return created}
const current=row=>row?.querySelector('.sbs-current-value'),mode=()=>sessionStorage.getItem(MODE_KEY)==='total'?'total':'daily-average';
function daysWorked(){
 const candidates=[];
 const availability=find('availability');
 if(availability){
  const now=current(availability);
  const prior=availability.querySelector('.sbs-parsed-value,.sbs-parsed-value-input,input[data-previous-value]');
  for(const source of [now?.value,prior?.value,availability.dataset?.currentValue,availability.dataset?.previousValue]){
   const parts=String(source||'').match(/-?\d+(?:\.\d+)?/g)||[];
   if(parts.length>1){const denominator=Number(parts[1]);if(Number.isFinite(denominator)&&denominator>0)candidates.push(denominator)}
  }
 }
 for(const selector of ['#m-days-present','[data-days-worked]','[data-working-days]']){
  for(const el of document.querySelectorAll(selector)){
   const source=el.dataset?.daysWorked||el.dataset?.workingDays||el.value||el.textContent;
   const n=number(source);if(n!==null&&n>0)candidates.push(n)
  }
 }
 const days=candidates.find(n=>n>1)||candidates[0];
 return Number.isFinite(days)&&days>0?days:1
}
function syncWorkingDaysPresent(){const value=String(daysWorked()),field=document.getElementById('m-days-present');if(field&&field.value!==value){field.value=value;field.setAttribute('value',value);field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}))}const label=document.getElementById('days-present-label');if(label)label.textContent='days worked';return value}
function formatReviewDate(value){const match=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!match)return value||'—';const date=new Date(Number(match[1]),Number(match[2])-1,Number(match[3]));return date.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'})}
function formatPreview(){const worked=syncWorkingDaysPresent();document.querySelectorAll('#summary-preview .familiar-review-meta>div').forEach(cell=>{const label=clean(cell.querySelector('span')?.textContent).toLowerCase(),value=cell.querySelector('strong');if(label==='date'&&value)value.textContent=formatReviewDate(document.getElementById('review-date')?.value||value.textContent)});for(const section of document.querySelectorAll('#summary-preview .summary-section.review-print-section')){if(clean(section.querySelector('h3')?.textContent).toLowerCase()!=='attendance & ratings')continue;for(const summaryRow of section.querySelectorAll('.summary-row')){if(clean(summaryRow.querySelector('.key')?.textContent).toLowerCase()!=='working days present')continue;const value=summaryRow.querySelector('.val');if(value)value.textContent=worked&&Number(worked)>0?`${worked} days worked`:'—'}}return true}
const colors={EE:['#166534','#fff','#22c55e'],ME:['#854d0e','#fff','#eab308'],BE:['#991b1b','#fff','#ef4444'],'':['','','']};
function colorRating(select){if(!select)return;const code=clean(select.value).toUpperCase(),c=colors[code]||colors[''];select.dataset.rating=code;select.classList.remove('rating-ee','rating-me','rating-be');if(code)select.classList.add('rating-'+code.toLowerCase());select.style.setProperty('background-color',c[0],'important');select.style.setProperty('color',c[1],'important');select.style.setProperty('border-color',c[2],'important');select.style.setProperty('font-weight',code?'800':'','important');select.closest('td')?.setAttribute('data-rating',code);select.closest('tr')?.setAttribute(select.matches('.sbs-current-rating')?'data-current-rating':'data-previous-rating',code)}
function colorAll(){for(const select of document.querySelectorAll('#page2-sbs-grid .sbs-previous-rating,#page2-sbs-grid .sbs-current-rating,#page2-sbs-grid select[data-rating-key]'))colorRating(select)}
function seedInput(input,m=mode()){
 const shown=number(input?.value),raw=String(input?.value??'');
 if(isIncompleteNumeric(raw))return{ok:false,reason:'incomplete'};
 if(shown===null){
  if(isBlankNumeric(raw)){delete input.dataset.dailyValue;delete input.dataset.monthlyValue;delete input.dataset.aggregationMode;return{ok:true,blank:true}}
  return{ok:false,reason:'invalid'};
 }
 const days=daysWorked(),daily=precise(m==='total'?shown/days:shown),monthly=precise(m==='total'?shown:shown*days);
 input.dataset.dailyValue=String(daily);input.dataset.monthlyValue=String(monthly);input.dataset.aggregationMode=m;input.dataset.lastValidValue=raw;
 return{ok:true,daily,monthly};
}
function ensureInitialDatasets(){const days=daysWorked();for(const k of ['inbound','outbound']){const input=current(find(k));if(!input)continue;if(number(input.dataset.dailyValue)!==null&&number(input.dataset.monthlyValue)!==null)continue;const shown=number(input.value);if(shown===null)continue;input.dataset.monthlyValue=String(precise(shown));input.dataset.dailyValue=String(precise(shown/days));input.dataset.aggregationMode='source-total';input.dataset.kpiDatasetsInitialized='true'}}
function normalizeDecimalInput(input){
 const raw=String(input?.value??'');
 if(isBlankNumeric(raw)){seedInput(input,mode());input.value='';input.setAttribute('value','');return{ok:true,blank:true}}
 if(isIncompleteNumeric(raw))return{ok:false,reason:'incomplete'};
 const parsed=number(raw);
 if(parsed===null){const fallback=mode()==='total'?input.dataset.monthlyValue:input.dataset.dailyValue;if(fallback!==undefined&&fallback!=='')input.value=format(Number(fallback));return{ok:false,reason:'invalid'}}
 const normalized=format(parsed);input.value=normalized;input.setAttribute('value',normalized);seedInput(input,mode());return{ok:true,value:normalized};
}
function paint(next,reason='apply'){normalizeRows();const days=daysWorked();for(const k of ['inbound','outbound']){const el=current(find(k));if(!el)continue;let daily=number(el.dataset.dailyValue),monthly=number(el.dataset.monthlyValue);if(daily===null||monthly===null){ensureInitialDatasets();daily=number(el.dataset.dailyValue);monthly=number(el.dataset.monthlyValue)}if(daily===null||monthly===null)continue;el.value=format(next==='total'?monthly:daily);el.setAttribute('value',el.value);el.dataset.aggregationMode=next}
 sessionStorage.setItem(MODE_KEY,next);document.documentElement.dataset.kpiAggregationMode=next;const b=document.getElementById('sbs-aggregation-mode');if(b){const total=next==='total';b.disabled=false;b.setAttribute('aria-pressed',String(total));b.innerHTML=`<i class="fas fa-calculator" aria-hidden="true"></i> ${total?'Use Daily Averages':'Use Monthly Totals'}`;b.title=total?'Showing Monthly Totals. Click to use Daily Averages.':'Showing Daily Averages. Click to use Monthly Totals.'}colorAll();window.KpiPageFamilyV5243?.sync?.();window.dispatchEvent(new CustomEvent('kpi-aggregation-mode-changed',{detail:{mode:next,daysWorked:days,reason}}));return{mode:next,daysWorked:days}}
function captureActive(){normalizeRows();ensureInitialDatasets();const activeMode=mode();return{mode:activeMode,daysWorked:daysWorked()}}
function toggle(){captureActive();return paint(mode()==='total'?'daily-average':'total','toggle')}
const removedRowState=new Map();
function captureRemovedRow(row){
 const controls=[...row.querySelectorAll('input,select,textarea')].map(el=>({value:el.value,className:el.className,style:el.getAttribute('style')||'',dataset:{...el.dataset}}));
 if(controls.length)removedRowState.set(key(row),{controls,className:row.className,style:row.getAttribute('style')||'',dataset:{...row.dataset}});
}
function hydrateRemovedRow(row){
 const saved=removedRowState.get(key(row)),controls=[...row.querySelectorAll('input,select,textarea')];
 if(!saved||!controls.length)return false;
 row.className=saved.className;if(saved.style)row.setAttribute('style',saved.style);for(const name of Object.keys(saved.dataset))row.dataset[name]=saved.dataset[name];
 saved.controls.forEach((state,index)=>{const el=controls[index];if(!el)return;el.value=state.value;if(el.matches('input,textarea'))el.setAttribute('value',state.value);el.className=state.className;if(state.style)el.setAttribute('style',state.style);for(const name of Object.keys(state.dataset))el.dataset[name]=state.dataset[name]});
 removedRowState.delete(key(row));
 return true;
}
function removeRow(row){if(!row||!row.isConnected)return{ok:false,reason:'row-unavailable'};const k=key(row);captureRemovedRow(row);window.__removedSideBySideKeys?.add?.(k);row.remove();window.dispatchEvent(new CustomEvent('kpi-table-ready',{detail:{source:'v52412-remove',removedKey:k}}));return{ok:true,key:k,rowCount:rows().length,restoring}}
let restoring=false;
function restoreRows(){
 const activeMode=mode(),renderer=window.__v415KpiRenderer,body=document.querySelector('#page2-sbs-grid tbody');
 if(!renderer?.restoreRows||!body)return{ok:false,reason:'renderer-unavailable'};
 // v524.98: restore only puts back the rows the user removed. Rebuilding the whole body wiped
 // typed values, rating paint and the data-* formatting markers on rows that never left, so the
 // rows already on screen are kept exactly as they are.
 const before=[...body.children],keep=new Map(before.map(row=>[key(row),row]));
 // v524.101: hold the exact text and formatting of every row that stays on screen. The rebuild
 // rewrites cells from the parsed data, which reformats what the reviewer already sees ("9/21/7:32"
 // came back as "09 / 21 / 07:32", blank cells came back as "—") and made repeated restores drift.
 const held=new Map(before.map(row=>[row,[...row.querySelectorAll('input,select,textarea')].map(el=>({value:el.value,dataset:{...el.dataset}}))]));
 const reapplyHeld=()=>{for(const [row,states] of held){if(!row.isConnected)continue;const controls=[...row.querySelectorAll('input,select,textarea')];states.forEach((state,index)=>{const el=controls[index];if(!el)return;if(el.value!==state.value){el.value=state.value;if(el.matches('input,textarea'))el.setAttribute('value',state.value)}for(const name of Object.keys(state.dataset))if(el.dataset[name]!==state.dataset[name])el.dataset[name]=state.dataset[name]})}};
 restoring=true;
 try{
  const result=renderer.restoreRows();normalizeRows();
  const kept=new Set(),ordered=[...body.children].map(row=>{const existing=keep.get(key(row));if(existing&&!kept.has(existing)){kept.add(existing);return existing}hydrateRemovedRow(row);return row});
  let index=0;for(const row of before){if(kept.has(row)){index++;continue}ordered.splice(Math.min(index,ordered.length),0,row);index++}
  body.replaceChildren(...ordered);
  paint(activeMode,'restore');colorAll();syncWorkingDaysPresent();formatPreview();
  reapplyHeld();
  return{ok:true,mode:activeMode,rowCount:rows().length,result};
 }finally{queueMicrotask(()=>{restoring=false})}
}
function initialize(reason='initialize'){normalizeRows();syncWorkingDaysPresent();const prior=mode();if(restoring){colorAll();formatPreview();return getState()}ensureInitialDatasets();if(!sessionStorage.getItem(MIGRATION_KEY)){sessionStorage.setItem(MODE_KEY,'daily-average');sessionStorage.setItem(MIGRATION_KEY,'done');paint('daily-average','migration')}else{paint(prior,reason)}colorAll();syncWorkingDaysPresent();formatPreview();return getState()}
function getState(){return{mode:mode(),daysWorked:daysWorked(),editable:rows().every(r=>[...r.querySelectorAll('input,select,textarea')].every(x=>!x.disabled&&!x.readOnly)),values:Object.fromEntries(['inbound','outbound'].map(k=>[k,current(find(k))?.value||''])),rowCount:rows().length}}
// Rating persistence and styling are owned by the consolidated core handler (v524.86).
// The v94 page-2 field guard stops input/change/focusout at document capture, so these listen on
// window capture to still see edits to the inbound/outbound fields as they are typed.
window.addEventListener('input',e=>{const el=e.target.closest?.('#page2-sbs-grid .sbs-current-value');if(!el)return;const row=el.closest('tr'),k=key(row);if(aggKey(row))seedInput(el,mode());if(k.startsWith('availability per shift')){syncWorkingDaysPresent();formatPreview()}},true);
for(const eventName of ['change','focusout'])window.addEventListener(eventName,e=>{const el=e.target.closest?.('#page2-sbs-grid .sbs-current-value');if(!el)return;const row=el.closest('tr'),k=key(row);if(aggKey(row))normalizeDecimalInput(el)},true);
for(const eventName of ['kpi-table-ready','kpi-refresh-complete','workflow-panel-changed','page2-opened'])window.addEventListener(eventName,()=>requestAnimationFrame(()=>initialize(eventName)),true);
window.KPIObserverHub?.subscribe?.('v52414-kpi-normalize',records=>{if(restoring)return;const relevant=records.some(record=>record.type==='event'||record.type==='childList');if(relevant)requestAnimationFrame(()=>initialize('observer-hub'))},records=>records.some(record=>record.type==='event'||record.type==='childList'));
for(const eventName of ['page3-rendered','page3-preview-updated','review-data-loaded'])window.addEventListener(eventName,()=>requestAnimationFrame(formatPreview),true);
const boot=()=>{let tries=0;const wait=()=>{if(rows().length){initialize('boot');return}if(++tries<160)setTimeout(wait,25)};wait()};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot,{once:true}):boot();
const api=Object.freeze({captureActive,ensureInitialDatasets,toggle,apply:()=>paint(mode(),'api'),initialize,normalizeRows,normalizeDecimalInput,seedInput,removeRow,restoreRows,colorAll,syncWorkingDaysPresent,formatPreview,getState});window.KpiRuntimeAuthorityV52422=api;
const aggregation=window.__v416Aggregation||{};aggregation.toggle=toggle;aggregation.apply=()=>paint(mode(),'external');aggregation.getMode=mode;window.__v416Aggregation=aggregation;
if(window.KpiTableApi){window.KpiTableApi.toggle=toggle;window.KpiTableApi.remove=removeRow}
})();

(()=>{'use strict';
 function tryInstall(){ if(typeof window.__installDocxSanitizerV429==='function'){ try{ window.__installDocxSanitizerV429(); }catch(_){} } }
 if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>{setInterval(tryInstall,500);tryInstall();},{once:true});
 else { setInterval(tryInstall,500); tryInstall(); }
})();

/* ---------- Column mapping (heuristic: table schema is resolved at run time) ---------- */
const LOG_FIELDS={
  accountName:['cr714_accountname','cr714_account','cr714_customer','cr714_company','cr714_customeraccount','cr714_client'],
  accountNumber:['cr714_customernumber','cr714_accountnumber','cr714_customeraccountnumber','cr714_accountnum','cr714_customerid'],
  serviceFullAddress:['cr714_servicefulladdressmustincludesuiteofficeandzipcode'],
  hours:['cr714_servicedaysandhoursofoperation'],
  contactName:['cr714_servicecontactsfirstandlastname','cr714_contactname','cr714_contact','cr714_primarycontact','cr714_customername'],
  tele:['cr714_tele','cr714_telephone','cr714_phone','cr714_phonenumber','cr714_contactphone','cr714_contactphonenumber'],
  ext:['cr714_whatisyourphoneextension','cr714_extension','cr714_phoneextension'],
  email:['cr714_contactemailaddress','cr714_contactemail','cr714_emailaddress','cr714_email'],
  submitterName:['cr714_name'],
  submitterEmail:['cr714_email'],
  repName:['cr714_repname','cr714_rep','cr714_salesrep','cr714_owner','cr714_salesrepname','cr714_accountowner','cr714_representative'],
  stage:['cr714_stage','cr714_opportunitystage','cr714_salesstage','cr714_dealstage','cr714_pipelinestage','cr714_status'],
  stageAt:['cr714_stageat'],
  mode:['cr714_mode','cr714_dealmode','cr714_agreementtype','cr714_opportunitytype','cr714_salestype','cr714_transactiontype','cr714_rentalsale','cr714_agreementstatus'],
  termMonths:['cr714_termmonths','cr714_term','cr714_agreementterm'],
  executedAt:['cr714_executedat','cr714_signedat','cr714_executeddate'],
  signerName:['cr714_signername'],
  signerTitle:['cr714_signertitle'],
  approvalDecision:['cr714_approvaldecision','cr714_approvalstatus'],
  approvalBy:['cr714_approvalby'],
  approvalAt:['cr714_approvalat'],
  approvalNote:['cr714_approvalnote'],
  lostReason:['cr714_lostreason'],
  lostCompetitor:['cr714_lostcompetitor'],
  lostAt:['cr714_lostat'],
  lostNote:['cr714_lostnote'],
  type:['cr714_dealtype','cr714_opptype','cr714_opportunitycategory','cr714_type'],
  requestType:['cr714_typeofrequests'],
  equipment:['cr714_equipment','cr714_equipmentlist','cr714_products','cr714_items','cr714_equipmentdescription','cr714_mostcommonitemnumbers'],
  equipmentType:['cr714_equipmenttype'],
  machineType:['cr714_servicemachinetype'],
  notes:['cr714_notes','cr714_notesdescription','cr714_description','cr714_comments','cr714_detail','cr714_fulldetaileddescriptionofissue','cr714_etarequestnotes'],
  activityType:['cr714_activitytype','cr714_logtype','cr714_actiontype','cr714_eventtype','cr714_activity','cr714_type'],
  note:['cr714_notetext','cr714_activitynote','cr714_lognotes','cr714_notes','cr714_description','cr714_comments','cr714_summary'],
  activityDate:['cr714_activitydate','cr714_logdate','cr714_timestamp','cr714_datelogged','cr714_occurredon','cr714_eventdate','cr714_createdon'],
  followUpDate:['cr714_followupdate','cr714_nextfollowupdate','cr714_nextactivitydate','cr714_followup'],
  payload:['cr714_payload','cr714_apppayload','cr714_appjson','cr714_json','cr714_opportunityjson','cr714_detailsjson','cr714_appdata','cr714_recordjson','cr714_dealjson','cr714_syncedjson','cr714_body']
};
const WRITE_SAFE_NATIVE=new Set(['cr714_name','cr714_servicecontactsfirstandlastname','cr714_contactemailaddress','cr714_contactphonenumber','cr714_whatisyourphoneextension','cr714_customernumber','cr714_servicedaysandhoursofoperation','cr714_agreementstatus','cr714_typeofrequests','cr714_fulldetaileddescriptionofissue','cr714_etarequestnotes','cr714_mostcommonitemnumbers','cr714_stageat','cr714_executedat','cr714_signername','cr714_signertitle','cr714_approvaldecision','cr714_approvalby','cr714_approvalat','cr714_approvalnote','cr714_lostreason','cr714_lostcompetitor','cr714_lostat','cr714_lostnote']);
const STAGE_BY_NORM={'lead':'Lead','new':'Lead','newlead':'Lead','suspect':'Lead','contacted':'Lead','quoting':'Quoting','quote':'Quoting','quotation':'Quoting','proposal':'Quoting','proposalsent':'Quoting','quotedraft':'Quoting','inquoting':'Quoting','pendingapproval':'Pending Approval','approval':'Pending Approval','awaitingapproval':'Pending Approval','submittedforapproval':'Pending Approval','sentforesign':'Sent for E-Sign','sentforesignature':'Sent for E-Sign','esig':'Sent for E-Sign','esign':'Sent for E-Sign','docusignsent':'Sent for E-Sign','closedwon':'Closed-Won','won':'Closed-Won','closedwin':'Closed-Won','closedlost':'Closed-Lost','lost':'Closed-Lost','disqualified':'Closed-Lost'};
const MODE_BY_NORM={'rental':'Rental','rent':'Rental','demo':'Demo','demoequipment':'Demo','leasepurchase':'Lease-Purchase','lease':'Lease-Purchase','sale':'Sale','purchase':'Sale','cashsale':'Sale','outright':'Sale','own':'Sale','owned':'Sale'};
function inferStage(v){
  const s=dvClean(v);if(!s)return '';
  const n=keyNorm(s),hit=STAGE_BY_NORM[n];if(hit)return hit;
  if(/won|closedwin|signed|executed/.test(n))return 'Closed-Won';
  if(/lost|disqual|regret|cancel/.test(n))return 'Closed-Lost';
  if(/e-?sign|signature|docusign/.test(n))return 'Sent for E-Sign';
  if(/approv|review|pending/.test(n))return 'Pending Approval';
  if(/quote|quot|propos/.test(n))return 'Quoting';
  if(/\bsent\b|sent$|awaitingsign/.test(n))return 'Sent for E-Sign';
  if(/lead|new|prospect|contact|suspect/.test(n))return 'Lead';
  if(CONN.unknownStages&&CONN.unknownStages.add)CONN.unknownStages.add(s);
  return '';
}
function inferMode(v){
  const s=dvClean(v);if(!s)return '';
  const n=keyNorm(s),hit=MODE_BY_NORM[n];if(hit)return hit;
  if(/lease/.test(n))return 'Lease-Purchase';
  if(/demo|trial/.test(n))return 'Demo';
  if(/sale|purchase|buyout|outright|cash/.test(n))return 'Sale';
  if(/rent/.test(n))return 'Rental';
  if(CONN.unknownModes&&CONN.unknownModes.add)CONN.unknownModes.add(s);
  return '';
}
/* Local overlay (written when the table has no payload column or the payload did not fit) overrides native-derived values. */
function applyOverlay(raw,ov){
  if(!ov)return raw;
  if(ov.f&&typeof ov.f==='object')raw.f=Object.assign({},raw.f||{},ov.f);
  ['equipment','pricing','history'].forEach(k=>{if(Array.isArray(ov[k]))raw[k]=ov[k]});
  ['notes','stage','mode','type','signer','approval','lost','executedAt','termMonths','parentId','stageAt','created','updated','owner'].forEach(k=>{if(ov[k]!==undefined&&ov[k]!==null&&ov[k]!=='')raw[k]=ov[k]});
  if(Array.isArray(ov.tasks))raw._ptasks=ov.tasks;
  else if(Array.isArray(ov._ptasks))raw._ptasks=ov._ptasks;
  return raw;
}
function histKind(v){
  const n=keyNorm(v);
  if(!n||n==='system')return 'system';
  if(/call|phone|voicemail/.test(n))return 'Call';
  if(/email|mail/.test(n))return 'Email';
  if(/meet|visit|showing/.test(n))return 'Meeting';
  if(/winback/.test(n))return 'Win-back';
  if(/follow|task|todo/.test(n))return 'Follow-up';
  return 'Note';
}
function numOr(v,d){const n=typeof v==='number'?v:parseFloat(String(v==null?'':v).replace(/[$,%\s]/g,''));return isFinite(n)?n:(d===undefined?0:d)}
function boolOr(v,d){if(typeof v==='boolean')return v;if(v==null||v==='')return !!d;const s=String(v).toLowerCase();if(/^(false|0|no|n)$/.test(s))return false;if(/^(true|1|yes|y)$/.test(s))return true;return !!d}
const US_STATES={alabama:'AL',alaska:'AK',arizona:'AZ',arkansas:'AR',california:'CA',colorado:'CO',connecticut:'CT',delaware:'DE',districtofcolumbia:'DC',florida:'FL',georgia:'GA',hawaii:'HI',idaho:'ID',illinois:'IL',indiana:'IN',iowa:'IA',kansas:'KS',kentucky:'KY',louisiana:'LA',maine:'ME',maryland:'MD',massachusetts:'MA',michigan:'MI',minnesota:'MN',mississippi:'MS',missouri:'MO',montana:'MT',nebraska:'NE',nevada:'NV',newhampshire:'NH',newjersey:'NJ',newmexico:'NM',newyork:'NY',northcarolina:'NC',northdakota:'ND',ohio:'OH',oklahoma:'OK',oregon:'OR',pennsylvania:'PA',rhodeisland:'RI',southcarolina:'SC',southdakota:'SD',tennessee:'TN',texas:'TX',utah:'UT',vermont:'VT',virginia:'VA',washington:'WA',westvirginia:'WV',wisconsin:'WI',wyoming:'WY'};
/* Split the live single-field service address into the Agreement fields. */
function parseServiceAddress(raw){
  let s=dvClean(raw).replace(/\r?\n+/g,', ').replace(/\s+/g,' ').replace(/,\s*,+/g,',').replace(/^,\s*|,\s*$/g,'');
  const out={shippingAddress:s.slice(0,200),city:'',state:'',zip:''};
  if(!s||/^(n\/a|na|none|unknown|-+)$/i.test(s))return {shippingAddress:'',city:'',state:'',zip:''};
  let rest=s,m=rest.match(/(?:^|[\s,])(\d{5}(?:-\d{4})?)\s*$/);
  if(m){out.zip=m[1];rest=rest.slice(0,m.index).replace(/[\s,]+$/,'')}
  m=rest.match(/(?:^|[\s,])([A-Za-z]{2})\.?\s*$/);
  if(m){out.state=m[1].toUpperCase();rest=rest.slice(0,m.index).replace(/[\s,]+$/,'')}
  else{
    const parts=rest.split(/\s+/),keyOf=n=>parts.slice(parts.length-n).join(' ').replace(/[.,]/g,'').toLowerCase().replace(/\s+/g,'');
    for(let n=Math.min(3,parts.length);n>=1;n--){const code=US_STATES[keyOf(n)];if(code){out.state=code;rest=rest.slice(0,rest.length-parts.slice(parts.length-n).join(' ').length).replace(/[\s,]+$/,'');break}}
  }
  const i=rest.lastIndexOf(',');
  if(i>=0){out.city=rest.slice(i+1).trim();rest=rest.slice(0,i).trim()}
  else if(out.state||out.zip){const j=rest.lastIndexOf(' ');if(j>0){out.city=rest.slice(j+1).trim();rest=rest.slice(0,j).trim()}}
  out.shippingAddress=rest.slice(0,200);out.city=out.city.slice(0,120);
  return out;
}
function sanitizeEquipment(list){
  if(!Array.isArray(list))return [];
  const seen=new Set(),out=[];
  list.forEach(e=>{
    if(!e||typeof e!=='object')return;
    const sku=dvClean(e.sku).toUpperCase();if(!cat(sku)||seen.has(sku))return;seen.add(sku);
    const c=cat(sku);
    out.push({id:dvClean(e.id)||uid(),qty:Math.max(1,Math.round(numOr(e.qty,1))),sku:sku,desc:dvClean(e.desc).slice(0,160)||c.name,price:r2(Math.max(0,numOr(e.price,c.list))),subsidized:boolOr(e.subsidized,false),install:r2(Math.max(0,numOr(e.install,c.install)))});
  });
  return out;
}
function sanitizePricing(list){
  if(!Array.isArray(list))return [];
  const out=[];
  list.forEach(p=>{if(!p||typeof p!=='object')return;const desc=dvClean(p.desc).slice(0,160);if(!desc)return;out.push({id:dvClean(p.id)||uid(),desc:desc,unitPrice:r2(Math.max(0,numOr(p.unitPrice,0))),minMonthly:r2(Math.max(0,numOr(p.minMonthly,0)))})});
  return out;
}
function sanitizeTask(t){
  if(!t||typeof t!=='object')return null;
  const title=dvClean(t.title).slice(0,300);if(!title)return null;
  const kinds=['Call','Email','Follow-up','Meeting','Win-back','Text','Demo'];
  let kind=kinds.find(k=>keyNorm(k)===keyNorm(t.kind||t.type));
  if(!kind){const hk=histKind(t.kind||t.type);kind=kinds.indexOf(hk)>=0?hk:'Follow-up'}
  const task={id:dvClean(t.id)||'T'+uid(),oppId:dvClean(t.oppId),kind:kind,title:title,due:dvDate(t.due)||TODAY,done:!!t.done,created:dvDateTime(t.created)||nowIso()};
  if(t.doneAt)task.doneAt=dvDateTime(t.doneAt);
  return task;
}
function sanitizeHistory(h){
  if(!h||typeof h!=='object')return null;
  const text=dvClean(h.text).slice(0,2000);if(!text)return null;
  return {at:dvDateTime(h.at)||nowIso(),text:text,kind:histKind(h.kind),by:dvClean(h.by).slice(0,80)};
}
function sanitizeOpp(raw){
  const r=(raw&&typeof raw==='object')?raw:{};
  const now=nowIso();
  const rawType=dvClean(r.type),matchedType=TYPES.find(t=>keyNorm(t)===keyNorm(rawType)),type=matchedType||'New';
  const requestType=(dvClean(r.requestType)||(rawType&&!matchedType?rawType:'')).slice(0,60);
  const mode=MODES.some(m=>m[0]===r.mode)?r.mode:(inferMode(r.mode)||'Rental');
  const stage=STAGES.includes(r.stage)?r.stage:(inferStage(r.stage)||'Lead');
  const rf=(r.f&&typeof r.f==='object')?r.f:{};
  const f={email:'',startDate:TODAY};
  ALLF.forEach(x=>{const k=x[0],v=rf[k];if(v===undefined||v===null||v==='')return;f[k]=k==='startDate'?(dvDate(v)||TODAY):dvClean(v).slice(0,/(Address|hours)/.test(k)?200:120)});
  if(!dvClean(f.accountName))f.accountName='Unnamed account';
  if(!dvClean(f.repName))f.repName=dvClean(r.owner)||'Rep';
  const o={id:dvClean(r.id)||('OPP-LOG-'+uid().toUpperCase()),type:type,parentId:r.parentId?dvClean(r.parentId):null,mode:mode,termMonths:Math.max(1,Math.round(numOr(r.termMonths,12))),stage:stage,owner:dvClean(r.owner||f.repName)||'Rep',created:dvDateTime(r.created)||now,updated:dvDateTime(r.updated)||now,stageAt:dvDateTime(r.stageAt||r.updated)||now,f:f,equipment:sanitizeEquipment(r.equipment),pricing:sanitizePricing(r.pricing),history:(Array.isArray(r.history)?r.history:[]).map(sanitizeHistory).filter(Boolean).slice(0,400),notes:dvClean(r.notes).slice(0,4000),signer:null,approval:null,lost:null};
  if(r.signer&&dvClean(r.signer.name))o.signer={name:dvClean(r.signer.name).slice(0,120),title:dvClean(r.signer.title).slice(0,120)};
  if(r.approval&&typeof r.approval==='object'&&dvClean(r.approval.decision))o.approval={by:dvClean(r.approval.by).slice(0,80),at:dvDateTime(r.approval.at)||now,decision:dvClean(r.approval.decision).slice(0,40),note:dvClean(r.approval.note).slice(0,500)};
  if(r.lost&&typeof r.lost==='object'&&dvClean(r.lost.reason))o.lost={reason:dvClean(r.lost.reason).slice(0,60),competitor:dvClean(r.lost.competitor).slice(0,60),at:dvDateTime(r.lost.at)||now,note:dvClean(r.lost.note).slice(0,500)};
  if(r.executedAt)o.executedAt=dvDateTime(r.executedAt);
  if(requestType)o.requestType=requestType;
  if(dvClean(r.submitterName))o.submitterName=dvClean(r.submitterName).slice(0,120);
  if(dvClean(r.submitterEmail))o.submitterEmail=dvClean(r.submitterEmail).slice(0,120);
  if(r._dv&&typeof r._dv==='object')o._dv={id:dvGuid(r._dv.id),entitySet:dvClean(r._dv.entitySet),rowIds:Array.isArray(r._dv.rowIds)?r._dv.rowIds.map(dvGuid).filter(Boolean):[],fromLog:!!r._dv.fromLog};
  if(r._orig&&typeof r._orig==='object')o._orig=Object.assign({},r._orig);
  const rawTasks=r._ptasks!==undefined?r._ptasks:(r.tasks!==undefined?r.tasks:undefined);
  if(rawTasks!==undefined)o._ptasks=Array.isArray(rawTasks)?rawTasks.map(sanitizeTask).filter(Boolean):[];
  return o;
}
function equipmentItemsFromText(text){
  const s=dvClean(text);if(!s)return [];
  const out=[];
  s.split(/[;\n|]+/).forEach(part=>{
    const t=dvClean(part);if(!t)return;
    let qty=1,body=t,m=t.match(/^(\d+)\s*[xX×]\s*(.+)$/);
    if(m){qty=Math.max(1,+m[1]);body=m[2]}else{m=t.match(/^(.+?)\s*[xX×]\s*(\d+)$/);if(m){qty=Math.max(1,+m[2]);body=m[1]}}
    const c=CAT.find(x=>body.toUpperCase().includes(x.sku))||CAT.find(x=>keyNorm(body).includes(keyNorm(x.name)));
    if(c)out.push({sku:c.sku,qty:qty,desc:c.name});
    else if(body.length>=3)out.push({sku:'',qty:qty,desc:body.slice(0,160)});
  });
  return out;
}
/* Price-book nearest match for live log text. Used only when the item numbers do not name a catalog SKU. */
function equipmentFamilyMatch(text,machineText){
  const n=keyNorm(text),mn=keyNorm(machineText);
  if(!n)return '';
  if(/keuk150|keuk200|keuk140|keu150|k150s|k150p|k1500/.test(n))return 'KEUK1500S';
  if(/keuk4500|k4500/.test(n))return 'KEUK4500S';
  if(/keuk3500|keu3500|keu3550|k3550|k3500/.test(n))return 'KEUK3500S';
  if(/keuk2500|keu2550|keu2500|k2550|keuk3000|k3000/.test(n))return 'KEUK2500S';
  if(/keuk|keurig/.test(n))return 'KEUK2500S';
  if(/dejong|virtu|djd/.test(n))return 'DJDVIRTU';
  if(/eccellenza|vki202212005/.test(n))return 'VKI202212005';
  if(/starbucks|serenade|sbk11074185/.test(n))return 'SBK11074185';
  if(/nespresso|nsonp|momento|zenius/.test(n))return /momento|nsonp/.test(n)?'NESMOM100':'NESZENIUS';
  if(/artesian|pointofuse|poucooler|pou(?![a-z])/.test(n))return 'TPLPOU1ACTHSK';
  if(/watercooler|cooler/.test(n)){const plumbed=/plumbed/.test(mn)&&!/notplumbed/.test(mn);return plumbed?'TPLPOU1ACTHSK':'TPLBPO1SHS'}
  if(/beantocup/.test(n))return 'VKI202212005';
  return '';
}
function equipmentTypeFallback(typeText,machineText){
  const tn=keyNorm(typeText),mn=keyNorm(machineText);
  if(!tn||/waterfilter/.test(tn))return '';
  const plumbed=/plumbed/.test(mn)&&!/notplumbed/.test(mn);
  if(/watercooler|cooler/.test(tn))return plumbed?'TPLPOU1ACTHSK':'TPLBPO1SHS';
  if(/keurig/.test(tn))return /notplumbed/.test(mn)?'KEUK1500S':'KEUK2500S';
  if(/beantocup/.test(tn))return 'VKI202212005';
  return '';
}
function equipmentFromLog(text,type,machine){
  const s=dvClean(text),out=[];
  if(s)s.split(/[;\n|]+/).forEach(part=>{
    const t=dvClean(part);if(!t||/^discontinued/i.test(t))return;
    let qty=1,body=t,m=t.match(/^(\d+)\s*[xX×]\s*(.+)$/);
    if(m){qty=Math.max(1,+m[1]);body=m[2]}else{m=t.match(/^(.+?)\s*[xX×]\s*(\d+)$/);if(m){qty=Math.max(1,+m[2]);body=m[1]}}
    const c=CAT.find(x=>body.toUpperCase().includes(x.sku))||CAT.find(x=>keyNorm(body).includes(keyNorm(x.name)));
    const sku=c?c.sku:equipmentFamilyMatch(body,machine),k=sku?cat(sku):null;
    if(k&&!out.some(l=>l.sku===k.sku))out.push({sku:k.sku,qty:qty,desc:k.name});
  });
  if(out.length)return out;
  const sku=equipmentTypeFallback(type,machine);
  return sku?[{sku:sku,qty:1,desc:cat(sku).name}]:[];
}
/* Snapshot of app values for new native columns, so unchanged fields are never written back. */
function equipmentSig(o){return (o.equipment||[]).map(l=>(l.sku||'')+'x'+(+l.qty||1)).join(';')}
function appNativeVal(o,k){
  if(k==='contactName'||k==='tele'||k==='ext'||k==='email'||k==='accountNumber'||k==='hours')return (o.f&&o.f[k])||'';
  if(k==='equipment')return equipmentSig(o);
  if(k==='stageAt')return o.stageAt||'';
  if(k==='executedAt')return o.executedAt||'';
  const pick=(x,p)=>x&&x[p]?x[p]:'';
  if(k==='signerName')return pick(o.signer,'name');
  if(k==='signerTitle')return pick(o.signer,'title');
  if(k==='approvalDecision')return pick(o.approval,'decision');
  if(k==='approvalBy')return pick(o.approval,'by');
  if(k==='approvalAt')return pick(o.approval,'at');
  if(k==='approvalNote')return pick(o.approval,'note');
  if(k==='lostReason')return pick(o.lost,'reason');
  if(k==='lostCompetitor')return pick(o.lost,'competitor');
  if(k==='lostAt')return pick(o.lost,'at');
  if(k==='lostNote')return pick(o.lost,'note');
  return o[k]||'';
}
function stampOrig(o,s){
  const map=(s&&s.map)||((CONN.tables&&CONN.tables.log&&CONN.tables.log.schema&&CONN.tables.log.schema.map)||{});
  const snap={};let any=false;
  const add=(k,col)=>{if(!col||!WRITE_SAFE_NATIVE.has(col))return;snap[k]=appNativeVal(o,k);any=true};
  add('accountNumber',map.accountNumber);add('contactName',map.contactName);add('tele',map.tele);add('ext',map.ext);add('email',map.email);add('hours',map.hours);add('notes',map.notes);add('mode',map.mode);add('type',map.type);add('equipment',map.equipment);
  add('stageAt',map.stageAt);add('executedAt',map.executedAt);add('signerName',map.signerName);add('signerTitle',map.signerTitle);add('approvalDecision',map.approvalDecision);add('approvalBy',map.approvalBy);add('approvalAt',map.approvalAt);add('approvalNote',map.approvalNote);add('lostReason',map.lostReason);add('lostCompetitor',map.lostCompetitor);add('lostAt',map.lostAt);add('lostNote',map.lostNote);
  if(any)o._orig=snap;else delete o._orig;
}
function parsePayload(v,max){
  if(v==null||v==='')return null;
  if(typeof v==='object')return v;
  let s=String(v).trim();if(!s)return null;
  if(max&&s.length>max)return null;
  if(!/^[\[{]/.test(s))return null;
  try{const j=JSON.parse(s);return (j&&typeof j==='object')?j:null}catch(e){return null}
}
function readPayload(row,schema){
  if(!row)return null;
  const cands=(schema&&schema.payloadCol)?[schema.payloadCol]:LOG_FIELDS.payload;
  for(const c of cands){if(row[c]!==undefined&&row[c]!==null){const j=parsePayload(row[c],schema?schema.payloadMax:0);if(j)return j}}
  return null;
}
function rowIdOf(row,idAttr){return dvGuid(row&&(row[idAttr]||''))}
function readOverlay(key){const m=CONN.overlay&&CONN.overlay[key];return (m&&typeof m==='object')?m:null}
function saveOverlayStore(){try{localStorage.setItem(OVERLAY_KEY,JSON.stringify(CONN.overlay))}catch(e){}}
function saveOverlayFor(key,patch){if(!key)return;const cur=readOverlay(key)||{};CONN.overlay[key]=Object.assign({},cur,patch||{},{at:new Date().toISOString()});saveOverlayStore()}
function overlayFor(key){
  const ov=readOverlay(key)||{},out={};
  for(const k in ov){
    if(k==='at'||ov[k]===undefined||ov[k]==='')continue;
    if(k==='f'&&ov.f&&typeof ov.f==='object')out.f=ov.f;else out[k]=ov[k];
  }
  return out;
}
function absorbOppTasks(o){
  if(!Array.isArray(o._ptasks))return;
  o._ptasks.forEach(x=>{const t=Object.assign({},x,{oppId:o.id});S.tasks[t.id]=S.tasks[t.id]?Object.assign({},S.tasks[t.id],t):t});
  delete o._ptasks;
}
/* One row reader for deal rows and log rows: schema fallback, mapped-column getter, record id and payload. */
function rowOppId(id){
  const s=String(id||'').replace(/[^a-zA-Z0-9]/g,'')||String(uid()).replace(/[^a-zA-Z0-9]/g,'');
  return 'OPP-LOG-'+s.toUpperCase();
}
function dealRowReader(t){
  const s=t.schema||{entitySet:t.entitySet,idAttr:t.idAttr,map:t.map,payloadCol:t.payloadCol,payloadMax:0};
  const map=s.map||t.map||{};
  const get=(row,k)=>{const c=map[k];if(!c)return '';let v=dvField(row,c);if(!v&&row&&row[c]!=null&&row[c]!=='')v=dvClean(row[c]);return v};
  const read=row=>({id:rowIdOf(row,s.idAttr||t.idAttr),payload:readPayload(row,s)||{}});
  return {schema:s,get:get,read:read};
}
function dealFromRow(row,t){
  const R=dealRowReader(t),s=R.schema,g=k=>R.get(row,k);
  const rd=R.read(row),metaId=rd.id,pl=rd.payload;
  const pf=(pl.f&&typeof pl.f==='object')?pl.f:{};
  const f=Object.assign({email:'',startDate:TODAY},pf);
  const addr=parseServiceAddress(g('serviceFullAddress'));
  const nativeF={accountName:g('accountName')||'Opportunity '+String(metaId).slice(0,8),accountNumber:g('accountNumber'),contactName:g('contactName'),tele:g('tele'),ext:g('ext'),email:g('email'),shippingAddress:addr.shippingAddress,city:addr.city,state:addr.state,zip:addr.zip,hours:g('hours'),repName:g('repName')};
  for(const k in nativeF){if((!f[k]||f[k]===''||lacksContact(k,f))&&nativeF[k])f[k]=nativeF[k]}
  const mode=pl.mode||inferMode(g('mode'))||'Rental';
  const termMonths=pl.termMonths||numOr(g('termMonths'),12);
  let eq=(Array.isArray(pl.equipment)&&pl.equipment.length)?pl.equipment:equipmentItemsFromText(g('equipment'));
  if(!eq.some(l=>l&&cat(dvClean(l.sku).toUpperCase())))eq=equipmentFromLog(g('equipment'),g('equipmentType'),g('machineType'));
  if(mode==='Sale'&&eq.length)eq=eq.map(l=>{const c=l&&cat(dvClean(l.sku).toUpperCase());return c&&(l.price===undefined||l.price===null||l.price==='')?Object.assign({},l,{price:r2(c.list*(+termMonths||c.term))}):l});
  const sName=dvClean(g('signerName')),aDec=dvClean(g('approvalDecision')),lReason=dvClean(g('lostReason'));
  const nativeSigner=sName?{name:sName,title:g('signerTitle')||''}:null;
  const nativeApproval=aDec?{decision:aDec,by:g('approvalBy')||'',at:dvDateTime(g('approvalAt'))||'',note:g('approvalNote')||''}:null;
  const nativeLost=lReason?{reason:lReason,competitor:g('lostCompetitor')||'',at:dvDateTime(g('lostAt'))||'',note:g('lostNote')||''}:null;
  const raw=Object.assign({},pl,{
    id:dvClean(pl.id)||rowOppId(metaId),
    type:pl.type||g('type')||'New',
    requestType:pl.requestType||g('requestType')||'',
    mode:mode,
    termMonths:termMonths,
    stage:pl.stage||inferStage(g('stage'))||'Lead',
    stageAt:pl.stageAt||dvDateTime(g('stageAt'))||'',
    executedAt:pl.executedAt||dvDateTime(g('executedAt'))||'',
    signer:pl.signer||nativeSigner,
    approval:pl.approval||nativeApproval,
    lost:pl.lost||nativeLost,
    notes:pl.notes||g('notes')||g('note')||'',
    equipment:eq,
    owner:pl.owner||g('repName')||'',
    created:pl.created||dvDateTime(row&&row.createdon),
    updated:pl.updated||dvDateTime(row&&row.modifiedon),
    f:f
  });
  const subName=g('submitterName'),subEmail=g('submitterEmail');
  if(subName)raw.submitterName=subName;
  if(subEmail)raw.submitterEmail=subEmail;
  if(pl.tasks&&!pl._ptasks)raw._ptasks=pl.tasks;
  const ov=overlayFor('rec:'+metaId);
  if(ov&&Object.keys(ov).length)applyOverlay(raw,ov);
  const o=sanitizeOpp(raw);
  o._dv={id:metaId,entitySet:s.entitySet||t.entitySet,rowIds:[metaId],fromLog:false};
  stampOrig(o,s);
  return o;
}
function lacksContact(k,f){return k==='accountName'&&(!f.accountName||f.accountName==='Unnamed account'||/^Opportunity /.test(f.accountName))}
function groupsFromLogRows(t){
  const R=dealRowReader(t),s=R.schema,g=R.get;
  const groups=new Map();
  (t.rows||[]).forEach((row,ix)=>{
    const rd=R.read(row),metaId=rd.id,pl=rd.payload;
    const isOpp=!!(pl.f&&typeof pl.f==='object');
    const p=isOpp?pl:{};
    const accountName=(p.f&&dvClean(p.f.accountName))||g(row,'accountName')||g(row,'accountNumber')||g(row,'contactName')||g(row,'email')||'Unnamed account';
    const rep=(p.f&&dvClean(p.f.repName))||g(row,'repName')||'';
    const key=keyNorm(accountName)+'|'+keyNorm(rep);
    let grp=groups.get(key);
    if(!grp){grp={key:key,accountName:accountName,rep:rep,payloads:[],rows:[]};groups.set(key,grp)}
    grp.rows.push({row:row,metaId:metaId,at:dvDateTime(g(row,'activityDate'))||dvDateTime(row&&row.createdon)||nowIso(),pl:pl});
    if(isOpp)grp.payloads.push(pl);
  });
  const out=[];
  groups.forEach(grp=>{
    grp.rows.sort((a,b)=>String(a.at).localeCompare(String(b.at)));
    const p=grp.payloads[0]||{};
    const f=Object.assign({email:'',startDate:TODAY},(p.f&&typeof p.f==='object')?p.f:{});
    if(!f.accountName)f.accountName=grp.accountName;
    if(!f.repName)f.repName=grp.rep||'Rep';
    const rowIds=grp.rows.map(r=>r.metaId).filter(Boolean);
    const raw=Object.assign({},p,{id:dvClean(p.id)||rowOppId(rowIds[rowIds.length-1]),f:f,history:Array.isArray(p.history)?p.history.slice():[],equipment:(p.equipment||[]).slice(),pricing:(p.pricing||[]).slice(),_ptasks:Array.isArray(p.tasks)?p.tasks.slice():[]});
    grp.rows.forEach(r=>{
      const row=r.row,pl=r.pl||{},rowPl=pl.f?{}:pl,at=r.at;
      const rawType=g(row,'activityType')||rowPl.type||rowPl.kind||pl.type||'Note';
      const text=dvClean(rowPl.note||rowPl.text||pl.note||g(row,'note')||g(row,'notes'));
      const n=keyNorm(rawType);
      const isFollow=/follow|task|winback|todo/.test(n)||/^follow/i.test(String(g(row,'activityType')||''));
      if(isFollow){
        const due=dvDate(rowPl.due||g(row,'followUpDate')||rowPl.followUpDate||at)||TODAY;
        const hk=histKind(rawType),kind=/winback/.test(n)?'Win-back':(['Call','Email','Meeting'].indexOf(hk)>=0?hk:'Follow-up');
        const tid=rowPl.taskId||('L'+r.metaId);
        if(!raw._ptasks.some(x=>x.id===tid))raw._ptasks.push({id:tid,kind:kind,title:text||'Follow up',due:due,done:boolOr(rowPl.done,false),created:at});
      }else if(text&&!raw.history.some(h=>h&&h.id===r.metaId)){
        raw.history.push({at:at,text:text,kind:histKind(rawType),by:dvClean(rowPl.by||g(row,'repName')||'')});
      }
      if(!raw.notes&&rowPl.notes)raw.notes=rowPl.notes;
      ['contactName','tele','email','accountNumber'].forEach(k=>{if(!f[k]){const v=g(row,k)||rowPl[k];if(v)f[k]=v}});
      if(!raw.stage&&(pl.stage||g(row,'stage')))raw.stage=pl.stage||inferStage(g(row,'stage'));
      if(!raw.mode&&(pl.mode||g(row,'mode')))raw.mode=pl.mode||inferMode(g(row,'mode'));
      if(!raw.equipment.length&&(pl.equipment||g(row,'equipment')))raw.equipment=pl.equipment||equipmentItemsFromText(g(row,'equipment'));
      if(!raw.created||at<raw.created)raw.created=at;
      if(!raw.updated||at>raw.updated)raw.updated=at;
    });
    if(!raw.stage)raw.stage='Lead';
    if(!raw.mode)raw.mode='Rental';
    if(!raw.type)raw.type='New';
    raw.owner=raw.owner||f.repName;
    const lastId=rowIds[rowIds.length-1];
    const ov=lastId?overlayFor('rec:'+lastId):null;
    if(ov&&Object.keys(ov).length)applyOverlay(raw,ov);
    const o=sanitizeOpp(raw);
    o._dv={id:rowIds[rowIds.length-1]||'',entitySet:s.entitySet||t.entitySet,rowIds:rowIds,fromLog:true};
    out.push(o);
  });
  return out;
}
function firstField(row,names){
  for(const n of names){if(!n)continue;if(row&&row[n]!==undefined&&row[n]!==null&&row[n]!==''){const v=dvField(row,n);if(v)return v}}
  return '';
}
function logShape(t){
  if(!t||!t.rows||!t.rows.length)return 'deal';
  const map=t.map||{};
  const payloadRows=t.rows.filter(r=>readPayload(r,t.schema)).length;
  const actCol=map.activityType||map.note||map.activityDate;
  if(payloadRows<t.rows.length*0.5&&actCol){
    const keys=new Map();
    t.rows.forEach(r=>{const k=keyNorm(firstField(r,[map.accountName,map.accountNumber]))+'|'+keyNorm(firstField(r,[map.repName]));keys.set(k,(keys.get(k)||0)+1)});
    let multi=0;keys.forEach(v=>{if(v>1)multi++});
    if(keys.size&&multi>0&&(t.rows.length/keys.size)>=1.5)return 'log';
  }
  return 'deal';
}

/* ---------- Employees (cr714_employeeinformation1 + cr714_employeetable_crm_sync) ---------- */
function normalizeEmployees(t){
  const s=t.schema,map=t.map||{};
  const emps=[];
  (t.rows||[]).forEach(row=>{
    const g=k=>{const c=map[k];return c?dvField(row,c):''};
    const name=g('name')||g('repName');if(!name)return;
    emps.push({id:rowIdOf(row,s.idAttr),name:name,repName:g('repName'),email:g('email'),title:g('title'),manager:g('manager'),supervisors:g('supervisors'),srManager:g('srManager'),status:g('status'),active:(row.statecode===0||row.statecode===undefined)&&!/inactive|terminated/i.test(g('status')),flags:{manager:boolOr(g('managerFlag'),false),srManager:boolOr(g('srManagerFlag'),false),supervisor:boolOr(g('supervisorFlag'),false),director:boolOr(g('directorFlag'),false)}});
  });
  CONN.employees=emps;
}
function resolveIdentity(acc){
  const name=dvClean(acc&&(acc.name||acc.username||'')).replace(/\s*\(.*\)\s*$/,'').trim();
  const email=dvClean(acc&&acc.username||'').toLowerCase();
  const nn=keyNorm(name);
  const parts=name.toLowerCase().split(/\s+/).filter(Boolean);
  const active=CONN.employees.filter(e=>e.active!==false);
  let emp=active.find(e=>keyNorm(e.repName)&&keyNorm(e.repName)===nn)||active.find(e=>keyNorm(e.name)&&keyNorm(e.name)===nn)||null;
  if(!emp&&email)emp=active.find(e=>String(e.email||'').trim().toLowerCase()===email)||null;
  if(!emp&&parts.length>=2){
    const first=parts[0],last=parts[parts.length-1];
    const hit=active.filter(e=>{const n=e.name.toLowerCase().split(/\s+/);return n.length>=2&&n[0]===first&&n[n.length-1]===last});
    if(hit.length===1)emp=hit[0];
  }
  const bossOf=e=>keyNorm(e.manager||e.supervisors||e.srManager||'');
  const isMe=e=>keyNorm(e.repName)===nn||keyNorm(e.name)===nn;
  const hasReports=!!nn&&active.some(e=>!isMe(e)&&bossOf(e)===nn);
  let role='Rep';
  if(emp){
    if(emp.flags.manager||emp.flags.director||emp.flags.srManager||emp.flags.supervisor||/manager|director|supervisor|lead|vp|president|head/i.test(emp.title||'')||hasReports)role='Manager';
  }else if(hasReports)role='Manager';
  return {name:name||email||'Signed-in user',email:email,role:role,employeeId:emp?emp.id:'',repName:emp?(emp.repName||emp.name):(name||''),found:!!emp,hasReports:hasReports};
}

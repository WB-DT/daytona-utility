/* ---------- Dataverse connection (Power Query M sources) ---------- */
/* Sources in org23279050.crm.dynamics.com (schema dbo):
   cr714_beveragelog, cr714_employeeinformation1, cr714_employeetable_crm_sync */
const DV_ORG='https://org23279050.crm.dynamics.com';
const DV_API=DV_ORG+'/api/data/v9.2';
const DV_SCOPE=DV_ORG+'/user_impersonation';
const DV_CLIENT_ID='afe649b6-9c70-4b1a-8592-78588284c8ee';
const DV_TENANT_ID='9a7c474b-f702-4ae4-a2f9-b72a1e117401';
const DV_AUTHORITY='https://login.microsoftonline.com/'+DV_TENANT_ID;
const DV_REDIRECT='https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html';
const MSAL_URL='https://alcdn.msauth.net/browser/2.14.2/js/msal-browser.min.js';
const MSAL_SRI='sha384-ggh+EF1aSqm+Y4yvv2n17KpurNcZTeYtUZUvhPziElsstmIEubyEB6AIVpKLuZgr';
const LIVE_CACHE='bevlytiq-sales-hub-live-v1',OUTBOX_KEY='bevlytiq-sales-hub-outbox-v1',OVERLAY_KEY='bevlytiq-sales-hub-overlay-v1';
const CACHE_DB='bevlytiq-sales-hub-cache',CACHE_VERSION=1,SNAPSHOT_VERSION=1,CACHE_OVERLAP_MS=5*60*1000;
const DV_TABLES={
  roster:{key:'roster',logical:'cr714_employeeinformation1',label:'Employee information',candidates:['cr714_employeeinformation1s'],idAttr:'cr714_employeeinformation1id'},
  sync:{key:'sync',logical:'cr714_employeetable_crm_sync',label:'Employee CRM sync',candidates:['cr714_employeetable_crm_syncs','cr714_employeetable_crm_sync'],idAttr:'cr714_employeetable_crm_syncid'},
  log:{key:'log',logical:'cr714_beveragelog',label:'Beverage log',candidates:['cr714_beveragelogs','cr714_beveragelog'],idAttr:'cr714_beveragelogid'}
};
const CONN={status:'signed-out',busy:false,stale:false,error:'',warnings:[],account:null,token:null,msal:null,msalPromise:null,lastSync:null,tables:{},capabilities:{},identity:null,employees:[],scopeAll:true,allOpps:null,reps:[],repOpts:'',testRep:'',repScoped:false,outbox:[],overlay:{},busyFlush:false,unknownStages:new Set(),unknownModes:new Set()};
const FV_SUFFIX='@OData.Community.Display.V1.FormattedValue';
const DV_READONLY_TYPES=/^(Lookup|Owner|Customer|Uniqueidentifier|State|Status|Virtual|Image|File|PartyList|ManagedProperty|MultiSelectPicklist|EntityName|CalendarRules)$/i;
const DV_SYSTEM_FIELDS=/^(createdon|modifiedon|createdby|modifiedby|createdonbehalfby|modifiedonbehalfby|createdbyname|modifiedbyname|statecode|statuscode|versionnumber|importsequencenumber|overriddencreatedon|timezoneruleversionnumber|utcconversiontimezonecode|owninguser|owningteam|owningbusinessunit|ownerid|owneridtype|owneridname|exchangerate|processid|stageid|traversedpath|syncerror|recurrencestatecode|recurrenceid)$/i;

function dvDelay(ms){return new Promise(r=>setTimeout(r,ms))}
function dvClean(v){return String(v==null?'':v).trim()}
function dvGuid(v){return dvClean(v).replace(/[{}]/g,'')}
function dvDate(v){
  if(v==null||v==='')return '';
  if(typeof v==='string'){
    let m=v.match(/^(\d{4}-\d{2}-\d{2})/);if(m)return m[1];
    m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if(m){const a=+m[1],b=+m[2],y=m[3];const mo=a>12?b:a,da=a>12?a:b;return y+'-'+pad(mo)+'-'+pad(da)}
  }
  const d=new Date(v);return isNaN(d.getTime())?'':ymd(d);
}
function dvDateTime(v){
  if(!v)return '';
  const s=String(v);
  const m=s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);if(m)return m[1]+'T'+m[2]+':'+m[3];
  const d=new Date(v);return isNaN(d.getTime())?'':ymd(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
}

/* ---------- Browser cache (IndexedDB): full rows between sessions, then incremental refresh ---------- */
let cacheDbPromise=null;
function cacheDb(){
  if(typeof indexedDB==='undefined')return Promise.resolve(null);
  if(cacheDbPromise)return cacheDbPromise;
  cacheDbPromise=new Promise(resolve=>{
    let req;
    try{req=indexedDB.open(CACHE_DB,CACHE_VERSION)}catch(e){resolve(null);return}
    req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('kv'))db.createObjectStore('kv',{keyPath:'key'});if(!db.objectStoreNames.contains('rows'))db.createObjectStore('rows')};
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>{cacheDbPromise=null;resolve(null)};
    req.onblocked=()=>resolve(null);
  });
  return cacheDbPromise;
}
function cacheTxDone(tx){return new Promise(resolve=>{tx.oncomplete=()=>resolve(true);tx.onerror=()=>resolve(false);tx.onabort=()=>resolve(false)})}
async function cacheGet(key){
  try{const db=await cacheDb();if(!db)return null;return await new Promise(resolve=>{try{const tx=db.transaction('kv','readonly');const r=tx.objectStore('kv').get(key);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>resolve(null)}catch(e){resolve(null)}})}catch(e){return null}
}
async function cachePut(key,value){
  try{const db=await cacheDb();if(!db)return false;const tx=db.transaction('kv','readwrite');tx.objectStore('kv').put(Object.assign({},value,{key:key}));return await cacheTxDone(tx)}catch(e){return false}
}
async function cacheDelete(key){
  try{const db=await cacheDb();if(!db)return false;const tx=db.transaction('kv','readwrite');tx.objectStore('kv').delete(key);return await cacheTxDone(tx)}catch(e){return false}
}
async function cacheClear(){
  try{const db=await cacheDb();if(!db)return false;const tx=db.transaction(['kv','rows'],'readwrite');tx.objectStore('kv').clear();tx.objectStore('rows').clear();return await cacheTxDone(tx)}catch(e){return false}
}
function cacheRowRange(acctKey,logical){const p=acctKey+'|'+logical+'|';return IDBKeyRange.bound(p,p+'\uffff')}
async function cachePutRows(acctKey,logical,idAttr,rows){
  if(!rows||!rows.length)return true;
  try{const db=await cacheDb();if(!db)return false;const tx=db.transaction('rows','readwrite');const st=tx.objectStore('rows');rows.forEach(row=>{const id=rowIdOf(row,idAttr);if(id)st.put(row,acctKey+'|'+logical+'|'+id)});return await cacheTxDone(tx)}catch(e){return false}
}
async function cacheGetRows(acctKey,logical){
  try{const db=await cacheDb();if(!db)return [];return await new Promise(resolve=>{try{const tx=db.transaction('rows','readonly');const r=tx.objectStore('rows').getAll(cacheRowRange(acctKey,logical));r.onsuccess=()=>resolve(Array.isArray(r.result)?r.result:[]);r.onerror=()=>resolve([])}catch(e){resolve([])}})}catch(e){return []}
}
async function cacheClearRows(acctKey,logical){
  try{const db=await cacheDb();if(!db)return false;const tx=db.transaction('rows','readwrite');tx.objectStore('rows').delete(cacheRowRange(acctKey,logical));return await cacheTxDone(tx)}catch(e){return false}
}
function cacheAccountKey(acc){const a=acc||{};return String(a.homeAccountId||a.localAccountId||a.username||'default')}
function cacheTableKey(acctKey,logical){return 'table:'+acctKey+':'+logical}
function cacheViewKey(acctKey){return 'view:'+acctKey}
function cacheSyncKey(acctKey){return 'lastsync:'+acctKey}
function cacheEditKey(acctKey,oppId){return 'edit:'+acctKey+':'+oppId}
async function cacheListPrefix(prefix){
  try{const db=await cacheDb();if(!db)return [];return await new Promise(resolve=>{try{const tx=db.transaction('kv','readonly');const r=tx.objectStore('kv').getAll(IDBKeyRange.bound(prefix,prefix+'\uffff'));r.onsuccess=()=>resolve(Array.isArray(r.result)?r.result:[]);r.onerror=()=>resolve([])}catch(e){resolve([])}})}catch(e){return []}
}
function snapshotTableSummary(t){return t?{key:t.key,logical:t.logical,label:t.label,entitySet:t.entitySet||'',idAttr:t.idAttr||'',rowCount:t.rowCount||0,payloadCol:t.payloadCol||'',status:t.status||'ok',error:t.error||''}:null}
function maxModifiedOn(rows){let ms=0;(rows||[]).forEach(r=>{const t=Date.parse(r&&r.modifiedon);if(t>ms)ms=t});return ms?new Date(ms).toISOString():''}
function modifiedSinceIso(cursor){const ms=Date.parse(cursor);if(!isFinite(ms))return '';return new Date(Math.max(0,ms-CACHE_OVERLAP_MS)).toISOString()}
function tableHasModified(info,rows){
  if((info.attrs||[]).some(a=>a&&a.LogicalName==='modifiedon'))return true;
  if(info.cols&&typeof info.cols.has==='function'&&info.cols.has('modifiedon'))return true;
  return (rows||[]).some(r=>r&&r.modifiedon!==undefined&&r.modifiedon!==null&&r.modifiedon!=='');
}
function mergeTableRows(oldRows,changed,idAttr){
  if(!changed||!changed.length)return oldRows;
  const byId=new Map();
  (oldRows||[]).forEach((r,i)=>{const id=rowIdOf(r,idAttr);if(id)byId.set(id,i)});
  const out=(oldRows||[]).slice();
  changed.forEach(r=>{
    const id=rowIdOf(r,idAttr);
    if(!id){out.push(r);return}
    if(byId.has(id))out[byId.get(id)]=r;
    else{byId.set(id,out.length);out.push(r)}
  });
  return out;
}

/* Read one column, preferring the Dataverse formatted value for option sets and lookups. */
function dvField(row,col){
  if(!row||!col)return '';
  const fv=row[col+FV_SUFFIX];if(fv!=null&&fv!=='')return dvClean(fv);
  const lk=row['_'+col+'_value'];
  if(lk!==undefined){
    const lkFv=row['_'+col+'_value'+FV_SUFFIX];if(lkFv!=null&&lkFv!=='')return dvClean(lkFv);
    return dvClean(lk);
  }
  const v=row[col];if(v==null)return '';
  if(typeof v==='boolean')return v?'Yes':'No';
  return dvClean(v);
}
function keyNorm(s){return String(s==null?'':s).toLowerCase().replace(/[^a-z0-9]/g,'')}
function optLabelOf(o){const l=o&&o.Label;if(!l)return '';if(l.UserLocalizedLabel&&l.UserLocalizedLabel.Label)return l.UserLocalizedLabel.Label;if(Array.isArray(l.LocalizedLabels)&&l.LocalizedLabels[0])return l.LocalizedLabels[0].Label||'';return ''}
function dvErrorText(e){
  const st=e&&e.status;
  if(!e)return 'Unknown error.';
  if(st===401)return 'Your Microsoft session expired. Sign in again to reconnect.';
  if(st===403)return 'Access denied. Your account cannot read or update one or more Dataverse tables.';
  if(st===404)return 'The Dataverse table or record was not found.';
  if(st===429)return 'Dataverse is busy. The request was retried but did not finish. Try again in a moment.';
  if(st===0||/Failed to fetch|network/i.test(String(e.message||'')))return 'Could not reach Dataverse. Check your network connection.';
  return String(e.detail||e.message||e).slice(0,240);
}
function authErrorText(e){
  const msg=String((e&&(e.errorCode||e.code))||'')+' '+String((e&&e.message)||e||'');
  if(/popup_window_error|monitor_window_timeout|popup/i.test(msg))return 'The Microsoft sign-in window could not finish. Allow popups for this page and try again.';
  if(/user_cancelled|cancelled|access_denied/i.test(msg))return 'Sign-in was cancelled.';
  if(/interaction_required|login_required|consent_required|AADSTS/i.test(msg))return 'Microsoft needs you to sign in again.';
  if(/Failed to fetch|network/i.test(msg))return 'Could not reach Microsoft sign-in. Check your network connection.';
  return dvErrorText(e);
}

/* ---------- Microsoft sign-in (shared W.B. Mason app registration) ---------- */
function getMsal(){
  if(!window.msal||typeof window.msal.PublicClientApplication!=='function')throw new Error('Microsoft sign-in library is not ready.');
  if(!CONN.msal)CONN.msal=new window.msal.PublicClientApplication({auth:{clientId:DV_CLIENT_ID,authority:DV_AUTHORITY,redirectUri:DV_REDIRECT},cache:{cacheLocation:'localStorage',storeAuthStateInCookie:false}});
  return CONN.msal;
}
function ensureMsal(){
  if(window.msal&&typeof window.msal.PublicClientApplication==='function')return Promise.resolve(getMsal());
  if(CONN.msalPromise)return CONN.msalPromise;
  CONN.msalPromise=new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src=MSAL_URL;s.async=true;s.integrity=MSAL_SRI;s.crossOrigin='anonymous';s.referrerPolicy='no-referrer';
    s.onload=()=>{try{resolve(getMsal())}catch(e){CONN.msalPromise=null;reject(e)}};
    s.onerror=()=>{CONN.msalPromise=null;reject(new Error('Microsoft sign-in library could not load. Check the network connection and try again.'))};
    document.head.appendChild(s);
  });
  return CONN.msalPromise;
}

/* ---------- Dataverse Web API ---------- */
async function dvFetch(url,opts,attempt){
  attempt=attempt||0;
  if(!CONN.token)throw Object.assign(new Error('Not signed in to Dataverse.'),{status:401});
  const init=Object.assign({},opts||{});delete init._retried;
  init.headers=Object.assign({Authorization:'Bearer '+CONN.token,Accept:'application/json','OData-MaxVersion':'4.0','OData-Version':'4.0',Prefer:'odata.include-annotations="OData.Community.Display.V1.FormattedValue", odata.maxpagesize=5000'},opts&&opts.headers||{});
  let res;
  try{res=await fetch(url,init)}
  catch(e){if(attempt<2){await dvDelay(600*(attempt+1));return dvFetch(url,opts,attempt+1)}throw Object.assign(new Error('Could not reach Dataverse. Check your network connection.'),{status:0})}
  if((res.status===429||res.status===503||res.status>=500)&&attempt<3){await dvDelay(800*(attempt+1));return dvFetch(url,opts,attempt+1)}
  const text=await res.text().catch(()=> '');
  if(!res.ok){
    let detail='';try{const j=JSON.parse(text);detail=(j.error&&(j.error.message||j.error.code))||''}catch(e){detail=text.slice(0,200)}
    throw Object.assign(new Error(detail||('Dataverse returned '+res.status+' '+res.statusText)),{status:res.status,detail});
  }
  let data=null;try{data=text?JSON.parse(text):null}catch(e){data=null}
  return {res,data};
}
async function dvRequest(url,opts){
  try{return await dvFetch(url,opts,0)}
  catch(e){
    if(e.status===401&&CONN.account&&CONN.token){
      try{
        const msal=getMsal();
        const r=await msal.acquireTokenSilent({scopes:[DV_SCOPE],account:CONN.account,authority:DV_AUTHORITY});
        if(r&&r.accessToken){CONN.token=r.accessToken;return dvFetch(url,Object.assign({},opts||{},{_retried:true}),0)}
      }catch(e2){}
    }
    throw e;
  }
}
async function dvAll(url,onPage){
  const origin=new URL(DV_ORG).origin;let next=url;const rows=[],seen=new Set();let pages=0;
  while(next&&pages<80){
    if(seen.has(next))throw new Error('Dataverse returned a repeated page link.');
    seen.add(next);
    const r=await dvRequest(next);const d=r.data||{};
    const pageRows=Array.isArray(d.value)?d.value:[];
    rows.push(...pageRows);
    pages++;
    if(onPage){try{onPage({pageRows:pageRows,totalRows:rows.length,pages:pages})}catch(e){}}
    const nl=d['@odata.nextLink'];
    if(!nl){next='';break}
    let u;try{u=new URL(String(nl),DV_API)}catch(e){throw new Error('Dataverse returned an invalid next page link.')}
    if(u.origin!==origin)throw new Error('Dataverse returned a next page link to another host.');
    next=u.href;
  }
  if(next)throw new Error('Dataverse returned too many pages.');
  return rows;
}
async function dvMetadataFor(logical){
  try{
    const r=await dvRequest(`${DV_API}/EntityDefinitions(LogicalName='${logical}')?$select=LogicalName,EntitySetName,PrimaryIdAttribute,PrimaryNameAttribute`);
    return r.data||null;
  }catch(e){if(e&&e.status===401)throw e;if(e&&e.status===403)CONN.capabilities.metadata=false;return null}
}
async function dvAttributesFor(logical){
  /* MaxLength and OptionSet are subtype properties: read them with a type cast and merge by logical name. */
  const def=`${DV_API}/EntityDefinitions(LogicalName='${logical}')/Attributes`;
  let base;
  try{const r=await dvRequest(`${def}?$select=LogicalName,AttributeType,IsValidForCreate,IsValidForUpdate,IsSecured`);base=r.data&&Array.isArray(r.data.value)?r.data.value:[]}
  catch(e){if(e&&e.status===401)throw e;return []}
  const extras=await Promise.all([
    ['Microsoft.Dynamics.CRM.StringAttributeMetadata','LogicalName,MaxLength'],
    ['Microsoft.Dynamics.CRM.MemoAttributeMetadata','LogicalName,MaxLength'],
    ['Microsoft.Dynamics.CRM.PicklistAttributeMetadata','LogicalName,OptionSet']
  ].map(async p=>{
    try{const r=await dvRequest(`${def}/${p[0]}?$select=${p[1]}`);return r.data&&Array.isArray(r.data.value)?r.data.value:[]}
    catch(e){if(e&&e.status===401)throw e;return []}
  }));
  const byName=new Map();base.forEach(a=>{if(a&&a.LogicalName)byName.set(a.LogicalName,a)});
  extras.forEach(list=>list.forEach(x=>{
    if(!x||!x.LogicalName)return;
    const a=byName.get(x.LogicalName);if(!a)return;
    if(x.MaxLength!==undefined&&a.MaxLength===undefined)a.MaxLength=x.MaxLength;
    if(x.OptionSet!==undefined&&a.OptionSet===undefined)a.OptionSet=x.OptionSet;
  }));
  return base;
}
function isWritableAttr(a){
  if(!a)return false;
  if(a.IsValidForUpdate===false)return false;
  if(a.IsSecured===true)return false;
  if(DV_READONLY_TYPES.test(String(a.AttributeType||'')))return false;
  if(DV_SYSTEM_FIELDS.test(String(a.LogicalName||'')))return false;
  return true;
}
function isWritableCol(s,name){
  if(!name||DV_SYSTEM_FIELDS.test(name))return false;
  if(s.attrs&&s.attrs.size){const a=s.attrs.get(name);return !!a&&isWritableAttr(a)}
  return s.cols.has(name);
}
function applyAttributes(t){
  const s=t.schema;if(!s)return;
  (t.attrs||[]).forEach(a=>{
    if(!a||!a.LogicalName)return;
    s.attrs.set(a.LogicalName,a);s.types[a.LogicalName]=a.AttributeType||'';
    if(a.OptionSet&&Array.isArray(a.OptionSet.Options)){
      const m={};a.OptionSet.Options.forEach(o=>{const lab=optLabelOf(o);if(lab)m[lab.toLowerCase()]=o.Value});s.options[a.LogicalName]=m;
    }
  });
  const cands=['cr714_payload','cr714_apppayload','cr714_appjson','cr714_json','cr714_opportunityjson','cr714_detailsjson','cr714_appdata','cr714_recordjson','cr714_dealjson','cr714_syncedjson','cr714_body'];
  let p='';
  const fits=a=>a&&isWritableAttr(a)&&/^(String|Memo)$/i.test(String(a.AttributeType||''))&&(String(a.AttributeType)==='Memo'||a.MaxLength==null||a.MaxLength>=4000||a.MaxLength===-1);
  for(const c of cands){const a=s.attrs.get(c);if(fits(a)){p=c;break}}
  if(!p){for(const [n,a] of s.attrs){if(fits(a)&&/payload|json|appdata|snapshot|synced/i.test(n)){p=n;break}}}
  if(!p&&!s.attrs.size){p=cands.find(c=>s.cols.has(c))||''}
  s.payloadCol=p||'';
  const pa=p?s.attrs.get(p):null;s.payloadMax=pa&&typeof pa.MaxLength==='number'?pa.MaxLength:0;
}
function resolveMap(fields,cols){
  const out={};
  for(const k in fields){out[k]=fields[k].find(c=>cols.has(c))||''}
  return out;
}
function resolveColMap(cols){
  const out=resolveMap(LOG_FIELDS,cols);
  /* cr714_name and cr714_email hold the W.B. Mason submitter only when the live customer contact columns exist. */
  if(!cols.has('cr714_servicecontactsfirstandlastname')&&!cols.has('cr714_contactemailaddress')){delete out.submitterName;delete out.submitterEmail}
  return out;
}
const EMP_FIELDS={
  name:['cr714_employeename','cr714_name','cr714_fullname','cr714_employee'],
  repName:['cr714_repname','cr714_salesrepname','cr714_rep'],
  email:['cr714_emailaddress','cr714_email','cr714_workemail'],
  title:['cr714_title','cr714_jobtitle','cr714_position'],
  manager:['cr714_managerassigned','cr714_manager'],
  supervisors:['cr714_supervisors','cr714_supervisor'],
  srManager:['cr714_srmanager','cr714_senior_manager'],
  managerFlag:['cr714_managerflag'],
  srManagerFlag:['cr714_srmanagerflag'],
  supervisorFlag:['cr714_supervisorflag'],
  directorFlag:['cr714_directorflag'],
  status:['cr714_status','cr714_employmentstatus']
};
async function loadTable(t,opts){
  opts=opts||{};
  const cached=opts.cache||null,cmeta=cached&&cached.meta?cached.meta:null;
  const info={key:t.key,logical:t.logical,label:t.label,entitySet:(cmeta&&cmeta.entitySet)||'',idAttr:(cmeta&&cmeta.idAttr)||t.idAttr,rows:[],rowCount:0,status:'ok',error:'',attrs:(cmeta&&Array.isArray(cmeta.attrs))?cmeta.attrs:[],cols:new Set(),map:{},schema:null,payloadCol:'',incremental:false,changedRows:null,changedCount:0,modifiedCursor:(cmeta&&cmeta.modifiedCursor)||'',canIncremental:!!(cmeta&&cmeta.canIncremental),schemaChanged:false,fromCache:!!cmeta,mapSig:''};
  CONN.tables[t.key]=info;
  try{
    let meta=null;
    if(CONN.capabilities.metadata!==false){meta=await dvMetadataFor(t.logical)}
    if(meta&&meta.EntitySetName){info.entitySet=meta.EntitySetName;if(meta.PrimaryIdAttribute)info.idAttr=meta.PrimaryIdAttribute}
    if(!info.entitySet){
      if(cmeta&&cmeta.entitySet){info.entitySet=cmeta.entitySet;if(cmeta.idAttr)info.idAttr=cmeta.idAttr}
      else{
        let lastErr=null,found=false;
        for(const c of t.candidates){
          try{await dvRequest(`${DV_API}/${c}?$top=1`);info.entitySet=c;found=true;break}
          catch(e){lastErr=e;if(e&&(e.status===401||e.status===403))throw e}
        }
        if(!found){info.status=(lastErr&&lastErr.status===404)?'missing':'error';info.error=lastErr?dvErrorText(lastErr):'Table not found.';return info}
      }
    }
    const base=`${DV_API}/${encodeURIComponent(info.entitySet)}`;
    const canCache=!!(cached&&cmeta&&cmeta.complete&&Array.isArray(cached.rows)&&cached.rows.length&&!opts.forceFull&&cmeta.entitySet===info.entitySet&&(cmeta.idAttr||t.idAttr)===(info.idAttr||t.idAttr));
    const cursor=(cmeta&&cmeta.modifiedCursor)||maxModifiedOn(cached&&cached.rows);
    let incremental=!!(canCache&&cmeta.canIncremental&&cursor);
    const pageFor=inc=>p=>{if(opts.onPage)opts.onPage(Object.assign({incremental:inc,idAttr:info.idAttr,entitySet:info.entitySet},p))};
    const fullFetch=async()=>{
      incremental=false;info.incremental=false;info.changedRows=null;
      if(opts.onFullStart){try{opts.onFullStart(info)}catch(e){}}
      info.rows=await dvAll(base,pageFor(false));
      info.rowCount=info.rows.length;info.changedCount=info.rows.length;
    };
    info.incremental=incremental;
    if(incremental){
      const since=modifiedSinceIso(cursor);
      try{
        const changed=await dvAll(`${base}?$filter=${encodeURIComponent('modifiedon gt '+since)}&$orderby=${encodeURIComponent('modifiedon asc')}`,pageFor(true));
        info.changedRows=changed;
        info.rows=mergeTableRows(cached.rows,changed,info.idAttr||t.idAttr);
        info.rowCount=info.rows.length;info.changedCount=changed.length;
      }catch(e){
        if(e&&e.status===401)throw e;
        if(e&&e.status===400)await fullFetch();
        else throw e;
      }
    }else{
      await fullFetch();
    }
    info.rows.forEach(r=>{Object.keys(r).forEach(k=>{
      if(k.startsWith('@'))return;
      if(k.startsWith('_')){const m=/^_(.+)_value(@.*)?$/.exec(k);if(m)info.cols.add(m[1]);return}
      const b=k.split('@')[0];if(b)info.cols.add(b);
    })});
    try{const fresh=await dvAttributesFor(t.logical);if(fresh&&fresh.length)info.attrs=fresh;else if(!info.attrs.length)info.attrs=[]}
    catch(e){if(e&&e.status===401)throw e;if(!info.attrs.length)info.attrs=[]}
    (info.attrs||[]).forEach(a=>{if(a&&a.LogicalName)info.cols.add(a.LogicalName)});
    info.schema={entitySet:info.entitySet,idAttr:info.idAttr||t.idAttr,cols:info.cols,attrs:new Map(),types:{},options:{},payloadCol:'',payloadMax:0,map:{}};
    applyAttributes(info);
    info.map=t.key==='roster'?resolveMap(EMP_FIELDS,info.cols):(t.key==='sync'?{}:resolveColMap(info.cols));info.schema.map=info.map;info.payloadCol=info.schema.payloadCol;
    info.incremental=incremental;info.canIncremental=tableHasModified(info,info.rows);info.modifiedCursor=maxModifiedOn(info.rows);
    info.mapSig=JSON.stringify({map:info.map,payloadCol:info.payloadCol});
    if(cmeta&&cmeta.mapSig&&cmeta.mapSig!==info.mapSig)info.schemaChanged=true;
    return info;
  }catch(e){
    if(e&&e.status===401)throw e;
    info.status=(e&&e.status===404)?'missing':'error';info.error=dvErrorText(e);return info;
  }
}

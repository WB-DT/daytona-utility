/* ---------- Connection lifecycle ---------- */
function connStatusLabel(){
  if(CONN.status==='connecting')return 'Connecting...';
  if(CONN.status==='live')return 'Dataverse live';
  if(CONN.status==='stale')return 'Last synced copy';
  if(CONN.status==='error')return 'Dataverse error';
  return 'Not connected';
}
function connOnRegisteredOrigin(){try{const a=new URL(DV_REDIRECT),b=new URL(location.href);return a.origin===b.origin&&a.pathname===b.pathname}catch(e){return false}}
function saveLiveCache(){
  try{
    localStorage.setItem(LIVE_CACHE,JSON.stringify({v:1,account:CONN.account?{name:CONN.account.name||'',username:CONN.account.username||'',homeAccountId:CONN.account.homeAccountId||''}:null,identity:CONN.identity,lastSync:CONN.lastSync,opps:S.opps,tasks:S.tasks,warnings:CONN.warnings,shape:CONN.capabilities.shape||'deal',scopeAll:CONN.scopeAll!==false}));
  }catch(e){}
}
function readLiveCache(){
  try{const c=JSON.parse(localStorage.getItem(LIVE_CACHE)||'null');return (c&&c.v===1&&c.opps&&typeof c.opps==='object')?c:null}catch(e){return null}
}
function useLiveCache(){
  const c=readLiveCache();if(!c)return false;
  S.opps={};S.tasks={};
  for(const id in c.opps){const o=sanitizeOpp(c.opps[id]);if(o&&o.id)S.opps[o.id]=o}
  Object.values(c.tasks||{}).forEach(t=>{const x=sanitizeTask(t);if(x){if(!x.created)x.created=nowIso();S.tasks[x.id]=x}});
  CONN.identity=c.identity||CONN.identity;CONN.lastSync=c.lastSync||'';CONN.warnings=Array.isArray(c.warnings)?c.warnings:[];CONN.scopeAll=c.scopeAll!==false;CONN.allOpps=null;CONN.reps=[];CONN.repOpts='';CONN.testRep='';
  if(!CONN.account&&c.account)CONN.account=c.account;
  if(CONN.identity){U.role=CONN.identity.role||'Rep';U.me=CONN.identity.name||U.me}
  mode='live';CONN.stale=true;CONN.status='stale';
  return true;
}
/* Temporary test scope: keep every derived row and let the user show any rep from the log. */
function repLabelOf(o){return dvClean((o&&o.f&&o.f.repName)||(o&&o.owner)||'')||'Unassigned'}
function repKeyOf(o){return keyNorm((o&&o.f&&o.f.repName)||(o&&o.owner)||'')||'~unassigned'}
function repDefaultLabel(){return (CONN.identity&&CONN.identity.role==='Manager')?'All reps':'My rows'}
function repScopeInfo(){
  const all=CONN.allOpps||[],id=CONN.identity||{};
  if(CONN.testRep){
    const hit=(CONN.reps||[]).find(r=>r.key===CONN.testRep);
    if(hit){const list=all.filter(o=>repKeyOf(o)===CONN.testRep);return {list:list,scopeAll:false,test:hit.name}}
    CONN.testRep='';
  }
  if(CONN.repScoped&&id.role!=='Manager'){
    const names=[id.repName,id.name].map(keyNorm).filter(Boolean);
    const mine=all.filter(o=>names.indexOf(repKeyOf(o))>=0);
    if(mine.length)return {list:mine,scopeAll:false};
    if(id.found)return {list:[],scopeAll:false,warn:'No beverage log rows are assigned to '+id.name+'.'};
    return {list:all,scopeAll:true,warn:'Your account ('+id.name+') was not found in cr714_employeeinformation1, so all beverage log rows are shown as a Rep.'};
  }
  return {list:all,scopeAll:true};
}
function pickList(list){
  S.opps={};S.tasks={};
  list.forEach(o=>{
    if(Array.isArray(o._ptasks))absorbOppTasks({id:o.id,_ptasks:o._ptasks});
    const c=Object.assign({},o);delete c._ptasks;S.opps[c.id]=c;
  });
}
function applyRepScope(){
  const sc=repScopeInfo();
  CONN.scopeAll=sc.scopeAll;
  CONN.warnings=(CONN.warnings||[]).filter(w=>w.key!=='scope');
  if(sc.warn)CONN.warnings.push({key:'scope',text:sc.warn});
  pickList(sc.list);
}
function buildRepOptions(){
  const m=new Map();
  (CONN.allOpps||[]).forEach(o=>{
    const key=repKeyOf(o);let e=m.get(key);
    if(!e){e={key:key,name:repLabelOf(o),count:0};m.set(key,e)}
    e.count++;
  });
  CONN.reps=Array.from(m.values()).sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'}));
  CONN.repOpts=CONN.reps.map(r=>`<option value="${esc(r.key)}"${r.key===CONN.testRep?' selected':''}>${esc(r.name)} (${r.count})</option>`).join('');
}
function repOptsHtml(){return `<option value="">${esc(repDefaultLabel())}</option>`+(CONN.repOpts||'')}
function setRepFilter(key){
  const k=key||'';
  CONN.testRep=(k&&(CONN.reps||[]).some(r=>r.key===k))?k:'';
  applyRepScope();
  U.d.oppId=null;U.m.oppId=null;
  saveLiveCache();render();
}
function scopeSummaryText(){
  if(CONN.testRep){const r=(CONN.reps||[]).find(x=>x.key===CONN.testRep);return 'Temporary rep filter: showing rows for '+(r?r.name:CONN.testRep)+'.'}
  return CONN.scopeAll?'Showing all beverage log rows.':'Showing only rows assigned to you.';
}
async function connectDataverse(interactive){
  if(CONN.busy)return;
  CONN.busy=true;CONN.error='';CONN.status='connecting';CONN.warnings=[];render();
  const authStage=!!interactive;
  const prevOpps=S.opps,prevTasks=S.tasks;
  CONN.unknownStages.clear();CONN.unknownModes.clear();
  try{
    if(interactive){
      let msal;
      try{msal=await ensureMsal()}catch(e){CONN.error=String(e.message||e);throw e}
      let r;
      try{r=await msal.loginPopup({scopes:[DV_SCOPE],authority:DV_AUTHORITY,prompt:'select_account'})}
      catch(e){CONN.error=authErrorText(e);throw e}
      if(!r||!r.accessToken)throw new Error('Sign-in did not return an access token.');
      CONN.token=r.accessToken;CONN.account=r.account||null;
    }
    if(!CONN.token){
      if(!CONN.account)throw Object.assign(new Error('Sign in to Dataverse to load live data.'),{status:401});
      const r=await getMsal().acquireTokenSilent({scopes:[DV_SCOPE],account:CONN.account,authority:DV_AUTHORITY});
      if(!r||!r.accessToken)throw Object.assign(new Error('No access token was returned.'),{status:401});
      CONN.token=r.accessToken;CONN.account=r.account||CONN.account;
    }
    const [roster,sync,log]=await Promise.all([loadTable(DV_TABLES.roster),loadTable(DV_TABLES.sync),loadTable(DV_TABLES.log)]);
    const warnings=[];
    [roster,sync,log].forEach(info=>{if(info.status!=='ok')warnings.push({key:info.key,label:info.label,status:info.status,text:info.status==='missing'?info.label+' table ('+info.logical+') was not found in Dataverse.':info.label+': '+info.error})});
    CONN.warnings=warnings;
    if(log.status!=='ok'){
      CONN.status='error';
      CONN.error=log.status==='missing'?'The cr714_beveragelog table was not found in Dataverse.':('Could not load cr714_beveragelog. '+log.error);
      return;
    }
    if(roster.status==='ok')normalizeEmployees(roster);else CONN.employees=[];
    const identity=resolveIdentity(CONN.account||{});
    CONN.identity=identity;
    const shape=logShape(log);
    const all=shape==='log'?groupsFromLogRows(log):log.rows.map(r=>dealFromRow(r,log));
    if(CONN.unknownStages.size)warnings.push({key:'stage',text:'Stage labels not recognised were mapped to Lead: '+Array.from(CONN.unknownStages).join(', ')+'.'});
    if(CONN.unknownModes.size)warnings.push({key:'mode',text:'Agreement labels not recognised were mapped to Rental: '+Array.from(CONN.unknownModes).join(', ')+'.'});
    CONN.allOpps=all;
    CONN.repScoped=!!(log.map&&log.map.repName);
    buildRepOptions();
    if(CONN.testRep&&!CONN.reps.some(r=>r.key===CONN.testRep))CONN.testRep='';
    applyRepScope();
    mergePendingLocal(prevOpps,prevTasks);
    CONN.capabilities.shape=shape;
    if(shape==='deal'&&!log.payloadCol)CONN.warnings.push({key:'payload',text:'No app payload column was found in cr714_beveragelog. Rich deal data stays in this browser as an overlay; mapped native columns still save to Dataverse.'});
    if(shape==='log'&&!log.payloadCol)CONN.warnings.push({key:'payload',text:'No app payload column was found in cr714_beveragelog. Activities and follow-ups map to native columns; other deal fields stay in this browser as an overlay.'});
    mode='live';CONN.stale=false;CONN.status='live';CONN.lastSync=new Date().toISOString();
    U.role=identity.role;U.me=identity.name;
    saveLiveCache();saveU();
  }catch(e){
    if(e&&e.status===401){CONN.token=null;CONN.error='Your Microsoft session expired or was not accepted. Sign in again.'}
    else if(!CONN.error)CONN.error=authStage?authErrorText(e):dvErrorText(e);
    if(mode!=='live'){CONN.status='signed-out'}else if(CONN.status!=='error'){CONN.status='stale'}
  }finally{
    CONN.busy=false;render();
    if(CONN.status==='live')flushOutbox();
  }
}
/* Keep local edits that are still in the outbox when fresh rows arrive (for example after a stale-copy session). */
function mergePendingLocal(prevOpps,prevTasks){
  (CONN.outbox||[]).forEach(e=>{
    const lo=prevOpps&&prevOpps[e.oppId];if(!lo)return;
    const fresh=S.opps[e.oppId];
    const merged=sanitizeOpp(Object.assign({},lo,{_dv:(lo._dv&&lo._dv.id)?lo._dv:(fresh&&fresh._dv)||lo._dv}));
    S.opps[e.oppId]=merged;
    Object.keys(S.tasks).forEach(k=>{if(S.tasks[k].oppId===e.oppId)delete S.tasks[k]});
    Object.values(prevTasks||{}).forEach(t=>{if(t.oppId===e.oppId)S.tasks[t.id]=t});
  });
}
async function autoConnect(){
  try{
    const msal=await ensureMsal();
    const accts=msal.getAllAccounts?msal.getAllAccounts():[];
    if(!accts||!accts.length)return;
    CONN.account=accts[0];
    try{
      const r=await msal.acquireTokenSilent({scopes:[DV_SCOPE],account:CONN.account,authority:DV_AUTHORITY});
      if(!r||!r.accessToken)throw new Error('No token');
      CONN.token=r.accessToken;CONN.account=r.account||CONN.account;
      await connectDataverse(false);
      if(CONN.status!=='live'){useLiveCache()}
    }catch(e){
      CONN.token=null;
      if(useLiveCache())render();
    }
  }catch(e){/* MSAL script unavailable: stay signed out */}
}
function initConnection(){
  try{const o=JSON.parse(localStorage.getItem(OVERLAY_KEY)||'{}');CONN.overlay=(o&&typeof o==='object')?o:{}}catch(e){CONN.overlay={}}
  loadOutbox();
  if(location.protocol==='https:'||location.protocol==='http:')autoConnect();
}
function signInLive(){return connectDataverse(true)}
function refreshLive(){if(CONN.busy)return;if(CONN.token)return connectDataverse(false);return connectDataverse(true)}
async function signOutLive(){
  CONN.busy=true;CONN.error='';CONN.status='connecting';render();
  try{
    if(CONN.msal&&CONN.account&&typeof CONN.msal.logoutPopup==='function'){
      try{await CONN.msal.logoutPopup({account:CONN.account,postLogoutRedirectUri:DV_REDIRECT})}catch(e){try{CONN.msal.clearCache&&CONN.msal.clearCache()}catch(_){}}
    }else if(CONN.msal){try{CONN.msal.clearCache&&CONN.msal.clearCache()}catch(_){}}
  }catch(e){}
  try{localStorage.removeItem(LIVE_CACHE);localStorage.removeItem(OUTBOX_KEY);localStorage.removeItem(OVERLAY_KEY)}catch(e){}
  CONN.token=null;CONN.account=null;CONN.identity=null;CONN.stale=false;CONN.outbox=[];CONN.overlay={};CONN.warnings=[];CONN.employees=[];CONN.tables={};CONN.capabilities={};CONN.lastSync=null;CONN.unknownStages.clear();CONN.unknownModes.clear();CONN.allOpps=null;CONN.reps=[];CONN.repOpts='';CONN.testRep='';CONN.repScoped=false;
  mode='out';CONN.status='signed-out';CONN.busy=false;U.role='Rep';U.me='';
  S.opps={};S.tasks={};render();toast('Signed out of Dataverse.');
}

/* ---------- Outbox and Dataverse writes ---------- */
const oppChains={};
function saveOutbox(){try{localStorage.setItem(OUTBOX_KEY,JSON.stringify(CONN.outbox))}catch(e){}}
function loadOutbox(){
  try{const a=JSON.parse(localStorage.getItem(OUTBOX_KEY)||'[]');CONN.outbox=Array.isArray(a)?a.filter(x=>x&&x.oppId&&x.key):[]}catch(e){CONN.outbox=[]}
}
function addOutboxEntry(o,err){
  const key='opp:'+o.id,i=CONN.outbox.findIndex(x=>x.key===key);
  const e={key:key,oppId:o.id,label:(o.f&&o.f.accountName)||o.id,at:new Date().toISOString(),attempts:(i>=0?(CONN.outbox[i].attempts||0):0)+1,lastError:dvErrorText(err)};
  if(i>=0)CONN.outbox[i]=e;else CONN.outbox.push(e);
  saveOutbox();
}
function removeOutbox(key){const n=CONN.outbox.length;CONN.outbox=CONN.outbox.filter(x=>x.key!==key);if(CONN.outbox.length!==n)saveOutbox()}
function oppPayload(o){
  const out={app:'BevLytiq Sales Hub',schemaVersion:1,id:o.id,type:o.type,parentId:o.parentId||null,mode:o.mode,termMonths:+o.termMonths||12,stage:o.stage,owner:o.owner||'',created:o.created,updated:o.updated,stageAt:o.stageAt,f:o.f,equipment:o.equipment,pricing:o.pricing,history:o.history,notes:o.notes||'',signer:o.signer||null,approval:o.approval||null,lost:o.lost||null};
  if(o.executedAt)out.executedAt=o.executedAt;
  const tasks=Object.values(S.tasks).filter(t=>t.oppId===o.id).map(t=>({id:t.id,kind:t.kind,title:t.title,due:t.due,done:!!t.done,created:t.created,doneAt:t.doneAt||null}));
  if(tasks.length)out.tasks=tasks;
  return out;
}
function optionVal(s,key,label){
  const col=s.map&&s.map[key];if(!col)return label;
  const attr=s.attrs&&s.attrs.get(col),type=String((attr&&attr.AttributeType)||(s.types&&s.types[col])||'');
  const opts=s.options&&s.options[col];
  if(opts){const v=opts[String(label).toLowerCase()];if(v!==undefined)return v}
  if(/optionset|picklist|state|status/i.test(type)){
    if(opts){const want=keyNorm(label);for(const k in opts){if(keyNorm(k)===want)return opts[k]}}
    return undefined;
  }
  return label;
}
function equipmentText(o){
  const s=(o.equipment||[]).map(l=>(l.desc||(cat(l.sku)||{}).name||l.sku)+' x'+(+l.qty||1)).join('; ');
  return s.length>990?s.slice(0,987)+'...':s;
}
function dvWriteBody(o){
  const t=CONN.tables.log,s=t.schema,body={},notes=[];let payloadSaved=false,payloadSkipped=false;
  if(s.payloadCol&&isWritableCol(s,s.payloadCol)){
    const js=JSON.stringify(oppPayload(o));
    if(s.payloadMax>0&&js.length>s.payloadMax){payloadSkipped=true;notes.push('The payload column holds '+s.payloadMax+' characters, but this deal needs '+js.length+'. The app saved the mapped columns and a local overlay instead.')}
    else{body[s.payloadCol]=js;payloadSaved=true}
  }
  const knownAttrs=!!(s.attrs&&s.attrs.size),orig=o._orig;
  const appVal=key=>key==='contactName'||key==='tele'?((o.f&&o.f[key])||''):key==='equipment'?equipmentSig(o):(o[key]||'');
  const put=(key,val)=>{const col=s.map&&s.map[key];if(!col||val===undefined||val===null||val==='')return;if(!knownAttrs&&payloadSaved)return;if(!isWritableCol(s,col))return;if(orig&&WRITE_SAFE_NATIVE.has(col)&&Object.prototype.hasOwnProperty.call(orig,key)&&appVal(key)===orig[key])return;body[col]=val};
  put('accountName',o.f.accountName);put('accountNumber',o.f.accountNumber);put('contactName',o.f.contactName);put('tele',o.f.tele);put('email',o.f.email);put('repName',o.f.repName||o.owner);
  put('stage',optionVal(s,'stage',o.stage));put('mode',optionVal(s,'mode',o.mode));put('termMonths',Math.round(numOr(o.termMonths,12)));put('type',optionVal(s,'type',o.type));
  put('notes',String(o.notes||'').slice(0,4000));put('equipment',equipmentText(o));
  return {body:body,notes:notes,payloadSaved:payloadSaved,payloadSkipped:payloadSkipped};
}
async function syncOppNow(o){
  const t=CONN.tables.log;
  if(!t||t.status!=='ok'||!t.schema||!t.schema.entitySet)throw Object.assign(new Error('Dataverse is not connected.'),{status:0});
  if(!CONN.token)throw Object.assign(new Error('Sign in again to sync.'),{status:401});
  const w=dvWriteBody(o);
  if(!Object.keys(w.body).length)throw new Error('No writable Dataverse columns were found for cr714_beveragelog.');
  const es=t.schema.entitySet,idAttr=t.schema.idAttr||t.idAttr;
  let rowId=(o._dv&&o._dv.id)?dvGuid(o._dv.id):'';
  if(rowId){
    await dvRequest(`${DV_API}/${encodeURIComponent(es)}(${rowId})`,{method:'PATCH',headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify(w.body)});
    o._dv={id:rowId,entitySet:es,rowIds:(o._dv&&o._dv.rowIds)||[rowId],fromLog:!!(o._dv&&o._dv.fromLog)};
  }else{
    const r=await dvRequest(`${DV_API}/${encodeURIComponent(es)}`,{method:'POST',headers:{'Content-Type':'application/json; charset=utf-8',Prefer:'return=representation'},body:JSON.stringify(w.body)});
    const d=r.data||{};let nid=d[idAttr]?dvGuid(d[idAttr]):'';
    if(!nid){const h=r.res.headers.get('OData-EntityId')||'';const m=h.match(/\(([^)]+)\)/);if(m)nid=dvGuid(m[1])}
    if(!nid)throw new Error('Dataverse created the record but did not return its ID. Refresh to reload it.');
    rowId=nid;o._dv={id:rowId,entitySet:es,rowIds:[rowId],fromLog:false};
  }
  stampOrig(o,t.schema);
  if(!w.payloadSaved)saveOverlayFor('rec:'+rowId,Object.assign({},oppPayload(o)));
  (w.notes||[]).forEach(txt=>{
    if(!CONN.warnings.some(x=>x.text===txt)){CONN.warnings.push({key:'payload',text:txt});render()}
  });
  return o;
}
function syncOpp(o){
  const id=o.id,prev=oppChains[id]||Promise.resolve();
  const p=prev.then(()=>syncOppNow(o));
  oppChains[id]=p.then(()=>{},()=>{});
  return p;
}
function pushOppLive(o){
  saveLiveCache();
  if(!CONN.token||CONN.stale||CONN.status!=='live'){addOutboxEntry(o,{message:'Offline or session expired'});return}
  syncOpp(o).then(()=>{
    const had=CONN.outbox.some(x=>x.key==='opp:'+o.id);
    removeOutbox('opp:'+o.id);
    if(had)render();
  }).catch(err=>{
    addOutboxEntry(o,err);render();
    toast('Saved on this device. Dataverse did not confirm the save, so it is queued to retry.');
  });
}
async function flushOutbox(){
  if(CONN.busyFlush||!CONN.outbox.length)return;
  if(CONN.status!=='live'||!CONN.token){render();return}
  CONN.busyFlush=true;
  try{
    const list=CONN.outbox.slice();
    for(const e of list){
      const o=S.opps[e.oppId];
      if(!o){removeOutbox(e.key);continue}
      try{await syncOppNow(o);removeOutbox(e.key)}
      catch(err){
        const i=CONN.outbox.findIndex(x=>x.key===e.key);
        if(i>=0){CONN.outbox[i].attempts=(CONN.outbox[i].attempts||0)+1;CONN.outbox[i].lastError=dvErrorText(err);CONN.outbox[i].at=new Date().toISOString();saveOutbox()}
        if(err&&(err.status===401||err.status===403))break;
      }
    }
  }finally{CONN.busyFlush=false;render()}
}
function retryOutbox(){return flushOutbox()}

/* ---------- Connection dialog ---------- */
function tableRow(info){
  if(!info)return '';
  const ok=info.status==='ok';
  const state=ok?(info.rowCount+' row'+(info.rowCount===1?'':'s')+(info.payloadCol?'':', no payload column')):(info.status==='missing'?'Not found':'Error');
  const mode=info.key==='log'&&ok?', '+(CONN.capabilities.shape==='log'?'log mode':'deal mode'):'';
  return `<div class="kv"><span><code>${esc(info.logical)}</code><small style="display:block;color:var(--mute)">${esc(info.entitySet||'table not resolved')}${esc(mode)}</small></span><span style="text-align:right">${esc(state)}${ok?'':'<small style="display:block;color:var(--mute)">'+esc(info.error||'')+'</small>'}</span></div>`;
}
function connectionModal(){
  const live=mode==='live'&&CONN.identity;
  if(!live&&CONN.status!=='connecting'){
    const reg=connOnRegisteredOrigin();
    return modal(`<h2>Data connection</h2><p class="sub">This app reads and writes Dataverse in <b>org23279050.crm.dynamics.com</b> through three tables: <code>cr714_beveragelog</code>, <code>cr714_employeeinformation1</code> and <code>cr714_employeetable_crm_sync</code>. Sign in to load live deals.</p>
    ${reg?'':`<div class="banner info"><b>Sign-in origin</b><span>Microsoft sign-in only completes on the published page at <b>${esc(DV_REDIRECT)}</b>. This page is at ${esc(location.origin)}.</span></div>`}
    ${CONN.error?`<div class="banner"><b>Could not connect</b><span>${esc(CONN.error)}</span></div>`:''}
    ${CONN.warnings.filter(w=>w.text).map(w=>`<div class="banner info"><span>${esc(w.text)}</span></div>`).join('')}
    <p class="sub" style="font-size:13.5px">After sign-in the app loads your deals from the beverage log. Reps see their own rows; managers see all rows (from the flags and reporting lines in the employee table). Changes save to Dataverse, and failed saves queue for retry.</p>
    <div class="acts"><button class="btn" data-act="closeM">Close</button><button class="btn pri" data-act="signin" ${CONN.busy?'disabled':''}>${CONN.busy?'Connecting...':'Sign in to Dataverse'}</button></div>`);
  }
  if(CONN.status==='connecting')return modal(`<h2>Data connection</h2><p class="sub">Connecting to Dataverse...</p><div class="acts"><button class="btn" data-act="closeM">Close</button></div>`);
  const id=CONN.identity||{},tabs=CONN.tables||{};
  const when=CONN.lastSync?new Date(CONN.lastSync).toLocaleString():'not yet';
  const ob=CONN.outbox||[];
  return modal(`<h2>Data connection</h2><p class="sub">Signed in as <b>${esc(id.name||'')}</b>${id.email?' ('+esc(id.email)+')':''}. Role: <b>${esc(id.role||'Rep')}</b>${id.found?'':' (not found in the employee table)'}. ${esc(scopeSummaryText())}</p>
  <div class="sec">Tables</div>${tableRow(tabs.log)}${tableRow(tabs.roster)}${tableRow(tabs.sync)}
  <p class="note" style="margin:8px 0 0">Last synced: ${esc(when)}. Save ${tabs.log&&tabs.log.payloadCol?'mapped for <code>'+esc(tabs.log.payloadCol)+'</code>':'without a payload column'}.</p>
  ${ob.length?`<div class="sec">Pending saves (${ob.length})</div>${ob.map(e=>`<div class="kv"><span>${esc(e.label)}<small style="display:block;color:var(--mute)">tried ${e.attempts||1} time${(e.attempts||1)===1?'':'s'}: ${esc(e.lastError||'')}</small></span></div>`).join('')}`:''}
  ${(CONN.warnings||[]).map(w=>`<div class="banner info" style="margin-top:10px"><span>${esc(w.text)}</span></div>`).join('')}
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">${ob.length?`<button class="btn pri" data-act="retrySync">Retry pending saves</button>`:''}<button class="btn" data-act="refresh" ${CONN.busy?'disabled':''}>Refresh from Dataverse</button></div>
  <div class="acts"><button class="btn" data-act="signout">Sign out</button><button class="btn pri" data-act="closeM">Close</button></div>`);
}

import{CONFIG}from'./config.js';
import{AuthService}from'./auth-service.js';
import{Store}from'./store.js';
import{AccountService}from'./account-service.js';
import{RosterService}from'./roster-service.js';
import{NotificationService}from'./notification-service.js';
import{IssueService}from'./issue-service.js';
import{UI}from'./ui.js';
let reloadPromise=null;
let detailToken=0;
const CACHE_TTL=5*60*1000;
const _activityCache=new Map();
const _cacheEpochs=new Map();
const _cacheEpoch=key=>_cacheEpochs.get(key)||0;
function _cacheGet(key){const e=_activityCache.get(key);if(!e)return null;if(Date.now()-e.ts>CACHE_TTL){_activityCache.delete(key);return null}return e.data}
function _cacheSet(key,data,epoch){if(epoch!==_cacheEpoch(key))return false;_activityCache.set(key,{data,ts:Date.now()});return true}
function _invalidateActivityCache(key){_cacheEpochs.set(key,_cacheEpoch(key)+1);_activityCache.delete(key)}
const _fullText=(x)=>[x.accountNumber,x.accountName,x.rep,x.action,x.collapsibleInfo?.important,x.collapsibleInfo?.note,x.collapsibleInfo?.followup,x.collapsibleInfo?.managerNotes,x.collapsibleInfo?.address,x.collapsibleInfo?.nameLatest,x.collapsibleInfo?.nameMost,x.collapsibleInfo?.accountRep,x.collapsibleInfo?.intro,x.collapsibleInfo?.email,x.collapsibleInfo?.emailLatest,x.collapsibleInfo?.phone,x.collapsibleInfo?.actionMessage].filter(Boolean).join(' ').toLowerCase();
const selected=()=>Store.get().accounts.find(x=>x.id===Store.get().selectedId);
const norm=v=>String(v??'').replace(/\s+/g,' ').trim().toLowerCase();
const esc=s=>String(s??'').replace(/\s+/g,' ').trim();
const lower=v=>esc(v).toLowerCase();
const setOptions=(el,values,allLabel,current)=>{el.innerHTML='';const all=document.createElement('option');all.value='';all.textContent=allLabel;el.append(all);for(const v of values){const o=document.createElement('option');o.value=v;o.textContent=v;if(v===current)o.selected=true;el.append(o)}};
function applyFilters(){const s=Store.get();const q=s.filters.search.toLowerCase();const now=Date.now();const stale=CONFIG.staleDays*864e5;const rows=s.accounts.filter(x=>(!q||_fullText(x).includes(q))&&(!s.filters.rep||x.rep===s.filters.rep)&&(!s.filters.action||x.action===s.filters.action)&&(!s.filters.status||(s.filters.status==='help'&&x.hasHelp)||(s.filters.status==='stale'&&(!x.lastDate||now-x.lastDate.getTime()>stale))));Store.set({visibleAccounts:rows});UI.accounts(rows,s.selectedId);UI.leaderboard(rows);}
function populateFilters(){const s=Store.get();const reps=[...new Set(s.accounts.map(x=>x.rep).filter(Boolean))].sort((a,b)=>a.localeCompare(b));const actions=[...new Set(s.accounts.map(x=>x.action).filter(Boolean))].sort((a,b)=>a.localeCompare(b));if(!reps.includes(s.filters.rep))s.filters.rep='';if(!actions.includes(s.filters.action))s.filters.action='';setOptions(UI.els.repFilter,reps,'All reps',s.filters.rep);setOptions(UI.els.actionFilter,actions,'All actions',s.filters.action);}
// ── Differential sync: track last sync timestamp ──
let _lastSyncTs=0;
async function loadData(){if(reloadPromise)return reloadPromise;reloadPromise=(async()=>{UI.skeleton(6);const rows=await AccountService.loadAccounts(Store.get().scope?.reps);const scope=Store.get().scope;const scopedRows=scope?.reps?.size?rows.filter(a=>scope.reps.has(norm(a.rep))):rows;Store.set({accounts:AccountService.buildAccounts(scopedRows)});populateFilters();applyFilters();_lastSyncTs=Date.now();UI.startup('Preparing details','Tap an account to load its ACT activities.');UI.ready();UI.userReady()})().finally(()=>{reloadPromise=null});return reloadPromise;}
const _historyScroll=new Map();
function _historyEl(){return UI.els.activityList}
function _followingHistory(){const el=_historyEl();return !el||el.scrollHeight-el.clientHeight-el.scrollTop<24}
function _rememberHistoryScroll(accountNumber){const el=_historyEl();if(!accountNumber||!el)return;_historyScroll.set(accountNumber,{top:el.scrollTop,left:el.scrollLeft})}
let _historyFilter='';
function _applyHistoryFilter(){const el=_historyEl();if(!el)return;const q=_historyFilter.trim().toLowerCase();const rows=[...el.querySelectorAll('.activity')];let visible=0;rows.forEach(row=>{const show=!q||String(row.dataset.note||'').toLowerCase().includes(q);row.hidden=!show;if(show)visible++});const empty=el.querySelector('[data-note-filter-empty]');if(empty)empty.hidden=!(q&&!visible)}
function _restoreHistoryScroll(accountNumber,follow){const el=_historyEl();if(!el)return;const snap=_historyScroll.get(accountNumber);const apply=()=>{el.scrollTop=follow||!snap?0:snap.top||0;el.scrollLeft=follow||!snap?0:snap.left||0;if(_historyFilter)_applyHistoryFilter()};apply();requestAnimationFrame(()=>{apply();requestAnimationFrame(apply)})}
async function loadDetail(accountNumber){
  if(!accountNumber)return;
  const token=++detailToken;
  const epoch=_cacheEpoch(accountNumber);
  const followHistory=_followingHistory();
  _rememberHistoryScroll(selected()?.accountNumber);
  UI.activityLoading(true);
  try{
    const cached=_cacheGet(accountNumber);
    if(cached){
      const account=selected();
      if(token===detailToken&&account&&account.accountNumber===accountNumber){
        account.activities=cached;
        account.activityCount=cached.length;
        UI.activities(account.activities);
        _restoreHistoryScroll(accountNumber,followHistory);
      }
      return;
    }
    const rows=await AccountService.loadAccountActivities(accountNumber);
    const cacheable=_cacheSet(accountNumber,rows,epoch);
    if(token!==detailToken||!cacheable)return;
    const account=selected();
    if(account&&account.accountNumber===accountNumber){
      account.activities=rows;
      account.activityCount=rows.length;
      const last=rows.reduce((m,r)=>{const d=r.date;return(!m||d&&d>m)?d:m;},account.lastDate);
      if(last)account.lastDate=last;
      if(rows.some(r=>/help/i.test(`${r.type} ${r.action} ${r.note}`)))account.hasHelp=true;
      UI.activities(account.activities);
      _restoreHistoryScroll(accountNumber,followHistory);
      UI.accounts(Store.get().visibleAccounts,Store.get().selectedId);
    }
  }catch(error){
    if(token===detailToken){console.error('Load activity failed',error);UI.toast('Could not load activity',error.message||'Try again.','error');}
  }finally{
    if(token===detailToken)UI.activityLoading(false);
  }
}
function select(id){const previousAccount=selected()?.accountNumber;Store.set({selectedId:id});_rememberHistoryScroll(previousAccount);UI.account(selected());history.replaceState(null,'',`#account=${encodeURIComponent(id)}`);loadDetail(id);// Lazy-load account info only when expanded
const details=document.querySelector('.account-info-details');if(details&&details.open)loadAccountInfo(id);}
async function loadAccountInfo(accountNumber){if(!accountNumber)return;const followHistory=_followingHistory();_rememberHistoryScroll(accountNumber);try{const info=await AccountService.loadAccountInfo(accountNumber);const account=selected();if(account&&account.accountNumber===accountNumber){account.collapsibleInfo=info;UI.account(selected());_restoreHistoryScroll(accountNumber,followHistory)}}catch(error){console.error('Load account info failed',error)}}
let _prefetchTimer=null;
function _prefetchAccount(accountNumber){clearTimeout(_prefetchTimer);_prefetchTimer=setTimeout(()=>{if(_cacheGet(accountNumber))return;const epoch=_cacheEpoch(accountNumber);AccountService.loadAccountActivities(accountNumber).then(rows=>{if(!_cacheGet(accountNumber))_cacheSet(accountNumber,rows,epoch)}).catch(()=>{})},150);}
async function save(ev){ev.preventDefault();const x=selected();const message=UI.els.managerMessage.value.trim();const type=UI.els.responseType.value;if(!x||!message){UI.els.formStatus.textContent='Enter a manager message before saving.';return}const target=x.activities.find(a=>a.id);if(!target){UI.els.formStatus.textContent='This account has no ACT activity row to update.';return}UI.busy(true);UI.els.formStatus.textContent=type==='resolved'?'Closing issue and recording Manager Intervention…':'Updating the issue thread…';// Optimistic update
const prevManagerNote=target.managerNote;const prevType=target.type;if(type==='note')target.managerNote=message;UI.activities(x.activities);try{if(type==='note'){const value=await AccountService.saveManagerNote(target,message,{type});target.managerNote=value}else{const rep=RosterService.findEmployee(Store.get().scope,x.rep);await IssueService.upsertResponse({account:x,activity:target,user:Store.get().user,message,close:type==='resolved',recipientEmail:rep?.email,recipientName:rep?.employee});}// Invalidate activity cache so next load fetches fresh data
_invalidateActivityCache(x.accountNumber);const still=selected()?.accountNumber===x.accountNumber;if(still)UI.activities(x.activities);if(still&&type!=='resolved')UI.els.managerMessage.value='';if(still)UI.els.formStatus.textContent=type==='resolved'?'Issue closed and Manager Intervention recorded.':'Issue updated successfully.';UI.toast(type==='resolved'?'Issue closed':'Issue updated',type==='resolved'?'The resolution was moved to the ACT fact row as a Manager Intervention.':'The same issue row was updated within the 24-hour window.','success')}catch(error){// Rollback on failure
target.managerNote=prevManagerNote;target.type=prevType;if(selected()?.accountNumber===x.accountNumber){UI.activities(x.activities);UI.els.formStatus.textContent=error.message;}UI.toast('Save failed',error.message,'error')}finally{UI.busy(false)}}
const SEEN_KEY='act.managerConsole.toasted.v1';
const SEEN_LIMIT=200;
function _seenIds(){try{const rows=JSON.parse(localStorage.getItem(SEEN_KEY)||'[]');return Array.isArray(rows)?rows:[]}catch{return[]}}
const seenNotifications=new Set(_seenIds());
function _rememberSeen(id){if(!id||seenNotifications.has(id))return;seenNotifications.add(id);try{const rows=[...seenNotifications].slice(-SEEN_LIMIT);localStorage.setItem(SEEN_KEY,JSON.stringify(rows));if(rows.length<seenNotifications.size){seenNotifications.clear();rows.forEach(x=>seenNotifications.add(x))}}catch{}}
function notificationById(id){return Store.get().notifications.find(x=>x.cr714_actnotificationid===id);}
async function openNotification(n){if(!n)return;if(n.cr714_accountnumber)select(n.cr714_accountnumber);UI.els.notificationDrawer.hidden=true;try{await NotificationService.markRead(n.cr714_actnotificationid)}catch(error){UI.toast('Could not mark read',error.message,'error');}}
function showNotificationToast(n){const prefix=n.cr714_accountnumber?`Account ${n.cr714_accountnumber} — `:'';const actions=[];if(n.cr714_accountnumber)actions.push({label:'Open account',onClick:()=>openNotification(n)});actions.push({label:'Dismiss',onClick:()=>{NotificationService.markRead(n.cr714_actnotificationid).catch(error=>UI.toast('Could not mark read',error.message,'error'))}});UI.toast(n.cr714_title||'ACT update',`${prefix}${_notificationBody(n)}`,'info',actions);}
const _notificationBody=n=>String(n.cr714_managerresponse||n.cr714_message||'').trim();
function handleNotifications(items){Store.set({notifications:items});UI.notifications(items);const current=new Set(items.map(n=>n.cr714_actnotificationid).filter(Boolean));[...seenNotifications].forEach(id=>{if(!current.has(id))seenNotifications.delete(id)});const fresh=items.filter(n=>n.cr714_actnotificationid&&!seenNotifications.has(n.cr714_actnotificationid)).reverse();fresh.slice(0,CONFIG.notification.alerts||3).forEach(n=>{_rememberSeen(n.cr714_actnotificationid);showNotificationToast(n);});UI.status(`Live · ${items.length} unread`);}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-_lastSyncTs>60000){loadData().catch(()=>{})}});
async function start(){UI.init();bind();try{UI.startup('Connecting securely','Signing in to Microsoft and preparing Dataverse…');const account=await AuthService.getAccount();Store.set({user:account});UI.user(account);UI.startup('Finding your team','Applying the Employee Information hierarchy automatically…');const employees=await RosterService.load();const scope=RosterService.resolveScope(employees,account);if(scope.unmatched)throw new Error('Your signed-in identity could not be matched to an active Employee Information row.');Store.set({employees,scope});UI.scope(scope);UI.skeleton(6);const rows=await AccountService.loadAccounts(scope?.reps);const scopedRows=scope?.reps?.size?rows.filter(a=>scope.reps.has(norm(a.rep))):rows;Store.set({accounts:AccountService.buildAccounts(scopedRows)});populateFilters();applyFilters();const linked=decodeURIComponent((location.hash.match(/account=([^&]+)/i)||[])[1]||'');if(linked&&Store.get().visibleAccounts.some(a=>a.accountNumber===linked))select(linked);UI.startup('Preparing details','Tap an account to load its ACT activities.');UI.ready();UI.userReady();_lastSyncTs=Date.now();NotificationService.start(account.username,handleNotifications)}catch(error){console.error(error);UI.startup('Unable to load Manager Console',error.message||'An unexpected error occurred.');UI.toast('Startup failed',error.message,'error');}}
function bind(){const e=UI.els;e.searchInput.addEventListener('input',()=>{Store.get().filters.search=e.searchInput.value;applyFilters()});e.statusFilter.addEventListener('change',()=>{Store.get().filters.status=e.statusFilter.value;applyFilters()});e.repFilter.addEventListener('change',()=>{Store.get().filters.rep=e.repFilter.value;applyFilters()});e.actionFilter.addEventListener('change',()=>{Store.get().filters.action=e.actionFilter.value;applyFilters()});if(e.historySearchInput)e.historySearchInput.addEventListener('input',()=>{_historyFilter=e.historySearchInput.value;_applyHistoryFilter()});e.accountList.addEventListener('click',ev=>{const button=ev.target.closest('[data-account]');if(button)select(button.dataset.account)});e.accountList.addEventListener('mouseover',ev=>{const button=ev.target.closest('[data-account]');if(button)_prefetchAccount(button.dataset.account)});e.refreshBtn.addEventListener('click',async()=>{UI.startup('Refreshing accounts…','Re-scanning only the Masonville accounts row from the ACT fact table.');try{await loadData();UI.toast('ACT refreshed','The queue now reflects the latest scoped activity.','success')}catch(error){UI.toast('Refresh failed',error.message,'error')}});e.userBtn.addEventListener('click',()=>AuthService.reconnect());e.managerForm.addEventListener('submit',save);e.openActBtn.addEventListener('click',async()=>{const x=selected();if(!x)return;const url=`${CONFIG.app.actUrl}#account=${encodeURIComponent(x.accountNumber)}`;try{await navigator.clipboard.writeText(url);UI.toast('ACT link copied',url,'success')}catch{UI.toast('ACT link',url,'info')}});e.notificationsBtn.addEventListener('click',()=>{e.notificationDrawer.hidden=!e.notificationDrawer.hidden});e.closeDrawerBtn.addEventListener('click',()=>{e.notificationDrawer.hidden=true});e.notificationList.addEventListener('click',async ev=>{const open=ev.target.closest('[data-notification-open]');const dismiss=ev.target.closest('[data-notification-dismiss]');if(open)await openNotification(notificationById(open.dataset.notificationOpen));if(dismiss)await NotificationService.dismiss(dismiss.dataset.notificationDismiss)});
// Lazy-load account info on details toggle
const details=document.querySelector('.account-info-details');if(details)details.addEventListener('toggle',()=>{if(details.open){const x=selected();if(x&&!x.collapsibleInfo)loadAccountInfo(x.accountNumber)}});}
start();
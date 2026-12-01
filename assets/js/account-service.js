import{CONFIG}from'./config.js';
import{Dataverse}from'./dataverse-service.js';
const f=CONFIG.fields;
const clean=x=>x==null?'':String(x).trim();
const esc=s=>String(s??'').replace(/\\\\s+/g,' ').trim();
const date=x=>x?new Date(x):null;
const MV_FIELDS_AM=[f.amAccountNumber,f.amAccountName,f.amRep,f.amAction,f.amImportant,f.amBilling,f.amFollowup,f.amLastOrder,f.amEmail,f.amPhone,f.amNote].join(',');
const MV_FIELDS_CAD=[f.cadAccountNumber,f.cadAccountName,f.cadRep,f.cadAction,f.cadNote].join(',');
function normalizeAccount(r,source){
  const accountNumber=clean(r[f.amAccountNumber]||r[f.cadAccountNumber]);
  const accountName=clean(r[f.amAccountName]||r[f.cadAccountName])||'Unnamed account';
  const rep=clean(r[f.amRep]||r[f.cadRep]);
  const action=clean(r[f.amAction]||r[f.cadAction]);
  const note=clean(r[f.amNote]||r[f.cadNote]);
  const lastDate=date(r[f.amLastOrder]);
  return{id:accountNumber,accountNumber,accountName,rep,action,note,lastDate,hasHelp:/help/i.test(note),source,raw:r};
}
const FACT_FIELDS=[f.activityId,f.accountNumber,f.accountName,f.activityDate,f.activityType,f.action,f.actionMessage,f.note,f.managerNote,f.rep,f.accountRep,f.sourceType].join(',');
function normalizeActivity(r){return{id:r[f.activityId],etag:r['@odata.etag'],accountNumber:clean(r[f.accountNumber]),accountName:clean(r[f.accountName])||'Unnamed account',date:date(r[f.activityDate]),type:clean(r[f.activityType]),action:clean(r[f.action]),actionMessage:clean(r[f.actionMessage]),note:clean(r[f.note]),managerNote:clean(r[f.managerNote]),rep:clean(r[f.rep]||r[f.accountRep]),sourceType:clean(r[f.sourceType]),raw:r}}
export const AccountService={
  async loadAccounts(reps=[]){
    const arr=Array.isArray(reps)?reps:(reps instanceof Set?Array.from(reps):(reps?Object.values(reps):[]));
    const safeReps=[...new Set(arr.map(r=>clean(r)).filter(Boolean))];
    const queries=[];
    if(safeReps.length){
      for(const rep of safeReps){
        const qRep=esc(rep).replace(/'/g,"''");
        queries.push(Dataverse.all(`${CONFIG.entities.masonvilleAM}?$select=${MV_FIELDS_AM}&$filter=${f.amAccountNumber} ne null and ${f.amRep} eq '${qRep}' and statecode eq 0`).then(rows=>rows.map(r=>normalizeAccount(r,'AM'))).catch(()=>[]));
        queries.push(Dataverse.all(`${CONFIG.entities.masonvilleCadence}?$select=${MV_FIELDS_CAD}&$filter=${f.cadAccountNumber} ne null and ${f.cadRep} eq '${qRep}' and statecode eq 0`).then(rows=>rows.map(r=>normalizeAccount(r,'Cadence'))).catch(()=>[]));
      }
    }else{
      queries.push(Dataverse.all(`${CONFIG.entities.masonvilleAM}?$select=${MV_FIELDS_AM}&$filter=${f.amAccountNumber} ne null and statecode eq 0&$top=${CONFIG.loading?.maxStartupAccountRows||500}`).then(rows=>rows.map(r=>normalizeAccount(r,'AM'))).catch(()=>[]));
      queries.push(Dataverse.all(`${CONFIG.entities.masonvilleCadence}?$select=${MV_FIELDS_CAD}&$filter=${f.cadAccountNumber} ne null and statecode eq 0&$top=${CONFIG.loading?.maxStartupAccountRows||500}`).then(rows=>rows.map(r=>normalizeAccount(r,'Cadence'))).catch(()=>[]));
    }
    const results=await Promise.all(queries);
    return results.flat();
  },
  buildAccounts(items){
    const map=new Map();
    for(const a of items){
      let x=map.get(a.accountNumber);
      if(!x){x={id:a.accountNumber,accountNumber:a.accountNumber,accountName:a.accountName,rep:a.rep,action:a.action,lastDate:a.lastDate,hasHelp:a.hasHelp,activities:[],info:a.raw,source:a.source};map.set(a.accountNumber,x)}
      else{if(a.accountName&&x.accountName==='Unnamed account')x.accountName=a.accountName;if(a.date&&(!x.lastDate||a.date>x.lastDate))x.lastDate=a.date;if(a.hasHelp)x.hasHelp=true;if(!x.info)x.info=a.raw}
    }
    return[...map.values()].sort((a,b)=>(b.lastDate||0)-(a.lastDate||0));
  },
  async loadAccountActivities(accountNumber){
    const q=esc(accountNumber).replace(/'/g,"''");
    return Dataverse.all(`${CONFIG.entities.activity}?$select=${FACT_FIELDS}&$filter=${f.accountNumber} eq '${q}'&$orderby=${f.activityDate} desc&$top=${CONFIG.loading?.maxAccountRows||200}`).then(rows=>rows.map(normalizeActivity)).catch(()=>[]);
  },
  async loadAccountInfo(accountNumber){
    const q=esc(accountNumber).replace(/'/g,"''");
    const [amRows,cadRows]=await Promise.all([
      Dataverse.all(`${CONFIG.entities.masonvilleAM}?$select=${MV_FIELDS_AM}&$filter=${f.amAccountNumber} eq '${q}'&$top=1`).catch(()=>[]),
      Dataverse.all(`${CONFIG.entities.masonvilleCadence}?$select=${MV_FIELDS_CAD}&$filter=${f.cadAccountNumber} eq '${q}'&$top=1`).catch(()=>[]),
    ]);
    const r=amRows[0]||cadRows[0]||null;
    if(!r)return null;
    return{
      accountNumber:clean(r[f.amAccountNumber]||r[f.cadAccountNumber]),
      accountName:clean(r[f.amAccountName]||r[f.cadAccountName]),
      rep:clean(r[f.amRep]||r[f.cadRep]),
      action:clean(r[f.amAction]||r[f.cadAction]),
      important:clean(r[f.amImportant]),
      billing:clean(r[f.amBilling]),
      followup:clean(r[f.amFollowup]),
      lastOrder:clean(r[f.amLastOrder]),
      email:clean(r[f.amEmail]),
      phone:clean(r[f.amPhone]),
      note:clean(r[f.amNote]||r[f.cadNote]),
    };
  },
  async saveManagerNote(activity,message,{type='note'}){const value=type==='resolved'?`[Resolved] ${message}`:type==='help-response'?`[Help Response] ${message}`:message;await Dataverse.patch(`${CONFIG.entities.activity}(${activity.id})`,{[f.managerNote]:value},activity.etag||'*');return value}
};
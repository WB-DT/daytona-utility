import{CONFIG}from'./config.js';
import{Dataverse}from'./dataverse-service.js';
const f=CONFIG.fields;
const clean=x=>x==null?'':String(x).trim();
const esc=s=>String(s??'').replace(/\\\\s+/g,' ').trim();
const date=x=>x?new Date(x):null;
const MV_FIELDS_AM=[f.amId,f.amAccountNumber,f.amAccountName,f.amRep,f.amAction,f.amActionMessage,f.amAddress,f.amEmailLatest,f.amEmail,f.amFollowup,f.amManagerNotes,f.amNameLatest,f.amNameMost,f.amPhone,f.amImportant,f.amNote,f.amActionEmailSent].join(',');
const MV_FIELDS_CAD=[f.cadId,f.cadAccountNumber,f.cadAction,f.cadActionMessage,f.cadBillingAddress,f.cadAccountName,f.cadEmailLatest,f.cadEmail,f.cadManagerNotes,f.cadNameLatest,f.cadNameMost,f.cadPrimaryPhone,f.cadNote,f.cadRep,f.cadFollowup].join(',');
const MV_FIELDS_PROS=[f.prosId,f.prosAccountNumber,f.prosAccountRep,f.prosAccountName,f.prosAction,f.prosActionMessage,f.prosEmailLatest,f.prosEmailSentStatus,f.prosEmailSentTimestamp,f.prosImportant,f.prosManagerNotes,f.prosNameLatest,f.prosPhone,f.prosNote,f.prosRep,f.prosFollowup,f.prosAddress,f.prosIntro,f.prosModifiedOn,f.prosStateCode].join(',');
const MV_FIELDS_LB=[f.lbId,f.lbAccountName,f.lbAccountNumber,f.lbAccountRep,f.lbAction,f.lbActionEmailSent,f.lbActionMessage,f.lbAddress,f.lbAssignedRep,f.lbEmailLatest,f.lbEmailMost,f.lbNameLatest,f.lbNameMost,f.lbPhone,f.lbNote,f.lbIntro,f.lbManagerNotes,f.lbFollowup].join(',');
const MV_FIELDS_LEAD=[f.leadId,f.leadModifiedOn,f.leadStateCode,f.leadAccountNumber,f.leadAccountName,f.leadAddress,f.leadAssignedRep,f.leadEmailMost,f.leadNote,f.leadNameMost,f.leadPhone,f.leadQuote,f.leadLargeOpp,f.leadConvertedToAccount,f.leadAction,f.leadActionMessage,f.leadFollowup].join(',');
const FACT_FIELDS=[f.activityId,f.accountNumber,f.accountName,f.activityDate,f.activityType,f.action,f.actionMessage,f.note,f.managerNote,f.rep,f.accountRep,f.sourceType].join(',');

function g(r,...keys){for(const k of keys){const v=clean(r[k]);if(v)return v}return ''}

function normalizeAccount(r,source){
  const accountNumber=g(r,f.amAccountNumber,f.prosAccountNumber,f.lbAccountNumber,f.leadAccountNumber,f.cadAccountNumber);
  if(!accountNumber)return null;
  const accountName=g(r,f.amAccountName,f.prosAccountName,f.lbAccountName,f.leadAccountName,f.cadAccountName)||'Unnamed account';
  const rep=g(r,f.amRep,f.prosRep,f.lbAssignedRep,f.leadAssignedRep,f.cadRep);
  const action=g(r,f.amAction,f.prosAction,f.lbAction,f.leadAction,f.cadAction)||'No Action';
  const note=g(r,f.amNote,f.prosNote,f.lbNote,f.leadNote,f.cadNote);
  const important=g(r,f.amImportant,f.prosImportant);
  const address=g(r,f.amAddress,f.prosAddress,f.lbAddress,f.leadAddress,f.cadBillingAddress);
  const email=g(r,f.amEmail,f.lbEmailMost,f.leadEmailMost,f.cadEmail,f.amEmailLatest,f.prosEmailLatest,f.lbEmailLatest,f.cadEmailLatest,f.prosEmailLatest);
  const emailLatest=g(r,f.amEmailLatest,f.prosEmailLatest,f.lbEmailLatest,f.cadEmailLatest,f.amEmail,f.lbEmailMost,f.leadEmailMost,f.cadEmail);
  const phone=g(r,f.amPhone,f.prosPhone,f.lbPhone,f.leadPhone,f.cadPrimaryPhone);
  const nameLatest=g(r,f.amNameLatest,f.prosNameLatest,f.lbNameLatest,f.cadNameLatest);
  const nameMost=g(r,f.amNameMost,f.lbNameMost,f.leadNameMost,f.cadNameMost,f.amNameLatest,f.prosNameLatest,f.lbNameLatest,f.cadNameLatest);
  const managerNotes=g(r,f.amManagerNotes,f.prosManagerNotes,f.lbManagerNotes,f.cadManagerNotes);
  const followup=g(r,f.amFollowup,f.prosFollowup,f.lbFollowup,f.leadFollowup,f.cadFollowup);
  const actionMessage=g(r,f.amActionMessage,f.prosActionMessage,f.lbActionMessage,f.leadActionMessage,f.cadActionMessage);
  const accountRep=g(r,f.prosAccountRep,f.lbAccountRep,f.leadAssignedRep);
  const intro=g(r,f.prosIntro,f.lbIntro);
  const emailSentStatus=clean(r[f.prosEmailSentStatus]);
  const emailSentTimestamp=clean(r[f.prosEmailSentTimestamp]);
  const quote=clean(r[f.leadQuote]);
  const largeOpp=clean(r[f.leadLargeOpp]);
  const convertedToAccount=clean(r[f.leadConvertedToAccount]);
  const lastDate=date(r[f.amFollowup]||r[f.prosModifiedOn]||r[f.lbFollowup]||r[f.leadModifiedOn]||r[f.cadFollowup]);
  return{id:accountNumber,accountNumber,accountName,rep,action,note,important,address,email,emailLatest,phone,nameLatest,nameMost,managerNotes,followup,actionMessage,accountRep,intro,emailSentStatus,emailSentTimestamp,quote,largeOpp,convertedToAccount,lastDate,hasHelp:/help/i.test(note),source,raw:r};
}

function normalizeActivity(r){return{id:r[f.activityId],etag:r['@odata.etag'],accountNumber:clean(r[f.accountNumber]),accountName:clean(r[f.accountName])||'Unnamed account',date:date(r[f.activityDate]),type:clean(r[f.activityType]),action:clean(r[f.action]),actionMessage:clean(r[f.actionMessage]),note:clean(r[f.note]),managerNote:clean(r[f.managerNote]),rep:clean(r[f.rep]||r[f.accountRep]),sourceType:clean(r[f.sourceType]),raw:r}}

const PRIORITY={AM:0,Cadence:1,Prospecting:2,LB:3,Leads:4};

export const AccountService={
  async loadAccounts(reps=[]){
    const safeReps=[...new Set(Array.from(reps||[]).map(r=>clean(r)).filter(Boolean))];
    const queries=[];
    const mk=(entity,fields,filter,source)=>Dataverse.all(`${entity}?$select=${fields}&$filter=${filter}`).then(rows=>rows.map(r=>normalizeAccount(r,source)).filter(Boolean)).catch(()=>[]);
    if(safeReps.length){
      for(const rep of safeReps){
        const qRep=esc(rep).replace(/'/g,"''");
        queries.push(mk(CONFIG.entities.masonvilleAM,MV_FIELDS_AM,`${f.amAccountNumber} ne null and ${f.amRep} eq '${qRep}' and statecode eq 0`,'AM'));
        queries.push(mk(CONFIG.entities.masonvilleCadence,MV_FIELDS_CAD,`${f.cadAccountNumber} ne null and ${f.cadRep} eq '${qRep}' and statecode eq 0`,'Cadence'));
        queries.push(mk(CONFIG.entities.masonvilleProspecting,MV_FIELDS_PROS,`${f.prosAccountNumber} ne null and ${f.prosRep} eq '${qRep}' and statecode eq 0`,'Prospecting'));
        queries.push(mk(CONFIG.entities.masonvilleLB,MV_FIELDS_LB,`${f.lbAccountNumber} ne null and ${f.lbAssignedRep} eq '${qRep}' and statecode eq 0`,'LB'));
        queries.push(mk(CONFIG.entities.masonvilleLeads,MV_FIELDS_LEAD,`${f.leadAccountNumber} ne null and ${f.leadAssignedRep} eq '${qRep}' and statecode eq 0`,'Leads'));
      }
    }else{
      const top=CONFIG.loading?.maxStartupAccountRows||500;
      queries.push(Dataverse.all(`${CONFIG.entities.masonvilleAM}?$select=${MV_FIELDS_AM}&$filter=${f.amAccountNumber} ne null and statecode eq 0&$top=${top}`).then(rows=>rows.map(r=>normalizeAccount(r,'AM')).filter(Boolean)).catch(()=>[]));
      queries.push(Dataverse.all(`${CONFIG.entities.masonvilleCadence}?$select=${MV_FIELDS_CAD}&$filter=${f.cadAccountNumber} ne null and statecode eq 0&$top=${top}`).then(rows=>rows.map(r=>normalizeAccount(r,'Cadence')).filter(Boolean)).catch(()=>[]));
      queries.push(Dataverse.all(`${CONFIG.entities.masonvilleProspecting}?$select=${MV_FIELDS_PROS}&$filter=${f.prosAccountNumber} ne null and statecode eq 0&$top=${top}`).then(rows=>rows.map(r=>normalizeAccount(r,'Prospecting')).filter(Boolean)).catch(()=>[]));
      queries.push(Dataverse.all(`${CONFIG.entities.masonvilleLB}?$select=${MV_FIELDS_LB}&$filter=${f.lbAccountNumber} ne null and statecode eq 0&$top=${top}`).then(rows=>rows.map(r=>normalizeAccount(r,'LB')).filter(Boolean)).catch(()=>[]));
      queries.push(Dataverse.all(`${CONFIG.entities.masonvilleLeads}?$select=${MV_FIELDS_LEAD}&$filter=${f.leadAccountNumber} ne null and statecode eq 0&$top=${top}`).then(rows=>rows.map(r=>normalizeAccount(r,'Leads')).filter(Boolean)).catch(()=>[]));
    }
    const results=await Promise.all(queries);
    return results.flat();
  },
  buildAccounts(items){
    // Sort by priority so AM rows come first, then merge
    const sorted=[...items].sort((a,b)=>(PRIORITY[a.source]??9)-(PRIORITY[b.source]??9));
    const map=new Map();
    for(const a of sorted){
      const x=map.get(a.accountNumber);
      if(!x){
        map.set(a.accountNumber,{id:a.accountNumber,accountNumber:a.accountNumber,accountName:a.accountName,rep:a.rep,action:a.action,lastDate:a.lastDate,hasHelp:a.hasHelp,activities:[],info:a.raw,source:a.source,important:a.important,address:a.address,email:a.email,emailLatest:a.emailLatest,phone:a.phone,nameLatest:a.nameLatest,nameMost:a.nameMost,managerNotes:a.managerNotes,followup:a.followup,actionMessage:a.actionMessage,note:a.note,accountRep:a.accountRep,intro:a.intro,emailSentStatus:a.emailSentStatus,emailSentTimestamp:a.emailSentTimestamp,quote:a.quote,largeOpp:a.largeOpp,convertedToAccount:a.convertedToAccount});
      }else{
        // Fill only missing values, preserving higher-priority dataset
        if(a.accountName&&x.accountName==='Unnamed account')x.accountName=a.accountName;
        if(!x.rep&&a.rep)x.rep=a.rep;
        if(x.action==='No Action'&&a.action!=='No Action')x.action=a.action;
        if(!x.note&&a.note)x.note=a.note;
        if(!x.important&&a.important)x.important=a.important;
        if(!x.address&&a.address)x.address=a.address;
        if(!x.email&&a.email)x.email=a.email;
        if(!x.emailLatest&&a.emailLatest)x.emailLatest=a.emailLatest;
        if(!x.phone&&a.phone)x.phone=a.phone;
        if(!x.nameLatest&&a.nameLatest)x.nameLatest=a.nameLatest;
        if(!x.nameMost&&a.nameMost)x.nameMost=a.nameMost;
        if(!x.managerNotes&&a.managerNotes)x.managerNotes=a.managerNotes;
        if(!x.followup&&a.followup)x.followup=a.followup;
        if(!x.actionMessage&&a.actionMessage)x.actionMessage=a.actionMessage;
        if(!x.accountRep&&a.accountRep)x.accountRep=a.accountRep;
        if(!x.intro&&a.intro)x.intro=a.intro;
        if(!x.emailSentStatus&&a.emailSentStatus)x.emailSentStatus=a.emailSentStatus;
        if(!x.emailSentTimestamp&&a.emailSentTimestamp)x.emailSentTimestamp=a.emailSentTimestamp;
        if(!x.quote&&a.quote)x.quote=a.quote;
        if(!x.largeOpp&&a.largeOpp)x.largeOpp=a.largeOpp;
        if(!x.convertedToAccount&&a.convertedToAccount)x.convertedToAccount=a.convertedToAccount;
        if(a.lastDate&&(!x.lastDate||a.lastDate>x.lastDate))x.lastDate=a.lastDate;
        if(a.hasHelp)x.hasHelp=true;
        if(!x.info)x.info=a.raw;
      }
    }
    return[...map.values()].sort((a,b)=>(b.lastDate||0)-(a.lastDate||0));
  },
  async loadAccountActivities(accountNumber){
    const q=esc(accountNumber).replace(/'/g,"''");
    return Dataverse.all(`${CONFIG.entities.activity}?$select=${FACT_FIELDS}&$filter=${f.accountNumber} eq '${q}'&$orderby=${f.activityDate} desc&$top=${CONFIG.loading?.maxAccountRows||200}`).then(rows=>rows.map(normalizeActivity)).catch(()=>[]);
  },
  async loadAccountInfo(accountNumber){
    const q=esc(accountNumber).replace(/'/g,"''");
    const [amRows,cadRows,prosRows,lbRows,leadRows]=await Promise.all([
      Dataverse.all(`${CONFIG.entities.masonvilleAM}?$select=${MV_FIELDS_AM}&$filter=${f.amAccountNumber} eq '${q}'&$top=1`).catch(()=>[]),
      Dataverse.all(`${CONFIG.entities.masonvilleCadence}?$select=${MV_FIELDS_CAD}&$filter=${f.cadAccountNumber} eq '${q}'&$top=1`).catch(()=>[]),
      Dataverse.all(`${CONFIG.entities.masonvilleProspecting}?$select=${MV_FIELDS_PROS}&$filter=${f.prosAccountNumber} eq '${q}'&$top=1`).catch(()=>[]),
      Dataverse.all(`${CONFIG.entities.masonvilleLB}?$select=${MV_FIELDS_LB}&$filter=${f.lbAccountNumber} eq '${q}'&$top=1`).catch(()=>[]),
      Dataverse.all(`${CONFIG.entities.masonvilleLeads}?$select=${MV_FIELDS_LEAD}&$filter=${f.leadAccountNumber} eq '${q}'&$top=1`).catch(()=>[]),
    ]);
    const r=amRows[0]||cadRows[0]||prosRows[0]||lbRows[0]||leadRows[0];
    if(!r)return null;
    const g2=(...keys)=>{for(const k of keys){const v=clean(r[k]);if(v)return v}return ''};
    return{accountNumber:g2(f.amAccountNumber,f.cadAccountNumber,f.prosAccountNumber,f.lbAccountNumber,f.leadAccountNumber),accountName:g2(f.amAccountName,f.cadAccountName,f.prosAccountName,f.lbAccountName,f.leadAccountName),rep:g2(f.amRep,f.cadRep,f.prosRep,f.lbAssignedRep,f.leadAssignedRep),action:g2(f.amAction,f.cadAction,f.prosAction,f.lbAction,f.leadAction),actionMessage:g2(f.amActionMessage,f.cadActionMessage,f.prosActionMessage,f.lbActionMessage,f.leadActionMessage),address:g2(f.amAddress,f.prosAddress,f.lbAddress,f.leadAddress,f.cadBillingAddress),emailLatest:g2(f.amEmailLatest,f.prosEmailLatest,f.lbEmailLatest,f.cadEmailLatest,f.amEmail,f.lbEmailMost,f.leadEmailMost,f.cadEmail),email:g2(f.amEmail,f.lbEmailMost,f.leadEmailMost,f.cadEmail,f.amEmailLatest,f.prosEmailLatest,f.lbEmailLatest,f.cadEmailLatest),followup:g2(f.amFollowup,f.prosFollowup,f.lbFollowup,f.leadFollowup,f.cadFollowup),managerNotes:g2(f.amManagerNotes,f.prosManagerNotes,f.lbManagerNotes,f.cadManagerNotes),nameLatest:g2(f.amNameLatest,f.prosNameLatest,f.lbNameLatest,f.cadNameLatest),nameMost:g2(f.amNameMost,f.lbNameMost,f.leadNameMost,f.cadNameMost,f.amNameLatest,f.prosNameLatest,f.lbNameLatest,f.cadNameLatest),phone:g2(f.amPhone,f.prosPhone,f.lbPhone,f.leadPhone,f.cadPrimaryPhone),important:g2(f.amImportant,f.prosImportant),note:g2(f.amNote,f.prosNote,f.lbNote,f.leadNote,f.cadNote),actionEmailSent:g2(f.amActionEmailSent,f.lbActionEmailSent),billingAddress:clean(r[f.cadBillingAddress]),primaryPhone:clean(r[f.cadPrimaryPhone]),emailCadence:clean(r[f.cadEmail]),accountRep:g2(f.prosAccountRep,f.lbAccountRep,f.leadAssignedRep),intro:g2(f.prosIntro,f.lbIntro),emailSentStatus:clean(r[f.prosEmailSentStatus]),emailSentTimestamp:clean(r[f.prosEmailSentTimestamp]),quote:clean(r[f.leadQuote]),largeOpp:clean(r[f.leadLargeOpp]),convertedToAccount:clean(r[f.leadConvertedToAccount])};
  },
  async saveManagerNote(activity,message,{type='note'}){const value=type==='resolved'?`[Resolved] ${message}`:type==='help-response'?`[Help Response] ${message}`:message;await Dataverse.patch(`${CONFIG.entities.activity}(${activity.id})`,{[f.managerNote]:value},activity.etag||'*');return value}
};
// Add as an ES module to ACT after ACT's AuthService and Dataverse wrapper are available.
// Expected adapters: window.ACT_AUTH.getUser(), window.ACT_DV.get/post/patch(), and an ACT account navigation callback.
const ENTITY='cr714_actnotifications';
const STATUS={UNREAD:100000000,READ:100000001};
const TYPE={HELP_CREATED:100000000};
const ROLE={MANAGER:100000001};
const SOURCE={ACT:100000000};
const esc=s=>String(s||'').replace(/'/g,"''");
export async function createHelpRequestToast({accountNumber,activityId,repName,repEmail,managerName,managerEmail,message}){
  const now=new Date(),threadId=crypto.randomUUID();
  const payload={cr714_name:`Help request: ${accountNumber}`,cr714_type:TYPE.HELP_CREATED,cr714_title:`Help requested for ${accountNumber}`,cr714_message:message,cr714_accountnumber:accountNumber,cr714_actactivityid:activityId,cr714_senderemail:repEmail.toLowerCase(),cr714_sendername:repName,cr714_recipientemail:managerEmail.toLowerCase(),cr714_recipientname:managerName,cr714_recipientrole:ROLE.MANAGER,cr714_status:STATUS.UNREAD,cr714_actionroute:`#account=${encodeURIComponent(accountNumber)}`,cr714_correlationid:`${threadId}:issue`,cr714_payloadversion:1,cr714_priority:100000000,cr714_sourceapp:SOURCE.ACT,cr714_expireson:new Date(now.getTime()+30*864e5).toISOString(),cr714_threadid:threadId,cr714_threadstatus:100000000,cr714_openedon:now.toISOString(),cr714_lastresponseon:now.toISOString(),cr714_transcript:`[${now.toISOString()}] ${repName}: ${message}`};
  return window.ACT_DV.post(ENTITY,payload);
}
export async function pollActNotifications(){
  const user=(await window.ACT_AUTH.getUser()).username.toLowerCase(),now=new Date().toISOString();
  const filter=`cr714_recipientemail eq '${esc(user)}' and cr714_status eq ${STATUS.UNREAD} and (cr714_expireson eq null or cr714_expireson gt ${now})`;
  return window.ACT_DV.get(`${ENTITY}?$filter=${encodeURIComponent(filter)}&$orderby=createdon desc&$top=20`);
}
export async function markActNotificationRead(id){return window.ACT_DV.patch(`${ENTITY}(${id})`,{cr714_status:STATUS.READ,cr714_readon:new Date().toISOString()});}

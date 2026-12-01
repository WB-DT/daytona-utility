// Companion to the block inlined into ACTPrerelease.html (source: act-manager-notifications.html).
//
// ACTPrerelease.html installs window.ACTNotifications, window.ACT_AUTH and window.ACT_DV. When a build
// loads ACT's notifications separately, keep this module as the only caller of those adapters rather
// than re-declaring the payloads here.
//
// Expected adapters:
//   window.ACT_AUTH.getUser()            -> { name, username }
//   window.ACT_DV.get/post/patch(path, payload) -> Dataverse cr714_actnotifications
//   window.ACTNotifications.openAccount(accountNumber), .markRead(notification)
const ENTITY = 'cr714_actnotifications';
const STATUS = { UNREAD: 100000000, READ: 100000001 };
const TYPE = { HELP_CREATED: 100000000 };
const ROLE = { MANAGER: 100000001 };
const SOURCE = { ACT: 100000000 };
const esc = value => String(value || '').replace(/'/g, "''");

export async function createHelpRequestToast({ accountNumber, activityId, repName, repEmail, managerName, managerEmail, message }) {
    if (window.ACTNotifications?.createHelpNotification) {
        return window.ACTNotifications.createHelpNotification(window.currentSelectedRecord, message);
    }
    const now = new Date();
    const threadId = crypto.randomUUID();
    const payload = {
        cr714_name: `Help request: ${accountNumber}`,
        cr714_type: TYPE.HELP_CREATED,
        cr714_title: `Help requested for ${accountNumber}`,
        cr714_message: message,
        cr714_accountnumber: accountNumber,
        cr714_actactivityid: activityId,
        cr714_senderemail: String(repEmail).toLowerCase(),
        cr714_sendername: repName,
        cr714_recipientemail: String(managerEmail).toLowerCase(),
        cr714_recipientname: managerName,
        cr714_recipientrole: ROLE.MANAGER,
        cr714_status: STATUS.UNREAD,
        cr714_actionroute: `#account=${encodeURIComponent(accountNumber)}`,
        cr714_correlationid: `${threadId}:issue`,
        cr714_payloadversion: 1,
        cr714_priority: 100000000,
        cr714_sourceapp: SOURCE.ACT,
        cr714_expireson: new Date(now.getTime() + 30 * 864e5).toISOString(),
        cr714_threadid: threadId,
        cr714_threadstatus: 100000000,
        cr714_openedon: now.toISOString(),
        cr714_lastresponseon: now.toISOString(),
        cr714_transcript: `[${now.toISOString()}] ${repName}: ${message}`
    };
    return window.ACT_DV.post(ENTITY, payload);
}

export async function pollActNotifications() {
    const user = (await window.ACT_AUTH.getUser()).username.toLowerCase();
    const now = new Date().toISOString();
    const filter = `cr714_recipientemail eq '${esc(user)}' and cr714_status eq ${STATUS.UNREAD} and (cr714_expireson eq null or cr714_expireson gt ${now})`;
    return window.ACT_DV.get(`${ENTITY}?$filter=${encodeURIComponent(filter)}&$orderby=createdon desc&$top=20`);
}

export async function markActNotificationRead(id) {
    return window.ACT_DV.patch(`${ENTITY}(${id})`, { cr714_status: STATUS.READ, cr714_readon: new Date().toISOString() });
}

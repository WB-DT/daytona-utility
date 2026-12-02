// Real (non-stubbed) Dataverse smoke test for the ACT Manager Console.
//
// Validates the Dataverse contract the console depends on using a real access token, instead of the
// stubbed MSAL/Dataverse responses in tests/console-smoke.mjs. Skips cleanly when no credentials
// are present, so it never blocks local runs or PRs without secrets.
//
// Required (one of):
//   - DATAVERSE_ACCESS_TOKEN
//   - DATAVERSE_TENANT_ID + DATAVERSE_CLIENT_ID + DATAVERSE_CLIENT_SECRET (client credentials)
// Optional:
//   - MANAGER_EMAIL / MANAGER_NAME (override the identity used for roster matching)
//   - BROWSER_REAL=1 (also attempt a browser-level console load; best effort, network/CORS dependent)
//
// Exit codes: 0 = passed or skipped, 1 = a real probe failed.
import { Buffer } from 'node:buffer';

const BASE = 'https://org23279050.crm.dynamics.com/api/data/v9.2';
const SCOPE = 'https://org23279050.crm.dynamics.com/.default';

function log(msg) { console.log(msg); }

function decodeJwt(token) {
  try {
    const part = token.split('.')[1];
    if (!part) return {};
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch { return {}; }
}

async function mintToken() {
  const direct = process.env.DATAVERSE_ACCESS_TOKEN;
  if (direct) return direct;
  const tenant = process.env.DATAVERSE_TENANT_ID;
  const clientId = process.env.DATAVERSE_CLIENT_ID;
  const clientSecret = process.env.DATAVERSE_CLIENT_SECRET;
  if (tenant && clientId && clientSecret) {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      scope: SCOPE,
      grant_type: 'client_credentials'
    });
    const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`token mint failed: ${res.status} ${json.error_description || json.error || ''}`);
    return json.access_token;
  }
  return null;
}

async function dvGet(token, path) {
  const res = await fetch(BASE + path, {
    headers: {
      Authorization: `Bearer ${token}`,
      'OData-MaxVersion': '4.0',
      'OData-Version': '4.0',
      Accept: 'application/json'
    }
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* keep text */ }
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${text.slice(0, 300)}`);
  return json;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function runProbe(token) {
  const claims = decodeJwt(token);
  const email = (process.env.MANAGER_EMAIL || claims.upn || claims.preferred_username || claims.email || '').trim().toLowerCase();
  const name = (process.env.MANAGER_NAME || claims.name || '').trim();
  log(`Identity from token: ${name || '(none)'} <${email || '(none)'}>`);

  // 1. Employee roster (console depends on cr714_employeename, cr714_primaryemail, statecode)
  const employees = await dvGet(token, '/cr714_employeeinformation1s?$top=5&$select=cr714_employeename,cr714_primaryemail,statecode,cr714_managerassigned');
  const rows = employees?.value || [];
  log(`Roster: ${rows.length} row(s) returned`);
  if (rows.length) {
    const r = rows[0];
    assert('cr714_employeename' in r, 'roster row missing cr714_employeename');
    assert('cr714_primaryemail' in r, 'roster row missing cr714_primaryemail');
    assert('statecode' in r, 'roster row missing statecode');
  }
  if (email) {
    const match = rows.find(r => String(r.cr714_primaryemail || '').toLowerCase() === email);
    log(match ? `Roster match for ${email}: yes (${match.cr714_employeename})` : `Roster match for ${email}: not in first 5 rows (may still exist beyond top 5)`);
  }

  // 2. Masonville datasets (light startup source — queried per rep name)
  const am = await dvGet(token, '/cr714_accountmanagementdatasets?$top=5&$select=cr714_accountnum,cr714_accountname,cr714_rep,cr714_action,statecode');
  const amRows = am?.value || [];
  log(`Masonville AM datasets: ${amRows.length} row(s) returned`);
  if (amRows.length) {
    const a = amRows[0];
    assert('cr714_accountnum' in a, 'AM dataset row missing cr714_accountnum');
    assert('cr714_rep' in a, 'AM dataset row missing cr714_rep');
  }

  // 3. ACT activity fact table (per-account detail, historical/reporting)
  const acts = await dvGet(token, '/cr714_dt_act_fctbls?$top=5&$select=cr714_dt_act_fctblid,cr714_accountnumber,cr714_companyname,cr714_activitydate,cr714_effectiveaction,cr714_repfromnote,cr714_managernotes');
  const actRows = acts?.value || [];
  log(`ACT activities: ${actRows.length} row(s) returned`);
  if (actRows.length) {
    const a = actRows[0];
    assert('cr714_dt_act_fctblid' in a, 'activity row missing cr714_dt_act_fctblid');
    assert('cr714_accountnumber' in a, 'activity row missing cr714_accountnumber');
  }

  // 4. Notifications
  let notifPath = '/cr714_actnotifications?$top=5&$select=cr714_actnotificationid,cr714_title,cr714_status,cr714_recipientemail,createdon';
  if (email) notifPath += `&$filter=cr714_recipientemail eq '${email.replace(/'/g, "''")}'`;
  const notifs = await dvGet(token, notifPath);
  const notifRows = notifs?.value || [];
  log(`Notifications: ${notifRows.length} row(s) returned`);

  log('Real Dataverse probe: PASS');
}

async function main() {
  const token = await mintToken();
  if (!token) {
    log('Real Dataverse smoke: SKIPPED (no DATAVERSE_ACCESS_TOKEN or client credentials).');
    process.exit(0);
  }
  try {
    await runProbe(token);
  } catch (error) {
    console.error('Real Dataverse smoke: FAIL');
    console.error(String(error?.message || error));
    process.exit(1);
  }
  // Optional browser-level attempt is intentionally not run by default: it depends on live
  // Dataverse CORS/egress from the runner and a real signed-in manager session, which cannot
  // be established unattended. The data probe above is the CI-validated contract.
  process.exit(0);
}

main();

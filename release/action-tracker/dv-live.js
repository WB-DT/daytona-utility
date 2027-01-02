/* Live Dataverse data loader for the Action Tracker app.
   Auth pattern copied from the ACT app (bevlytiq-sales-hub/src/01-dataverse.js):
   Microsoft Entra ID via MSAL.js v2, scope <org>/user_impersonation.
   Source mapping copied from action-tracker-live PBI M queries. */
(function () {
  'use strict';

  const DATA_MODE = (new URLSearchParams(location.search).get('demo') === '1') ? 'demo' : 'live'; // 'live' | 'url' | 'demo'

  const DV = {
    org: 'https://org23279050.crm.dynamics.com',
    clientId: 'afe649b6-9c70-4b1a-8592-78588284c8ee',
    tenantId: '9a7c474b-f702-4ae4-a2f9-b72a1e117401',
    msalUrl: 'https://alcdn.msauth.net/browser/2.14.2/js/msal-browser.min.js',
    msalSri: 'sha384-ggh+EF1aSqm+Y4yvv2n17KpurNcZTeYtUZUvhPziElsstmIEubyEB6AIVpKLuZgr',
    exportUrl: '',
    exportToken: ''
  };
  DV.scope = DV.org + '/user_impersonation';
  DV.api = DV.org + '/api/data/v9.2';
  DV.authority = 'https://login.microsoftonline.com/' + DV.tenantId;
  DV.redirectUri = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ? (window.location.origin + '/')
    : 'https://WB-DT.github.io/daytona-utility/';

  const CONN = { msal: null, msalPromise: null, account: null, token: null };

  function ensureMsal() {
    if (window.msal && typeof window.msal.PublicClientApplication === 'function') {
      if (!CONN.msal) {
        CONN.msal = new window.msal.PublicClientApplication({
          auth: { clientId: DV.clientId, authority: DV.authority, redirectUri: DV.redirectUri },
          cache: { cacheLocation: 'localStorage', storeAuthStateInCookie: false }
        });
      }
      return Promise.resolve(CONN.msal);
    }
    if (CONN.msalPromise) return CONN.msalPromise;
    CONN.msalPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = DV.msalUrl;
      s.async = true;
      s.integrity = DV.msalSri;
      s.crossOrigin = 'anonymous';
      s.referrerPolicy = 'no-referrer';
      s.onload = () => {
        try {
          if (!CONN.msal) CONN.msal = new window.msal.PublicClientApplication({
            auth: { clientId: DV.clientId, authority: DV.authority, redirectUri: DV.redirectUri },
            cache: { cacheLocation: 'localStorage', storeAuthStateInCookie: false }
          });
          resolve(CONN.msal);
        } catch (e) { CONN.msalPromise = null; reject(e); }
      };
      s.onerror = () => { CONN.msalPromise = null; reject(new Error('Microsoft sign-in library could not load.')); };
      document.head.appendChild(s);
    });
    return CONN.msalPromise;
  }

  async function dvReady() {
    const msal = await ensureMsal();
    try {
      const result = await msal.handleRedirectPromise();
      if (result && result.account) {
        CONN.account = result.account;
        if (msal.setActiveAccount) msal.setActiveAccount(CONN.account);
      } else {
        const accts = msal.getAllAccounts ? msal.getAllAccounts() : [];
        CONN.account = accts.length ? accts[0] : null;
        if (CONN.account && msal.setActiveAccount) msal.setActiveAccount(CONN.account);
      }
    } catch (e) { CONN.account = null; }
    return CONN.account;
  }

  function dvSignInRedirect() {
    ensureMsal().then(msal => {
      msal.loginRedirect({ scopes: [DV.scope], authority: DV.authority, prompt: 'select_account', redirectUri: DV.redirectUri });
    }).catch(() => {});
  }

  async function dvSignIn() {
    const acct = await dvReady();
    if (acct) return acct;
    dvSignInRedirect();
    return null;
  }

  async function dvToken() {
    const msal = await ensureMsal();
    if (!CONN.account) {
      const accts = msal.getAllAccounts ? msal.getAllAccounts() : [];
      CONN.account = accts.length ? accts[0] : null;
      if (CONN.account && msal.setActiveAccount) msal.setActiveAccount(CONN.account);
    }
    if (!CONN.account) throw new Error('Sign in to Dataverse first.');
    const req = { scopes: [DV.scope], account: CONN.account, authority: DV.authority };
    try {
      const r = await msal.acquireTokenSilent(req);
      CONN.token = r.accessToken;
      return CONN.token;
    } catch (e) {
      const r = await msal.acquireTokenPopup(req);
      CONN.token = r.accessToken;
      return CONN.token;
    }
  }

  async function dvFetch(entitySet, query) {
    const token = await dvToken();
    const url = DV.api + '/' + entitySet + (query ? '?' + query : '');
    const res = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', Prefer: 'odata.include-annotations=*,odata.maxpagesize=5000' }
    });
    if (!res.ok) throw new Error('Dataverse ' + entitySet + ' returned ' + res.status);
    const json = await res.json();
    let rows = json.value || [];
    let next = json['@odata.nextLink'];
    while (next) {
      const r2 = await fetch(next, {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', Prefer: 'odata.include-annotations=*,odata.maxpagesize=5000' }
      });
      if (!r2.ok) throw new Error('Dataverse page returned ' + r2.status);
      const j2 = await r2.json();
      rows = rows.concat(j2.value || []);
      next = j2['@odata.nextLink'];
    }
    return rows;
  }

  function dvField(row, name) { return row == null ? '' : (row[name] == null ? '' : row[name]); }
  function dvFormatted(row, name) {
    const k = name + '@OData.Community.Display.V1.FormattedValue';
    const v = dvField(row, k);
    return v !== '' ? v : dvField(row, name);
  }

  const REP_ALIASES = {
    vanessaparette: 'vanessamclellan',
    ansleeerickson: 'ansleelaroche',
    daniellethiessen: 'daniellefleishel',
    joshuaemorywilliams: 'joshuawilliams'
  };

  function nameKey(value) {
    let key = String(value == null ? '' : value).trim().toLowerCase()
      .replace(/[\s\u00a0'\u2019\-.,_]/g, '')
      .replace(/(jr|sr)$/, '');
    if (key.includes('@')) key = key.split('@')[0];
    return REP_ALIASES[key] || key;
  }

  async function loadFromDataverse() {
    const now = new Date();
    const start = new Date(now.getFullYear() - 2, now.getMonth(), 1).toISOString();
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();

    const factSelect = 'cr714_dt_act_fctblid,createdon,_createdby_value,cr714_activitynaturalkey,cr714_accountnumber,cr714_accountrep,cr714_repfromnote,cr714_action,cr714_actionfromnotetag,cr714_effectiveaction,cr714_activitydate,cr714_activitytype,cr714_isemailactivity,cr714_emailstatus,cr714_sourcerecordid,cr714_sourcetable,cr714_sourcetype,cr714_notetext,cr714_recordstatus';
    const factFilter = "createdon ge " + start + " and createdon lt " + end;
    const factRows = await dvFetch('cr714_dt_act_fctbls',
      "$select=" + encodeURIComponent(factSelect) + "&$filter=" + encodeURIComponent(factFilter) + "&$orderby=createdon asc");
    const facts = factRows.map(r => ({
      FactRecordID: String(dvField(r, 'cr714_dt_act_fctblid')).toLowerCase().trim(),
      FactCreatedOn: dvField(r, 'createdon'),
      FactCreatedBy: dvFormatted(r, '_createdby_value') || dvField(r, '_createdby_value'),
      ActivityNaturalKey: dvField(r, 'cr714_activitynaturalkey'),
      AccountNumber: dvField(r, 'cr714_accountnumber'),
      AccountRep: dvField(r, 'cr714_accountrep'),
      RepFromNote: dvField(r, 'cr714_repfromnote'),
      FactAction: dvField(r, 'cr714_action'),
      FactActionFromNoteTag: dvField(r, 'cr714_actionfromnotetag'),
      FactEffectiveAction: dvField(r, 'cr714_effectiveaction'),
      FactActivityDate: dvField(r, 'cr714_activitydate'),
      ActivityType: dvField(r, 'cr714_activitytype'),
      IsEmailActivityRaw: dvField(r, 'cr714_isemailactivity'),
      EmailStatus: dvField(r, 'cr714_emailstatus'),
      SourceRecordID: dvField(r, 'cr714_sourcerecordid'),
      SourceTable: dvField(r, 'cr714_sourcetable'),
      SourceType: dvField(r, 'cr714_sourcetype'),
      RecordStatus: dvField(r, 'cr714_recordstatus'),
      FactNoteText: dvField(r, 'cr714_notetext')
    }));

    const ws = new Date(now.getFullYear(), now.getMonth(), 1);
    const we = new Date(now.getFullYear(), now.getMonth() + 3, 1);
    const facts3Month = facts.filter(f => {
      const d = f.FactActivityDate ? new Date(f.FactActivityDate) : null;
      return d && d >= ws && d < we;
    }).map(f => Object.assign({}, f, { HorizonMonth: (f.FactActivityDate || '').slice(0, 7) }));

    const auditFilter = "createdon ge " + start + " and createdon lt " + end + " and objecttypecode eq 'cr714_dt_act_fctbl' and (action eq 1 or action eq 2)";
    const auditSelect = 'auditid,createdon,action,operation,objecttypecode,_objectid_value,_userid_value,changedata';
    const auditRows = await dvFetch('audits',
      "$select=" + encodeURIComponent(auditSelect) + "&$filter=" + encodeURIComponent(auditFilter) + "&$orderby=createdon asc");
    const audits = auditRows.map(r => ({
      auditid: dvField(r, 'auditid'),
      FactRecordID: String(dvField(r, '_objectid_value')).toLowerCase().trim(),
      createdon: dvField(r, 'createdon'),
      action: Number(dvField(r, 'action')) || 0,
      operation: Number(dvField(r, 'operation')) || 0,
      AuditUser: dvFormatted(r, '_userid_value') || dvField(r, '_userid_value') || 'Unknown',
      changedata: dvField(r, 'changedata')
    })).filter(a => a.FactRecordID);

    const FIELDS = ['cr714_action', 'cr714_actionfromnotetag', 'cr714_effectiveaction'];
    const auditChanges = [];
    for (const a of audits) {
      let parsed = null;
      try { parsed = typeof a.changedata === 'string' ? JSON.parse(a.changedata) : a.changedata; } catch (e) { parsed = null; }
      const attrs = parsed && (parsed.changedAttributes || parsed.ChangedAttributes || parsed.attributes) || [];
      for (const attr of attrs) {
        const name = attr.attributeName || attr.AttributeName || attr.logicalName || '';
        if (!FIELDS.includes(name)) continue;
        auditChanges.push({
          auditid: a.auditid,
          FactRecordID: a.FactRecordID,
          createdon: a.createdon,
          AuditUser: a.AuditUser,
          Field: name,
          OldValue: attr.oldValue != null ? String(attr.oldValue) : (attr.OldValue != null ? String(attr.OldValue) : ''),
          NewValue: attr.newValue != null ? String(attr.newValue) : (attr.NewValue != null ? String(attr.NewValue) : '')
        });
      }
    }

    let org = [];
    try {
      const orgRows = await dvFetch('cr714_employeeinformation1s', '');
      const suffix = '@OData.Community.Display.V1.FormattedValue';
      const pick = (cols, cands) => cands.find(c => cols.includes(c)) || null;
      const cols = orgRows.length ? Object.keys(orgRows[0]) : [];
      const repCol = pick(cols, ['cr714_employeename' + suffix, 'cr714_employeename', 'fullname' + suffix, 'fullname', 'name', 'cr714_name']);
      const mgrCol = pick(cols, ['cr714_managerassigned' + suffix, 'cr714_managerassigned', 'cr714_manager' + suffix, 'cr714_manager', 'manager' + suffix, 'manager']);
      const supCol = pick(cols, ['cr714_supervisors' + suffix, 'cr714_supervisors', 'supervisors' + suffix, 'supervisors']);
      const srCol = pick(cols, ['cr714_srmanager' + suffix, 'cr714_srmanager', 'cr714_senior_manager' + suffix, 'cr714_senior_manager', 'cr714_srmanagerassigned' + suffix, 'cr714_srmanagerassigned']);
      const deptCol = pick(cols, ['cr714_department' + suffix, 'cr714_department', 'cr714_departmentname' + suffix, 'cr714_departmentname', 'department' + suffix, 'department']);
      const val = (row, col) => col ? String(dvField(row, col) || '').trim() : '';
      const isReal = v => {
        const s = String(v || '').trim().toLowerCase();
        return s !== '' && !['unassigned', 'needs update', 'n/a', 'na', 'none', 'unknown'].includes(s);
      };
      org = orgRows.map(r => {
        const mgr = val(r, mgrCol);
        const sup = val(r, supCol);
        const sr = val(r, srCol);
        const manager = isReal(mgr) ? mgr : (isReal(sup) ? sup : (isReal(sr) ? sr : 'Unassigned'));
        return {
          Rep: val(r, repCol),
          Manager: manager,
          'SR Manager': isReal(sr) ? sr : 'Unassigned',
          Department: val(r, deptCol) || 'Unassigned'
        };
      }).filter(o => o.Rep);
    } catch (e) { org = []; }

    const orgByKey = new Map();
    for (const row of org) {
      const key = nameKey(row.Rep);
      if (key && !orgByKey.has(key)) orgByKey.set(key, row);
    }
    for (const list of [facts, facts3Month]) {
      for (const row of list) {
        const hit = orgByKey.get(nameKey(row.AccountRep));
        if (hit) row.AccountRep = hit.Rep;
      }
    }

    return {
      org, facts, facts3Month, audits, auditChanges,
      meta: { generatedAt: new Date().toISOString(), label: 'LIVE DATA FROM DATAVERSE', windowStart: start.slice(0, 10), windowEnd: end.slice(0, 10), sourceNote: 'Loaded live from Dataverse org ' + DV.org + ' via MSAL sign-in.' }
    };
  }

  async function loadFromUrl(url, token) {
    const headers = {};
    if (token) headers['Authorization'] = 'Bearer ' + token;
    const res = await fetch(url, { cache: 'no-store', headers });
    if (!res.ok) throw new Error('data returned ' + res.status + ' from ' + url);
    return await res.json();
  }

  async function loadDemo() {
    const res = await fetch('test-data.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('test data returned ' + res.status);
    return await res.json();
  }

  window.DV = DV;
  window.DATA_MODE = DATA_MODE;
  window.AT = { ensureMsal, dvReady, dvSignIn, dvSignInRedirect, dvToken, dvFetch, loadFromDataverse, loadFromUrl, loadDemo, CONN };
})();

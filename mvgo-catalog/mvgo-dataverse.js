/* Live Dataverse loader for MVGO Catalog Counts.
   Maps the real Dataverse tables (cr714_dt_act_fctbl + cr714_mvgocatalogrequestdata)
   plus Employee Information into the combined row schema the page expects.
   Auth pattern copied from dv-live.js (MSAL.js v2). */
(function () {
  'use strict';

  const DATA_MODE = (new URLSearchParams(location.search).get('demo') === '1') ? 'demo' : 'live';

  const DV = {
    org: 'https://org23279050.crm.dynamics.com',
    clientId: 'afe649b6-9c70-4b1a-8592-78588284c8ee',
    tenantId: '9a7c474b-f702-4ae4-a2f9-b72a1e117401',
    msalUrl: 'https://alcdn.msauth.net/browser/2.14.2/js/msal-browser.min.js',
    msalSri: 'sha384-ggh+EF1aSqm+Y4yvv2n17KpurNcZTeYtUZUvhPziElsstmIEubyEB6AIVpKLuZgr'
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

  async function dvFetch(entitySet, query, opts) {
    const options = opts || {};
    const maxPages = options.maxPages || 0;   // 0 = no page limit
    const timeoutMs = options.timeoutMs || 0;  // 0 = no timeout
    const token = await dvToken();
    const url = DV.api + '/' + entitySet + (query ? '?' + query : '');
    const started = Date.now();
    const timedOut = () => timeoutMs > 0 && (Date.now() - started) > timeoutMs;
    const res = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', Prefer: 'odata.include-annotations=*,odata.maxpagesize=5000' }
    });
    if (!res.ok) throw new Error('Dataverse ' + entitySet + ' returned ' + res.status);
    const json = await res.json();
    let rows = json.value || [];
    let next = json['@odata.nextLink'];
    let pages = 1;
    while (next) {
      if ((maxPages > 0 && pages >= maxPages) || timedOut()) {
        return { rows: rows, truncated: true, pages: pages };
      }
      const r2 = await fetch(next, {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', Prefer: 'odata.include-annotations=*,odata.maxpagesize=5000' }
      });
      if (!r2.ok) throw new Error('Dataverse page returned ' + r2.status);
      const j2 = await r2.json();
      rows = rows.concat(j2.value || []);
      next = j2['@odata.nextLink'];
      pages += 1;
    }
    return { rows: rows, truncated: false, pages: pages };
  }

  function dvField(row, name) { return row == null ? '' : (row[name] == null ? '' : row[name]); }
  function dvFormatted(row, name) {
    const k = name + '@OData.Community.Display.V1.FormattedValue';
    const v = dvField(row, k);
    return v !== '' ? v : dvField(row, name);
  }
  function isoDate(v) {
    if (!v) return '';
    const s = String(v);
    return s.length >= 10 ? s.slice(0, 10) : s;
  }

  async function loadEmployeeMap() {
    const map = new Map();
    try {
      const res = await dvFetch('cr714_employeeinformation1s', '');
      const rows = res.rows || [];
      for (const r of rows) {
        const name = String(dvFormatted(r, 'cr714_employeename') || dvField(r, 'cr714_employeename') || '').trim();
        if (!name) continue;
        const managerAssigned = String(dvFormatted(r, 'cr714_managerassigned') || dvField(r, 'cr714_managerassigned') || '').trim();
        const supervisors = String(dvField(r, 'cr714_supervisors') || '').trim();
        const srManager = String(dvField(r, 'cr714_srmanager') || '').trim();
        const manager = managerAssigned || supervisors || srManager || 'Unassigned';
        const department = String(dvFormatted(r, 'cr714_department') || dvField(r, 'cr714_departmentname') || dvField(r, 'cr714_department') || '').trim() || 'Unassigned';
        const branch = String(dvFormatted(r, 'cr714_location') || dvField(r, 'cr714_locationname') || dvField(r, 'cr714_location') || '').trim() || 'Unassigned';
        map.set(name.toLowerCase(), { Manager: manager, Department: department, Branch: branch });
      }
    } catch (e) { /* leave map empty; rows still load */ }
    return map;
  }

  async function loadFactRows(empMap) {
    const select = [
      'cr714_sourcerecordid','cr714_activitydate','cr714_activitydateonly','cr714_repfromnote',
      'cr714_accountrep','cr714_activitytype','cr714_sourcetype','cr714_action','cr714_effectiveaction',
      'cr714_effectiveopportunitytype','cr714_companyname','cr714_accountnumber','cr714_contactname',
      'cr714_notetext','cr714_actionmessage','cr714_recordstatus','cr714_sourcetable'
    ].join(',');
    // Match the Power BI model filter: keep MVGO/Catalog activity rows only.
    // Server-side filter (contains ActivityType "MVGO" or "Catalog").
    const filter = "contains(cr714_activitytype,'MVGO') or contains(cr714_activitytype,'Catalog')";
    const res = await dvFetch('cr714_dt_act_fctbls',
      '$select=' + encodeURIComponent(select) + '&$filter=' + encodeURIComponent(filter) + '&$orderby=cr714_activitydate desc',
      { maxPages: 20, timeoutMs: 90000 });
    const rows = res.rows || [];
    const actWarning = res.truncated ? ('ACT load stopped early (page limit or 90s timeout). Showing ' + rows.length + ' rows.') : '';
    return { warning: actWarning, rows: rows.map(r => {
      const repRaw = String(dvField(r, 'cr714_repfromnote') || dvField(r, 'cr714_accountrep') || '').trim();
      const rep = repRaw || 'Unassigned';
      const info = empMap.get(rep.toLowerCase()) || { Manager: 'Unassigned', Department: 'Unassigned', Branch: 'Unassigned' };
      const eventDt = dvField(r, 'cr714_activitydate');
      const eventDate = dvField(r, 'cr714_activitydateonly');
      return {
        Dataset: 'ACT Catalog Activity',
        RecordID: dvField(r, 'cr714_sourcerecordid'),
        EventDateTime: eventDt,
        EventDate: isoDate(eventDate || eventDt),
        Rep: rep,
        Manager: info.Manager,
        Department: info.Department,
        Branch: info.Branch,
        ActivityType: dvField(r, 'cr714_activitytype') || 'Unspecified',
        SourceType: dvField(r, 'cr714_sourcetype'),
        Action: dvField(r, 'cr714_action'),
        EffectiveAction: dvField(r, 'cr714_effectiveaction'),
        Category: dvField(r, 'cr714_effectiveopportunitytype'),
        Concern: '',
        Company: dvField(r, 'cr714_companyname'),
        AccountNumber: dvField(r, 'cr714_accountnumber'),
        ContactName: dvField(r, 'cr714_contactname'),
        Notes: dvField(r, 'cr714_notetext'),
        ActionMessage: dvField(r, 'cr714_actionmessage'),
        Status: dvField(r, 'cr714_recordstatus'),
        SourceTable: dvField(r, 'cr714_sourcetable') || 'Fact Table - ACT Catalogs'
      };
    }) };
  }

  async function loadManualRows(empMap) {
    const select = [
      'cr714_mvgocatalogrequestdataid','cr714_starttime','cr714_name','cr714_requestedaction',
      'cr714_categoryopportunitycatalog','cr714_concern','cr714_companyname','cr714_customeraccountnumber',
      'cr714_contactname','cr714_callinstructionsnotes','statecode','statuscode'
    ].join(',');
    const res = await dvFetch('cr714_mvgocatalogrequestdatas',
      '$select=' + encodeURIComponent(select) + '&$orderby=cr714_starttime desc');
    const rows = res.rows || [];
    return rows.map(r => {
      const rep = String(dvField(r, 'cr714_name') || '').trim() || 'Unassigned';
      const info = empMap.get(rep.toLowerCase()) || { Manager: 'Unassigned', Department: 'Unassigned', Branch: 'Unassigned' };
      const eventDt = dvField(r, 'cr714_starttime');
      return {
        Dataset: 'Manual Catalog Request',
        RecordID: dvField(r, 'cr714_mvgocatalogrequestdataid'),
        EventDateTime: eventDt,
        EventDate: isoDate(eventDt),
        Rep: rep,
        Manager: info.Manager,
        Department: info.Department,
        Branch: info.Branch,
        ActivityType: 'Manual Catalog Request',
        SourceType: 'Manual Catalog',
        Action: dvField(r, 'cr714_requestedaction'),
        EffectiveAction: dvField(r, 'cr714_requestedaction'),
        Category: dvField(r, 'cr714_categoryopportunitycatalog'),
        Concern: dvField(r, 'cr714_concern'),
        Company: dvField(r, 'cr714_companyname'),
        AccountNumber: dvField(r, 'cr714_customeraccountnumber'),
        ContactName: dvField(r, 'cr714_contactname'),
        Notes: dvField(r, 'cr714_callinstructionsnotes'),
        ActionMessage: '',
        Status: dvFormatted(r, 'statecode') || dvFormatted(r, 'statuscode'),
        SourceTable: 'Manual Catalog Dataset'
      };
    });
  }

  async function loadDemo() {
    const res = await fetch('test-data.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('test data returned ' + res.status);
    const data = await res.json();
    return data;
  }

  async function loadMVGOData() {
    if (DATA_MODE === 'demo') {
      const data = await loadDemo();
      data.meta = data.meta || { sourceNote: 'Demo data from test-data.json' };
      data.meta.sourceNote = data.meta.sourceNote || 'Demo data from test-data.json';
      return data;
    }
    const acct = await dvReady();
    if (!acct) { dvSignInRedirect(); throw new Error('Sign in required; redirecting to Microsoft sign-in.'); }
    const empMap = await loadEmployeeMap();
    const [factRes, manualRes] = await Promise.allSettled([loadFactRows(empMap), loadManualRows(empMap)]);
    const factOut = factRes.status === 'fulfilled' ? factRes.value : { rows: [], warning: '' };
    const factRows = Array.isArray(factOut) ? factOut : (factOut.rows || []);
    const factWarning = Array.isArray(factOut) ? '' : (factOut.warning || '');
    const manualRows = manualRes.status === 'fulfilled' ? manualRes.value : [];
    const errors = [factRes, manualRes].filter(r => r.status === 'rejected').map(r => (r.reason && r.reason.message) ? r.reason.message : String(r.reason));
    if (factWarning) errors.push(factWarning);
    const rows = factRows.concat(manualRows);
    if (!rows.length && errors.length) throw new Error(errors.join(' | '));
    rows.sort((a, b) => String(b.EventDateTime || '').localeCompare(String(a.EventDateTime || '')));
    const sourceNote = 'LIVE DATA FROM DATAVERSE (cr714_dt_act_fctbl + cr714_mvgocatalogrequestdata) — ' + factRows.length + ' ACT rows, ' + manualRows.length + ' manual rows' + (errors.length ? ' | Warning: ' + errors.join(' | ') : '');
    return {
      generatedAt: new Date().toISOString(),
      entity: 'MVGO Catalog Combined',
      columns: Object.keys(rows[0] || {}),
      rowCount: rows.length,
      rows: rows,
      meta: { generatedAt: new Date().toISOString(), rowCount: rows.length, sourceNote: sourceNote }
    };
  }

  window.DV = DV;
  window.DATA_MODE = DATA_MODE;
  window.loadMVGOData = loadMVGOData;
})();

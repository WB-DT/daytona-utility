// Local App Shelf only: bypass Microsoft sign-in and serve local test data.
// Injected by tools/local_apps_server.mjs into app HTML on 127.0.0.1:4440.
// It never runs on GitHub Pages or any non-shelf origin.
(function () {
  'use strict';

  const path = location.pathname;
  let decodedPath = path;
  try { decodedPath = decodeURIComponent(path); } catch (_) {}
  const onShelf = /^\/(?:live|package\/[^/]+|snapshot|redacted|action-tracker|reporting-suite)\//.test(path);
  if (!onShelf) return;

  const isACT = /\/ACT(?:Prerelease|DemoMode)?\.html$|\/REDACTED\.html$/i.test(decodedPath);
  const isManager = /\/Managers ?Console\.html$/i.test(decodedPath);
  const isPortal = /\/(?:index|PerformanceReviewPortal)\.html$/i.test(decodedPath);
  const isActionTracker = /^\/action-tracker\//.test(decodedPath);
  const isReportingSuite = /^\/reporting-suite\//.test(decodedPath);
  if (!isACT && !isManager && !isPortal && !isActionTracker && !isReportingSuite) return;

  window.__LOCAL_APP_BYPASS__ = true;
  document.documentElement.dataset.localMode = 'local-test-data';
  // Action Tracker and Reporting Suite are self-contained local report demos with no MSAL or Dataverse calls.
  if (isActionTracker || isReportingSuite) return;

  const nativeFetch = window.fetch.bind(window);
  const shelfConfig = window.__LOCAL_SHELF_CONFIG__ || {};
  const actConfig = shelfConfig.act || {};
  const managerConfig = shelfConfig.manager || {};
  const REP = isACT ? (actConfig.rep || 'Test Rep') : (managerConfig.rep || 'Test Manager');
  const USERNAME = isACT ? (actConfig.username || 'test.rep@example.com') : ((managerConfig.account && managerConfig.account.username) || 'manager@company.com');
  const TENANT_ID = '9a7c474b-f702-4ae4-a2f9-b72a1e117401';

  function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body === undefined ? {} : body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    });
  }

  function emptyResponse(status = 204) {
    return new Response(null, { status });
  }

  function makeAccount(name, username, extra) {
    const overrides = extra || {};
    const homeAccountId = overrides.homeAccountId || 'local-shelf-account';
    return {
      ...overrides,
      name,
      username,
      tenantId: TENANT_ID,
      environment: 'login.windows.net',
      homeAccountId,
      localAccountId: overrides.localAccountId || homeAccountId,
      idTokenClaims: {
        ...(overrides.idTokenClaims || {}),
        name,
        preferred_username: username,
        oid: '00000000-0000-0000-0000-000000000001',
        tid: TENANT_ID
      }
    };
  }

  function installFakeMsal(account) {
    const token = () => ({
      accessToken: 'local-shelf-token',
      account,
      expiresOn: new Date(Date.now() + 3600 * 1000),
      scopes: ['User.Read'],
      idTokenClaims: account.idTokenClaims
    });
    class PublicClientApplication {
      constructor() { this.activeAccount = account; }
      handleRedirectPromise() { return Promise.resolve({ account, accessToken: token().accessToken, idTokenClaims: account.idTokenClaims }); }
      getActiveAccount() { return this.activeAccount || account; }
      getAllAccounts() { return [account]; }
      setActiveAccount(next) { this.activeAccount = next || account; }
      acquireTokenSilent() { return Promise.resolve(token()); }
      acquireTokenPopup() { return Promise.resolve(token()); }
      loginPopup() { return Promise.resolve({ account, accessToken: token().accessToken }); }
      loginRedirect() { return Promise.resolve(); }
      logoutPopup() { return Promise.resolve(); }
      logoutRedirect() { return Promise.resolve(); }
      addEventCallback() { return 'local-shelf'; }
      removeEventCallback() {}
      enableAccountStorageEvents() {}
      disableAccountStorageEvents() {}
      clearCache() { return Promise.resolve(); }
      getLogger() {
        const noop = () => {};
        return { verbose: noop, info: noop, warning: noop, error: noop };
      }
    }
    const fake = {
      PublicClientApplication,
      EventType: { LOGIN_SUCCESS: 'msal:loginSuccess', ACQUIRE_TOKEN_SUCCESS: 'msal:acquireTokenSuccess' },
      LogLevel: { Error: 0, Warning: 1, Info: 2, Verbose: 3 },
      BrowserCacheLocation: { LocalStorage: 'localStorage', SessionStorage: 'sessionStorage', Memory: 'memory' },
      InteractionRequiredAuthError: class InteractionRequiredAuthError extends Error {
        constructor(message) { super(message); this.name = 'InteractionRequiredAuthError'; this.errorCode = 'interaction_required'; }
      },
      AuthError: class AuthError extends Error {},
      ServerError: class ServerError extends Error {}
    };
    try {
      Object.defineProperty(window, 'msal', { configurable: true, enumerable: true, get: () => fake, set: () => {} });
    } catch (_) {
      try { window.msal = fake; } catch (_) {}
    }
  }

  function parseRequestUrl(input) {
    const raw = typeof input === 'string' ? input : (input && input.url) || '';
    try { return new URL(raw, location.href); } catch (_) { return null; }
  }

  function requestMethod(input, init) {
    return String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
  }

  function tokenizeFilter(filter) {
    const tokens = [];
    let index = 0;
    while (index < filter.length) {
      const ch = filter[index];
      if (/\s/.test(ch)) { index += 1; continue; }
      if (ch === '(' || ch === ')') { tokens.push({ type: 'paren', value: ch }); index += 1; continue; }
      if (ch === "'") {
        let value = '';
        let cursor = index + 1;
        while (cursor < filter.length) {
          if (filter[cursor] === "'") {
            if (filter[cursor + 1] === "'") { value += "'"; cursor += 2; continue; }
            break;
          }
          value += filter[cursor];
          cursor += 1;
        }
        tokens.push({ type: 'string', value });
        index = cursor + 1;
        continue;
      }
      let cursor = index;
      while (cursor < filter.length && !/[\s()']/.test(filter[cursor])) cursor += 1;
      const word = filter.slice(index, cursor);
      index = cursor;
      const lower = word.toLowerCase();
      if (['and', 'or', 'eq', 'ne', 'gt', 'ge', 'lt', 'le'].includes(lower)) tokens.push({ type: 'op', value: lower });
      else if (/^-?\d+(?:\.\d+)?$/.test(word)) tokens.push({ type: 'number', value: Number(word) });
      else if (lower === 'null') tokens.push({ type: 'null', value: null });
      else tokens.push({ type: 'field', value: word });
    }
    return tokens;
  }

  function filterRows(rows, rawFilter) {
    if (!rawFilter) return rows;
    let filter = rawFilter;
    try { filter = decodeURIComponent(filter); } catch (_) {}
    try {
      const tokens = tokenizeFilter(filter);
      let position = 0;
      const peek = () => tokens[position];
      const parseComparison = () => {
        const fieldToken = tokens[position++];
        const operator = tokens[position++]?.value;
        const valueToken = tokens[position++];
        if (!fieldToken || fieldToken.type !== 'field' || !operator || !valueToken) throw new Error('unsupported filter');
        const field = fieldToken.value;
        const expected = valueToken.type === 'null' ? null : valueToken.value;
        return row => {
          const actual = row ? row[field] : undefined;
          const actualText = String(actual ?? '').trim().toLowerCase();
          const expectedText = String(expected ?? '').trim().toLowerCase();
          if (operator === 'eq') {
            if (expected === null) return actual === null || actual === undefined || actual === '';
            return actualText === expectedText;
          }
          if (operator === 'ne') {
            if (expected === null) return !(actual === null || actual === undefined || actual === '');
            return actualText !== expectedText;
          }
          const left = Number(actual);
          const right = Number(expected);
          if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
          if (operator === 'gt') return left > right;
          if (operator === 'ge') return left >= right;
          if (operator === 'lt') return left < right;
          if (operator === 'le') return left <= right;
          return false;
        };
      };
      const parsePrimary = () => {
        if (peek()?.type === 'paren' && peek().value === '(') {
          position += 1;
          const expression = parseOr();
          if (peek()?.type === 'paren' && peek().value === ')') position += 1;
          return expression;
        }
        return parseComparison();
      };
      const parseAnd = () => {
        let left = parsePrimary();
        while (peek()?.type === 'op' && peek().value === 'and') {
          position += 1;
          const right = parsePrimary();
          const previous = left;
          left = row => previous(row) && right(row);
        }
        return left;
      };
      const parseOr = () => {
        let left = parseAnd();
        while (peek()?.type === 'op' && peek().value === 'or') {
          position += 1;
          const right = parseAnd();
          const previous = left;
          left = row => previous(row) || right(row);
        }
        return left;
      };
      const expression = parseOr();
      if (position !== tokens.length) return rows;
      return rows.filter(expression);
    } catch (_) {
      return rows;
    }
  }

  if (isACT) {
    try {
      const now = new Date();
      const pad = value => String(value).padStart(2, '0');
      localStorage.setItem('act.auth.freshLoginDate.v1', `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
    } catch (_) {}
    installFakeMsal(makeAccount(REP, USERNAME));
    let fixturePromise = null;
    const getFixture = () => {
      if (!fixturePromise) {
        fixturePromise = nativeFetch('/__local/mock-data.json', { cache: 'no-store' })
          .then(response => response.ok ? response.json() : {})
          .catch(() => ({}));
      }
      return fixturePromise;
    };
    window.fetch = function localActFetch(input, init) {
      const url = parseRequestUrl(input);
      if (!url) return nativeFetch(input, init);
      const host = url.hostname.toLowerCase();
      if (host.endsWith('crm.dynamics.com')) {
        const method = requestMethod(input, init);
        if (method === 'GET') {
          const segment = url.pathname.split('/').find(part => /^cr714_/.test(part)) || '';
          return getFixture().then(data => {
            const entity = segment && data ? data[segment] : null;
            const rows = entity && Array.isArray(entity.value) ? entity.value : [];
            return jsonResponse({ value: filterRows(rows, url.searchParams.get('$filter') || '') });
          });
        }
        if (method === 'POST') return Promise.resolve(jsonResponse({ ok: true, activityid: '00000000-0000-0000-0000-000000000001' }, 201));
        if (method === 'PATCH') return Promise.resolve(emptyResponse(204));
        return Promise.resolve(jsonResponse({ ok: true }));
      }
      if (host === 'graph.microsoft.com') return Promise.resolve(jsonResponse({ displayName: REP, mail: USERNAME, userPrincipalName: USERNAME }));
      if (host.endsWith('powerplatform.com')) return Promise.resolve(jsonResponse({ ok: true }, 202));
      if (host.endsWith('login.microsoftonline.com')) return Promise.resolve(jsonResponse({}));
      return nativeFetch(input, init);
    };
    return;
  }

  if (isManager) {
    installFakeMsal(makeAccount(REP, USERNAME, managerConfig.account));
    let fixturePromise = null;
    const getFixture = () => {
      if (!fixturePromise) {
        fixturePromise = nativeFetch('/__local/manager-fixture.json', { cache: 'no-store' })
          .then(response => response.ok ? response.json() : {})
          .catch(() => ({}));
      }
      return fixturePromise;
    };
    window.fetch = function localManagerFetch(input, init) {
      const url = parseRequestUrl(input);
      if (!url) return nativeFetch(input, init);
      const host = url.hostname.toLowerCase();
      if (host.endsWith('crm.dynamics.com')) {
        const method = requestMethod(input, init);
        if (method === 'GET') {
          return getFixture().then(data => {
            const pathName = url.pathname;
            if (pathName.includes('cr714_employeeinformation1s')) return jsonResponse({ value: data.roster || [] });
            if (pathName.includes('cr714_actnotifications')) return jsonResponse({ value: data.notification ? [data.notification] : [] });
            if (pathName.includes('cr714_accountmanagementdatasets')) {
              const raw = decodeURIComponent(url.href);
              const match = raw.match(/cr714_accountnum eq '([^']+)'/);
              const rows = match ? (data.accounts || []).filter(row => row.cr714_accountnum === match[1]) : (data.accounts || []);
              return jsonResponse({ value: rows });
            }
            if (pathName.includes('cr714_dt_act_fctbls')) {
              const raw = decodeURIComponent(url.href);
              const match = raw.match(/cr714_accountnumber eq '([^']+)'/);
              const rows = match ? (data.activities || []).filter(row => row.cr714_accountnumber === match[1]) : (data.activities || []);
              return jsonResponse({ value: rows });
            }
            return jsonResponse({ value: [] });
          });
        }
        if (method === 'PATCH') return Promise.resolve(emptyResponse(204));
        if (method === 'POST') return Promise.resolve(jsonResponse({ ok: true, cr714_actnotificationid: 'local-notification-1' }, 201));
        return Promise.resolve(jsonResponse({ ok: true }));
      }
      if (host === 'graph.microsoft.com') return Promise.resolve(jsonResponse({ displayName: REP, mail: USERNAME, userPrincipalName: USERNAME }));
      if (host.endsWith('powerplatform.com')) return Promise.resolve(jsonResponse({ ok: true }, 202));
      if (host.endsWith('login.microsoftonline.com')) return Promise.resolve(jsonResponse({}));
      return nativeFetch(input, init);
    };
    return;
  }

  if (isPortal) {
    installFakeMsal(makeAccount(REP, USERNAME));
    const PORTAL_PRIOR_PDF = '/demo-review-jordan-avery-september-2026-prior.pdf';
    const PORTAL_PRIOR_FILE_ID = 'demo-prior-review-jordan-avery-2026-09';
    const PORTAL_PRIOR_FILE_NAME = 'EOM_JordanAvery_Sept2026_PriorReview.pdf';
    const PORTAL_PRIOR_FILE = {
      '{FilenameWithExtension}': PORTAL_PRIOR_FILE_NAME,
      '{Identifier}': PORTAL_PRIOR_FILE_ID,
      '{Link}': PORTAL_PRIOR_PDF,
      '{FullPath}': 'Shared Documents/EOM & EOQ/2026/' + PORTAL_PRIOR_FILE_NAME,
      FilenameWithExtension: PORTAL_PRIOR_FILE_NAME,
      Identifier: PORTAL_PRIOR_FILE_ID,
      FullPath: 'Shared Documents/EOM & EOQ/2026/' + PORTAL_PRIOR_FILE_NAME,
      reviewPeriod: '2026-09',
      ReviewPeriod: '2026-09',
      reviewType: 'eom',
      reviewStatus: 'Final',
      isFinal: 'true',
      Created: '2026-10-02T14:00:00Z',
      Modified: '2026-10-02T14:00:00Z',
      driveItemId: PORTAL_PRIOR_FILE_ID
    };
    const PORTAL_DEMO_EMPLOYEE = {
      cr714_employeeinformation1id: 'demo-emp-jordan-avery',
      cr714_employeename: 'Jordan Avery',
      cr714_employeenumber: '',
      cr714_repname: 'Jordan Avery',
      cr714_emailaddress: 'jordan.avery@example.com',
      cr714_title: 'Rep',
      cr714_department: 'Demo Sales Team',
      cr714_managerassigned: 'Morgan Patel',
      cr714_supervisors: 'Taylor Brooks',
      cr714_srmanager: 'Casey Nguyen',
      cr714_startdate: '2024-03-04T00:00:00Z',
      cr714_shiftselection: 'Standard',
      cr714_breakselection: 'Lunch 12:00-12:30',
      cr714_specialnotes: 'Fictional demo employee record.',
      statecode: 0
    };
    let portalPriorPdfPromise = null;
    const getPortalPriorPdfBase64 = () => {
      if (!portalPriorPdfPromise) {
        portalPriorPdfPromise = nativeFetch(PORTAL_PRIOR_PDF, { cache: 'no-store' })
          .then(response => {
            if (!response.ok) throw new Error('demo prior review PDF is not available');
            return response.arrayBuffer();
          })
          .then(buffer => {
            const bytes = new Uint8Array(buffer);
            let binary = '';
            for (let index = 0; index < bytes.length; index += 0x8000) {
              binary += String.fromCharCode.apply(null, bytes.subarray(index, index + 0x8000));
            }
            return btoa(binary);
          })
          .catch(() => '');
      }
      return portalPriorPdfPromise;
    };
    getPortalPriorPdfBase64();
    window.fetch = function localPortalFetch(input, init) {
      const url = parseRequestUrl(input);
      if (!url) return nativeFetch(input, init);
      const host = url.hostname.toLowerCase();
      if (host.endsWith('crm.dynamics.com')) {
        const method = requestMethod(input, init);
        if (method === 'GET') {
          const filter = url.searchParams.get('$filter') || '';
          if (url.pathname.includes('cr714_employeeinformation1s')) {
            const byName = /cr714_employeename\s+eq\s+'([^']*)'/i.exec(filter);
            if (byName) return Promise.resolve(jsonResponse({ value: byName[1] === PORTAL_DEMO_EMPLOYEE.cr714_employeename ? [PORTAL_DEMO_EMPLOYEE] : [] }));
            if (/statecode\s+eq\s+0/i.test(filter)) return Promise.resolve(jsonResponse({ value: [{ cr714_employeename: PORTAL_DEMO_EMPLOYEE.cr714_employeename }] }));
            return Promise.resolve(jsonResponse({ value: [] }));
          }
          if (url.pathname.includes('cr714_employeeperformancereviews')) {
            const byName = /cr714_employeename\s+eq\s+'([^']*)'/i.exec(filter);
            const isDemo = byName && byName[1] === PORTAL_DEMO_EMPLOYEE.cr714_employeename;
            return Promise.resolve(jsonResponse({ value: isDemo ? [{ cr714_reviewdate: '2026-09-30T00:00:00Z' }] : [] }));
          }
          return Promise.resolve(jsonResponse({ value: [] }));
        }
        if (method === 'POST') return Promise.resolve(jsonResponse({ ok: true }, 201));
        if (method === 'PATCH') return Promise.resolve(emptyResponse(204));
        return Promise.resolve(jsonResponse({ ok: true }));
      }
      if (host === 'graph.microsoft.com') return Promise.resolve(jsonResponse({ displayName: REP, mail: USERNAME, userPrincipalName: USERNAME }));
      if (host.endsWith('powerplatform.com')) {
        if (url.pathname.includes('/workflows/1b60c5c63a74421cb18b90201ef097bc/')) {
          let requestBody = {};
          try { requestBody = JSON.parse(String((init && init.body) || '{}')); } catch (_) {}
          if (requestBody.action === 'ListReviewFiles') {
            return Promise.resolve(jsonResponse({ success: true, files: [PORTAL_PRIOR_FILE] }));
          }
          if (requestBody.action === 'GetReviewFile') {
            return getPortalPriorPdfBase64().then(base64 => jsonResponse({
              success: Boolean(base64),
              selectedFileId: PORTAL_PRIOR_FILE_ID,
              selectedFileName: PORTAL_PRIOR_FILE_NAME,
              fileContentBase64: base64,
              fileContentType: 'application/pdf',
              selectedFileExtension: 'pdf'
            }, base64 ? 200 : 500));
          }
        }
        return Promise.resolve(jsonResponse({ ok: true }, 202));
      }
      if (host.endsWith('login.microsoftonline.com')) return Promise.resolve(jsonResponse({}));
      return nativeFetch(input, init);
    };
    let archivePreviewOpen = false;
    const showArchivePreviewOverlay = () => {
      const viewer = document.getElementById('comparison-modal');
      if (!archivePreviewOpen || !viewer || viewer.dataset.open !== 'true') return;
      const sidePanelVisible = ['panel-2', 'panel-3'].some(id => {
        const panel = document.getElementById(id);
        return panel && !panel.hidden && !panel.hasAttribute('inert') && getComputedStyle(panel).display !== 'none';
      });
      if (sidePanelVisible) return;
      // The app moves the viewer into a workspace shell on pages 2 and 3. On page 1
      // that shell is hidden, so keep the viewer as the fixed overlay modal instead.
      if (viewer.parentElement !== document.body) document.body.appendChild(viewer);
      viewer.classList.remove('comparison-side-pane-v52446');
      viewer.classList.add('open');
      viewer.setAttribute('aria-modal', 'true');
    };
    const archiveShellObserver = typeof MutationObserver === 'function' ? new MutationObserver(showArchivePreviewOverlay) : null;
    const watchArchiveShells = () => {
      if (!archiveShellObserver) return;
      for (const id of ['page2-workspace-shell-v52446', 'page3-workspace-shell-v52446']) {
        const shell = document.getElementById(id);
        if (shell) archiveShellObserver.observe(shell, { childList: true });
      }
    };
    window.addEventListener('comparison-modal-closed', () => {
      archivePreviewOpen = false;
      const viewer = document.getElementById('comparison-modal');
      if (!viewer) return;
      viewer.classList.remove('open', 'comparison-side-pane-v52446');
      viewer.removeAttribute('aria-modal');
    }, true);
    const openArchivePreview = event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target && typeof event.target.closest === 'function' ? event.target.closest('#sp-file-links a.archive-file-link') : null;
      if (!link) return;
      event.preventDefault();
      window.closeHistoryModal?.();
      archivePreviewOpen = true;
      watchArchiveShells();
      window.__legacyV439ToggleComparisonModal?.(true);
      const preview = window.runPendingComparisonPreview?.();
      if (preview && typeof preview.catch === 'function') preview.catch(error => console.error('Comparison preview failed', error));
      setTimeout(showArchivePreviewOverlay, 0);
    };
    document.addEventListener('click', openArchivePreview, true);

    const openPortal = () => {
      try {
        if (typeof window.setAuthGateActive === 'function') window.setAuthGateActive(false);
        document.body.classList.remove('auth-gate-active');
        const overlay = document.getElementById('login-overlay');
        if (overlay) { overlay.style.display = 'none'; overlay.setAttribute('aria-hidden', 'true'); }
        const app = document.getElementById('main-app');
        if (app) app.style.display = 'block';
      } catch (_) {}
    };
    const DEMO_RATINGS = { BE: 'below', EE: 'exceeds', ME: 'meets' };
    const applyDemoRatings = () => {
      const state = window.__demoReviewLoader?.state;
      const ratings = state?.data?.ratings;
      if (!state?.active || !ratings) return;
      [['eom-overall-rating', ratings.overall], ['eom-attendance-rating', ratings.attendance]].forEach(([id, rating]) => {
        const select = document.getElementById(id);
        const value = DEMO_RATINGS[String(rating || '').toUpperCase()];
        if (!select || !value || select.value || select.dataset.demoUserEdited === '1') return;
        if (!Array.from(select.options).some(option => option.value === value)) return;
        select.value = value;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
    window.addEventListener('saved-review-restored', () => {
      if (window.__demoReviewLoader?.state?.active) {
        window.dispatchEvent(new CustomEvent('kpi-table-ready', { detail: { source: 'local-shelf' } }));
        setTimeout(applyDemoRatings, 0);
      }
    }, true);
    let demoLoading = false;
    let demoRetries = 0;
    const loadDemo = () => {
      if (window.__demoReviewLoader?.state?.active) return true;
      if (typeof window.loadDemoReviewV527 !== 'function') return false;
      if (demoLoading) return true;
      demoLoading = true;
      try {
        Promise.resolve(window.loadDemoReviewV527())
          .catch(() => {})
          .then(() => {
            demoLoading = false;
            if (window.__demoReviewLoader?.state?.active) applyDemoRatings();
            else if (demoRetries < 1) {
              demoRetries += 1;
              setTimeout(loadDemo, 250);
            }
          });
      } catch (_) {
        demoLoading = false;
        return false;
      }
      return true;
    };
    const startPortal = () => {
      openPortal();
      let attempts = 0;
      const timer = setInterval(() => {
        attempts += 1;
        openPortal();
        if (loadDemo() || attempts >= 40) clearInterval(timer);
      }, 250);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startPortal, { once: true });
    else startPortal();
    window.addEventListener('load', () => {
      openPortal();
      setTimeout(() => { openPortal(); loadDemo(); }, 600);
    }, { once: true });
  }
})();

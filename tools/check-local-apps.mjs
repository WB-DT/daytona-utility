#!/usr/bin/env node
// Repeatable checks for the local app shelf: routes, host guard, live change tracking,
// preview reload, and restart recovery.
// Run from any folder: node tools/check-local-apps.mjs
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer, request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const results = [];
function check(name, condition, detail = '') {
  results.push({ name, pass: Boolean(condition) });
  if (!condition) console.log('FAIL', name, detail);
}
const sleep = ms => new Promise(done => setTimeout(done, ms));
function freePort() {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.unref();
    probe.on('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}
function startShelf(port, env = {}) {
  const child = spawn(process.execPath, [join(ROOT, 'tools', 'local_apps_server.mjs'), String(port)], {
    cwd: ROOT,
    env: { ...process.env, PORT: '', LOCAL_APPS_ROOT: '', ROUNDTABLE_AUTOSTART: '0', ROUNDTABLE_PORT: '', ROUNDTABLE_SERVER: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.err = '';
  child.stderr.on('data', chunk => { child.err += chunk.toString(); });
  child.stdout.resume();
  return child;
}
async function stopShelf(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill();
  await Promise.race([once(child, 'exit'), sleep(1500)]);
  if (child.exitCode === null) child.kill('SIGKILL');
}
async function waitReady(base, child, label, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`${label} stopped early (${child.exitCode ?? child.signalCode}): ${child.err}`);
    try {
      if ((await fetch(`${base}/api/state`, { cache: 'no-store' })).ok) return;
    } catch {}
    await sleep(80);
  }
  throw new Error(`${label} did not answer in time: ${child.err}`);
}
async function startShelfReady(port, base, env, label) {
  let lastError;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const child = startShelf(port, env);
    servers.push(child);
    try {
      await waitReady(base, child, label);
      return child;
    } catch (error) {
      lastError = error;
      await stopShelf(child);
      await sleep(150);
    }
  }
  throw lastError;
}
function rawGet(port, path, hostHeader) {
  return new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port, path, method: 'GET', headers: { host: hostHeader } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => done({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', fail);
    req.end();
  });
}
const getState = async base => (await fetch(`${base}/api/state`, { cache: 'no-store' })).json();
async function waitState(base, predicate, timeoutMs = 7000) {
  const deadline = Date.now() + timeoutMs;
  let state = await getState(base);
  while (Date.now() < deadline && !predicate(state)) {
    await sleep(120);
    state = await getState(base);
  }
  return state;
}
const versionOf = (state, appId, versionId) => state.apps.find(app => app.id === appId)?.versions.find(version => version.id === versionId);
const encodePath = rel => '/' + rel.split('/').map(encodeURIComponent).join('/');

const servers = [];
const roundtablePids = new Set();
let browser;
let tempRoot = '';
try {
  // 1. Routes and host guard against the real repo (read-only).
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const shelf = await startShelfReady(port, base, {}, 'Shelf server');

  const stateRes = await fetch(`${base}/api/state`, { cache: 'no-store' });
  const state = await stateRes.json();
  const appIds = ['act', 'manager', 'portal', 'reporting', 'sales-hub', 'docx', 'action-tracker', 'reporting-suite', 'mvgo', 'top-secret'];
  const expectedVersions = { act: ['live', 'package', 'snapshot'], manager: ['live', 'package', 'snapshot'], portal: ['live', 'package'], reporting: ['live', 'package'], 'sales-hub': ['live', 'package'], docx: ['live'], 'action-tracker': ['local'], 'reporting-suite': ['local'], mvgo: ['local'], 'top-secret': ['local'] };
  const secretApp = state.apps.find(app => app.id === 'top-secret');
  const trackerApp = state.apps.find(app => app.id === 'action-tracker');
  check('state API describes 10 apps and 17 versions', stateRes.status === 200 && state.ok === true && stateRes.headers.get('cache-control') === 'no-store' && stateRes.headers.get('x-content-type-options') === 'nosniff' && Number.isFinite(Date.parse(state.startedAt)) && state.pollMs > 0 && state.summary.apps === 10 && state.summary.versions === 17 && appIds.every(id => state.apps.some(app => app.id === id)) && state.apps.find(app => app.id === 'sales-hub')?.name === 'BevLytiq Sales Hub' && state.apps.find(app => app.id === 'sales-hub')?.versions?.length === 2 && state.apps.find(app => app.id === 'reporting-suite')?.name === 'Reporting Suite' && state.apps.find(app => app.id === 'reporting-suite')?.mark === 'RS' && state.apps.find(app => app.id === 'reporting-suite')?.versions?.length === 1 && secretApp?.name === 'TOP SECRET' && secretApp?.mark === 'TS' && secretApp?.tone === 'slate' && secretApp?.build === 'REDACTED' && secretApp?.summary === 'REDACTED' && trackerApp?.name === 'Action Tracker' && trackerApp?.mark === 'PBI' && trackerApp?.tone === 'amber' && trackerApp?.versions?.length === 1, JSON.stringify({ summary: state.summary, ids: state.apps?.map(app => app.id), secret: secretApp && { name: secretApp.name, mark: secretApp.mark, tone: secretApp.tone, build: secretApp.build, summary: secretApp.summary }, tracker: trackerApp && { name: trackerApp.name, mark: trackerApp.mark, versions: trackerApp.versions?.length } }));
  const versions = state.apps.flatMap(app => app.versions);
  check('every app version has its entry and file list', versions.length === 17 && appIds.every(id => expectedVersions[id].every(vid => versionOf(state, id, vid))) && versions.every(version => version.entryOk === true && version.files >= 1 && /^[0-9a-f]{8}$/.test(version.version || '') && Array.isArray(version.missing)), JSON.stringify(versions.filter(version => !version.entryOk || version.files < 1).map(version => [version.id, version.entryOk, version.files])));
  const missingSync = [];
  for (const id of ['act', 'manager', 'portal', 'reporting', 'sales-hub']) {
    for (const vid of ['live', 'package']) {
      const version = versionOf(state, id, vid);
      if (!(version && version.sync && typeof version.sync.ok === 'boolean' && Array.isArray(version.sync.diff) && version.sync.otherLabel)) missingSync.push([id, vid]);
    }
  }
  check('live and package versions report sync state', missingSync.length === 0, JSON.stringify(missingSync));

  const pageRes = await fetch(`${base}/`, { cache: 'no-store' });
  const pageText = await pageRes.text();
  check('shelf page serves at /, /index.html and /local-apps.html', pageRes.status === 200 && pageText.includes('<title>Local App Shelf</title>') && (pageRes.headers.get('content-type') || '').startsWith('text/html') && pageRes.headers.get('cache-control') === 'no-store' && pageRes.headers.get('x-content-type-options') === 'nosniff' && (await fetch(`${base}/index.html`, { method: 'HEAD' })).status === 200 && (await fetch(`${base}/local-apps.html`, { method: 'HEAD' })).status === 200);
  const versionRoutes = [];
  for (const version of versions) {
    const res = await fetch(base + version.url, { method: 'HEAD' });
    versionRoutes.push([version.url, res.status, res.headers.get('content-type')]);
  }
  check('all 17 version routes answer with HTML', versionRoutes.length === 17 && versionRoutes.every(([, status, type]) => status === 200 && (type || '').startsWith('text/html')), JSON.stringify(versionRoutes.filter(([, status, type]) => status !== 200 || !(type || '').startsWith('text/html'))));

  const bypassRes = await fetch(`${base}/__local/auth-bypass.js`, { cache: 'no-store' });
  const bypassText = await bypassRes.text();
  const bypassHead = await fetch(`${base}/__local/auth-bypass.js`, { method: 'HEAD' });
  const authConfigRes = await fetch(`${base}/__local/auth-config.js`, { cache: 'no-store' });
  const authConfigText = await authConfigRes.text();
  const authConfigHead = await fetch(`${base}/__local/auth-config.js`, { method: 'HEAD' });
  check('local auth bypass script serves as JavaScript', bypassRes.status === 200 && bypassHead.status === 200 && (bypassRes.headers.get('content-type') || '').startsWith('text/javascript') && bypassRes.headers.get('cache-control') === 'no-store' && bypassRes.headers.get('x-content-type-options') === 'nosniff' && bypassText.includes('__LOCAL_APP_BYPASS__') && bypassText.includes('installFakeMsal'), JSON.stringify({ status: bypassRes.status, head: bypassHead.status, type: bypassRes.headers.get('content-type') }));
  check('local auth config serves fixture identities as JavaScript', authConfigRes.status === 200 && authConfigHead.status === 200 && (authConfigRes.headers.get('content-type') || '').startsWith('text/javascript') && authConfigRes.headers.get('cache-control') === 'no-store' && authConfigText.includes('__LOCAL_SHELF_CONFIG__') && authConfigText.includes('Test Rep') && authConfigText.includes('Test Manager') && authConfigText.includes('manager@company.com'), JSON.stringify({ status: authConfigRes.status, head: authConfigHead.status, text: authConfigText.slice(0, 240) }));

  const mockRes = await fetch(`${base}/__local/mock-data.json`);
  const mockData = await mockRes.json();
  const managerRes = await fetch(`${base}/__local/manager-fixture.json`);
  const managerFixture = await managerRes.json();
  const mockRecords = Object.values(mockData).reduce((total, entry) => total + (entry && Array.isArray(entry.value) ? entry.value.length : 0), 0);
  const mockDatasetRecords = ['cr714_accountmanagementdatasets', 'cr714_cadencedatasets', 'cr714_prospectingdatasets', 'cr714_leads_2s', 'cr714_louisebrowndatasets'].reduce((total, key) => total + (mockData[key]?.value?.length || 0), 0);
  check('local fixture endpoints serve ACT and Manager test data', mockRes.status === 200 && managerRes.status === 200 && mockData.meta?.rep === 'Test Rep' && mockRecords === 125 && mockDatasetRecords === 41 && Array.isArray(managerFixture.roster) && managerFixture.roster.length === 3 && Array.isArray(managerFixture.accounts) && managerFixture.accounts.length === 4 && Boolean(managerFixture.notification) && (await fetch(`${base}/__local/mock-data.json`, { method: 'HEAD' })).status === 200 && (await fetch(`${base}/__local/manager-fixture.json`, { method: 'HEAD' })).status === 200, JSON.stringify({ mock: mockRes.status, records: mockRecords, datasetRecords: mockDatasetRecords, manager: managerRes.status, roster: managerFixture.roster?.length, accounts: managerFixture.accounts?.length }));

  const bypassTag = '<script src="/__local/auth-bypass.js"></script>';
  const injectedPages = ['/live/ACTPrerelease.html', '/live/Managers%20Console.html', '/live/index.html', '/live/PerformanceReviewPortal.html', '/package/ACTPrerelease/ACTPrerelease.html', '/package/ManagersConsole/Managers%20Console.html', '/package/PerformanceReviewPortal/index.html', '/package/PerformanceReviewPortal/PerformanceReviewPortal.html', '/snapshot/ACTPrerelease.html', '/snapshot/ManagersConsole.html', '/redacted/REDACTED.html', '/action-tracker/index.html', '/reporting-suite/index.html'];
  const injectionResults = [];
  for (const path of injectedPages) {
    const getRes = await fetch(base + path);
    const text = await getRes.text();
    injectionResults.push({ path, status: getRes.status, injected: text.includes(bypassTag), count: (text.match(/auth-bypass\.js/g) || []).length });
  }
  const payloadText = await (await fetch(`${base}/live/ACT101_Email_Assets.payload.txt`)).text();
  const docxText = await (await fetch(`${base}/docx/`)).text();
  const redactedPayloadText = await (await fetch(`${base}/redacted/ACT101_Email_Assets.payload.txt`)).text();
  const shippedClean = ['release/daytona-utility-main/ACTPrerelease.html', 'release/daytona-utility-main/Managers Console.html', 'release/daytona-utility-main/index.html', 'release/redacted/REDACTED.html', 'release/action-tracker/index.html', 'release/reporting-suite/index.html'].every(file => !readFileSync(join(ROOT, file), 'utf8').includes('/__local/auth-bypass.js'));
  check('shelf HTML gets the local bypass script and shipped files stay clean', injectionResults.every(item => item.status === 200 && item.injected && item.count === 1) && shippedClean && !payloadText.includes('auth-bypass') && !redactedPayloadText.includes('auth-bypass') && !docxText.includes('auth-bypass'), JSON.stringify({ bad: injectionResults.filter(item => item.status !== 200 || !item.injected || item.count !== 1), shippedClean }));

  // Real shelf pages: load the entries without stubs and verify test-data bypass.
  browser = await chromium.launch();
  async function checkRealPage(path, waitFn, probeFn) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || ['data:', 'blob:', 'about:'].includes(url.protocol)) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    try {
      await page.goto(base + path, { waitUntil: 'commit', timeout: 15000 });
      await page.waitForFunction(waitFn, null, { timeout: 30000 });
      return { ok: true, info: await page.evaluate(probeFn), pageErrors };
    } catch (error) {
      return { ok: false, error: error.message, info: null, pageErrors };
    } finally {
      await context.close().catch(() => {});
    }
  }
  const actLiveReal = await checkRealPage(
    '/live/ACTPrerelease.html',
    () => window.__LOCAL_APP_BYPASS__ === true && (document.getElementById('stat-total')?.textContent || '').trim() === '41' && document.getElementById('login-container') && getComputedStyle(document.getElementById('login-container')).display === 'none' && document.getElementById('main-app-container') && getComputedStyle(document.getElementById('main-app-container')).display !== 'none',
    () => ({ bypass: window.__LOCAL_APP_BYPASS__ === true, total: document.getElementById('stat-total')?.textContent, loginDisplay: getComputedStyle(document.getElementById('login-container')).display, cards: document.querySelectorAll('#record-gallery-list > div.gallery-item').length })
  );
  check('ACT live shelf page skips sign-in and loads 41 records', actLiveReal.ok && actLiveReal.info.bypass && actLiveReal.info.total === '41' && actLiveReal.info.loginDisplay === 'none' && actLiveReal.info.cards > 0 && actLiveReal.pageErrors.length === 0, JSON.stringify(actLiveReal));

  const secretWait = () => window.__LOCAL_APP_BYPASS__ === true && document.documentElement.getAttribute('data-crm-ready') === 'true' && (document.getElementById('stat-total')?.textContent || '').trim() === '41' && document.querySelectorAll('#record-gallery-list .gallery-item').length > 0 && Boolean(document.getElementById('crm-callflow')) && Boolean(document.getElementById('crm-quickviews')) && Boolean(document.getElementById('filter-bar-container')) && Boolean(document.getElementById('qb-notes-input'));
  const secretProbe = () => { const text = document.body.innerText || ''; return { bypass: window.__LOCAL_APP_BYPASS__ === true, title: document.title, brand: (document.querySelector('.crm-brand')?.innerText || '').replace(/\s+/g, ' ').trim(), total: (document.getElementById('stat-total')?.textContent || '').trim(), cards: document.querySelectorAll('#record-gallery-list .gallery-item').length, flowAccount: document.getElementById('crm-flow-account')?.textContent?.trim() || '', quickViews: document.querySelectorAll('.crm-qv').length, advancedHidden: getComputedStyle(document.querySelector('.crm-advanced-filters')).display, filterBarInHeader: Boolean(document.getElementById('header-panel')?.contains(document.getElementById('filter-bar-container'))), noSecretText: !/TOP SECRET|ARCHIVE 41|REDACTED|NoNovember|Halloween/i.test(text), noActText: !/\bACT\b/.test(text) }; };
  const secretReal = await checkRealPage('/redacted/REDACTED.html', secretWait, secretProbe);
  check('TOP SECRET local test page loads the Daytona CRM workspace with 41 accounts', secretReal.ok && secretReal.info.bypass && /^Daytona CRM/.test(secretReal.info.title) && /Daytona/.test(secretReal.info.brand) && secretReal.info.total === '41' && secretReal.info.cards > 0 && secretReal.info.flowAccount === 'Choose an account' && secretReal.info.quickViews === 5 && secretReal.info.advancedHidden === 'none' && secretReal.info.filterBarInHeader && secretReal.info.noSecretText && secretReal.info.noActText && secretReal.pageErrors.length === 0, JSON.stringify(secretReal));

  const secretFlow = await (async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || ['data:', 'blob:', 'about:'].includes(url.protocol)) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    try {
      await page.goto(base + '/redacted/REDACTED.html', { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForFunction(secretWait, null, { timeout: 30000 });
      const ack = page.locator('#new-intros-modal button', { hasText: 'Acknowledge' }).first();
      if (await ack.isVisible().catch(() => false)) await ack.click();
      await page.locator('#record-gallery-list .gallery-item').first().click();
      await page.waitForFunction(() => { const name = document.getElementById('crm-flow-account')?.textContent || ''; return name !== '' && name !== 'Choose an account'; }, null, { timeout: 15000 });
      const before = await page.evaluate(() => ({ flowAccount: document.getElementById('crm-flow-account')?.textContent || '', company: document.getElementById('acct-company')?.textContent || '', steps: document.querySelectorAll('.crm-step').length, accountStep: document.querySelector('.crm-step[data-crm-step="account"]')?.className || '', activeStep: document.querySelector('.crm-step.is-active')?.getAttribute('data-crm-step') || '', notesDisabled: document.getElementById('qb-notes-input')?.disabled, saveDisabled: document.getElementById('crm-save-btn')?.disabled }));
      await page.locator('.crm-qv[data-crm-view="followup"]').click();
      await page.waitForFunction(() => document.getElementById('filter-followup')?.checked === true && document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') === 'followup', null, { timeout: 5000 });
      const quickView = await page.evaluate(() => ({ checked: document.getElementById('filter-followup')?.checked, active: document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') || '', viewStat: (document.getElementById('stat-filtered')?.textContent || '').trim(), advancedHidden: getComputedStyle(document.querySelector('.crm-advanced-filters')).display }));
      await page.locator('#crm-filter-toggle').click();
      await page.waitForFunction(() => document.body.classList.contains('crm-filters-open') && getComputedStyle(document.querySelector('.crm-advanced-filters')).display === 'flex', null, { timeout: 5000 });
      const filters = await page.evaluate(() => ({ open: document.body.classList.contains('crm-filters-open'), display: getComputedStyle(document.querySelector('.crm-advanced-filters')).display, toggleText: document.getElementById('crm-filter-toggle')?.textContent || '' }));
      await page.locator('#crm-filter-toggle').click();
      await page.locator('#filter-reset-toolbar-btn').click();
      await page.waitForFunction(() => (document.getElementById('stat-filtered')?.textContent || '').trim() === '41' && document.getElementById('filter-followup')?.checked === false && document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') === 'all', null, { timeout: 5000 });
      const resetState = await page.evaluate(() => ({ active: document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') || '', viewStat: (document.getElementById('stat-filtered')?.textContent || '').trim(), followup: document.getElementById('filter-followup')?.checked, legendHidden: document.getElementById('filter-legend-container')?.classList.contains('hidden'), filtersOpen: document.body.classList.contains('crm-filters-open') }));
      await page.locator('.crm-qv[data-crm-view="followup"]').click();
      await page.waitForFunction(() => document.getElementById('filter-followup')?.checked === true && document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') === 'followup', null, { timeout: 5000 });
      await page.locator('.crm-qv[data-crm-view="all"]').click();
      await page.waitForFunction(() => (document.getElementById('stat-filtered')?.textContent || '').trim() === '41' && document.getElementById('filter-followup')?.checked === false, null, { timeout: 5000 });
      const allView = await page.evaluate(() => ({ active: document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') || '', viewStat: (document.getElementById('stat-filtered')?.textContent || '').trim(), filtersOpen: document.body.classList.contains('crm-filters-open') }));
      await page.evaluate(() => { const box = document.getElementById('filter-followup'); box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); });
      await page.waitForFunction(() => document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') === 'followup', null, { timeout: 5000 });
      const manualOn = await page.evaluate(() => ({ active: document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') || '', viewStat: (document.getElementById('stat-filtered')?.textContent || '').trim() }));
      await page.evaluate(() => { const box = document.getElementById('filter-followup'); box.checked = false; box.dispatchEvent(new Event('change', { bubbles: true })); });
      await page.waitForFunction(() => document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') === 'all' && (document.getElementById('stat-filtered')?.textContent || '').trim() === '41', null, { timeout: 5000 });
      const manualOff = await page.evaluate(() => ({ active: document.querySelector('.crm-qv.is-active')?.getAttribute('data-crm-view') || '', viewStat: (document.getElementById('stat-filtered')?.textContent || '').trim() }));
      await page.locator('#crm-tools-btn').click();
      await page.waitForFunction(() => document.body.classList.contains('crm-tools-open') && getComputedStyle(document.getElementById('topbar-utility-controls')).display === 'flex', null, { timeout: 5000 });
      const tools = await page.evaluate(() => { const panel = document.getElementById('topbar-utility-controls'); const rect = panel.getBoundingClientRect(); const text = (panel.innerText || '').replace(/\s+/g, ' ').trim(); return { open: document.body.classList.contains('crm-tools-open'), display: getComputedStyle(panel).display, text, left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), hasSearch: Boolean(document.getElementById('act-so-search')), hasReconnect: /Reconnect/.test(text), hasDiagnostics: /Diagnostics/.test(text) }; });
      const downloadPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
      await page.locator('#diagnostics-export-btn').click();
      const download = await downloadPromise;
      const downloadName = download ? download.suggestedFilename() : '';
      let diagText = '';
      if (download) {
        try { diagText = readFileSync(await download.path(), 'utf8'); } catch (error) { diagText = ''; }
      }
      if (download) await download.cancel().catch(() => {});
      await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some(node => /Daytona CRM diagnostics downloaded/.test(node.textContent || '')), null, { timeout: 6000 }).catch(() => {});
      const diagnostics = await page.evaluate(() => ({ toasts: [...document.querySelectorAll('.toast')].map(node => (node.textContent || '').replace(/\s+/g, ' ').trim()), bodyHasAct: /\bACT\b/.test(document.body.innerText || '') }));
      let diagJson = null;
      try { diagJson = JSON.parse(diagText); } catch (error) { diagJson = null; }
      diagnostics.content = { bytes: diagText.length, parsed: Boolean(diagJson), build: diagJson?.build || '', selectedAccount: diagJson?.page?.selectedAccount ?? null, clean: Boolean(diagJson) && /^daytona-crm-/.test(String(diagJson?.build || '')) && diagJson?.page?.selectedAccount === '' && !/TOP SECRET|ARCHIVE 41|REDACTED|NoNovember|Halloween|ACT 2\.0|A\.C\.T|\bACT\b|ACT\d+_|intelligence|encrypted|boot sequence|systems online|access granted|enterprise identity|\[redacted\]|\b(spy|dossier|classified|covert|clearance|clandestine|espionage|undercover|secret)\b/i.test(diagText) };
      if (!(await page.evaluate(() => document.body.classList.contains('crm-tools-open')))) {
        await page.locator('#crm-tools-btn').click();
        await page.waitForFunction(() => document.body.classList.contains('crm-tools-open'), null, { timeout: 3000 });
      }
      let reconnectDialog = '';
      page.once('dialog', async dialog => { reconnectDialog = dialog.message(); await dialog.dismiss().catch(() => {}); });
      await page.locator('#cache-clear-btn').click();
      await page.waitForTimeout(350);
      const reconnect = await page.evaluate(() => ({ bodyHasAct: /\bACT\b/.test(document.body.innerText || '') }));
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.body.classList.contains('crm-tools-open'), null, { timeout: 3000 });
      const toolsClosed = await page.evaluate(() => !document.body.classList.contains('crm-tools-open'));
      const modalText = async selector => page.evaluate(sel => (document.querySelector(sel)?.innerText || '').replace(/\s+/g, ' ').trim(), selector);
      await page.locator('button[onclick="window.reportIssue()"]').click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('bug-report-modal')).display !== 'none', null, { timeout: 3000 });
      const bugText = await modalText('#bug-report-modal');
      const bugClose = page.locator('#bug-report-modal button[aria-label="Close bug report modal"]').first();
      if (await bugClose.count()) await bugClose.click(); else await page.keyboard.press('Escape');
      await page.waitForFunction(() => getComputedStyle(document.getElementById('bug-report-modal')).display === 'none', null, { timeout: 3000 });
      await page.locator('#btn-script').click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('script-modal')).display !== 'none', null, { timeout: 3000 });
      const scriptText = await modalText('#script-modal');
      await page.locator('#script-modal button').filter({ hasText: /^\s*Close\s*$/i }).click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('script-modal')).display === 'none', null, { timeout: 3000 });
      await page.locator('#mvgo-button').click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('mvgo-modal')).display !== 'none', null, { timeout: 3000 });
      const mvgoText = await modalText('#mvgo-modal');
      await page.locator('#mvgo-modal button').filter({ hasText: /^\s*Cancel\s*$/i }).click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('mvgo-modal')).display === 'none', null, { timeout: 3000 });
      await page.locator('#close-button').click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('close-account-modal')).display !== 'none', null, { timeout: 3000 });
      const closeText = await modalText('#close-account-modal');
      await page.locator('#close-account-modal button').filter({ hasText: /^\s*Cancel\s*$/i }).click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('close-account-modal')).display === 'none', null, { timeout: 3000 });
      await page.locator('.stats-pill.interactive').filter({ hasText: /ACTIVITY/i }).first().click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('activity-modal')).display !== 'none', null, { timeout: 3000 });
      const activityText = await modalText('#activity-modal');
      await page.locator('#activity-modal button').first().click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('activity-modal')).display === 'none', null, { timeout: 3000 });
      await page.locator('button[onclick="window.promptAdminLogin()"]').click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('admin-modal')).display !== 'none', null, { timeout: 3000 });
      const adminText = await modalText('#admin-modal');
      await page.locator('#admin-modal button').first().click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('admin-modal')).display === 'none', null, { timeout: 3000 });
      await page.evaluate(() => window.openKBModal());
      await page.waitForFunction(() => getComputedStyle(document.getElementById('kb-modal')).display !== 'none', null, { timeout: 3000 });
      const kbText = await modalText('#kb-modal');
      await page.locator('#kb-modal button').first().click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('kb-modal')).display === 'none', null, { timeout: 3000 });
      await page.evaluate(() => { if (typeof window.openSecretModal === 'function') window.openSecretModal(); });
      const secretModal = await page.evaluate(() => ({ exists: Boolean(document.getElementById('secret-modal')), openFn: typeof window.openSecretModal, bodyHasAct: /\bACT\b/.test(document.body.innerText || '') }));
      const modalTextAll = [bugText, scriptText, mvgoText, closeText, activityText, adminText, kbText].join(' ');
      const modalLeakPattern = /TOP SECRET|ARCHIVE 41|REDACTED|NoNovember|Halloween|ACT 2\.0|A\.C\.T|\bACT\b|ACT\d+_|intelligence|encrypted|boot sequence|systems online|access granted|enterprise identity|\[redacted\]|\b(spy|dossier|classified|covert|clearance|clandestine|espionage|undercover|secret)\b/i;
      const modalWording = { bugText, scriptText, mvgoText, closeText, activityText, adminText, kbClean: !modalLeakPattern.test(kbText), adminClean: !modalLeakPattern.test(adminText) && /Admin Override/.test(adminText) && /Verify/.test(adminText), secretModal, clean: !modalLeakPattern.test(modalTextAll) && secretModal.exists === false && secretModal.bodyHasAct === false };
      await page.locator('.crm-step[data-crm-step="notes"]').click();
      await page.locator('.crm-step[data-crm-step="notes"]').click();
      const focused = await page.evaluate(() => document.activeElement?.id || '');
      await page.locator('#qb-notes-input').fill('Followed up on renewal timeline.');
      await page.waitForFunction(() => window.hasUnsavedChanges === true && document.getElementById('crm-save-btn')?.disabled === false && document.querySelector('.crm-step[data-crm-step="notes"]')?.classList.contains('is-done'), null, { timeout: 5000 });
      const note = await page.evaluate(() => ({ dirty: window.hasUnsavedChanges === true, saveEnabled: document.getElementById('crm-save-btn')?.disabled === false, saveClass: document.getElementById('crm-save-btn')?.className || '', noteStepClass: document.querySelector('.crm-step[data-crm-step="notes"]')?.className || '', noteStepText: document.querySelector('.crm-step[data-crm-step="notes"]')?.innerText.replace(/\s+/g, ' ').trim() || '', bodyText: document.body.innerText || '' }));
      const leaks = { secret: /TOP SECRET|ARCHIVE 41|REDACTED|NoNovember|Halloween|ACT 2\.0|A\.C\.T|\bACT\b|ACT\d+_|intelligence|encrypted|boot sequence|systems online|access granted|enterprise identity|\[redacted\]|\b(spy|dossier|classified|covert|clearance|clandestine|espionage|undercover|secret)\b/i.test(note.bodyText), act: /\bACT\b/.test(note.bodyText), spy: /\b(spy|dossier|classified|covert|clearance|clandestine|espionage|undercover|secret|intelligence|encrypted)\b/i.test(note.bodyText) };
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.waitForTimeout(400);
      const at1024 = await page.evaluate(() => { const history = document.getElementById('history-column'); const left = document.querySelector('.col-left'); const historyRect = history.getBoundingClientRect(); const leftRect = left.getBoundingClientRect(); return { historyDisplay: getComputedStyle(history).display, historyWidth: Math.round(historyRect.width), historyVisible: historyRect.width > 150 && historyRect.height > 150 && getComputedStyle(history).visibility !== 'hidden', leftWidth: Math.round(leftRect.width), leftCards: document.querySelectorAll('#record-gallery-list .gallery-item').length, overflowX: document.documentElement.scrollWidth > window.innerWidth }; });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(400);
      const at390 = await page.evaluate(() => { const header = document.getElementById('header-panel').getBoundingClientRect(); const quick = document.getElementById('crm-quickviews').getBoundingClientRect(); const tabs = document.querySelector('.crm-qv-tabs').getBoundingClientRect(); return { bodyWidth: document.body.scrollWidth, docWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, headerRight: Math.round(header.right), tabsRight: Math.round(tabs.right), quickRight: Math.round(quick.right), overflowX: document.documentElement.scrollWidth > window.innerWidth, historyDisplay: getComputedStyle(document.getElementById('history-column')).display }; });
      await page.evaluate(() => { sessionStorage.setItem('act.workspace.snapshot.v1', JSON.stringify({ savedAt: Date.now(), accountId: 'C9100036', search: '', sort: 'company-asc', filters: {}, actions: [], galleryScroll: 0 })); });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__LOCAL_APP_BYPASS__ === true && document.getElementById('stat-total')?.textContent?.trim() === '41' && Boolean(document.getElementById('crm-callflow')), null, { timeout: 30000 });
      await page.waitForSelector('#act-resume-modal', { state: 'visible', timeout: 5000 });
      const resume = await page.evaluate(() => ({ text: (document.getElementById('act-resume-modal')?.innerText || '').replace(/\s+/g, ' ').trim() }));
      await page.locator('#act-resume-fresh').click();
      await page.waitForFunction(() => !document.getElementById('act-resume-modal'), null, { timeout: 3000 });
      const resumeClean = /Daytona CRM saved your workspace/.test(resume.text) && !/TOP SECRET|ARCHIVE 41|REDACTED|NoNovember|Halloween|ACT 2\.0|A\.C\.T|\bACT\b|ACT\d+_|intelligence|encrypted|boot sequence|systems online|access granted|enterprise identity|\[redacted\]|\b(spy|dossier|classified|covert|clearance|clandestine|espionage|undercover|secret)\b/i.test(resume.text);
      const loaderContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await loaderContext.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || ['data:', 'blob:', 'about:'].includes(url.protocol)) return route.continue();
        return route.abort();
      });
      const loaderPage = await loaderContext.newPage();
      const loaderErrors = [];
      loaderPage.on('pageerror', error => loaderErrors.push(error.message));
      await loaderPage.goto(base + '/redacted/REDACTED.html', { waitUntil: 'commit', timeout: 15000 });
      const loaderSamples = [];
      for (let index = 0; index < 14; index++) {
        const sample = await loaderPage.evaluate(() => { const loader = document.getElementById('global-loader'); if (!loader) return null; const style = getComputedStyle(loader); if (style.display === 'none' || style.visibility === 'hidden' || loader.classList.contains('hidden')) return null; return [document.getElementById('ma-loader-stage')?.textContent || '', document.getElementById('ma-loader-terminal-text')?.textContent || '', document.getElementById('ma-loader-feed-line')?.textContent || ''].join(' | '); }).catch(() => null);
        if (sample) loaderSamples.push(sample);
        await loaderPage.waitForTimeout(120);
      }
      await loaderPage.waitForFunction(secretWait, null, { timeout: 30000 });
      await loaderPage.close().catch(() => {});
      await loaderContext.close().catch(() => {});
      const loaderText = loaderSamples.join(' ');
      const loaderStagePattern = /\[8,'Starting secure session','Loading workspace'\],\[18,'Checking account access','Connecting to your work account'\],\[32,'Connecting to Dataverse','Connecting to account records'\],\[48,'Synchronizing account records','Loading active account assignments'\],\[64,'Preparing contact details','Preparing contacts and alternate delivery addresses'\],\[78,'Building activity history','Organizing notes, email, and touchpoint data'\],\[90,'Optimizing workspace','Applying filters, templates, and UI preferences'\],\[97,'Finalizing your workspace','Validating workspace readiness'\]/;
      const builtHtml = readFileSync(join(ROOT, 'release/redacted/REDACTED.html'), 'utf8');
      const adminMarkupOk = /Admin Override<\/h3>/.test(builtHtml) && /placeholder="Enter admin password\.\.\."/.test(builtHtml) && /checkAdminPassword\(\)">Verify<\/button>/.test(builtHtml) && /Admin verified<\/p>/.test(builtHtml);
      const loader = { samples: loaderSamples.length, sampleText: loaderText.slice(0, 500), stagesClean: loaderStagePattern.test(builtHtml) && adminMarkupOk && !/Initializing secure session|Boot sequence initiated|Validating access permissions|Opening encrypted record channels|Indexing contact intelligence|Final systems check|All systems online|enterprise identity service|Access Granted|Admin Access<\/h3>/i.test(builtHtml), clean: loaderSamples.length > 0 && !/TOP SECRET|ARCHIVE 41|REDACTED|NoNovember|Halloween|ACT 2\.0|A\.C\.T|\bACT\b|ACT\d+_|intelligence|encrypted|boot sequence|systems online|access granted|enterprise identity|\[redacted\]|\b(spy|dossier|classified|covert|clearance|clandestine|espionage|undercover|secret)\b/i.test(loaderText), errors: loaderErrors };
      return { ok: true, before, quickView, filters, resetState, allView, manualOn, manualOff, tools, downloadName, diagnostics, reconnectDialog, reconnect, toolsClosed, modalWording, focused, note: { dirty: note.dirty, saveEnabled: note.saveEnabled, saveClass: note.saveClass, noteStepClass: note.noteStepClass, noteStepText: note.noteStepText }, leaks, at1024, at390, resume: { text: resume.text, clean: resumeClean }, loader, pageErrors };
    } catch (error) {
      return { ok: false, error: error.message, pageErrors };
    } finally {
      await context.close().catch(() => {});
    }
  })();
  check('TOP SECRET workspace runs call flow, quick views, filters, tools, notes and layout', secretFlow.ok && secretFlow.before.flowAccount === secretFlow.before.company && secretFlow.before.flowAccount === 'Blue Legal LLC' && secretFlow.before.steps === 4 && /\bis-done\b/.test(secretFlow.before.accountStep) && secretFlow.before.notesDisabled === false && secretFlow.before.saveDisabled === true && secretFlow.quickView.checked === true && secretFlow.quickView.active === 'followup' && secretFlow.quickView.viewStat === '36' && secretFlow.quickView.advancedHidden === 'none' && secretFlow.filters.open === true && secretFlow.filters.display === 'flex' && secretFlow.filters.toggleText === 'Hide filters' && secretFlow.resetState.active === 'all' && secretFlow.resetState.viewStat === '41' && secretFlow.resetState.followup === false && secretFlow.resetState.legendHidden === true && secretFlow.resetState.filtersOpen === false && secretFlow.allView.active === 'all' && secretFlow.allView.viewStat === '41' && secretFlow.manualOn.active === 'followup' && secretFlow.manualOn.viewStat === '36' && secretFlow.manualOff.active === 'all' && secretFlow.manualOff.viewStat === '41' && secretFlow.tools.open === true && secretFlow.tools.display === 'flex' && secretFlow.tools.text.includes('Special Email Templates Active') && secretFlow.tools.hasSearch && secretFlow.tools.hasReconnect && secretFlow.tools.hasDiagnostics && secretFlow.tools.width >= 300 && /^Daytona_CRM_Diagnostics_.*\.json$/.test(secretFlow.downloadName || '') && secretFlow.diagnostics.toasts.some(text => /Daytona CRM diagnostics downloaded/.test(text)) && secretFlow.diagnostics.bodyHasAct === false && secretFlow.diagnostics.content.clean === true && secretFlow.diagnostics.content.parsed === true && secretFlow.diagnostics.content.selectedAccount === '' && secretFlow.diagnostics.content.bytes > 0 && /^Reconnect now\? Your Daytona CRM preferences/.test(secretFlow.reconnectDialog || '') && !/\bACT\b/.test(secretFlow.reconnectDialog || '') && secretFlow.reconnect.bodyHasAct === false && secretFlow.toolsClosed === true && secretFlow.focused === 'qb-notes-input' && secretFlow.note.dirty === true && secretFlow.note.saveEnabled === true && secretFlow.note.saveClass === 'is-dirty' && /\bis-done\b/.test(secretFlow.note.noteStepClass) && /Draft ready to save/.test(secretFlow.note.noteStepText) && secretFlow.modalWording.clean === true && secretFlow.leaks.secret === false && secretFlow.leaks.act === false && secretFlow.leaks.spy === false && secretFlow.at1024.historyVisible === true && secretFlow.at1024.leftWidth > 180 && secretFlow.at1024.leftCards > 0 && secretFlow.at1024.overflowX === false && secretFlow.at390.overflowX === false && secretFlow.at390.bodyWidth <= secretFlow.at390.innerWidth && secretFlow.at390.tabsRight <= secretFlow.at390.headerRight && secretFlow.at390.quickRight <= secretFlow.at390.headerRight && secretFlow.resume.clean === true && secretFlow.loader.clean === true && secretFlow.loader.stagesClean === true && secretFlow.loader.errors.length === 0 && secretFlow.pageErrors.length === 0, JSON.stringify(secretFlow));

  const trackerWait = () => window.__LOCAL_APP_BYPASS__ === true && document.getElementById('loadingState')?.hidden === true && (document.getElementById('kpiTotalActions')?.textContent || '').trim() === '158' && (document.getElementById('kpiUpcomingActions')?.textContent || '').trim() === '48';
  const trackerProbe = () => ({ bypass: window.__LOCAL_APP_BYPASS__ === true, total: document.getElementById('kpiTotalActions')?.textContent?.trim() || '', upcoming: document.getElementById('kpiUpcomingActions')?.textContent?.trim() || '', navCount: document.querySelectorAll('.nav-item[data-page]').length, visiblePages: [...document.querySelectorAll('[data-page-panel]')].filter(panel => !panel.hidden).map(panel => panel.dataset.pagePanel), title: document.title });
  const trackerReal = await checkRealPage('/action-tracker/index.html', trackerWait, trackerProbe);
  check('Action Tracker local shelf page loads local test data and 7 pages', trackerReal.ok && trackerReal.info.bypass && trackerReal.info.total === '158' && trackerReal.info.upcoming === '48' && trackerReal.info.navCount === 7 && JSON.stringify(trackerReal.info.visiblePages) === JSON.stringify(['summary']) && /Action Tracker/.test(trackerReal.info.title) && trackerReal.pageErrors.length === 0, JSON.stringify(trackerReal));

  const suiteWait = () => window.__LOCAL_APP_BYPASS__ === true && document.querySelector('[data-testid="kpi-overview-sales"] .k-value')?.textContent?.trim() === '$1,951,008' && document.querySelector('[data-testid="kpi-overview-logged-in"] .k-value')?.textContent?.trim() === '124';
  const suiteProbe = () => ({ bypass: window.__LOCAL_APP_BYPASS__ === true, title: document.title, sales: document.querySelector('[data-testid="kpi-overview-sales"] .k-value')?.textContent?.trim() || '', loggedIn: document.querySelector('[data-testid="kpi-overview-logged-in"] .k-value')?.textContent?.trim() || '', navCount: document.querySelectorAll('#nav button').length, pageCount: document.querySelectorAll('.page').length, autoRefresh: document.querySelector('[data-testid="auto-refresh-label"]')?.textContent?.trim() || '', dataLabel: document.getElementById('dataLabelChip')?.textContent?.trim() || '', dataAsOf: document.getElementById('dataAsOfChip')?.textContent?.trim() || '', hasForbiddenPrefix: document.body.innerText.toLowerCase().includes('cr714_') });
  const suiteReal = await checkRealPage('/reporting-suite/index.html', suiteWait, suiteProbe);
  check('Reporting Suite shelf page loads local test data, 8 pages and 5-minute refresh', suiteReal.ok && suiteReal.info.bypass && suiteReal.info.navCount === 8 && suiteReal.info.pageCount === 8 && suiteReal.info.sales === '$1,951,008' && suiteReal.info.loggedIn === '124' && suiteReal.info.autoRefresh === 'Auto-refresh every 5 min' && suiteReal.info.dataLabel === 'LOCAL TEST DATA - SYNTHETIC SALES + SOURCE EXTRACTS' && suiteReal.info.dataAsOf === 'Data as of 2026-07-29' && suiteReal.info.hasForbiddenPrefix === false && /Reporting Suite/.test(suiteReal.info.title) && suiteReal.pageErrors.length === 0, JSON.stringify(suiteReal));

  const suiteDataRes = await fetch(`${base}/reporting-suite/test-data.json`, { cache: 'no-store' });
  const suiteDataText = await suiteDataRes.text();
  const suiteData = JSON.parse(suiteDataText);
  check('Reporting Suite test data is local, clean and complete', suiteDataRes.status === 200 && (suiteDataRes.headers.get('content-type') || '').startsWith('application/json') && suiteData.meta?.refreshMs === 300000 && suiteData.meta?.dataAsOf === '2026-07-29' && suiteData.overview?.sales === 1951007.89 && suiteData.overview?.loggedInLatestDay === 124 && suiteData.sales?.detail?.length > 0 && suiteData.sales?.detail?.some(row => row.month) && suiteData.logins?.summary?.avgHours > 7 && suiteData.logins?.latestDay?.length === 124 && suiteData.calls?.summary?.calls === 803453 && suiteData.calls?.detail?.length > 0 && suiteData.sources?.length === 17 && suiteData.reportCatalog?.length === 108 && suiteData.reportCatalog?.filter(row => row.Kind === 'Field').length === 32 && suiteData.reportCatalog?.filter(row => row.Kind === 'Measure').length === 46 && suiteData.meta?.salesWindow?.start === '2025-12-01' && suiteData.meta?.salesWindow?.end === '2026-11-30' && !suiteDataText.toLowerCase().includes('cr714_'), JSON.stringify({ status: suiteDataRes.status, refreshMs: suiteData.meta?.refreshMs, sales: suiteData.overview?.sales, latestDay: suiteData.logins?.latestDay?.length, sources: suiteData.sources?.length, catalog: suiteData.reportCatalog?.length, avgHours: suiteData.logins?.summary?.avgHours }));

  const trackerDataRes = await fetch(`${base}/action-tracker/test-data.json`, { cache: 'no-store' });
  const trackerData = await trackerDataRes.json();
  const trackerPaths = ['release/action-tracker/index.html', 'release/action-tracker/styles.css', 'release/action-tracker/app.js', 'release/action-tracker/test-data.json', 'release/reporting-suite/index.html', 'release/reporting-suite/styles.css', 'release/reporting-suite/render.js', 'release/reporting-suite/app.js', 'release/reporting-suite/test-data.json', 'local-apps.html', 'tools/local_apps_server.mjs'];
  const forbidden = ['ACT', '2.0'].join(' ');
  const forbiddenHits = trackerPaths.filter(file => readFileSync(join(ROOT, file), 'utf8').includes(forbidden));
  const trackerMeta = JSON.stringify([state.apps.find(app => app.id === 'action-tracker'), state.apps.find(app => app.id === 'reporting-suite'), state.apps.find(app => app.id === 'top-secret')]);
  check('Action Tracker test data and metadata are local, clean and redacted', trackerDataRes.status === 200 && (trackerDataRes.headers.get('content-type') || '').startsWith('application/json') && trackerDataRes.headers.get('cache-control') === 'no-store' && trackerDataRes.headers.get('x-content-type-options') === 'nosniff' && trackerData.meta?.label === 'LOCAL TEST DATA - SYNTHETIC' && trackerData.facts?.length === 158 && trackerData.facts3Month?.length === 48 && trackerData.audits?.length === 263 && trackerData.auditChanges?.length === 387 && trackerData.org?.length === 8 && forbiddenHits.length === 0 && !trackerMeta.includes(forbidden), JSON.stringify({ status: trackerDataRes.status, meta: trackerData.meta?.label, forbiddenHits }));

  const managerLiveReal = await checkRealPage(
    '/live/Managers%20Console.html',
    () => window.__LOCAL_APP_BYPASS__ === true && document.querySelectorAll('.account-item').length === 3 && document.getElementById('userBtn')?.textContent?.trim() === 'Test Manager' && document.getElementById('syncState') && /1 unread/.test(document.getElementById('syncState').textContent || ''),
    () => ({ bypass: window.__LOCAL_APP_BYPASS__ === true, accounts: document.querySelectorAll('.account-item').length, user: document.getElementById('userBtn')?.textContent?.trim() || '', status: document.getElementById('syncState')?.textContent?.trim() || '' })
  );
  check('Manager live shelf page skips sign-in and loads test accounts', managerLiveReal.ok && managerLiveReal.info.bypass && managerLiveReal.info.accounts === 3 && managerLiveReal.info.user === 'Test Manager' && /1 unread/.test(managerLiveReal.info.status) && managerLiveReal.pageErrors.length === 0, JSON.stringify(managerLiveReal));

  const managerSnapshotReal = await checkRealPage(
    '/snapshot/ManagersConsole.html',
    () => window.__LOCAL_APP_BYPASS__ === true && document.getElementById('userBtn')?.textContent?.trim() === 'Test Manager' && /Northwind Supply/.test(document.getElementById('accountList')?.innerText || ''),
    () => ({ bypass: window.__LOCAL_APP_BYPASS__ === true, user: document.getElementById('userBtn')?.textContent?.trim() || '', listText: document.getElementById('accountList')?.innerText || '' })
  );
  check('Manager snapshot shelf page skips sign-in and loads test accounts', managerSnapshotReal.ok && managerSnapshotReal.info.bypass && managerSnapshotReal.info.user === 'Test Manager' && /Northwind Supply/.test(managerSnapshotReal.info.listText) && /Cedar Cafe/.test(managerSnapshotReal.info.listText) && managerSnapshotReal.pageErrors.length === 0, JSON.stringify(managerSnapshotReal));

  const portalWait = () => { const app = document.getElementById('main-app'); const overlay = document.getElementById('login-overlay'); return window.__LOCAL_APP_BYPASS__ === true && app && getComputedStyle(app).display !== 'none' && overlay && getComputedStyle(overlay).display === 'none' && !document.body.classList.contains('auth-gate-active') && window.__demoReviewLoader?.state?.active === true; };
  const portalProbe = () => ({ bypass: window.__LOCAL_APP_BYPASS__ === true, overlayDisplay: getComputedStyle(document.getElementById('login-overlay')).display, appDisplay: getComputedStyle(document.getElementById('main-app')).display, gateActive: document.body.classList.contains('auth-gate-active'), demoActive: window.__demoReviewLoader?.state?.active === true, demoData: Boolean(window.__demoReviewData) });
  const portalLiveReal = await checkRealPage('/live/index.html', portalWait, portalProbe);
  check('Portal live shelf page skips sign-in and opens the demo review', portalLiveReal.ok && portalLiveReal.info.bypass && portalLiveReal.info.overlayDisplay === 'none' && portalLiveReal.info.appDisplay !== 'none' && portalLiveReal.info.gateActive === false && portalLiveReal.info.demoActive && portalLiveReal.info.demoData && portalLiveReal.pageErrors.length === 0, JSON.stringify(portalLiveReal));
  const portalAliasReal = await checkRealPage('/live/PerformanceReviewPortal.html', portalWait, portalProbe);
  check('Portal alias shelf page skips sign-in and opens the demo review', portalAliasReal.ok && portalAliasReal.info.bypass && portalAliasReal.info.overlayDisplay === 'none' && portalAliasReal.info.appDisplay !== 'none' && portalAliasReal.info.gateActive === false && portalAliasReal.info.demoActive && portalAliasReal.info.demoData && portalAliasReal.pageErrors.length === 0, JSON.stringify(portalAliasReal));

  const priorPdf = readFileSync(join(ROOT, 'release', 'daytona-utility-main', 'demo-review-jordan-avery-september-2026-prior.pdf'));
  const priorPdfHead = priorPdf.subarray(0, 8).toString('latin1');
  const demoReviewData = JSON.parse(readFileSync(join(ROOT, 'release', 'daytona-utility-main', 'demo-review-october-2026.json'), 'utf8'));
  const demoRatingValues = { BE: 'below', EE: 'exceeds', ME: 'meets' };
  const demoRatingClasses = { BE: 'status-red', EE: 'status-green', ME: 'status-yellow' };
  const expectedOverallRating = demoRatingValues[demoReviewData.ratings.overall];
  const expectedAttendanceRating = demoRatingValues[demoReviewData.ratings.attendance];
  const expectedOverallClass = demoRatingClasses[demoReviewData.ratings.overall];
  const alternateRating = value => (value === 'exceeds' ? 'below' : 'exceeds');
  const alternateOverall = alternateRating(expectedOverallRating);
  const alternateAttendance = alternateRating(expectedAttendanceRating);
  const normalizeDemoPlan = value => (Array.isArray(value) ? value.join('\n') : String(value || '')).replace(/\s+/g, ' ').trim();
  const expectedDemoPlan = normalizeDemoPlan(demoReviewData.smartActionPlan);
  const portalFieldIds = ['manager-name', 'job-title', 'department', 'sr-manager-name', 'reviewer-name', 'review-date', 'review-period'];
  const portalEditIds = portalFieldIds.filter(id => id !== 'reviewer-name');
  const portalKpiRowsSel = '#panel-2 tr[data-column-key], #page3-connected-kpi-host tr[data-column-key]';
  const portalOutboundKpiSel = '#panel-2 tr[data-column-key="outbound calls"] .sbs-current-value, #page3-connected-kpi-host tr[data-column-key="outbound calls"] .sbs-current-value';
  const portalArchiveReady = () => {
    const nav = performance.getEntriesByType('navigation')[0];
    const domReady = nav ? nav.domContentLoadedEventEnd : 0;
    const now = performance.now();
    const ready = document.getElementById('conn-archive')?.getAttribute('data-state') === 'ok'
      && (document.getElementById('conn-archive')?.innerText || '').trim() === 'Archive: Found'
      && document.querySelectorAll('#sp-file-links a.archive-file-link').length === 1
      && (document.getElementById('sp-history-summary-text')?.innerText || '').includes('EOM_JordanAvery_Sept2026_PriorReview.pdf')
      && (document.getElementById('last-review-date')?.value || '').startsWith('September 1, 2026')
      && (document.getElementById('manager-name')?.value || '') === 'Morgan Patel';
    if (!ready) { window.__portalArchiveStableSince = 0; return false; }
    if (!window.__portalArchiveStableSince) window.__portalArchiveStableSince = now;
    const restoreSettled = window.__portalRestoreCount === 0 || now - window.__portalLastRestoreAt >= 500;
    return now >= domReady + 3300 && restoreSettled && now - window.__portalArchiveStableSince >= 700;
  };
  const portalModalSnapshot = async () => {
    const modal = document.getElementById('comparison-modal');
    const frame = document.getElementById('comparison-iframe');
    const modalRect = modal ? modal.getBoundingClientRect() : null;
    const frameRect = frame ? frame.getBoundingClientRect() : null;
    const closeRect = document.getElementById('comparison-modal-close-v419')?.getBoundingClientRect() || null;
    let pdf = null;
    if (frame && frame.src.startsWith('blob:')) {
      try {
        const buffer = await (await fetch(frame.src)).arrayBuffer();
        const headBytes = new Uint8Array(buffer.slice(0, 8));
        let head = '';
        for (const byte of headBytes) head += String.fromCharCode(byte);
        pdf = { length: buffer.byteLength, head };
      } catch (error) { pdf = { error: error.message }; }
    }
    return {
      historyDisplay: getComputedStyle(document.getElementById('history-modal')).display,
      modalDisplay: modal ? getComputedStyle(modal).display : '',
      dataOpen: modal?.dataset.open || '',
      modalRect: modalRect ? { width: Math.round(modalRect.width), height: Math.round(modalRect.height) } : null,
      modalInViewport: Boolean(modalRect && modalRect.width > 0 && modalRect.height > 0 && modalRect.left >= 0 && modalRect.top >= 0 && modalRect.right <= innerWidth && modalRect.bottom <= innerHeight),
      iframeSrc: frame ? frame.src : '',
      iframeDisplay: frame ? getComputedStyle(frame).display : '',
      iframeRect: frameRect ? { width: Math.round(frameRect.width), height: Math.round(frameRect.height) } : null,
      closeVisible: Boolean(closeRect && closeRect.width > 0 && closeRect.height > 0 && closeRect.left >= 0 && closeRect.top >= 0 && closeRect.right <= innerWidth && closeRect.bottom <= innerHeight),
      pdf,
      subtitle: (document.getElementById('comparison-subtitle')?.innerText || '').trim(),
      nativeActive: document.getElementById('comparison-mode-native')?.classList.contains('active') === true
    };
  };
  const portalDemoFlow = await (async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || ['data:', 'blob:', 'about:'].includes(url.protocol)) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__portalRestoreCount = 0;
      window.__portalLastRestoreAt = 0;
      window.addEventListener('saved-review-restored', () => {
        window.__portalRestoreCount += 1;
        window.__portalLastRestoreAt = performance.now();
      }, true);
    });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const flow = { ok: false, editability: null, archive: null, archiveClick: null, preserved: null, preview: null, native: null, pageErrors };
    try {
      await page.goto(base + '/live/index.html', { waitUntil: 'commit', timeout: 15000 });
      await page.waitForFunction(() => window.__LOCAL_APP_BYPASS__ === true && window.__demoReviewLoader?.state?.active === true && (document.getElementById('manager-name')?.value || '') === 'Morgan Patel' && document.getElementById('conn-archive')?.getAttribute('data-state') === 'ok', null, { timeout: 30000 });
      // The saved-review startup restore runs at about 2.5 s and starts a fresh archive lookup.
      // Wait until it is done and the archive state has stayed unchanged for 700 ms.
      // The plan textarea and the isolated editor sync a moment after the demo loads; the
      // textarea can briefly hold the plan without line breaks. Wait for both to match.
      await page.waitForFunction(expected => {
        const norm = value => String(value || '').replace(/\s+/g, ' ').trim();
        const source = document.getElementById('eom-smart-plan');
        const editor = document.getElementById('eom-smart-plan-isolated-editor');
        let editorText = '';
        try {
          const doc = editor?.contentDocument;
          if (doc?.body) {
            const clone = doc.body.cloneNode(true);
            clone.querySelectorAll('br').forEach(br => br.replaceWith(doc.createTextNode('\n')));
            clone.querySelectorAll('div,p').forEach(el => el.append(doc.createTextNode('\n')));
            editorText = clone.textContent || '';
          }
        } catch (_) {}
        return Boolean(editor) && norm(source?.value) === expected && norm(editorText) === expected;
      }, expectedDemoPlan, { timeout: 15000, polling: 100 });
      flow.earlyPlan = await page.evaluate(() => {
        const source = document.getElementById('eom-smart-plan');
        const editor = document.getElementById('eom-smart-plan-isolated-editor');
        let editorText = '';
        try {
          const doc = editor?.contentDocument;
          if (doc?.body) {
            const clone = doc.body.cloneNode(true);
            clone.querySelectorAll('br').forEach(br => br.replaceWith(doc.createTextNode('\n')));
            clone.querySelectorAll('div,p').forEach(el => el.append(doc.createTextNode('\n')));
            editorText = clone.textContent || '';
          }
        } catch (_) {}
        return { textarea: source ? source.value : '', editor: editorText, editorFound: Boolean(editor) };
      });
      await page.waitForFunction(portalArchiveReady, null, { timeout: 20000, polling: 100 });
      await page.evaluate(({ fieldIds, kpiRowsSel, outboundSel }) => {
        window.__portalDemoSnapshot = () => {
          const fieldValues = {};
          for (const id of fieldIds) fieldValues[id] = document.getElementById(id)?.value ?? '';
          const kpiValues = {};
          for (const row of document.querySelectorAll(kpiRowsSel)) {
            const key = row.getAttribute('data-column-key') || '';
            if (kpiValues[key]) continue;
            const cur = row.querySelector('.sbs-current-value');
            const parsed = row.querySelector('.sbs-parsed-value-input, .sbs-parsed-value');
            kpiValues[key] = { current: cur ? cur.value : '', parsed: parsed ? parsed.value : '' };
          }
          const outbound = document.querySelector(outboundSel);
          const planSource = document.getElementById('eom-smart-plan');
          const planEditor = document.getElementById('eom-smart-plan-isolated-editor');
          let planEditorText = '';
          try {
            const doc = planEditor?.contentDocument;
            if (doc?.body) {
              const clone = doc.body.cloneNode(true);
              clone.querySelectorAll('br').forEach(br => br.replaceWith(doc.createTextNode('\n')));
              clone.querySelectorAll('div,p').forEach(el => el.append(doc.createTextNode('\n')));
              planEditorText = clone.textContent || '';
            }
          } catch (_) {}
          return {
            fieldValues, kpiValues,
            outboundValue: outbound ? outbound.value : '',
            outboundEdited: outbound?.dataset?.demoUserEdited || '',
            planText: planSource ? planSource.value : '',
            planEditorText,
            planEditorFound: Boolean(planEditor)
          };
        };
      }, { fieldIds: portalFieldIds, kpiRowsSel: portalKpiRowsSel, outboundSel: portalOutboundKpiSel });
      flow.editability = await page.evaluate(({ editIds, kpiRowsSel }) => {
        const snapshot = window.__portalDemoSnapshot();
        const fields = editIds.map(id => { const el = document.getElementById(id); return { id, found: Boolean(el), disabled: el ? el.disabled === true : true, readOnly: el ? el.readOnly === true : true }; });
        const rows = [...document.querySelectorAll(kpiRowsSel)];
        const controls = rows.flatMap(row => [...row.querySelectorAll('input, select, textarea')].map(el => ({ disabled: el.disabled === true, readOnly: el.readOnly === true })));
        const reviewer = document.getElementById('reviewer-name');
        return {
          ...snapshot,
          bypass: window.__LOCAL_APP_BYPASS__ === true,
          demoActive: window.__demoReviewLoader?.state?.active === true,
          bodyReadOnly: document.body.classList.contains('demo-review-readonly'),
          fields,
          readonlyIds: [...document.querySelectorAll('#panel-1 input[readonly], #panel-2 input[readonly], #panel-3 input[readonly], #panel-1 textarea[readonly], #panel-2 textarea[readonly], #panel-3 textarea[readonly]')].map(el => el.id || el.className || el.tagName),
          disabledIds: [...document.querySelectorAll('#panel-1 :disabled, #panel-2 :disabled, #panel-3 :disabled')].map(el => el.id || el.className || el.tagName),
          submitDisabled: document.getElementById('btn-submit-final')?.disabled === true,
          reviewer: reviewer ? { disabled: reviewer.disabled === true, readOnly: reviewer.readOnly === true } : null,
          kpi: { rows: rows.length, controls: controls.length, disabled: controls.filter(control => control.disabled).length, readOnly: controls.filter(control => control.readOnly).length }
        };
      }, { editIds: portalEditIds, kpiRowsSel: portalKpiRowsSel });
      await page.locator('#sp-history-summary button').filter({ hasText: 'View Archive' }).click();
      await page.waitForFunction(() => getComputedStyle(document.getElementById('history-modal')).display !== 'none', null, { timeout: 5000 });
      await sleep(300);
      flow.archive = await page.evaluate(() => ({
        modalDisplay: getComputedStyle(document.getElementById('history-modal')).display,
        pillState: document.getElementById('conn-archive')?.getAttribute('data-state') || '',
        pillText: (document.getElementById('conn-archive')?.innerText || '').trim(),
        summaryDisplay: getComputedStyle(document.getElementById('sp-history-summary')).display,
        summaryText: (document.getElementById('sp-history-summary-text')?.innerText || '').trim(),
        lastReviewDate: document.getElementById('last-review-date')?.value || '',
        links: [...document.querySelectorAll('#sp-file-links a.archive-file-link')].map(link => ({ name: (link.querySelector('.archive-file-name')?.innerText || '').trim(), target: link.getAttribute('target') || '', icon: link.querySelector('i')?.className || '', hrefAttr: link.getAttribute('href') || '', hrefProp: link.href || '' }))
      }));
      const pagesBeforeArchiveClick = context.pages().length;
      const archiveNavigationDownloads = [];
      const trackArchiveDownload = download => { if (!download.url().startsWith('blob:')) archiveNavigationDownloads.push(download.url()); };
      page.on('download', trackArchiveDownload);
      await page.locator('#sp-file-links a.archive-file-link').first().click();
      await page.waitForFunction(() => { const modal = document.getElementById('comparison-modal'); const frame = document.getElementById('comparison-iframe'); return modal && modal.dataset.open === 'true' && getComputedStyle(modal).display !== 'none' && frame && (frame.getAttribute('src') || '').startsWith('blob:') && getComputedStyle(frame).display !== 'none' && getComputedStyle(document.getElementById('history-modal')).display === 'none'; }, null, { timeout: 8000 });
      await sleep(600);
      flow.archiveClick = await page.evaluate(portalModalSnapshot);
      flow.archiveClick.pdfMatches = flow.archiveClick.pdf?.length === priorPdf.length && flow.archiveClick.pdf?.head === priorPdfHead;
      flow.archiveClick.newTabs = context.pages().length - pagesBeforeArchiveClick;
      flow.archiveClick.navigationDownloads = archiveNavigationDownloads.slice();
      flow.archiveClick.location = page.url();
      page.off('download', trackArchiveDownload);
      await page.locator('#comparison-modal-close-v419').click();
      await page.waitForFunction(() => { const modal = document.getElementById('comparison-modal'); return !modal || modal.dataset.open === 'false' || getComputedStyle(modal).display === 'none'; }, null, { timeout: 5000 });
      await page.locator('#manager-name').fill('Morgan Patel Edited');
      await page.waitForFunction(() => document.getElementById('manager-name')?.value === 'Morgan Patel Edited' && document.getElementById('manager-name')?.dataset?.demoUserEdited === '1', null, { timeout: 5000 });
      await page.locator('#btn-next-panel1').click();
      await page.waitForFunction(() => { const panel1 = document.getElementById('panel-1'); const panel2 = document.getElementById('panel-2'); return panel1 && panel2 && getComputedStyle(panel1).display === 'none' && getComputedStyle(panel2).display !== 'none' && document.getElementById('manager-name')?.value === 'Morgan Patel Edited'; }, null, { timeout: 5000 });
      const kpiInput = page.locator(portalOutboundKpiSel).first();
      await kpiInput.waitFor({ state: 'visible', timeout: 5000 });
      await kpiInput.fill('333');
      await page.waitForFunction(selector => { const el = document.querySelector(selector); return el && el.value === '333' && el.dataset.demoUserEdited === '1'; }, portalOutboundKpiSel, { timeout: 5000 });
      await sleep(3800);
      flow.preserved = await page.evaluate(() => {
        const snapshot = window.__portalDemoSnapshot();
        return {
          ...snapshot,
          managerEdited: document.getElementById('manager-name')?.dataset?.demoUserEdited || '',
          panel1Display: getComputedStyle(document.getElementById('panel-1')).display,
          panel2Display: getComputedStyle(document.getElementById('panel-2')).display,
          bodyReadOnly: document.body.classList.contains('demo-review-readonly'),
          archiveState: document.getElementById('conn-archive')?.getAttribute('data-state') || '',
          archiveText: (document.getElementById('conn-archive')?.innerText || '').trim(),
          lastReviewDate: document.getElementById('last-review-date')?.value || ''
        };
      });
      await page.locator('#btn-show-comparison-top').click();
      await page.waitForFunction(() => { const modal = document.getElementById('comparison-modal'); const frame = document.getElementById('comparison-iframe'); return modal && modal.dataset.open === 'true' && getComputedStyle(modal).display !== 'none' && frame && (frame.getAttribute('src') || '').startsWith('blob:') && getComputedStyle(frame).display !== 'none'; }, null, { timeout: 8000 });
      await sleep(400);
      flow.preview = await page.evaluate(portalModalSnapshot);
      await page.locator('#comparison-mode-native').click();
      await sleep(600);
      flow.native = await page.evaluate(() => {
        const modal = document.getElementById('comparison-modal');
        const frame = document.getElementById('comparison-iframe');
        return {
          nativeActive: document.getElementById('comparison-mode-native')?.classList.contains('active') === true,
          binaryActive: document.getElementById('comparison-mode-binary')?.classList.contains('active') === true,
          iframeSrc: frame ? frame.src : '',
          iframeDisplay: frame ? getComputedStyle(frame).display : '',
          modalDisplay: getComputedStyle(modal).display,
          modalOpen: modal.dataset.open || '',
          subtitle: (document.getElementById('comparison-subtitle')?.innerText || '').trim(),
          fallback: Boolean(document.getElementById('ultra-parsed-fallback-v526'))
        };
      });
      flow.ok = true;
      return flow;
    } catch (error) {
      flow.error = error.message;
      return flow;
    } finally {
      await context.close().catch(() => {});
    }
  })();
  const runPortalTypingFlow = async pagePath => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || ['data:', 'blob:', 'about:'].includes(url.protocol)) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__portalRestoreCount = 0;
      window.__portalLastRestoreAt = 0;
      window.addEventListener('saved-review-restored', () => {
        window.__portalRestoreCount += 1;
        window.__portalLastRestoreAt = performance.now();
      }, true);
    });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const typedPlan = 'Shelf typed plan check 42';
    const flow = { ok: false, pagePath, url: '', typedPlan, typed: null, kpiTamper: null, refreshed: null, pageErrors };
    try {
      await page.goto(base + pagePath, { waitUntil: 'commit', timeout: 15000 });
      flow.url = page.url();
      await page.waitForFunction(() => window.__LOCAL_APP_BYPASS__ === true && window.__demoReviewLoader?.state?.active === true && (document.getElementById('manager-name')?.value || '') === 'Morgan Patel' && document.getElementById('conn-archive')?.getAttribute('data-state') === 'ok', null, { timeout: 30000 });
      await page.waitForFunction(portalArchiveReady, null, { timeout: 20000, polling: 100 });
      await page.locator('#btn-next-panel1').click();
      await page.waitForFunction(() => { const panel1 = document.getElementById('panel-1'); const panel2 = document.getElementById('panel-2'); return panel1 && panel2 && getComputedStyle(panel1).display === 'none' && getComputedStyle(panel2).display !== 'none'; }, null, { timeout: 5000 });
      await page.waitForFunction(() => { const frame = document.getElementById('eom-smart-plan-isolated-editor'); try { return frame?.contentDocument?.body?.dataset?.v343Sync === 'true'; } catch (_) { return false; } }, null, { timeout: 5000 });
      const planBody = page.frameLocator('#eom-smart-plan-isolated-editor').locator('body');
      await planBody.click();
      await page.keyboard.press('Control+A');
      await page.keyboard.press('Backspace');
      await page.keyboard.type(typedPlan, { delay: 15 });
      await page.waitForFunction(expected => { const source = document.getElementById('eom-smart-plan'); return source?.value === expected && source?.dataset?.userEdited === 'true'; }, typedPlan, { timeout: 5000 });
      const snapshot = () => page.evaluate(selector => {
        const source = document.getElementById('eom-smart-plan');
        const frame = document.getElementById('eom-smart-plan-isolated-editor');
        const kpi = document.querySelector(selector);
        let frameText = '';
        try { frameText = frame.contentDocument.body.innerText.trim(); } catch (_) {}
        return {
          textarea: source?.value || '',
          userEdited: source?.dataset?.userEdited || '',
          frameText,
          bound: (() => { try { return frame?.contentDocument?.body?.dataset?.v343Sync || ''; } catch (_) { return ''; } })(),
          panel2Display: getComputedStyle(document.getElementById('panel-2')).display,
          outboundValue: kpi ? kpi.value : ''
        };
      }, portalOutboundKpiSel);
      flow.typed = await snapshot();
      flow.kpiTamper = await page.evaluate(selector => {
        const el = document.querySelector(selector);
        if (!el) return { found: false, original: '', tampered: '' };
        const original = el.value;
        delete el.dataset.demoUserEdited;
        el.value = 'Shelf refresh marker 777';
        return { found: true, original, tampered: el.value };
      }, portalOutboundKpiSel);
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('kpi-table-ready', { detail: { source: 'shelf-check' } })));
      await page.waitForFunction(({ selector, original }) => {
        const el = document.querySelector(selector);
        return el !== null && el.value === original;
      }, { selector: portalOutboundKpiSel, original: flow.kpiTamper.original }, { timeout: 5000 });
      flow.refreshed = await snapshot();
      flow.ok = true;
      return flow;
    } catch (error) {
      flow.error = error.message;
      return flow;
    } finally {
      await context.close().catch(() => {});
    }
  };
  const portalTypingFlow = await runPortalTypingFlow('/live/index.html');
  const portalAliasTypingFlow = await runPortalTypingFlow('/live/PerformanceReviewPortal.html');
  const portalEdit = portalDemoFlow.editability;
  check('Portal demo review fields and KPI controls are editable', portalDemoFlow.ok && portalEdit.bypass === true && portalEdit.demoActive === true && portalEdit.bodyReadOnly === false && portalEditIds.every(id => portalEdit.fieldValues[id]) && portalEdit.fields.length === portalEditIds.length && portalEdit.fields.every(field => field.found && field.disabled === false && field.readOnly === false) && portalEditIds.every(id => !portalEdit.readonlyIds.includes(id)) && portalEdit.reviewer?.readOnly === true && portalEdit.reviewer?.disabled === false && portalEdit.submitDisabled === true && JSON.stringify(portalEdit.disabledIds) === JSON.stringify(['btn-submit-final']) && portalEdit.kpi.rows === 13 && portalEdit.kpi.controls === 65 && portalEdit.kpi.disabled === 0 && portalEdit.kpi.readOnly === 0 && portalEdit.outboundValue !== '', JSON.stringify({ ok: portalDemoFlow.ok, error: portalDemoFlow.error, edit: portalEdit, pageErrors: portalDemoFlow.pageErrors }));
  const portalArchive = portalDemoFlow.archive;
  const portalArchiveLink = portalArchive?.links?.[0] || {};
  check('Portal prior-review PDF shows Archive: Found and lists in the archive control', portalDemoFlow.ok && portalArchive.modalDisplay === 'flex' && portalArchive.pillState === 'ok' && portalArchive.pillText === 'Archive: Found' && portalArchive.summaryDisplay !== 'none' && portalArchive.summaryText === 'Prior review found: EOM_JordanAvery_Sept2026_PriorReview.pdf' && portalArchive.lastReviewDate.startsWith('September 1, 2026') && portalArchive.links.length === 1 && portalArchiveLink.name === 'EOM_JordanAvery_Sept2026_PriorReview.pdf' && /\bfa-file-pdf\b/.test(portalArchiveLink.icon) && portalArchiveLink.target === '_blank', JSON.stringify({ ok: portalDemoFlow.ok, error: portalDemoFlow.error, archive: portalArchive, pageErrors: portalDemoFlow.pageErrors }));
  const portalArchiveClick = portalDemoFlow.archiveClick;
  const portalPriorPdfUrl = base + '/demo-review-jordan-avery-september-2026-prior.pdf';
  check('Portal archive PDF entry opens the PDF preview in the comparison modal', portalDemoFlow.ok && portalArchiveLink.hrefAttr === '/demo-review-jordan-avery-september-2026-prior.pdf' && portalArchiveLink.hrefProp === portalPriorPdfUrl && portalArchiveClick.historyDisplay === 'none' && portalArchiveClick.modalDisplay !== 'none' && portalArchiveClick.dataOpen === 'true' && portalArchiveClick.modalRect?.width >= 400 && portalArchiveClick.modalRect?.height >= 400 && portalArchiveClick.modalInViewport === true && portalArchiveClick.closeVisible === true && portalArchiveClick.iframeSrc.startsWith('blob:') && portalArchiveClick.iframeDisplay === 'block' && portalArchiveClick.iframeRect?.width >= 300 && portalArchiveClick.iframeRect?.height >= 300 && portalArchiveClick.pdfMatches === true && portalArchiveClick.subtitle === 'Live preview from SharePoint archive' && portalArchiveClick.nativeActive === true && portalArchiveClick.newTabs === 0 && portalArchiveClick.navigationDownloads.length === 0 && portalArchiveClick.location === base + '/live/index.html', JSON.stringify({ ok: portalDemoFlow.ok, error: portalDemoFlow.error, link: portalArchiveLink, click: portalArchiveClick, priorPdf: { length: priorPdf.length, head: priorPdfHead }, pageErrors: portalDemoFlow.pageErrors }));
  const portalKeep = portalDemoFlow.preserved;
  const portalFieldsPreserved = Boolean(portalEdit && portalKeep) && portalFieldIds.every(id => id === 'manager-name' ? portalKeep.fieldValues[id] === 'Morgan Patel Edited' : portalKeep.fieldValues[id] === portalEdit.fieldValues[id] && portalKeep.fieldValues[id] !== '');
  const portalKpiKeys = portalEdit ? Object.keys(portalEdit.kpiValues) : [];
  const portalKpisPreserved = Boolean(portalKeep) && portalKpiKeys.length === 13 && portalKpiKeys.every(key => portalKeep.kpiValues[key] && (key === 'outbound calls' ? portalKeep.kpiValues[key].current === '333' && portalKeep.kpiValues[key].parsed === portalEdit.kpiValues[key].parsed : portalKeep.kpiValues[key].current === portalEdit.kpiValues[key].current && portalKeep.kpiValues[key].parsed === portalEdit.kpiValues[key].parsed));
  const portalFilledBefore = portalEdit ? portalKpiKeys.filter(key => portalEdit.kpiValues[key].current !== '' || portalEdit.kpiValues[key].parsed !== '').length : 0;
  const portalFilledAfter = portalKeep ? portalKpiKeys.filter(key => portalKeep.kpiValues[key] && (portalKeep.kpiValues[key].current !== '' || portalKeep.kpiValues[key].parsed !== '')).length : 0;
  check('Portal demo edits keep field and KPI values after Continue and refreshes', portalDemoFlow.ok && portalEdit.fieldValues['manager-name'] === 'Morgan Patel' && portalKeep.managerEdited === '1' && portalFieldsPreserved && portalKpisPreserved && portalFilledBefore >= 8 && portalFilledAfter === portalFilledBefore && portalKeep.outboundValue === '333' && portalKeep.outboundEdited === '1' && portalKeep.panel1Display === 'none' && portalKeep.panel2Display !== 'none' && portalKeep.bodyReadOnly === false && portalKeep.archiveState === 'ok' && portalKeep.archiveText === 'Archive: Found' && portalKeep.lastReviewDate.startsWith('September 1, 2026'), JSON.stringify({ ok: portalDemoFlow.ok, error: portalDemoFlow.error, filledBefore: portalFilledBefore, filledAfter: portalFilledAfter, fieldsPreserved: portalFieldsPreserved, kpisPreserved: portalKpisPreserved, preserved: portalKeep, baseFields: portalEdit?.fieldValues, pageErrors: portalDemoFlow.pageErrors }));
  const portalEarlyPlan = portalDemoFlow.earlyPlan;
  const portalPlanText = portalEdit ? String(portalEdit.planText || '') : '';
  const portalPlanEditorText = portalEdit ? String(portalEdit.planEditorText || '') : '';
  const portalPlanKept = portalKeep ? String(portalKeep.planText || '') : '';
  const portalPlanEditorKept = portalKeep ? String(portalKeep.planEditorText || '') : '';
  const planMatchesDemo = value => expectedDemoPlan.length > 0 && normalizeDemoPlan(value) === expectedDemoPlan;
  check('Portal demo review shows and keeps the sample plan text on first load', portalDemoFlow.ok && portalEarlyPlan?.editorFound === true && planMatchesDemo(portalEarlyPlan.textarea) && planMatchesDemo(portalEarlyPlan.editor) && portalEdit?.planEditorFound === true && planMatchesDemo(portalPlanText) && planMatchesDemo(portalPlanEditorText) && planMatchesDemo(portalPlanKept) && planMatchesDemo(portalPlanEditorKept), JSON.stringify({ ok: portalDemoFlow.ok, error: portalDemoFlow.error, expected: expectedDemoPlan.slice(0, 90), early: { editorFound: portalEarlyPlan?.editorFound, textarea: String(portalEarlyPlan?.textarea || '').slice(0, 140), editor: String(portalEarlyPlan?.editor || '').slice(0, 140) }, firstLoad: { editorFound: portalEdit?.planEditorFound, textarea: portalPlanText.slice(0, 140), editor: portalPlanEditorText.slice(0, 140) }, afterContinue: { textarea: portalPlanKept.slice(0, 140), editor: portalPlanEditorKept.slice(0, 140) }, pageErrors: portalDemoFlow.pageErrors }));
  const portalTypingPasses = (flow, expectedPath) => flow.pagePath === expectedPath && flow.url === base + expectedPath && flow.ok && flow.typed?.textarea === flow.typedPlan && flow.typed?.userEdited === 'true' && flow.typed?.frameText === flow.typedPlan && flow.typed?.bound === 'true' && flow.typed?.panel2Display !== 'none' && flow.kpiTamper?.found === true && flow.kpiTamper?.original === flow.typed?.outboundValue && flow.kpiTamper?.tampered !== flow.kpiTamper?.original && flow.refreshed?.outboundValue === flow.kpiTamper?.original && flow.refreshed?.textarea === flow.typedPlan && flow.refreshed?.userEdited === 'true' && flow.refreshed?.frameText === flow.typedPlan && flow.refreshed?.panel2Display !== 'none' && flow.pageErrors.length === 0;
  check('Portal demo plan editor real typing stays in sync before Continue and survives refresh', portalTypingPasses(portalTypingFlow, '/live/index.html'), JSON.stringify(portalTypingFlow));
  check('Portal alias page PerformanceReviewPortal.html plan editor real typing stays in sync before Continue and survives refresh', portalTypingPasses(portalAliasTypingFlow, '/live/PerformanceReviewPortal.html'), JSON.stringify(portalAliasTypingFlow));
  const portalPreview = portalDemoFlow.preview;
  const portalNative = portalDemoFlow.native;
  check('Portal archive PDF preview opens in the comparison modal and stays in Actual file mode', portalDemoFlow.ok && portalPreview.modalDisplay !== 'none' && portalPreview.dataOpen === 'true' && portalPreview.iframeSrc.startsWith('blob:') && portalPreview.iframeDisplay === 'block' && portalPreview.pdf?.length === priorPdf.length && portalPreview.pdf?.head === priorPdfHead && portalPreview.subtitle === 'Live preview from SharePoint archive' && portalPreview.nativeActive === true && portalNative.nativeActive === true && portalNative.binaryActive === false && portalNative.iframeSrc === portalPreview.iframeSrc && portalNative.iframeDisplay === 'block' && portalNative.modalDisplay !== 'none' && portalNative.modalOpen === 'true' && portalNative.subtitle === 'Live preview from SharePoint archive' && portalNative.fallback === false && portalDemoFlow.pageErrors.length === 0, JSON.stringify({ ok: portalDemoFlow.ok, error: portalDemoFlow.error, priorPdf: { length: priorPdf.length, head: priorPdfHead }, preview: portalPreview, native: portalNative, pageErrors: portalDemoFlow.pageErrors }));

  const portalRatingFlow = await (async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || ['data:', 'blob:', 'about:'].includes(url.protocol)) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__portalRestoreCount = 0;
      window.__portalLastRestoreAt = 0;
      window.addEventListener('saved-review-restored', () => {
        window.__portalRestoreCount += 1;
        window.__portalLastRestoreAt = performance.now();
      }, true);
    });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const flow = { ok: false, ratings: null, page3: null, reload: null, manual: null, pageErrors };
    try {
      await page.goto(base + '/live/index.html', { waitUntil: 'commit', timeout: 15000 });
      await page.waitForFunction(() => window.__LOCAL_APP_BYPASS__ === true && window.__demoReviewLoader?.state?.active === true && (document.getElementById('manager-name')?.value || '') === 'Morgan Patel' && document.getElementById('conn-archive')?.getAttribute('data-state') === 'ok', null, { timeout: 30000 });
      await page.waitForFunction(portalArchiveReady, null, { timeout: 20000, polling: 100 });
      await page.waitForFunction(expected => (document.getElementById('eom-overall-rating')?.value || '') === expected, expectedOverallRating, { timeout: 5000 });
      flow.ratings = await page.evaluate(() => ({
        overall: document.getElementById('eom-overall-rating')?.value || '',
        overallClass: document.getElementById('eom-overall-rating')?.className || '',
        overallInvalid: document.getElementById('eom-overall-rating')?.getAttribute('aria-invalid') || '',
        attendance: document.getElementById('eom-attendance-rating')?.value || ''
      }));
      await page.locator('#btn-next-panel1').click();
      await page.waitForFunction(() => { const panel1 = document.getElementById('panel-1'); const panel2 = document.getElementById('panel-2'); return panel1 && panel2 && getComputedStyle(panel1).display === 'none' && getComputedStyle(panel2).display !== 'none'; }, null, { timeout: 5000 });
      await page.locator('#btn-next-panel2').click();
      await page.waitForFunction(() => { const panel3 = document.getElementById('panel-3'); const surface = document.getElementById('demo-review-surface'); const frame = document.getElementById('demo-review-frame'); return Boolean(panel3 && getComputedStyle(panel3).display !== 'none' && surface?.classList.contains('is-open') && frame?.getAttribute('src')); }, null, { timeout: 15000 });
      flow.page3 = await page.evaluate(() => {
        const surface = document.getElementById('demo-review-surface');
        const frame = document.getElementById('demo-review-frame');
        return {
          panel3: getComputedStyle(document.getElementById('panel-3')).display,
          demoOpen: surface?.classList.contains('is-open') === true,
          frameSrc: frame?.getAttribute('src') || '',
          frameReady: (() => { try { return frame?.contentDocument?.readyState || ''; } catch (_) { return 'blocked'; } })()
        };
      });
      const setAlternateRatings = () => page.evaluate(values => {
        [['eom-overall-rating', values.overall], ['eom-attendance-rating', values.attendance]].forEach(([id, value]) => {
          const select = document.getElementById(id);
          if (!select) return;
          select.value = value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }, { overall: alternateOverall, attendance: alternateAttendance });
      const manualExpected = { overall: expectedOverallRating, attendance: expectedAttendanceRating };
      const waitForManualRatings = () => page.waitForFunction(expected => window.__demoReviewLoader?.state?.active === true && (document.getElementById('eom-overall-rating')?.value || '') === expected.overall && (document.getElementById('eom-attendance-rating')?.value || '') === expected.attendance, manualExpected, { timeout: 10000 });
      const ratingSnapshot = () => page.evaluate(() => ({
        overall: document.getElementById('eom-overall-rating')?.value || '',
        overallClass: document.getElementById('eom-overall-rating')?.className || '',
        overallInvalid: document.getElementById('eom-overall-rating')?.getAttribute('aria-invalid') || '',
        attendance: document.getElementById('eom-attendance-rating')?.value || '',
        active: window.__demoReviewLoader?.state?.active === true,
        surfaceOpen: document.getElementById('demo-review-surface')?.classList.contains('is-open') === true
      }));
      await setAlternateRatings();
      flow.reloadBefore = await ratingSnapshot();
      await page.locator('#btn-load-demo-review').click();
      await waitForManualRatings();
      flow.reload = await ratingSnapshot();
      await page.locator('#demo-review-close').click();
      await page.waitForFunction(() => window.__demoReviewLoader?.state?.active === false && !document.getElementById('demo-review-surface')?.classList.contains('is-open'), null, { timeout: 5000 });
      await setAlternateRatings();
      flow.manualBefore = await ratingSnapshot();
      await page.locator('#btn-load-demo-review').click();
      await waitForManualRatings();
      flow.manual = await ratingSnapshot();
      flow.ok = true;
      return flow;
    } catch (error) {
      flow.error = error.message;
      return flow;
    } finally {
      await context.close().catch(() => {});
    }
  })();
  check('Portal demo fills ratings on shelf load and manual load and reaches Page 3 with one click', portalRatingFlow.ok && portalRatingFlow.ratings?.overall === expectedOverallRating && portalRatingFlow.ratings?.attendance === expectedAttendanceRating && portalRatingFlow.ratings?.overallClass.includes(expectedOverallClass) && portalRatingFlow.ratings?.overallInvalid === '' && portalRatingFlow.page3?.panel3 !== 'none' && portalRatingFlow.page3?.demoOpen === true && portalRatingFlow.page3?.frameSrc.includes('demo-review-october-2026-review.html') && portalRatingFlow.page3?.frameReady === 'complete' && portalRatingFlow.reloadBefore?.overall === alternateOverall && portalRatingFlow.reloadBefore?.attendance === alternateAttendance && portalRatingFlow.reload?.overall === expectedOverallRating && portalRatingFlow.reload?.attendance === expectedAttendanceRating && portalRatingFlow.reload?.overallClass.includes(expectedOverallClass) && portalRatingFlow.reload?.overallInvalid === '' && portalRatingFlow.reload?.active === true && portalRatingFlow.manualBefore?.overall === alternateOverall && portalRatingFlow.manualBefore?.attendance === alternateAttendance && portalRatingFlow.manual?.overall === expectedOverallRating && portalRatingFlow.manual?.attendance === expectedAttendanceRating && portalRatingFlow.manual?.overallClass.includes(expectedOverallClass) && portalRatingFlow.manual?.overallInvalid === '' && portalRatingFlow.manual?.active === true && portalRatingFlow.manual?.surfaceOpen === true && portalRatingFlow.pageErrors.length === 0, JSON.stringify(portalRatingFlow));

  const manifest = JSON.parse(readFileSync(join(ROOT, 'release', 'packages', 'MANIFEST.json'), 'utf8'));
  const manifestFiles = name => (manifest.packages.find(pkg => pkg.name === name)?.files || []).map(file => (typeof file === 'string' ? file : file && file.file)).filter(Boolean);
  const managerFiles = manifestFiles('ManagersConsole');
  const assetTargets = [
    [`/live${encodePath(managerFiles.find(file => file.endsWith('.js')) || 'missing.js')}`, 'text/javascript'],
    [`/live${encodePath(managerFiles.find(file => file.endsWith('.css')) || 'missing.css')}`, 'text/css'],
    [`/live${encodePath(manifestFiles('PerformanceReviewPortal').find(file => file.endsWith('.js')) || 'missing.js')}`, 'text/javascript'],
    ['/docx/docx-parse.js', 'text/javascript'],
    ['/docx/demo.css', 'text/css'],
    ['/docx/', 'text/html'],
    ['/guide/preview.html', 'text/html'],
    ['/guide/manager/preview.html', 'text/html'],
    ['/guide/section-01.png', 'image/png'],
    ['/guide/ACT-detailed-guide.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    ['/guide/manager/manager-detailed-guide.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    ['/action-tracker/test-data.json', 'application/json'],
    ['/action-tracker/styles.css', 'text/css'],
    ['/action-tracker/app.js', 'text/javascript'],
    ['/reporting-suite/test-data.json', 'application/json'],
    ['/reporting-suite/styles.css', 'text/css'],
    ['/reporting-suite/render.js', 'text/javascript'],
    ['/reporting-suite/app.js', 'text/javascript']
  ];
  const assetResults = [];
  for (const [path, type] of assetTargets) {
    const res = await fetch(base + path, { method: 'HEAD' });
    assetResults.push({ path, status: res.status, type: res.headers.get('content-type'), expected: type, nosniff: res.headers.get('x-content-type-options'), cache: res.headers.get('cache-control') });
  }
  check('app, docx and guide assets serve with safe headers', assetResults.every(item => item.status === 200 && (item.type || '').startsWith(item.expected) && item.nosniff === 'nosniff' && item.cache === 'no-store'), JSON.stringify(assetResults.filter(item => item.status !== 200 || !(item.type || '').startsWith(item.expected) || item.nosniff !== 'nosniff' || item.cache !== 'no-store')));

  const fallbackRes = await fetch(`${base}/package/PerformanceReviewPortal/Managers%20Console.html`, { redirect: 'manual' });
  const fallbackTarget = await fetch(`${base}/live/Managers%20Console.html`);
  const fallbackText = await fallbackTarget.text();
  check('package cross-app link redirects to the live page', fallbackRes.status === 302 && fallbackRes.headers.get('location') === '/live/Managers%20Console.html' && fallbackTarget.status === 200 && fallbackText.includes('<html'), JSON.stringify({ status: fallbackRes.status, location: fallbackRes.headers.get('location'), target: fallbackTarget.status }));
  const missingPackage = await fetch(`${base}/package/PerformanceReviewPortal/not-a-real-page.html`);
  const missingLive = await fetch(`${base}/live/not-a-real-file.js`);
  check('missing files return 404', missingPackage.status === 404 && missingLive.status === 404, JSON.stringify({ package: missingPackage.status, live: missingLive.status }));

  const guardPaths = [
    ['/live/..%2F..%2Fpackage.json', 403],
    ['/live/..%5C..%5Cpackage.json', 403],
    ['/live/%2e%2e/package.json', 404],
    ['/live/ACTPrerelease.html%00.txt', 400],
    ['/live/%E0%A4%A', 400],
    ['/nope', 404],
    ['/api/nope', 404]
  ];
  const guardResults = [];
  for (const [path, expected] of guardPaths) guardResults.push([path, (await fetch(base + path)).status, expected]);
  check('bad paths are blocked and unknown routes return 404', guardResults.every(([, actual, expected]) => actual === expected), JSON.stringify(guardResults.filter(([, actual, expected]) => actual !== expected)));
  const postState = await fetch(`${base}/api/state`, { method: 'POST' });
  const putPage = await fetch(`${base}/`, { method: 'PUT' });
  check('non-read methods are rejected with 405', postState.status === 405 && putPage.status === 405 && (postState.headers.get('allow') || '').includes('GET'), JSON.stringify({ post: postState.status, put: putPage.status }));

  const hostBad = await rawGet(port, '/', 'evil.example');
  const hostBadApi = await rawGet(port, '/api/state', `127.0.0.1.evil.example:${port}`);
  const hostBadPort = await rawGet(port, '/', '127.0.0.1:1');
  const hostLocal = await rawGet(port, '/', `localhost:${port}`);
  const hostUpper = await rawGet(port, '/', `LOCALHOST:${port}`);
  const hostLoop = await rawGet(port, '/api/state', `127.0.0.1:${port}`);
  check('host guard accepts 127.0.0.1 and localhost only', hostBad.status === 403 && hostBad.text === 'forbidden host' && hostBadApi.status === 403 && hostBadPort.status === 403 && hostLocal.status === 200 && hostUpper.status === 200 && hostLoop.status === 200 && hostLoop.text.includes('"ok":true'), JSON.stringify({ bad: hostBad.status, badApi: hostBadApi.status, badPort: hostBadPort.status, localhost: hostLocal.status, upper: hostUpper.status, loop: hostLoop.status }));

  await stopShelf(shelf);
  check('real-repo shelf server wrote no stderr', shelf.err.trim() === '', shelf.err.trim());

  // 2. Live change tracking in an isolated copy with no manifest.
  tempRoot = mkdtempSync(join(tmpdir(), 'local-apps-check-'));
  const dataRoot = join(tempRoot, 'data');
  const liveDir = join(dataRoot, 'release', 'daytona-utility-main');
  const pkgDir = join(dataRoot, 'release', 'packages', 'ACTPrerelease');
  mkdirSync(liveDir, { recursive: true });
  mkdirSync(pkgDir, { recursive: true });
  const liveHtml = join(liveDir, 'ACTPrerelease.html');
  const livePayload = join(liveDir, 'ACT101_Email_Assets.payload.txt');
  const pkgHtml = join(pkgDir, 'ACTPrerelease.html');
  const pkgPayload = join(pkgDir, 'ACT101_Email_Assets.payload.txt');
  const fixtureHtml = rev => `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>ACT fixture</title></head><body><h1 id="fixture">ACT shelf fixture</h1><p id="rev">${rev}</p></body></html>\n`;
  for (const file of [liveHtml, pkgHtml]) writeFileSync(file, fixtureHtml('A1'));
  for (const file of [livePayload, pkgPayload]) writeFileSync(file, 'fixture payload\n');

  const fPort = await freePort();
  const fBase = `http://127.0.0.1:${fPort}`;
  let fixture = await startShelfReady(fPort, fBase, { LOCAL_APPS_ROOT: dataRoot }, 'Fixture shelf server');

  let fState = await getState(fBase);
  const actLive0 = versionOf(fState, 'act', 'live');
  const actPkg0 = versionOf(fState, 'act', 'package');
  check('fixture starts with no changes and both ACT files in sync', fState.ok === true && fState.summary.apps === 10 && fState.summary.versions === 17 && Array.isArray(fState.changes) && fState.changes.length === 0 && actLive0.entryOk === true && actLive0.files === 2 && actPkg0.entryOk === true && actPkg0.files === 2 && actLive0.sync.ok === true && actPkg0.sync.ok === true && actLive0.sync.diff.length === 0 && Number.isFinite(Date.parse(actLive0.updatedAt)), JSON.stringify({ summary: fState.summary, live: actLive0, pkg: actPkg0 }));
  check('fixture reports missing versions and routes as unavailable', versionOf(fState, 'act', 'snapshot').entryOk === false && versionOf(fState, 'act', 'snapshot').missing.includes('ACTPrerelease.html') && (await fetch(`${fBase}/snapshot/ACTPrerelease.html`)).status === 404 && (await fetch(`${fBase}/live/ACTPrerelease.html`)).status === 200 && (await fetch(`${fBase}/live/ACT101_Email_Assets.payload.txt`)).status === 200);

  const liveHashBefore = actLive0.version;
  writeFileSync(liveHtml, fixtureHtml('B2'));
  fState = await waitState(fBase, next => next.changes.some(change => change.app === 'act' && change.version === 'live' && change.file === 'ACTPrerelease.html' && change.kind === 'modified'));
  const live1 = versionOf(fState, 'act', 'live');
  const pkg1 = versionOf(fState, 'act', 'package');
  let newest = fState.changes[0];
  const liveEdit = await (await fetch(`${fBase}/live/ACTPrerelease.html`)).text();
  check('live edit appears as one modified change and breaks sync', fState.changes.length === 1 && newest.kind === 'modified' && newest.version === 'live' && newest.app === 'act' && newest.appName === 'ACT Prerelease' && newest.versionLabel === 'Live source' && newest.file === 'ACTPrerelease.html' && newest.seq === 1 && live1.version !== liveHashBefore && live1.entryOk === true && live1.sync.ok === false && live1.sync.diff.join() === 'ACTPrerelease.html' && pkg1.sync.ok === false && pkg1.sync.diff.join() === 'ACTPrerelease.html' && liveEdit.includes('B2'), JSON.stringify({ newest, live1: live1.sync, pkg1: pkg1.sync, hash: [liveHashBefore, live1.version] }));

  copyFileSync(liveHtml, pkgHtml);
  fState = await waitState(fBase, next => next.changes[0].version === 'package' && next.changes[0].kind === 'modified' && versionOf(next, 'act', 'live').sync.ok === true);
  newest = fState.changes[0];
  check('package edit syncs both copies and records the change', newest.file === 'ACTPrerelease.html' && newest.kind === 'modified' && newest.seq === 2 && fState.changes[1].seq === 1 && versionOf(fState, 'act', 'live').sync.ok === true && versionOf(fState, 'act', 'package').sync.ok === true && versionOf(fState, 'act', 'package').version === live1.version, JSON.stringify({ newest, sync: versionOf(fState, 'act', 'live').sync }));

  unlinkSync(pkgPayload);
  fState = await waitState(fBase, next => next.changes[0].version === 'package' && next.changes[0].kind === 'removed' && next.changes[0].file === 'ACT101_Email_Assets.payload.txt');
  newest = fState.changes[0];
  check('removed support file is tracked and blocks its route', newest.seq === 3 && newest.kind === 'removed' && versionOf(fState, 'act', 'package').entryOk === true && versionOf(fState, 'act', 'package').missing.includes('ACT101_Email_Assets.payload.txt') && versionOf(fState, 'act', 'package').sync.diff.includes('ACT101_Email_Assets.payload.txt') && versionOf(fState, 'act', 'live').sync.ok === false && (await fetch(`${fBase}/package/ACTPrerelease/ACT101_Email_Assets.payload.txt`)).status === 404, JSON.stringify({ newest, pkg: versionOf(fState, 'act', 'package').missing }));

  unlinkSync(pkgHtml);
  fState = await waitState(fBase, next => next.changes[0].version === 'package' && next.changes[0].kind === 'removed' && versionOf(next, 'act', 'package').entryOk === false);
  newest = fState.changes[0];
  const removedEntry = await fetch(`${fBase}/package/ACTPrerelease/ACTPrerelease.html`, { redirect: 'manual' });
  check('removed package entry marks the version unavailable and falls back to live', newest.file === 'ACTPrerelease.html' && newest.seq === 4 && versionOf(fState, 'act', 'package').missing.length === 2 && versionOf(fState, 'act', 'live').sync.diff.length === 2 && removedEntry.status === 302 && removedEntry.headers.get('location') === '/live/ACTPrerelease.html', JSON.stringify({ newest, pkg: versionOf(fState, 'act', 'package'), fallback: [removedEntry.status, removedEntry.headers.get('location')] }));

  copyFileSync(liveHtml, pkgHtml);
  writeFileSync(pkgPayload, readFileSync(livePayload));
  fState = await waitState(fBase, next => versionOf(next, 'act', 'package').entryOk === true && versionOf(next, 'act', 'package').sync.ok === true && next.changes.filter(change => change.version === 'package' && change.kind === 'added').length === 2);
  const added = fState.changes.filter(change => change.version === 'package' && change.kind === 'added');
  check('restored package files are tracked as added and sync is green again', fState.changes.length === 6 && added.length === 2 && added.every(change => change.seq >= 5) && versionOf(fState, 'act', 'live').sync.ok === true && versionOf(fState, 'act', 'package').sync.ok === true && (await fetch(`${fBase}/package/ACTPrerelease/ACTPrerelease.html`)).status === 200 && (await fetch(`${fBase}/package/ACTPrerelease/ACT101_Email_Assets.payload.txt`)).status === 200 && fState.changes.every((change, index, list) => index === 0 || list[index - 1].seq >= change.seq), JSON.stringify({ count: fState.changes.length, added, latest: fState.changes.map(change => [change.seq, change.kind, change.version, change.file]) }));

  const oldStartedAt = fState.startedAt;
  await stopShelf(fixture);
  check('fixture shelf server wrote no stderr', fixture.err.trim() === '', fixture.err.trim());

  // 3. Browser preview reload and restart recovery on a fresh fixture server.
  fixture = await startShelfReady(fPort, fBase, { LOCAL_APPS_ROOT: dataRoot }, 'Fresh fixture shelf server');
  const beforeRestart = await getState(fBase);
  check('fresh fixture server starts with a clean change list', beforeRestart.changes.length === 0 && beforeRestart.startedAt !== oldStartedAt && versionOf(beforeRestart, 'act', 'live').entryOk === true && versionOf(beforeRestart, 'act', 'live').sync.ok === true, JSON.stringify({ startedAt: beforeRestart.startedAt, changes: beforeRestart.changes.length }));

  if (!browser) browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  const externalRequests = [];
  let restarting = false;
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    if (restarting && /ERR_CONNECTION_REFUSED/.test(message.text())) return;
    errors.push(`console: ${message.text()}`);
  });
  page.on('request', req => {
    const url = req.url();
    if (url.startsWith(fBase) || url.startsWith('about:') || url.startsWith('data:') || url.startsWith('blob:')) return;
    externalRequests.push(url);
  });
  const frameText = () => page.evaluate(() => document.getElementById('previewFrame')?.contentDocument?.getElementById('rev')?.textContent || '');
  const waitFrame = rev => page.waitForFunction(expected => document.getElementById('previewFrame')?.contentDocument?.getElementById('rev')?.textContent === expected, rev, { timeout: 8000 });

  await page.goto(`${fBase}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /^Watching /.test(document.getElementById('watchPill')?.textContent || '') && /^Live /.test(document.getElementById('pollPill')?.textContent || ''), null, { timeout: 8000 });
  const cards = await page.locator('#apps .app h2').allTextContents();
  check('shelf page lists all apps, the round table and version rows', JSON.stringify(cards) === JSON.stringify(['ACT Prerelease', 'Manager Console', 'Performance Review Portal', 'Performance Review Reporting', 'BevLytiq Sales Hub', 'Docx Reader', 'Action Tracker', 'Reporting Suite', 'MVGO Catalog Counts', 'TOP SECRET', 'Agent Round Table']) && await page.locator('#apps .version').count() === 18 && await page.locator('#changeEmpty').isVisible() && await page.locator('#changeList .change').count() === 0, JSON.stringify(cards));

  const actRow = page.locator('#apps .app').nth(0).locator('.version').nth(0);
  const managerRow = page.locator('#apps .app').nth(1).locator('.version').nth(0);
  const managerGuard = await managerRow.evaluate(row => ({ previewDisabled: row.querySelector('.v-actions button')?.disabled, hasHref: row.querySelector('.v-actions a')?.hasAttribute('href'), missing: row.querySelector('.v-chips .chip.bad')?.textContent || '', missingHidden: row.querySelector('.v-chips .chip.bad')?.hidden }));
  const actRow0 = await actRow.evaluate(row => ({ open: row.querySelector('.v-actions a')?.getAttribute('href'), sync: row.querySelector('.v-chips .chip')?.textContent || '', files: row.querySelector('.v-meta span')?.textContent || '', path: row.querySelector('.v-path')?.textContent || '', hash: row.querySelector('.v-hash')?.textContent || '' }));
  check('missing entries disable preview and Open, and ready entries show sync state', managerGuard.previewDisabled === true && managerGuard.hasHref === false && managerGuard.missingHidden === false && managerGuard.missing.includes('Managers Console.html') && actRow0.open === '/live/ACTPrerelease.html' && actRow0.sync === 'In sync with release package' && actRow0.files === '2 files' && actRow0.path === '/live/ACTPrerelease.html' && /^v[0-9a-f]{8}$/.test(actRow0.hash), JSON.stringify({ managerGuard, actRow0 }));

  await actRow.locator('.v-actions button').click();
  await waitFrame('B2');
  const previewBypass = await page.evaluate(() => {
    const frameWindow = document.getElementById('previewFrame')?.contentWindow;
    return { bypass: frameWindow?.__LOCAL_APP_BYPASS__ === true, msal: Boolean(frameWindow?.msal?.PublicClientApplication), fetchPatched: String(frameWindow?.fetch || '').includes('localActFetch') };
  });
  check('shelf preview pages receive the local bypass script', previewBypass.bypass && previewBypass.msal && previewBypass.fetchPatched, JSON.stringify(previewBypass));
  const opened = await page.evaluate(() => ({
    hidden: document.getElementById('previewPanel')?.hidden,
    title: document.getElementById('previewTitle')?.textContent || '',
    openHref: document.getElementById('previewOpen')?.getAttribute('href') || '',
    stateText: document.getElementById('previewState')?.textContent || '',
    btnText: document.querySelector('#apps .app .version .v-actions button')?.textContent || '',
    pressed: document.querySelector('#apps .app .version .v-actions button')?.getAttribute('aria-pressed'),
    rowPreviewing: document.querySelector('#apps .app .version')?.classList.contains('is-previewing'),
    frameUrl: document.getElementById('previewFrame')?.getAttribute('src') || ''
  }));
  check('Preview opens the chosen live version and shows its content', opened.hidden === false && opened.title === 'ACT Prerelease — Live source' && opened.openHref === '/live/ACTPrerelease.html' && opened.btnText === 'Close preview' && opened.pressed === 'true' && opened.rowPreviewing === true && opened.frameUrl === '/live/ACTPrerelease.html' && /^Loaded /.test(opened.stateText), JSON.stringify(opened));

  writeFileSync(liveHtml, fixtureHtml('C3'));
  await page.waitForFunction(() => !document.getElementById('toast')?.hidden && document.getElementById('toast')?.textContent === 'Changed: ACTPrerelease.html (modified) · ACT Prerelease · Live source' && document.querySelectorAll('#changeList .change').length === 1 && document.getElementById('changeEmpty')?.hidden === true && (document.getElementById('previewState')?.textContent || '').startsWith('Reloaded after a file change'), null, { timeout: 8000 });
  await waitFrame('C3');
  const afterChange = await page.evaluate(() => ({
    toast: document.getElementById('toast')?.textContent || '',
    previewState: document.getElementById('previewState')?.textContent || '',
    changes: document.querySelectorAll('#changeList .change').length,
    changeCount: document.getElementById('changeCount')?.textContent || '',
    emptyHidden: document.getElementById('changeEmpty')?.hidden,
    firstChange: document.querySelector('#changeList .change-file')?.textContent || '',
    dot: document.querySelector('#changeList .change-dot')?.className || '',
    actSync: document.querySelector('#apps .app .version .v-chips .chip')?.textContent || '',
    actSyncClass: document.querySelector('#apps .app .version .v-chips .chip')?.className || ''
  }));
  check('a live edit shows a toast, a feed row and reloads the preview', afterChange.toast === 'Changed: ACTPrerelease.html (modified) · ACT Prerelease · Live source' && afterChange.changes === 1 && afterChange.changeCount === '1 since server start' && afterChange.emptyHidden === true && afterChange.firstChange.includes('ACTPrerelease.html') && afterChange.firstChange.includes('modified') && /change-dot modified/.test(afterChange.dot) && afterChange.previewState.startsWith('Reloaded after a file change') && afterChange.actSync === 'Differs from release package (1 file)' && /\bwarn\b/.test(afterChange.actSyncClass) && await frameText() === 'C3', JSON.stringify(afterChange));

  await page.locator('#previewClose').click();
  const closed = await page.evaluate(() => {
    const active = document.activeElement;
    const firstButton = document.querySelector('#apps .app .version .v-actions button');
    return {
      hidden: document.getElementById('previewPanel')?.hidden,
      src: document.getElementById('previewFrame')?.getAttribute('src') || '',
      btnText: firstButton?.textContent || '',
      pressed: firstButton?.getAttribute('aria-pressed'),
      rowPreviewing: document.querySelector('#apps .app .version')?.classList.contains('is-previewing'),
      focusIsButton: active === firstButton
    };
  });
  check('closing the preview hides it and returns focus to Preview', closed.hidden === true && closed.src === 'about:blank' && closed.btnText === 'Preview' && closed.pressed === 'false' && closed.rowPreviewing === false && closed.focusIsButton === true, JSON.stringify(closed));

  await page.locator('#apps .app .version .v-actions button').first().click();
  await waitFrame('C3');
  await page.locator('#autoReload').uncheck();
  const stateBeforePaused = await page.locator('#previewState').textContent();
  writeFileSync(liveHtml, fixtureHtml('D4'));
  await page.waitForFunction(() => document.querySelectorAll('#changeList .change').length === 2 && document.getElementById('changeCount')?.textContent === '2 since server start', null, { timeout: 8000 });
  await sleep(600);
  const paused = await page.evaluate(() => ({
    checked: document.getElementById('autoReload')?.checked,
    previewState: document.getElementById('previewState')?.textContent || '',
    frame: document.getElementById('previewFrame')?.contentDocument?.getElementById('rev')?.textContent || '',
    changes: document.querySelectorAll('#changeList .change').length
  }));
  check('with reload-on-change off, a new edit does not reload the preview', paused.checked === false && paused.frame === 'C3' && paused.previewState === stateBeforePaused && paused.changes === 2 && (await page.locator('#changeList .change-file').first().textContent()).includes('ACTPrerelease.html'), JSON.stringify({ stateBeforePaused, paused }));

  await page.locator('#previewReload').click();
  await waitFrame('D4');
  const manual = await page.evaluate(() => ({ previewState: document.getElementById('previewState')?.textContent || '', checked: document.getElementById('autoReload')?.checked }));
  check('Reload button loads the latest file even with reload-on-change off', manual.checked === false && manual.previewState.startsWith('Reloaded · ') && !manual.previewState.startsWith('Reloaded after') && await frameText() === 'D4', JSON.stringify(manual));

  // Mark the current preview document so the restart wait can tell the reloaded copy from the old one.
  // The frame already shows D4, so waiting for D4 alone can pass before the reload replaces the document.
  const restartMarker = 'data-check-before-restart';
  await page.evaluate(attr => {
    const root = document.getElementById('previewFrame')?.contentDocument?.documentElement;
    if (!root) throw new Error('Preview document is not ready before restart');
    root.setAttribute(attr, '1');
  }, restartMarker);
  restarting = true;
  await stopShelf(fixture);
  check('fresh fixture shelf server wrote no stderr', fixture.err.trim() === '', fixture.err.trim());
  fixture = await startShelfReady(fPort, fBase, { LOCAL_APPS_ROOT: dataRoot }, 'Restarted fixture shelf server');
  await page.waitForFunction(attr => {
    const stateText = document.getElementById('previewState')?.textContent || '';
    const doc = document.getElementById('previewFrame')?.contentDocument;
    return stateText.startsWith('Reloaded after the shelf server restarted') && doc?.getElementById('rev')?.textContent === 'D4' && doc.documentElement?.hasAttribute(attr) === false;
  }, restartMarker, { timeout: 12000 });
  restarting = false;
  const afterRestart = await page.evaluate(() => ({
    poll: document.getElementById('pollPill')?.textContent || '',
    dotOff: document.getElementById('liveDot')?.classList.contains('off'),
    previewState: document.getElementById('previewState')?.textContent || '',
    changes: document.querySelectorAll('#changeList .change').length,
    emptyHidden: document.getElementById('changeEmpty')?.hidden,
    changeCount: document.getElementById('changeCount')?.textContent || '',
    checked: document.getElementById('autoReload')?.checked,
    btnText: document.querySelector('#apps .app .version .v-actions button')?.textContent || '',
    pressed: document.querySelector('#apps .app .version .v-actions button')?.getAttribute('aria-pressed')
  }));
  const restartedState = await getState(fBase);
  check('restart clears the feed, reloads the preview and keeps it open', restartedState.startedAt !== oldStartedAt && restartedState.changes.length === 0 && /^Live /.test(afterRestart.poll) && afterRestart.dotOff === false && afterRestart.changes === 0 && afterRestart.emptyHidden === false && afterRestart.changeCount === '' && afterRestart.previewState.startsWith('Reloaded after the shelf server restarted') && afterRestart.checked === false && afterRestart.btnText === 'Close preview' && afterRestart.pressed === 'true' && await frameText() === 'D4', JSON.stringify({ afterRestart, startedAt: [oldStartedAt, restartedState.startedAt], restartedChanges: restartedState.changes.length, frame: await frameText() }));

  await page.locator('#autoReload').check();
  writeFileSync(liveHtml, fixtureHtml('E5'));
  await page.waitForFunction(() => !document.getElementById('toast')?.hidden && document.getElementById('toast')?.textContent === 'Changed: ACTPrerelease.html (modified) · ACT Prerelease · Live source' && document.querySelectorAll('#changeList .change').length === 1 && (document.getElementById('previewState')?.textContent || '').startsWith('Reloaded after a file change'), null, { timeout: 8000 });
  await waitFrame('E5');
  const postRestartState = await getState(fBase);
  check('a new edit after restart tracks from a reset cursor and reloads', postRestartState.changes.length === 1 && postRestartState.changes[0].seq === 1 && postRestartState.changes[0].kind === 'modified' && await frameText() === 'E5' && await page.locator('#changeList .change').count() === 1 && await page.locator('#changeCount').textContent() === '1 since server start', JSON.stringify({ changes: postRestartState.changes, frame: await frameText() }));

  check('restarted fixture shelf server wrote no stderr', fixture.err.trim() === '', fixture.err.trim());
  check('shelf page makes no external requests and logs no errors', externalRequests.length === 0 && errors.length === 0, JSON.stringify({ externalRequests, errors }));
  await context.close();

  // 4. Round-table auto-start, reuse, and restart on an isolated copy.
  const rtRoot = join(tempRoot, 'roundtable-isolated');
  mkdirSync(join(rtRoot, 'tools'), { recursive: true });
  copyFileSync(join(ROOT, 'agent-roundtable.html'), join(rtRoot, 'agent-roundtable.html'));
  for (const rel of ['agent-roundtable-server.mjs', 'xlsx-export.mjs', 'roundtable-tracker.mjs', 'roundtable-media.mjs', 'roundtable-log.mjs', 'team-hub.mjs', 'team-hub-conversations.mjs', 'roundtable-fix-requests.mjs', 'roundtable-workflows.mjs', 'watch-fix-requests.mjs']) {
    copyFileSync(join(ROOT, 'tools', rel), join(rtRoot, 'tools', rel));
  }
  cpSync(join(ROOT, 'tools', 'roundtable'), join(rtRoot, 'tools', 'roundtable'), { recursive: true });
  mkdirSync(join(rtRoot, 'test-results'), { recursive: true });
  const rtPort = await freePort();
  const rtBase = `http://127.0.0.1:${rtPort}`;
  const rtEnv = {
    LOCAL_APPS_ROOT: dataRoot,
    ROUNDTABLE_AUTOSTART: '1',
    ROUNDTABLE_PORT: String(rtPort),
    ROUNDTABLE_SERVER: join(rtRoot, 'tools', 'agent-roundtable-server.mjs')
  };
  const autoPort = await freePort();
  const autoBase = `http://127.0.0.1:${autoPort}`;
  const autoShelf = await startShelfReady(autoPort, autoBase, rtEnv, 'Auto-start shelf server');
  let autoState = await waitState(autoBase, next => next.team?.roundtable?.up === true, 15000);
  const autoRt = autoState.team?.roundtable || {};
  if (Number.isInteger(autoRt.pid)) roundtablePids.add(autoRt.pid);
  let rtHealth = null;
  try { rtHealth = await (await fetch(`${rtBase}/api/health`)).json(); } catch {}
  const rtStateRes = await fetch(`${rtBase}/api/state`).catch(() => null);
  check('shelf starts the round-table server automatically and reports it up', autoRt.up === true && autoRt.autoStart === true && autoRt.managed === true && Number.isInteger(autoRt.pid) && autoRt.url === `http://127.0.0.1:${rtPort}/agent-roundtable.html` && rtHealth?.ok === true && rtHealth?.service === 'agent-roundtable' && rtStateRes?.status === 200, JSON.stringify({ autoRt, rtHealth, rtState: rtStateRes?.status }));

  if (!browser) browser = await chromium.launch();
  const autoPage = await browser.newPage();
  try {
    await autoPage.goto(`${autoBase}/`, { waitUntil: 'domcontentloaded' });
    await autoPage.waitForFunction(() => [...document.querySelectorAll('#apps .app')].at(-1)?.querySelector('.v-chips .chip')?.textContent === 'Watcher running', null, { timeout: 8000 });
    const card = await autoPage.evaluate(() => {
      const node = [...document.querySelectorAll('#apps .app')].at(-1);
      return { chip: node?.querySelector('.v-chips .chip')?.textContent || '', note: node?.querySelector('.v-note')?.textContent || '', href: node?.querySelector('.v-actions a')?.href || '' };
    });
    check('shelf page shows the auto-started round table as running', card.chip === 'Watcher running' && card.note.includes('starts this watcher automatically') && card.href === `http://127.0.0.1:${rtPort}/agent-roundtable.html`, JSON.stringify(card));
  } finally {
    await autoPage.close();
  }

  const dummyPort = await freePort();
  const dummyServer = createHttpServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{}');
  });
  await new Promise(done => dummyServer.listen(dummyPort, '127.0.0.1', done));
  try {
    const dummyShelfPort = await freePort();
    const dummyBase = `http://127.0.0.1:${dummyShelfPort}`;
    const dummyShelf = await startShelfReady(dummyShelfPort, dummyBase, { LOCAL_APPS_ROOT: dataRoot, ROUNDTABLE_AUTOSTART: '0', ROUNDTABLE_PORT: String(dummyPort), ROUNDTABLE_SERVER: '' }, 'Health-check shelf server');
    const dummyState = await waitState(dummyBase, next => next.team?.roundtable?.checkedAt != null, 8000);
    const dummyRt = dummyState.team?.roundtable || {};
    check('a non-round-table 200 response does not count as the round table running', dummyRt.up === false && dummyRt.autoStart === false, JSON.stringify(dummyRt));
    await stopShelf(dummyShelf);
  } finally {
    await new Promise(done => {
      dummyServer.close(done);
      dummyServer.closeAllConnections?.();
    });
  }

  const reusePort = await freePort();
  const reuseBase = `http://127.0.0.1:${reusePort}`;
  const reuseShelf = await startShelfReady(reusePort, reuseBase, rtEnv, 'Reuse shelf server');
  const reuseState = await waitState(reuseBase, next => next.team?.roundtable?.up === true, 8000);
  const reuseRt = reuseState.team?.roundtable || {};
  check('a shelf reuses a round table that is already running', reuseRt.up === true && reuseRt.autoStart === true && reuseRt.managed === false && reuseRt.pid === null && (await fetch(`${rtBase}/api/health`)).ok, JSON.stringify(reuseRt));
  await stopShelf(reuseShelf);
  let afterReuseOk = false;
  try { afterReuseOk = (await fetch(`${rtBase}/api/health`)).ok; } catch {}
  check('stopping a shelf leaves a round table it did not start running', afterReuseOk === true, JSON.stringify({ afterReuseOk }));

  const firstPid = autoRt.pid;
  try { process.kill(firstPid); } catch {}
  const rtRestartedState = await waitState(autoBase, next => next.team?.roundtable?.up === true && Number.isInteger(next.team?.roundtable?.pid) && next.team.roundtable.pid !== firstPid, 15000);
  const restartedRt = rtRestartedState.team?.roundtable || {};
  if (Number.isInteger(restartedRt.pid)) roundtablePids.add(restartedRt.pid);
  let restartHealth = null;
  try { restartHealth = await (await fetch(`${rtBase}/api/health`)).json(); } catch {}
  check('shelf starts a new round table after the managed one stops', restartedRt.up === true && restartedRt.managed === true && restartedRt.pid !== firstPid && restartHealth?.ok === true, JSON.stringify({ firstPid, restartedRt }));

  await stopShelf(autoShelf);
  let stoppedAfterShelf = false;
  const stopDeadline = Date.now() + 6000;
  while (Date.now() < stopDeadline) {
    try {
      const res = await fetch(`${rtBase}/api/health`, { signal: AbortSignal.timeout(600), cache: 'no-store' });
      if (!res.ok) { stoppedAfterShelf = true; break; }
    } catch {
      stoppedAfterShelf = true;
      break;
    }
    await sleep(150);
  }
  check('stopping the shelf stops the round table it started', stoppedAfterShelf, JSON.stringify({ stoppedAfterShelf }));
  check('auto-start shelf server wrote no stderr', autoShelf.err.trim() === '', autoShelf.err.trim());
} catch (error) {
  check('check script completed without an exception', false, error?.stack || String(error));
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const child of servers) await stopShelf(child).catch(() => {});
  for (const pid of roundtablePids) {
    try { process.kill(pid); } catch {}
  }
  if (tempRoot) rmSync(tempRoot, { recursive: true, force: true });
}
const failed = results.filter(result => !result.pass);
console.log(`Local App Shelf checks: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log(JSON.stringify(failed));
  process.exitCode = 1;
}

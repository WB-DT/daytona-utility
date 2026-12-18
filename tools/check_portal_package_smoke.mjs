#!/usr/bin/env node
// Extracted PerformanceReviewPortal zip browser smoke check.
// Extracts release/packages/PerformanceReviewPortal.zip into a temp folder,
// serves it on 127.0.0.1, loads every packaged HTML page in Chromium, and writes
// test-results/zip-smoke/portal-load.json. External scripts (including MSAL)
// are stubbed locally; all local requests are real and checked for errors.
// Usage: node tools/check_portal_package_smoke.mjs
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ARCHIVE = join(ROOT, 'release', 'packages', 'PerformanceReviewPortal.zip');
const MANIFEST = join(ROOT, 'release', 'packages', 'MANIFEST.json');
const REPORT = join(ROOT, 'test-results', 'zip-smoke', 'portal-load.json');
const PYTHON = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

// Minimal signed-out MSAL stub so the packaged Portal pages can initialize
// without network access and show their normal sign-in screen.
const MSAL_STUB = `
(function () {
  function noop() {}
  function logger() { return { verbose: noop, info: noop, warning: noop, error: noop }; }
  class PublicClientApplication {
    constructor(config) { this.config = config; }
    handleRedirectPromise() { return Promise.resolve(null); }
    getActiveAccount() { return null; }
    getAllAccounts() { return []; }
    setActiveAccount() {}
    acquireTokenSilent() { return Promise.reject(new Error('stub: no signed-in account')); }
    acquireTokenPopup() { return Promise.reject(new Error('stub: no signed-in account')); }
    loginPopup() { return Promise.resolve({ account: null }); }
    loginRedirect() { return Promise.resolve(); }
    logoutPopup() { return Promise.resolve(); }
    logoutRedirect() { return Promise.resolve(); }
    clearCache() { return Promise.resolve(); }
    addEventCallback() { return 'stub-event'; }
    removeEventCallback() {}
    enableAccountStorageEvents() {}
    disableAccountStorageEvents() {}
    getLogger() { return logger(); }
  }
  class InteractionRequiredAuthError extends Error {
    constructor(message) { super(message); this.name = 'InteractionRequiredAuthError'; this.errorCode = 'interaction_required'; }
  }
  class AuthError extends Error {}
  class ServerError extends Error {}
  window.msal = {
    PublicClientApplication,
    InteractionRequiredAuthError,
    AuthError,
    ServerError,
    EventType: { LOGIN_SUCCESS: 'msal:loginSuccess', ACQUIRE_TOKEN_SUCCESS: 'msal:acquireTokenSuccess', LOGOUT_SUCCESS: 'msal:logoutSuccess' },
    LogLevel: { Error: 0, Warning: 1, Info: 2, Verbose: 3 },
    BrowserCacheLocation: { LocalStorage: 'localStorage', SessionStorage: 'sessionStorage', Memory: 'memory' },
  };
})();
`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function normalizeUrl(url) {
  return url.replace(/^https?:\/\/127\.0\.0\.1:\d+/, '');
}

function buildReport(overrides = {}) {
  return {
    checkedAt: new Date().toISOString(),
    archive: 'release/packages/PerformanceReviewPortal.zip',
    archiveSha256: '',
    archiveMatchesManifest: false,
    reportingSha256: '',
    expectedSha256: '',
    reportingMatchesTested: false,
    externalStubHosts: [],
    pages: {},
    passed: false,
    failures: [],
    ...overrides,
  };
}

function writeReport(report) {
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');
}

function extractPackage(tempRoot, packageFiles) {
  const extracted = join(tempRoot, 'PerformanceReviewPortal');
  mkdirSync(extracted, { recursive: true });
  const script = [
    'import json, sys, zipfile',
    'z = zipfile.ZipFile(sys.argv[1])',
    'bad = z.testzip()',
    'if bad is not None:',
    '    raise SystemExit("corrupt zip entry: " + str(bad))',
    'names = z.namelist()',
    'if len(set(names)) != len(names):',
    '    raise SystemExit("duplicate zip entries")',
    'z.extractall(sys.argv[2])',
    'print(json.dumps(names))',
  ].join('\n');
  const result = spawnSync(PYTHON, ['-c', script, ARCHIVE, extracted], { cwd: ROOT, encoding: 'utf8' });
  if (result.error) throw new Error(`could not run ${PYTHON}: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`zip extraction failed:\n${result.stdout || ''}\n${result.stderr || ''}`);
  }
  let zipNames;
  try {
    zipNames = JSON.parse((result.stdout || '').trim().split(/\r?\n/).pop() || '[]');
  } catch {
    throw new Error('could not read the zip entry list');
  }
  const expectedNames = packageFiles.map(record => record.file).sort();
  const foundNames = [...zipNames].sort();
  if (JSON.stringify(foundNames) !== JSON.stringify(expectedNames)) {
    const extra = foundNames.filter(name => !expectedNames.includes(name));
    const missingEntries = expectedNames.filter(name => !foundNames.includes(name));
    throw new Error(`zip entries do not match the manifest (extra: ${extra.join(', ') || 'none'}; missing: ${missingEntries.join(', ') || 'none'})`);
  }
  const missing = [];
  const mismatched = [];
  for (const record of packageFiles) {
    const target = join(extracted, record.file);
    if (!existsSync(target) || !statSync(target).isFile()) {
      missing.push(record.file);
      continue;
    }
    if (statSync(target).size !== record.bytes || sha256(target) !== record.sha256) mismatched.push(record.file);
  }
  if (missing.length || mismatched.length) {
    throw new Error(`extracted zip does not match the manifest (missing: ${missing.join(', ') || 'none'}; mismatched: ${mismatched.join(', ') || 'none'})`);
  }
  return extracted;
}

function startServer(extractedRoot) {
  const server = createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('bad request');
      return;
    }
    const rel = pathname.replace(/^\/+/, '');
    const file = resolve(extractedRoot, rel);
    const rootPrefix = resolve(extractedRoot) + sep;
    if ((file !== resolve(extractedRoot) && !file.startsWith(rootPrefix)) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    if (req.method === 'HEAD') res.end();
    else res.end(readFileSync(file));
  });
  return new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => resolveListen(server));
  });
}

async function stubExternalRoute(route, externalHosts, countStub) {
  const request = route.request();
  const url = new URL(request.url());
  if (['127.0.0.1', 'localhost'].includes(url.hostname)) return route.continue();
  if (['data:', 'blob:', 'about:'].includes(url.protocol)) return route.continue();
  countStub();
  externalHosts.add(url.hostname);
  const type = request.resourceType();
  if (type === 'script') {
    const isMsal = url.hostname === 'alcdn.msauth.net';
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript; charset=utf-8',
      body: isMsal ? MSAL_STUB : '/* external script stub */',
    });
  }
  if (type === 'stylesheet') {
    return route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: '' });
  }
  if (type === 'document') {
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '' });
  }
  if (type === 'image') {
    return route.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') });
  }
  return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: '{}' });
}

async function main() {
  const report = buildReport();
  const failures = [];
  const externalHosts = new Set();
  let pages = [];
  let tempRoot = '';
  let browser;
  let server;

  // Overwrite old evidence before any step can fail, so a failed rerun can
  // never leave an earlier passing report in place.
  writeReport(buildReport({ failures: ['smoke run did not complete'] }));

  try {
    if (!existsSync(ARCHIVE)) throw new Error(`missing archive: ${ARCHIVE}`);
    report.archiveSha256 = sha256(ARCHIVE);
    const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
    const portal = manifest.packages.find(pkg => pkg.name === 'PerformanceReviewPortal');
    if (!portal) throw new Error('PerformanceReviewPortal is missing from MANIFEST.json');
    report.archiveMatchesManifest = report.archiveSha256 === portal.archive.sha256;
    if (!report.archiveMatchesManifest) failures.push('archive hash does not match manifest');

    const reportingRecord = portal.files.find(file => file.file === 'PerformanceReviewReporting.html');
    if (reportingRecord) {
      report.expectedSha256 = reportingRecord.sha256;
    } else {
      failures.push('PerformanceReviewReporting.html is missing from the manifest');
    }
    pages = portal.files.map(file => file.file).filter(name => /\.html?$/i.test(name));
    if (!pages.length) failures.push('package has no HTML pages');

    tempRoot = mkdtempSync(join(tmpdir(), 'portal-zip-smoke-'));
    const extracted = extractPackage(tempRoot, portal.files);
    if (reportingRecord) {
      report.reportingSha256 = sha256(join(extracted, 'PerformanceReviewReporting.html'));
      report.reportingMatchesTested = report.reportingSha256 === reportingRecord.sha256;
      if (!report.reportingMatchesTested) failures.push('reporting hash mismatch');
    }
    server = await startServer(extracted);
    const base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch();

    for (const pageName of pages) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      let externalStubbedCount = 0;
      await context.route('**/*', route => stubExternalRoute(route, externalHosts, () => { externalStubbedCount += 1; }));
      const page = await context.newPage();
      const pageErrors = [];
      const consoleErrors = [];
      const localBad = [];
      const localFailed = [];
      let localRequests = 0;
      page.on('pageerror', error => pageErrors.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error') consoleErrors.push(message.text());
      });
      page.on('request', request => {
        const url = new URL(request.url());
        if (['127.0.0.1', 'localhost'].includes(url.hostname)) localRequests += 1;
      });
      page.on('requestfailed', request => {
        const url = new URL(request.url());
        if (['127.0.0.1', 'localhost'].includes(url.hostname)) {
          localFailed.push({ url: normalizeUrl(request.url()), error: request.failure()?.errorText || 'failed' });
        }
      });
      page.on('response', response => {
        const url = new URL(response.url());
        if (['127.0.0.1', 'localhost'].includes(url.hostname) && response.status() >= 400) {
          localBad.push({ url: normalizeUrl(response.url()), status: response.status() });
        }
      });

      let status = 0;
      let gotoError = '';
      try {
        const response = await page.goto(`${base}/${pageName}`, { waitUntil: 'load', timeout: 30000 });
        status = response ? response.status() : 0;
        await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(1500);
      } catch (error) {
        gotoError = error.message;
      }
      let info;
      try {
        info = await page.evaluate(() => ({
          title: document.title,
          heading: (document.querySelector('h1')?.innerText || document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 200),
          bodyTextLength: (document.body?.innerText || '').trim().length,
          bodyTextStart: (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 160),
          readyState: document.readyState,
          msalStubbed: Boolean(window.msal && window.msal.PublicClientApplication),
        }));
      } catch (error) {
        info = { evaluateError: error.message };
      }
      report.pages[pageName] = {
        status,
        ...info,
        localBad,
        localFailed,
        pageErrors,
        consoleErrors,
        localRequests,
        externalStubbedCount,
        ...(gotoError ? { gotoError } : {}),
      };
      await context.close();
    }
  } catch (error) {
    const message = error?.message || String(error);
    failures.push(message);
    report.error = message;
    console.error(error);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await new Promise(resolveClose => server.close(() => resolveClose()));
    if (tempRoot) rmSync(tempRoot, { recursive: true, force: true });
  }

  report.externalStubHosts = [...externalHosts].sort();
  for (const pageName of pages) {
    const result = report.pages[pageName];
    if (!result) {
      failures.push(`${pageName}: page result missing`);
      continue;
    }
    if (result.status !== 200) failures.push(`${pageName}: status ${result.status}`);
    if (result.gotoError) failures.push(`${pageName}: goto error ${result.gotoError}`);
    if (result.evaluateError) failures.push(`${pageName}: evaluate error ${result.evaluateError}`);
    if (result.readyState !== 'complete') failures.push(`${pageName}: readyState ${result.readyState}`);
    if (!(result.bodyTextLength > 0)) failures.push(`${pageName}: empty body text`);
    if (result.localBad.length) failures.push(`${pageName}: local bad responses ${JSON.stringify(result.localBad)}`);
    if (result.localFailed.length) failures.push(`${pageName}: local failed requests ${JSON.stringify(result.localFailed)}`);
    if (result.pageErrors.length) failures.push(`${pageName}: page errors ${JSON.stringify(result.pageErrors)}`);
  }
  report.failures = failures;
  report.passed = failures.length === 0;
  writeReport(report);

  for (const pageName of pages) {
    const result = report.pages[pageName];
    if (!result) {
      console.log(`${pageName}: MISSING`);
      continue;
    }
    console.log(`${pageName}: HTTP ${result.status}, title=${JSON.stringify(result.title)}, bodyTextLength=${result.bodyTextLength}, localBad=${result.localBad.length}, localFailed=${result.localFailed.length}, pageErrors=${result.pageErrors.length}, consoleErrors=${result.consoleErrors.length}`);
    if (result.localBad.length) console.log('  localBad:', JSON.stringify(result.localBad));
    if (result.localFailed.length) console.log('  localFailed:', JSON.stringify(result.localFailed));
    if (result.pageErrors.length) console.log('  pageErrors:', JSON.stringify(result.pageErrors));
  }
  console.log(`archive sha matches manifest: ${report.archiveMatchesManifest}`);
  console.log(`reporting sha matches manifest: ${report.reportingMatchesTested}`);
  console.log(`external stub hosts: ${report.externalStubHosts.join(', ')}`);
  console.log(`report: test-results/zip-smoke/portal-load.json`);
  console.log(report.passed ? 'PORTAL SMOKE PASS' : `PORTAL SMOKE FAIL: ${report.failures.join('; ')}`);
  process.exitCode = report.passed ? 0 : 1;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

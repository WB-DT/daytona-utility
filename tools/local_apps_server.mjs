#!/usr/bin/env node
// Local App Shelf: serves every full app version from the team on 127.0.0.1
// and tracks app file changes live for local-apps.html.
//
// Usage:
//   node tools/local_apps_server.mjs
//   PORT=4440 node tools/local_apps_server.mjs
//   ROUNDTABLE_AUTOSTART=0 node tools/local_apps_server.mjs   (do not start the round table)
//   ROUNDTABLE_PORT=<port> node tools/local_apps_server.mjs   (test hook)
//   ROUNDTABLE_SERVER=<file> node tools/local_apps_server.mjs (test hook)
//   LOCAL_APPS_ROOT=<dir> node tools/local_apps_server.mjs   (test hook)
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const DATA_ROOT = process.env.LOCAL_APPS_ROOT ? resolve(process.env.LOCAL_APPS_ROOT) : REPO_ROOT;
const PAGE_FILE = join(REPO_ROOT, 'local-apps.html');
const DEFAULT_PORT = 4440;
const POLL_MS = 1500;
const MAX_CHANGES = 60;
const ROUNDTABLE_PORT = (() => {
  const value = Number(process.env.ROUNDTABLE_PORT);
  return Number.isInteger(value) && value > 0 && value < 65536 ? value : 4417;
})();
const ROUNDTABLE_AUTOSTART = process.env.ROUNDTABLE_AUTOSTART !== '0';
const ROUNDTABLE_URL = `http://127.0.0.1:${ROUNDTABLE_PORT}/agent-roundtable.html`;
const ROUNDTABLE_HEALTH = `http://127.0.0.1:${ROUNDTABLE_PORT}/api/health`;
const ROUNDTABLE_SERVER = process.env.ROUNDTABLE_SERVER
  ? resolve(process.env.ROUNDTABLE_SERVER)
  : join(REPO_ROOT, 'tools', 'agent-roundtable-server.mjs');
const ROUNDTABLE_RETRY_MS = 5000;
const ROUNDTABLE_PROBE_MS = 4000;
const ROUNDTABLE_READY_POLL_MS = 700;
const ROUNDTABLE_START_TIMEOUT_MS = 15000;
const LIVE_ROOT = join(DATA_ROOT, 'release', 'daytona-utility-main');
const LOCAL_BYPASS_FILE = join(REPO_ROOT, 'tools', 'local_auth_bypass.js');
const LOCAL_FIXTURE_ROUTES = new Map([
  ['/__local/mock-data.json', [join(DATA_ROOT, 'mock-data.json'), join(REPO_ROOT, 'mock-data.json')]],
  ['/__local/manager-fixture.json', [join(REPO_ROOT, 'tools', 'manager-fixture-data.json')]]
]);

// Packaged apps take their file list from release/packages/MANIFEST.json.
// `except` and `only` pick the files that belong to one app in a shared package.
const APPS = [
  {
    id: 'act',
    name: 'ACT Prerelease',
    mark: 'ACT',
    tone: 'blue',
    build: 'ACT lane · build 6.10.26-act44-cache-hardening-1',
    summary: 'Representative account workspace with the Manager Console notification bridge, activity cache and diagnostics.',
    versions: [
      {
        id: 'live', label: 'Live source', note: 'Working copy. Edits show here at once.', syncWith: 'package',
        manifest: 'ACTPrerelease', root: 'release/daytona-utility-main', prefix: '/live/', entry: 'ACTPrerelease.html'
      },
      {
        id: 'package', label: 'Release package', note: 'Frozen upload build from release/packages.', syncWith: 'live',
        manifest: 'ACTPrerelease', root: 'release/packages/ACTPrerelease', prefix: '/package/ACTPrerelease/', entry: 'ACTPrerelease.html'
      },
      {
        id: 'snapshot', label: 'Earlier build snapshot', note: 'Dec 16 baseline in build/. Not the current app.',
        root: 'build', prefix: '/snapshot/', entry: 'ACTPrerelease.html',
        files: ['ACTPrerelease.html', 'ACT101_Email_Assets.payload.txt', 'act-payload-loader.js', 'act-diagnostics.js']
      }
    ]
  },
  {
    id: 'manager',
    name: 'Manager Console',
    mark: 'MC',
    tone: 'indigo',
    build: 'Console lane · queue, notes, toasts, notifications and drawer',
    summary: 'Manager workspace with the account queue, scoped account info, manager responses, note history and a notification drawer.',
    versions: [
      {
        id: 'live', label: 'Live source', note: 'Working copy. Edits show here at once.', syncWith: 'package',
        manifest: 'ManagersConsole', root: 'release/daytona-utility-main', prefix: '/live/', entry: 'Managers Console.html'
      },
      {
        id: 'package', label: 'Release package', note: 'Frozen upload build from release/packages.', syncWith: 'live',
        manifest: 'ManagersConsole', root: 'release/packages/ManagersConsole', prefix: '/package/ManagersConsole/', entry: 'Managers Console.html'
      },
      {
        id: 'snapshot', label: 'Earlier single-file build', note: 'Dec 11 snapshot in build/. Not the current app.',
        root: 'build', prefix: '/snapshot/', entry: 'ManagersConsole.html', files: ['ManagersConsole.html']
      }
    ]
  },
  {
    id: 'portal',
    name: 'Performance Review Portal',
    mark: 'PRP',
    tone: 'teal',
    build: 'Portal lane · v525 form, Page 3 scorecard and DOCX',
    summary: 'Review submission workspace. Setup, KPI scorecard, final document preview, Word export, saved and completed reviews. Includes the fictional demo review.',
    versions: [
      {
        id: 'live', label: 'Live source', note: 'Working copy. Edits show here at once.', syncWith: 'package',
        manifest: 'PerformanceReviewPortal', except: ['PerformanceReviewReporting.html'],
        root: 'release/daytona-utility-main', prefix: '/live/', entry: 'index.html'
      },
      {
        id: 'package', label: 'Release package', note: 'Frozen upload build from release/packages. Cross-app links open the live copy.', syncWith: 'live',
        manifest: 'PerformanceReviewPortal', except: ['PerformanceReviewReporting.html'],
        root: 'release/packages/PerformanceReviewPortal', prefix: '/package/PerformanceReviewPortal/', entry: 'index.html'
      }
    ]
  },
  {
    id: 'reporting',
    name: 'Performance Review Reporting',
    mark: 'PRR',
    tone: 'amber',
    build: 'Reporting lane · portal fields, team scope, leaderboard, Zenith',
    summary: 'Team reporting workspace with three tabs: team review history, live leaderboard and Zenith team dashboard. Team scope and dropdowns use Employee Information fields. Demo mode uses fictional employees.',
    versions: [
      {
        id: 'live', label: 'Live source', note: 'Working copy. Edits show here at once.', syncWith: 'package',
        manifest: 'PerformanceReviewPortal', only: ['PerformanceReviewReporting.html'],
        root: 'release/daytona-utility-main', prefix: '/live/', entry: 'PerformanceReviewReporting.html'
      },
      {
        id: 'package', label: 'Release package', note: 'Frozen upload build from release/packages. Cross-app links open the live copy.', syncWith: 'live',
        manifest: 'PerformanceReviewPortal', only: ['PerformanceReviewReporting.html'],
        root: 'release/packages/PerformanceReviewPortal', prefix: '/package/PerformanceReviewPortal/', entry: 'PerformanceReviewReporting.html'
      }
    ]
  },
  {
    id: 'sales-hub',
    name: 'BevLytiq Sales Hub',
    mark: 'BL',
    tone: 'blue',
    build: 'Dataverse live · 1.0.0-dataverse-2026-12-18',
    summary: 'Single-file inside sales hub with a Dataverse connection: Today next moves, pipeline and board, accounts, approvals, price book, quote builder and BSA agreement readiness.',
    versions: [
      {
        id: 'live', label: 'Live source', note: 'Working copy. Edits show here at once.', syncWith: 'package',
        manifest: 'BevLytiqSalesHub', root: 'release/daytona-utility-main', prefix: '/live/', entry: 'BevLytiq_Sales_Hub.html'
      },
      {
        id: 'package', label: 'Release package', note: 'Frozen upload build from release/packages.', syncWith: 'live',
        manifest: 'BevLytiqSalesHub', root: 'release/packages/BevLytiqSalesHub', prefix: '/package/BevLytiqSalesHub/', entry: 'BevLytiq_Sales_Hub.html'
      }
    ]
  },
  {
    id: 'docx',
    name: 'Docx Reader',
    mark: 'DOC',
    tone: 'rose',
    build: 'Browser reader · no server, no upload',
    summary: 'Reads Word .docx files in the page: text, tables, comments, tracked changes and links. The file stays in the browser.',
    versions: [
      {
        id: 'live', label: 'Live source', note: 'Pick tests/fixtures/sample.docx in the page.',
        root: 'docx', prefix: '/docx/', entry: 'index.html', files: ['index.html', 'demo.css', 'demo.js', 'docx-parse.js']
      }
    ]
  },
  {
    id: 'action-tracker',
    name: 'Action Tracker',
    mark: 'PBI',
    tone: 'amber',
    build: 'Local Power BI report demo · 7 pages',
    summary: 'Track actions from start to finish: compare the Dataverse Audit Log with the Fact Table and the upcoming 3 Month Only Fact Table by rep, SR manager, manager, department and activity type.',
    versions: [
      {
        id: 'local', label: 'Local test data', note: 'No sign-in. Local Power BI-style report with test data only.',
        root: 'release/action-tracker', prefix: '/action-tracker/', entry: 'index.html', query: '?demo=1',
        files: ['index.html', 'styles.css', 'app.js', 'dv-live.js', 'test-data.json']
      }
    ]
  },
  {
    id: 'reporting-suite',
    name: 'Reporting Suite',
    mark: 'RS',
    tone: 'teal',
    build: 'Local reporting suite · 8 pages · 5-min refresh',
    summary: 'Sales, actions, calls, logins, logistics, leads and workforce in one local report. Includes 12-month sales by action, account, rep and status and logged-in-today visibility.',
    versions: [
      {
        id: 'local', label: 'Local test data', note: 'No sign-in. Local reporting suite with test data only.',
        root: 'release/reporting-suite', prefix: '/reporting-suite/', entry: 'index.html',
        files: ['index.html', 'styles.css', 'render.js', 'app.js', 'test-data.json']
      }
    ]
  },
  {
    id: 'mvgo',
    name: 'MVGO Catalog Counts',
    mark: 'MVGO',
    tone: 'blue',
    build: 'Local visual report · filters, leaderboard, CSV export',
    summary: 'Catalog counts from ACT Catalog Activity and Manual Catalog Request by rep, manager, department and branch. Filters, rolling 14-day leaderboard, last 2 weeks export and activity type guide.',
    versions: [
      {
        id: 'local', label: 'Local data', note: 'No sign-in. Reads test-data.json exported from the Power BI model.',
        root: 'release/mvgo-catalog', prefix: '/mvgo/', entry: 'index.html',
        files: ['index.html', 'styles.css', 'app.js', 'test-data.json']
      }
    ]
  },
  {
    id: 'top-secret',
    name: 'TOP SECRET',
    mark: 'TS',
    tone: 'slate',
    build: 'REDACTED',
    summary: 'REDACTED',
    versions: [
      {
        id: 'local', label: 'Local test version', note: 'No sign-in. Uses local test data only.',
        root: 'release/redacted', prefix: '/redacted/', entry: 'REDACTED.html',
        files: ['REDACTED.html', 'ACT101_Email_Assets.payload.txt']
      }
    ]
  }
];

const ROUTES = [
  { prefix: '/live/', base: 'release/daytona-utility-main' },
  { prefix: '/package/', base: 'release/packages' },
  { prefix: '/snapshot/', base: 'build' },
  { prefix: '/docx/', base: 'docx' },
  { prefix: '/redacted/', base: 'release/redacted' },
  { prefix: '/action-tracker/', base: 'release/action-tracker' },
  { prefix: '/reporting-suite/', base: 'release/reporting-suite' },
  { prefix: '/mvgo/', base: 'release/mvgo-catalog' },
  { prefix: '/guide/', base: 'guide' }
];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2'
};

function scanPackageFiles(name) {
  const files = [];
  const walk = (dir, prefix) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(join(dir, entry.name), rel);
      else if (entry.isFile()) files.push(rel);
    }
  };
  walk(join(DATA_ROOT, 'release', 'packages', name), '');
  return files.sort();
}

function readManifest() {
  const filesByPackage = new Map();
  try {
    const manifest = JSON.parse(readFileSync(join(DATA_ROOT, 'release', 'packages', 'MANIFEST.json'), 'utf8'));
    for (const item of Array.isArray(manifest.packages) ? manifest.packages : []) {
      if (!item || typeof item.name !== 'string' || !Array.isArray(item.files)) continue;
      const files = item.files.map(file => (typeof file === 'string' ? file : file && file.file)).filter(Boolean);
      if (files.length) filesByPackage.set(item.name, files);
    }
  } catch {
    // No manifest (for example a small test folder): scan the package folder instead.
  }
  return filesByPackage;
}

const MANIFEST_FILES = readManifest();

function versionFiles(version) {
  if (!version.manifest) return version.files || [];
  let files = [...(MANIFEST_FILES.get(version.manifest) || scanPackageFiles(version.manifest))];
  if (version.only) files = files.filter(file => version.only.includes(file));
  if (version.except) files = files.filter(file => !version.except.includes(file));
  if (!files.includes(version.entry)) files.unshift(version.entry);
  return files;
}

function fileKey(root, file) {
  return `${root.replace(/\\/g, '/').replace(/\/+$/, '')}/${file}`.replace(/^\/+/, '');
}

const ownersByKey = new Map();
for (const app of APPS) {
  for (const version of app.versions) {
    version.files = versionFiles(version);
    for (const file of version.files) {
      const key = fileKey(version.root, file);
      if (!ownersByKey.has(key)) ownersByKey.set(key, []);
      ownersByKey.get(key).push({ app, version, file });
    }
  }
}

const filesState = new Map();
const changes = [];
let changeSeq = 0;
let lastScanAt = 0;
const startedAt = new Date().toISOString();
const roundtable = {
  url: ROUNDTABLE_URL,
  up: null,
  checkedAt: null,
  autoStart: ROUNDTABLE_AUTOSTART,
  starting: false,
  managed: false,
  pid: null
};
let roundtableChild = null;
let roundtableStartedAt = 0;
let nextRoundtableStartAt = 0;
let roundtableMissingNoticeShown = false;
let shuttingDown = false;

function cleanText(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function readJson(relPath, fallback) {
  try {
    const parsed = JSON.parse(readFileSync(join(DATA_ROOT, relPath), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function recordChange(key, kind, now) {
  changeSeq += 1;
  const ts = new Date(now).toISOString();
  for (const owner of ownersByKey.get(key) || []) {
    changes.unshift({
      seq: changeSeq,
      ts,
      kind,
      file: owner.file,
      path: key,
      app: owner.app.id,
      appName: owner.app.name,
      version: owner.version.id,
      versionLabel: owner.version.label
    });
  }
  if (changes.length > MAX_CHANGES) changes.length = MAX_CHANGES;
  console.log(`[change] ${ts} ${kind} ${key}`);
}

function scan(initial = false) {
  const now = Date.now();
  for (const key of ownersByKey.keys()) {
    const abs = join(DATA_ROOT, ...key.split('/'));
    let stat = null;
    try {
      stat = statSync(abs);
    } catch {
      stat = null;
    }
    const prev = filesState.get(key);
    if (!stat || !stat.isFile()) {
      if (!prev || !prev.missing) {
        filesState.set(key, { sig: '', hash: null, size: 0, mtimeMs: 0, missing: true });
        if (!initial && prev) recordChange(key, 'removed', now);
      }
      continue;
    }
    const sig = `${stat.size}:${Math.trunc(stat.mtimeMs)}`;
    if (prev && !prev.missing && prev.sig === sig) continue;
    let hash;
    try {
      hash = createHash('sha256').update(readFileSync(abs)).digest('hex');
    } catch {
      hash = null;
    }
    filesState.set(key, { sig, hash, size: stat.size, mtimeMs: stat.mtimeMs, missing: hash === null });
    if (!initial && prev) {
      if (prev.missing) recordChange(key, 'added', now);
      else if (prev.hash !== hash) recordChange(key, 'modified', now);
    }
  }
  lastScanAt = Date.now();
}

function buildVersionView(version) {
  const rows = version.files.map(file => {
    const key = fileKey(version.root, file);
    const state = filesState.get(key);
    return {
      file,
      hash: state?.hash || null,
      size: state && !state.missing ? state.size : 0,
      mtimeMs: state?.mtimeMs || 0,
      missing: !state || state.missing || state.hash === null
    };
  });
  const entryRow = rows.find(row => row.file === version.entry) || null;
  const missing = rows.filter(row => row.missing).map(row => row.file);
  const bytes = rows.reduce((sum, row) => sum + (row.missing ? 0 : row.size), 0);
  const updatedMs = rows.reduce((max, row) => Math.max(max, row.mtimeMs || 0), 0);
  return {
    id: version.id,
    label: version.label,
    note: version.note || '',
    url: version.prefix + encodeURI(version.entry) + (version.query || ''),
    path: fileKey(version.root, version.entry),
    files: rows.length,
    bytes,
    updatedAt: updatedMs ? new Date(updatedMs).toISOString() : null,
    version: entryRow && entryRow.hash ? entryRow.hash.slice(0, 8) : null,
    entryOk: Boolean(entryRow && !entryRow.missing),
    missing
  };
}

function buildVersions(app) {
  const views = new Map();
  for (const version of app.versions) views.set(version.id, buildVersionView(version));
  for (const version of app.versions) {
    if (!version.syncWith) continue;
    const otherVersion = app.versions.find(item => item.id === version.syncWith);
    if (!otherVersion) continue;
    const diff = [];
    for (const file of new Set([...version.files, ...otherVersion.files])) {
      const mine = filesState.get(fileKey(version.root, file));
      const theirs = filesState.get(fileKey(otherVersion.root, file));
      const mineHash = mine && !mine.missing ? mine.hash : null;
      const theirsHash = theirs && !theirs.missing ? theirs.hash : null;
      if (mineHash !== theirsHash) diff.push(file);
    }
    views.get(version.id).sync = {
      ok: diff.length === 0,
      otherLabel: views.get(otherVersion.id).label,
      diff
    };
  }
  return app.versions.map(version => views.get(version.id));
}

function readTeam() {
  const feed = readJson('test-results/team-hub/roundtable/feed.json', {});
  const rawNotes = Array.isArray(feed) ? feed : (Array.isArray(feed.messages) ? feed.messages : []);
  const notes = rawNotes
    .filter(note => note && typeof note === 'object')
    .map(note => ({
      id: cleanText(note.id, 80),
      from: cleanText(note.from || note.agent || 'Teammate', 40) || 'Teammate',
      role: cleanText(note.role, 40),
      ts: typeof note.ts === 'string' ? note.ts : null,
      text: cleanText(note.text, 500)
    }))
    .filter(note => note.text)
    .sort((a, b) => (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0))
    .slice(0, 8);

  const sessionData = readJson('test-results/team-hub/roundtable/sessions.json', {});
  const rawSessions = Array.isArray(sessionData) ? sessionData : (Array.isArray(sessionData.sessions) ? sessionData.sessions : []);
  const now = Date.now();
  const sessions = rawSessions
    .filter(session => session && typeof session === 'object' && session.id)
    .map(session => {
      const updated = Date.parse(session.updatedAt);
      const fresh = Number.isFinite(updated) && now - updated >= -60000 && now - updated <= 5 * 60 * 1000;
      return {
        id: cleanText(session.id, 60),
        label: cleanText(session.label || session.id, 60) || cleanText(session.id, 60),
        role: cleanText(session.role, 40),
        status: cleanText(session.status, 20) || 'active',
        summary: cleanText(session.summary, 160),
        updatedAt: session.updatedAt || null,
        active: fresh && session.status !== 'left'
      };
    })
    .filter(session => session.active)
    .slice(0, 5);

  return { notes, sessions, roundtable: { ...roundtable } };
}

function refresh() {
  if (Date.now() - lastScanAt > 500) scan(false);
  const apps = APPS.map(app => ({
    id: app.id,
    name: app.name,
    mark: app.mark,
    tone: app.tone,
    build: app.build,
    summary: app.summary,
    versions: buildVersions(app)
  }));
  const versions = apps.reduce((sum, app) => sum + app.versions.length, 0);
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    pollMs: POLL_MS,
    startedAt,
    summary: { apps: apps.length, versions, files: ownersByKey.size },
    apps,
    changes: changes.slice(0, 40),
    team: readTeam()
  };
}

function forwardRoundtableOutput(stream, write) {
  let pending = '';
  stream.setEncoding('utf8');
  stream.on('data', chunk => {
    pending += chunk;
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() || '';
    for (const line of lines) if (line.trim()) write(`[roundtable] ${line}`);
  });
  stream.on('end', () => {
    if (pending.trim()) write(`[roundtable] ${pending}`);
  });
}

function roundtableChildAlive() {
  return Boolean(roundtableChild && roundtableChild.exitCode === null && roundtableChild.signalCode === null);
}

function resetRoundtableChild(child = null) {
  if (child && roundtableChild !== child) return false;
  roundtableChild = null;
  roundtable.managed = false;
  roundtable.pid = null;
  roundtable.starting = false;
  roundtableStartedAt = 0;
  return true;
}

function startRoundtableIfNeeded() {
  if (!ROUNDTABLE_AUTOSTART || shuttingDown || roundtableChildAlive()) return false;
  const now = Date.now();
  if (now < nextRoundtableStartAt) return false;
  nextRoundtableStartAt = now + ROUNDTABLE_RETRY_MS;
  if (!existsSync(ROUNDTABLE_SERVER)) {
    roundtable.starting = false;
    roundtable.up = false;
    if (!roundtableMissingNoticeShown) {
      console.error(`[roundtable] Server file not found: ${ROUNDTABLE_SERVER}`);
      roundtableMissingNoticeShown = true;
    }
    return false;
  }
  let child;
  try {
    child = spawn(process.execPath, [ROUNDTABLE_SERVER, '--port', String(ROUNDTABLE_PORT)], {
      cwd: REPO_ROOT,
      env: { ...process.env, ROUNDTABLE_PORT: String(ROUNDTABLE_PORT), ROUNDTABLE_PARENT_PIPE: '1' },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });
  } catch (error) {
    console.error(`[roundtable] Could not start: ${error.message}`);
    roundtable.starting = false;
    roundtable.up = false;
    return false;
  }
  roundtableChild = child;
  roundtable.managed = true;
  roundtable.pid = child.pid ?? null;
  roundtable.starting = true;
  roundtable.up = false;
  roundtableStartedAt = now;
  if (child.stdout) forwardRoundtableOutput(child.stdout, line => console.log(line));
  if (child.stderr) forwardRoundtableOutput(child.stderr, line => console.error(line));
  child.once('error', error => {
    console.error(`[roundtable] Could not start: ${error.message}`);
    if (resetRoundtableChild(child)) roundtable.up = false;
  });
  child.once('exit', (code, signal) => {
    const wasCurrent = resetRoundtableChild(child);
    if (wasCurrent) roundtable.up = false;
    if (!shuttingDown && wasCurrent) {
      console.log(`[roundtable] Server stopped (${signal || `exit ${code}`}). The shelf will start it again.`);
    }
  });
  console.log(`[roundtable] Starting the round-table server on 127.0.0.1:${ROUNDTABLE_PORT} (PID ${child.pid ?? 'unknown'}).`);
  setTimeout(() => { if (!shuttingDown) probeRoundtable(); }, ROUNDTABLE_READY_POLL_MS).unref?.();
  return true;
}

function stopRoundtableChild(force = false) {
  const child = roundtableChild;
  resetRoundtableChild();
  if (!child) return;
  // The child exits when its stdin pipe closes, so it also stops if the shelf is killed.
  try {
    if (child.stdin && !child.stdin.destroyed) child.stdin.end();
  } catch {}
  if (!force) return;
  try {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  } catch {}
}

async function probeRoundtable() {
  let ok = false;
  try {
    const res = await fetch(ROUNDTABLE_HEALTH, { signal: AbortSignal.timeout(1200), cache: 'no-store' });
    if (res.ok) {
      const health = await res.json();
      ok = health?.ok === true && health?.service === 'agent-roundtable';
    }
  } catch {
    ok = false;
  }
  if (ok) {
    roundtable.up = true;
    roundtable.starting = false;
    roundtableStartedAt = 0;
  } else {
    roundtable.up = false;
    if (roundtableChildAlive()) {
      if (roundtableStartedAt && Date.now() - roundtableStartedAt >= ROUNDTABLE_START_TIMEOUT_MS) {
        console.error('[roundtable] Server did not answer in time. Restarting it.');
        stopRoundtableChild(true);
      } else {
        roundtable.starting = true;
      }
    } else {
      roundtable.starting = false;
      if (ROUNDTABLE_AUTOSTART) startRoundtableIfNeeded();
    }
  }
  roundtable.checkedAt = new Date().toISOString();
}

function sendJson(res, payload) {
  res.writeHead(200, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(JSON.stringify(payload));
}

function sendText(res, status, text) {
  res.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(text);
}

function resolveInside(baseDir, relPath) {
  const base = resolve(baseDir);
  const target = resolve(base, relPath);
  if (target !== base && !target.startsWith(base + sep)) return null;
  return target;
}

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function serveFile(req, res, file) {
  let stat;
  try {
    stat = statSync(file);
  } catch {
    sendText(res, 404, 'not found');
    return;
  }
  if (!stat.isFile()) {
    sendText(res, 404, 'not found');
    return;
  }
  const headers = {
    'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
    'content-length': stat.size,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  };
  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }
  res.writeHead(200, headers);
  const stream = createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

function localShelfConfig() {
  const manager = { rep: 'Test Manager', account: { name: 'Test Manager', username: 'manager@company.com', homeAccountId: 'local-manager-1' } };
  let actRep = 'Test Rep';
  try {
    const mock = JSON.parse(readFileSync(join(DATA_ROOT, 'mock-data.json'), 'utf8'));
    if (mock?.meta?.rep) actRep = mock.meta.rep;
  } catch {}
  try {
    const fixture = JSON.parse(readFileSync(join(REPO_ROOT, 'tools', 'manager-fixture-data.json'), 'utf8'));
    if (fixture?.rep) manager.rep = fixture.rep;
    if (fixture?.account) manager.account = { ...manager.account, ...fixture.account };
  } catch {}
  return { act: { rep: actRep, username: 'test.rep@example.com' }, manager };
}

function serveLocalConfig(req, res) {
  const body = Buffer.from(`window.__LOCAL_SHELF_CONFIG__=${JSON.stringify(localShelfConfig()).replace(/</g, '\\u003c')};\n`, 'utf8');
  const headers = {
    'content-type': 'text/javascript; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  };
  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }
  res.writeHead(200, headers);
  res.end(body);
}

// Local shelf apps run with test data and no Microsoft sign-in. The bypass
// script is injected only into HTML served from the shelf, never into the
// shipped app files or the production site.
function serveInjectedHtml(req, res, file) {
  let html;
  try {
    html = readFileSync(file, 'utf8');
  } catch {
    sendText(res, 404, 'not found');
    return;
  }
  const tag = '<script src="/__local/auth-config.js"></script>\n<script src="/__local/auth-bypass.js"></script>';
  if (/<head\b[^>]*>/i.test(html)) html = html.replace(/<head\b[^>]*>/i, match => `${match}\n${tag}`);
  else html = `${tag}\n${html}`;
  const body = Buffer.from(html, 'utf8');
  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  };
  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }
  res.writeHead(200, headers);
  res.end(body);
}

const server = createServer((req, res) => {
  const address = server.address();
  const actualPort = address && typeof address === 'object' ? address.port : DEFAULT_PORT;
  const host = String(req.headers.host || '').toLowerCase();
  if (host !== `127.0.0.1:${actualPort}` && host !== `localhost:${actualPort}`) {
    sendText(res, 403, 'forbidden host');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('allow', 'GET, HEAD');
    sendText(res, 405, 'method not allowed');
    return;
  }
  let url;
  try {
    url = new URL(req.url, 'http://127.0.0.1');
  } catch {
    sendText(res, 400, 'bad request');
    return;
  }
  const pathname = url.pathname;
  if (pathname === '/__local/auth-config.js') {
    serveLocalConfig(req, res);
    return;
  }
  if (pathname === '/__local/auth-bypass.js') {
    serveFile(req, res, LOCAL_BYPASS_FILE);
    return;
  }
  // The Portal demo loader uses root-absolute demo asset paths. On the shelf
  // the Portal lives under /live/ or /package/, so map those assets to the
  // live app root.
  if (/^\/demo-review-[a-z0-9.-]+$/i.test(pathname)) {
    const demoFile = join(LIVE_ROOT, pathname.slice(1));
    if (isFile(demoFile)) {
      serveFile(req, res, demoFile);
      return;
    }
  }
  if (LOCAL_FIXTURE_ROUTES.has(pathname)) {
    const fixture = LOCAL_FIXTURE_ROUTES.get(pathname).find(isFile);
    if (!fixture) {
      sendText(res, 404, 'not found');
      return;
    }
    serveFile(req, res, fixture);
    return;
  }
  if (pathname === '/api/state') {
    sendJson(res, refresh());
    return;
  }
  if (pathname === '/' || pathname === '/index.html' || pathname === '/local-apps.html') {
    serveFile(req, res, PAGE_FILE);
    return;
  }
  if (pathname === '/favicon.ico') {
    res.writeHead(204, { 'cache-control': 'no-store' });
    res.end();
    return;
  }
  const route = ROUTES.find(item => pathname.startsWith(item.prefix));
  if (!route) {
    sendText(res, 404, 'not found');
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname.slice(route.prefix.length));
  } catch {
    sendText(res, 400, 'bad path');
    return;
  }
  if (rel.includes('\0')) {
    sendText(res, 400, 'bad path');
    return;
  }
  rel = rel.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!rel) rel = 'index.html';
  let file = resolveInside(resolve(DATA_ROOT, route.base), rel);
  if (!file) {
    sendText(res, 403, 'forbidden');
    return;
  }
  try {
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  } catch {
    // Treat an unreadable path as missing below.
  }
  if (!isFile(file)) {
    // A package folder holds only that app. Cross-app page links in a package
    // open the live copy of the same page, as they would after an unzip at the repo root.
    if (route.prefix === '/package/' && rel.toLowerCase().endsWith('.html')) {
      const slash = rel.indexOf('/');
      const inner = slash >= 0 ? rel.slice(slash + 1) : '';
      if (inner) {
        const liveFile = resolveInside(resolve(DATA_ROOT, 'release', 'daytona-utility-main'), inner);
        if (liveFile && isFile(liveFile)) {
          res.writeHead(302, {
            location: '/live/' + inner.split('/').map(encodeURIComponent).join('/'),
            'cache-control': 'no-store'
          });
          res.end();
          return;
        }
      }
    }
    sendText(res, 404, 'not found');
    return;
  }
  const isAppRoute = route.prefix === '/live/' || route.prefix === '/package/' || route.prefix === '/snapshot/' || route.prefix === '/redacted/' || route.prefix === '/action-tracker/' || route.prefix === '/reporting-suite/';
  if (isAppRoute && file.toLowerCase().endsWith('.html')) serveInjectedHtml(req, res, file);
  else serveFile(req, res, file);
});

scan(true);
setInterval(() => scan(false), 1000).unref?.();
setInterval(() => probeRoundtable(), ROUNDTABLE_PROBE_MS).unref?.();

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  stopRoundtableChild();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref?.();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', () => stopRoundtableChild());

const port = Number(process.argv[2] || process.env.PORT) || DEFAULT_PORT;
server.on('error', error => {
  stopRoundtableChild(true);
  console.error(`Local App Shelf failed on 127.0.0.1:${port}: ${error.message}`);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => {
  const address = server.address();
  const versions = APPS.reduce((sum, app) => sum + app.versions.length, 0);
  console.log(`Local App Shelf on http://127.0.0.1:${address.port}/`);
  console.log(`Watching ${ownersByKey.size} app files in ${versions} versions across ${APPS.length} apps.`);
  console.log(`Round-table watcher: ${ROUNDTABLE_AUTOSTART ? `auto-start on 127.0.0.1:${ROUNDTABLE_PORT}` : 'auto-start off'}.`);
  if (process.env.LOCAL_APPS_ROOT) console.log(`Data root: ${DATA_ROOT}`);
  probeRoundtable();
});

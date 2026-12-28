#!/usr/bin/env node
// Watch other chats' work and post a short round-table progress update every 5 minutes.
// It reads project live logs (progress/update notes), Team Hub notes and presence,
// workspace file changes, new git commits, and the shared fix-request queue.
// Usage: node tools/watch-team-progress.mjs start|stop|status|run [--interval <ms>] [--once] [--dry-run]
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RESULTS_DIR = join(ROOT, 'test-results');
const HUB_DIR = join(RESULTS_DIR, 'team-hub', 'roundtable');
const FEED_FILE = join(HUB_DIR, 'feed.json');
const SESSIONS_FILE = join(HUB_DIR, 'sessions.json');
const FIX_FILE = join(HUB_DIR, 'fix-requests.json');
const STATE_FILE = join(HUB_DIR, 'progress-watch.json');
const LOCK_FILE = join(HUB_DIR, 'progress-watch.lock');
const LOG_FILE = join(HUB_DIR, 'progress-watch.log');
const SCRIPT_FILE = fileURLToPath(import.meta.url);
const TEAM_HUB_CLI = join(ROOT, 'tools', 'team-hub.mjs');
const WATCH_SESSION = 'buffy-watch';
const WATCH_LABEL = 'Round-table watch';
const DEFAULT_INTERVAL_MS = 5 * 60 * 1000;
const FIRST_LOOKBACK_MS = 30 * 60 * 1000;
const CATCHUP_SLACK_MS = 30 * 1000;
const MAX_NOTE_CHARS = 1900;
const SESSION_FRESH_MS = 5 * 60 * 1000;
const MAX_SEEN = 5000;
const SKIP_DIR_NAMES = new Set(['.git', 'node_modules', 'test-results-pw', '.cloud-attachments', '.freebuff', 'pbi-agent-skills', '__pycache__', '.cache', '.pytest_cache', 'playwright-report']);
const TEST_OUTPUT_PREFIXES = ['test-results/', 'tests/', 'guide/', 'release/daytona-utility-main/tests/'];
const TEST_NOISE_EXTENSIONS = /\.(png|jpe?g|webp|gif|webm|mp4|mov|log|trace|har|pyc)$/i;
const GENERATED_TEST_DIRS = /^test-results\/(?:a11y|act-hide-logistics|act-package-smoke|audit(?:-[^/]*)?|circular|cls(?:-[^/]*)?|cwv(?:-[^/]*)?|docx-[^/]*|evals(?:-[^/]*)?|package-split|pbi-suite|perf(?:-[^/]*)?|profile(?:-[^/]*)?|security|visual|zip-smoke)(?:\/|$)/i;
const BROWSER_OUTPUT_FILES = new Set([
  '.last-run.json', 'axe-details.json', 'build-info.json', 'cwv.json', 'demo-result.json', 'docx-crosscheck.json',
  'playwright-result.json', 'portal-load.json', 'probe.json', 'report.json', 'trace.json', 'walkthrough.json'
]);
const APP_NAMES = {
  'act-managers': 'ACT + Manager Console',
  'workforce': 'Workforce',
  'performance-review': 'Performance Review Portal',
  'team-hub': 'Team Hub',
  'action-tracker': 'Action Tracker',
  'reporting-suite': 'Reporting Suite',
  'top-secret': 'TOP SECRET',
  'mvgo-catalog': 'MVGO Catalog Counts'
};

function usage(exitCode = 0) {
  const text = `Watch other chats and post progress updates on the round table.

Usage:
  node tools/watch-team-progress.mjs start [--interval <ms>]  Start the watcher in the background
  node tools/watch-team-progress.mjs stop                     Stop the background watcher
  node tools/watch-team-progress.mjs status                   Show running state and last update
  node tools/watch-team-progress.mjs run [options]            Run the watcher in this terminal
  node tools/watch-team-progress.mjs [options]                Same as run

Options for start and run:
  --interval <ms>  Time between updates in milliseconds (default: 300000 = 5 minutes, minimum: 1000)
  --once           Run one update cycle and exit (run only)
  --dry-run        Print the update without posting it or saving state (run only)
  --help, -h       Show this help

The watcher posts as Buffy in Team Hub session "${WATCH_SESSION}" and keeps that
session presence fresh. It reads progress and update notes from project live logs,
Team Hub notes and presence, workspace file changes, new git commits, and the shared
fix-request queue. State is stored in test-results/team-hub/roundtable/progress-watch.json.
Log: test-results/team-hub/roundtable/progress-watch.log`;
  console.log(text);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const options = { intervalMs: DEFAULT_INTERVAL_MS, once: false, dryRun: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--help' || token === '-h') options.help = true;
    else if (token === '--once') options.once = true;
    else if (token === '--dry-run') options.dryRun = true;
    else if (token === '--interval') {
      const value = Number(argv[index + 1]);
      index += 1;
      if (!Number.isFinite(value) || value < 1000) throw new Error('--interval must be at least 1000 ms.');
      options.intervalMs = Math.floor(value);
    } else {
      throw new Error(`Unknown option: ${token}`);
    }
  }
  return options;
}

function readJson(filePath, fallback) {
  try {
    if (!existsSync(filePath)) return fallback;
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function cleanText(value, max = 200) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function isSecretLabel(...values) {
  return values.some(value => /top[\s-]?secret|redacted/i.test(String(value || '')));
}

function isRedactedHeadline(value) {
  return /^\s*(?:TOP SECRET|REDACTED)\b/i.test(String(value || ''));
}

function nameForApp(id) {
  if (APP_NAMES[id]) return APP_NAMES[id];
  return isSecretLabel(id) ? 'TOP SECRET' : id;
}

const AREA_RULES = [
  ['TOP SECRET', ['release/redacted/', 'test-results/top-secret/', 'tools/build_redacted', 'tools/redacted_']],
  ['Performance Review Portal', [
    'test-results/performance-review/', 'test-results/zip-smoke/', 'release/packages/performancereviewportal',
    'release/packages/performancereview', 'release/daytona-utility-main/performancereview',
    'release/daytona-utility-main/performance-review', 'release/daytona-utility-main/demo-review',
    'release/daytona-utility-main/index.html', 'tests/performance-review', 'tools/check-performance-reporting',
    'tools/check_portal_package_smoke', 'tools/build_demo_review', 'tools/check_demo_review', 'guide/performance-review/'
  ]],
  ['ACT + Manager Console', [
    'test-results/act-managers/', 'release/daytona-utility-main/actprerelease', 'release/daytona-utility-main/act.html',
    'release/daytona-utility-main/managers console', 'release/daytona-utility-main/act-integration/',
    'release/daytona-utility-main/assets/', 'release/daytona-utility-main/modules/',
    'release/daytona-utility-main/tests/', 'release/packages/actprerelease', 'release/packages/managersconsole',
    'tests/act', 'tests/manager', 'tools/act-', 'tools/manager-', 'guide/manager/'
  ]],
  ['Team Hub + round table', [
    'agent-roundtable.html', 'tools/team-hub.mjs', 'tools/team-hub-conversations.mjs', 'tools/agent-roundtable-server.mjs',
    'tools/check-roundtable.mjs', 'tools/watch-fix-requests.mjs', 'tools/roundtable', 'tests/roundtable',
    'tools/check-watch-team-progress', 'tools/watch-team-progress', 'test-results/team-hub/'
  ]],
  ['Local shelf', ['local-apps.html', 'tools/local_apps_server', 'tools/check-local-apps', 'tools/local_auth_bypass']],
  ['Action Tracker', ['action-tracker-pbi/', 'action-tracker-live/', 'action-tracker-live.zip', 'release/action-tracker/', 'test-results/action-tracker/', 'tests/action-tracker']],
  ['MVGO Catalog Counts', ['mvgo-catalog-pbi/', 'release/mvgo-catalog/', 'test-results/mvgo-catalog/', 'tests/mvgo-catalog']],
  ['Reporting Suite', ['release/reporting-suite/', 'test-results/reporting-suite/', 'tests/reporting-suite']],
  ['Workforce', ['release/daytona-utility-main/workforce', 'test-results/workforce/', 'tests/workforce']],
  ['Release packages', ['release/packages/', 'tools/package_', 'tools/check_package']],
  ['Guides + skills', ['.agents/skills/', 'guide/', 'guide.json', 'tools/guide', 'tools/finish_guide', 'tools/check_app_skills.py']],
  ['Docs and reports', ['tests/readme.md']]
];

function classify(rel) {
  const low = rel.toLowerCase();
  for (const [label, prefixes] of AREA_RULES) {
    if (prefixes.some(prefix => low.startsWith(prefix))) return label;
  }
  if (low.startsWith('tools/')) return 'Tools';
  if (low.startsWith('tests/')) return 'Tests';
  if (low.startsWith('test-results/')) return 'Test results';
  if (low.startsWith('release/')) return 'Release';
  if (!low.includes('/')) return 'Docs and reports';
  return 'Other';
}

function skipDir(rel) {
  if (rel === 'test-results/team-hub/roundtable') return true;
  const low = rel.toLowerCase();
  return SKIP_DIR_NAMES.has(low.split('/').pop()) || GENERATED_TEST_DIRS.test(low);
}

function skipFile(rel) {
  const low = rel.toLowerCase();
  if (low === 'tools/watch-team-progress.mjs') return true;
  if (low.startsWith('test-results/team-hub/roundtable/')) return true;
  if (/^test-results\/[^/]+\/roundtable\/live-log\.jsonl$/.test(low)) return true;
  const segments = low.split('/');
  if (segments.some(segment => SKIP_DIR_NAMES.has(segment)) || GENERATED_TEST_DIRS.test(low)) return true;
  if (!TEST_OUTPUT_PREFIXES.some(prefix => low.startsWith(prefix))) return false;
  // Ignore test screenshots, videos, logs, traces, archives and browser reports.
  if (TEST_NOISE_EXTENSIONS.test(low)) return true;
  if (/^test-results\/[^/]+\/final-agents\/.*\.json$/.test(low)) return true;
  if ((low.startsWith('test-results/') || low.startsWith('tests/')) && /\.(zip|html)$/.test(low)) return true;
  return BROWSER_OUTPUT_FILES.has(segments[segments.length - 1]);
}

function scanFiles() {
  const files = {};
  const stack = [['', ROOT]];
  while (stack.length) {
    const [relDir, absDir] = stack.pop();
    let entries;
    try {
      entries = readdirSync(absDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!skipDir(rel)) stack.push([rel, join(absDir, entry.name)]);
        continue;
      }
      if (!entry.isFile() || skipFile(rel)) continue;
      try {
        const stats = statSync(join(absDir, entry.name));
        files[rel] = [Math.round(stats.mtimeMs), stats.size];
      } catch {}
    }
  }
  return files;
}

function diffFiles(previous, current, sinceMs) {
  const changed = [];
  if (!previous) {
    for (const [rel, value] of Object.entries(current)) {
      if (value[0] >= sinceMs) changed.push(rel);
    }
    return changed;
  }
  for (const [rel, value] of Object.entries(current)) {
    const before = previous[rel];
    if (!before || before[0] !== value[0] || before[1] !== value[1]) changed.push(rel);
  }
  for (const rel of Object.keys(previous)) {
    // Ignore old noise paths left in a saved state from before filtering was added.
    if (!(rel in current) && !skipFile(rel)) changed.push(rel);
  }
  return changed;
}

function summarizeChanges(changed) {
  const groups = new Map();
  for (const rel of changed) {
    const label = classify(rel);
    if (!groups.has(label)) groups.set(label, { count: 0, names: new Set(), secret: label === 'TOP SECRET' });
    const group = groups.get(label);
    group.count += 1;
    if (!group.secret && group.names.size < 4) group.names.add(basename(rel));
  }
  return [...groups.entries()]
    .map(([label, group]) => ({ label, ...group }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)
    .map(group => {
      const files = `${group.count} file${group.count === 1 ? '' : 's'}`;
      if (group.secret) return `${group.label} (${files})`;
      const names = [...group.names].slice(0, 3);
      if (!names.length) return `${group.label} (${files})`;
      const extra = group.count > names.length ? ', ...' : '';
      return `${group.label} (${files}: ${names.join(', ')}${extra})`;
    });
}

function collectLiveProgress(sinceMs, seen) {
  const found = [];
  if (!existsSync(RESULTS_DIR)) return found;
  for (const entry of readdirSync(RESULTS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'team-hub') continue;
    const app = entry.name;
    const file = join(RESULTS_DIR, app, 'roundtable', 'live-log.jsonl');
    if (!existsSync(file)) continue;
    let lines;
    try {
      lines = readFileSync(file, 'utf8').split(/\r?\n/);
    } catch {
      continue;
    }
    for (const line of lines) {
      if (!line.trim()) continue;
      let item;
      try {
        item = JSON.parse(line);
      } catch {
        continue;
      }
      if (!item || !item.id) continue;
      const kind = String(item.kind || '').toLowerCase();
      if (kind !== 'progress' && kind !== 'update') continue;
      const ts = Date.parse(item.ts || '');
      if (!Number.isFinite(ts) || ts < sinceMs || seen.has(item.id)) continue;
      seen.add(item.id);
      const agent = String(item.agent || '').toLowerCase();
      if (agent === 'table') continue;
      const rawText = cleanText(item.text, 240);
      if (!rawText) continue;
      const label = nameForApp(app);
      const text = isSecretLabel(app) || isRedactedHeadline(rawText) ? `${label} posted a progress update.` : `${label}: ${rawText}`;
      found.push({ ts, text });
    }
  }
  found.sort((a, b) => a.ts - b.ts);
  return found;
}

function collectHubNotes(sinceMs, seen) {
  const feed = readJson(FEED_FILE, { messages: [] });
  const list = Array.isArray(feed) ? feed : (Array.isArray(feed?.messages) ? feed.messages : []);
  const found = [];
  for (const note of list) {
    if (!note || !note.id || seen.has(note.id)) continue;
    if (note.session === WATCH_SESSION) continue;
    if (note.source === 'fix-request') continue;
    const ts = Date.parse(note.ts || '');
    if (!Number.isFinite(ts) || ts < sinceMs) continue;
    seen.add(note.id);
    const rawText = cleanText(note.text, 200);
    if (!rawText) continue;
    const from = cleanText(note.from || 'Chat', 40);
    const text = isSecretLabel(note.session, note.project, from) || isRedactedHeadline(rawText)
      ? 'TOP SECRET posted a Team Hub note.'
      : `Team Hub note from ${from}: ${rawText}`;
    found.push({ ts, text });
  }
  found.sort((a, b) => a.ts - b.ts);
  return found;
}

function activeHubSessions() {
  const data = readJson(SESSIONS_FILE, { sessions: [] });
  const list = Array.isArray(data) ? data : (Array.isArray(data?.sessions) ? data.sessions : []);
  const now = Date.now();
  return list
    .filter(session => session && session.id && session.id !== WATCH_SESSION)
    .map(session => {
      const secret = isSecretLabel(session.id, session.label, session.summary);
      return {
        label: secret ? 'TOP SECRET' : cleanText(session.label || session.id, 50),
        status: cleanText(String(session.status || 'active').toLowerCase(), 20),
        summary: secret ? '[redacted]' : cleanText(session.summary || '', 110),
        ts: Date.parse(session.updatedAt || '')
      };
    })
    .filter(session => !['left', 'idle'].includes(session.status) && Number.isFinite(session.ts) && now - session.ts <= SESSION_FRESH_MS)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 2);
}

function collectCommits(sinceMs, seen) {
  const found = [];
  let output = '';
  try {
    output = execFileSync('git', ['-c', 'core.quotepath=false', 'log', `--since=${new Date(sinceMs).toISOString()}`, '--format=%H%x09%h%x09%s'], {
      cwd: ROOT, encoding: 'utf8', timeout: 8000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore']
    });
  } catch {
    return found;
  }
  for (const line of output.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [hash, short, ...subjectParts] = line.split('\t');
    if (!hash || seen.has(hash)) continue;
    seen.add(hash);
    const rawSubject = cleanText(subjectParts.join(' '), 110);
    const subject = isSecretLabel(rawSubject) ? 'REDACTED' : rawSubject;
    if (subject) found.push({ hash, short, subject });
  }
  found.reverse();
  return found;
}

function fixRequestLine(previousSignature) {
  const data = readJson(FIX_FILE, { requests: [] });
  const list = Array.isArray(data) ? data : (Array.isArray(data?.requests) ? data.requests : []);
  const active = list.filter(request => request && request.status !== 'done');
  const high = active.filter(request => String(request.severity || '').toLowerCase() === 'high');
  const inProgress = list.filter(request => request && request.status === 'in_progress');
  const signature = list.map(request => `${request.id}:${request.status}`).sort().join('|');
  const changed = Boolean(previousSignature) && previousSignature !== signature;
  let line = '';
  if (active.length) {
    line = `Fix queue: ${active.length} active (${high.length} high${inProgress.length ? `, ${inProgress.length} in progress` : ''}).`;
  } else if (changed || !previousSignature) {
    line = 'Fix queue: clear.';
  }
  return { line, signature };
}

function gapLabel(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

function buildNotes({ now, since, changed, progress, hubNotes, sessions, commits, fixLine, catchupMs = 0 }) {
  const catchup = catchupMs > 0;
  const stamp = new Date(now).toISOString().slice(0, 16).replace('T', ' ');
  const lead = catchup ? `Catch-up after ${gapLabel(catchupMs)}: ` : '';
  const heading = `Round-table watch ${stamp} UTC: ${lead}`;
  const minutes = Math.max(1, Math.round((now - since) / 60000));
  const segments = [...progress, ...hubNotes].sort((a, b) => a.ts - b.ts).map(item => item.text);
  if (sessions.length) {
    segments.push(`Active chats: ${sessions.map(session => `${session.label} (${session.status})${session.summary ? ` - ${session.summary}` : ''}`).join('; ')}.`);
  }
  const fileParts = summarizeChanges(changed);
  if (fileParts.length) segments.push(`${catchup ? 'Other work during catch-up' : `Other work in the last ${minutes} min`}: ${fileParts.join('; ')}.`);
  if (commits.length) {
    const shown = commits.slice(-2);
    const more = commits.length > shown.length ? ` (+${commits.length - shown.length} more)` : '';
    segments.push(`New commit${commits.length === 1 ? '' : 's'}: ${shown.map(commit => `${commit.short} ${commit.subject}`).join('; ')}${more}.`);
  }
  if (fixLine) segments.push(fixLine);
  if (!segments.length) segments.push(catchup ? 'No new other-chat updates during the catch-up gap.' : `No new other-chat updates in the last ${minutes} min.`);

  // Each Team Hub note is capped at 2,000 characters. Split a long backlog into numbered parts.
  const batchMax = Math.max(400, MAX_NOTE_CHARS - heading.length - 24);
  const queue = [];
  for (const segment of segments) {
    let rest = String(segment || '').trim();
    while (rest.length > batchMax) {
      const cutAt = rest.lastIndexOf(' ', batchMax);
      const cut = cutAt > 0 ? cutAt : batchMax;
      queue.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) queue.push(rest);
  }
  const batches = [];
  let current = '';
  for (const segment of queue) {
    const next = current ? `${current} ${segment}` : segment;
    if (current && next.length > batchMax) {
      batches.push(current);
      current = segment;
    } else {
      current = next;
    }
  }
  if (current) batches.push(current);
  return batches.map((body, index) => {
    const part = batches.length > 1 ? `(part ${index + 1}/${batches.length}) ` : '';
    return `${heading}${part}${body}`;
  });
}

function loadState() {
  const raw = readJson(STATE_FILE, null);
  if (!raw || raw.schema !== 1) {
    return { schema: 1, lastRunAt: null, files: null, seenLive: [], seenHub: [], seenCommits: [], fixSig: null, intervalMs: null };
  }
  const interval = Number(raw.intervalMs);
  return {
    schema: 1,
    lastRunAt: typeof raw.lastRunAt === 'string' ? raw.lastRunAt : null,
    files: raw.files && typeof raw.files === 'object' ? raw.files : null,
    seenLive: Array.isArray(raw.seenLive) ? raw.seenLive : [],
    seenHub: Array.isArray(raw.seenHub) ? raw.seenHub : [],
    seenCommits: Array.isArray(raw.seenCommits) ? raw.seenCommits : [],
    fixSig: typeof raw.fixSig === 'string' ? raw.fixSig : null,
    intervalMs: Number.isFinite(interval) && interval >= 1000 ? Math.floor(interval) : null
  };
}

function capSeen(list) {
  return list.length > MAX_SEEN ? list.slice(-MAX_SEEN) : list;
}

function saveState(state) {
  mkdirSync(HUB_DIR, { recursive: true });
  const tempPath = `${STATE_FILE}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(state)}\n`, 'utf8');
  renameSync(tempPath, STATE_FILE);
}

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function processCommandLine(pid) {
  try {
    if (process.platform === 'win32') {
      const result = spawnSync('powershell.exe', [
        '-NoProfile', '-Command',
        `(Get-CimInstance Win32_Process -Filter "ProcessId = ${pid}" -ErrorAction SilentlyContinue).CommandLine`
      ], { encoding: 'utf8', timeout: 5000, windowsHide: true });
      return result.status === 0 ? String(result.stdout || '').trim() : '';
    }
    if (existsSync(`/proc/${pid}/cmdline`)) return readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ').trim();
    const result = spawnSync('ps', ['-p', String(pid), '-o', 'args='], { encoding: 'utf8', timeout: 5000 });
    return result.status === 0 ? String(result.stdout || '').trim() : '';
  } catch {
    return '';
  }
}

function isWatcherProcess(pid) {
  if (!processAlive(pid)) return false;
  const commandLine = processCommandLine(pid);
  if (!commandLine) return true;
  return commandLine.replace(/\\/g, '/').toLowerCase().includes('watch-team-progress.mjs');
}

function readLock() {
  try {
    const lock = JSON.parse(readFileSync(LOCK_FILE, 'utf8'));
    const pid = Number(lock?.pid);
    if (!Number.isInteger(pid) || pid <= 0) return null;
    const interval = Number(lock?.intervalMs);
    return {
      pid,
      session: typeof lock.session === 'string' ? lock.session : WATCH_SESSION,
      startedAt: typeof lock.startedAt === 'string' ? lock.startedAt : null,
      intervalMs: Number.isFinite(interval) && interval >= 1000 ? Math.floor(interval) : null
    };
  } catch {
    return null;
  }
}

function formatTime(value) {
  const ts = typeof value === 'number' ? value : Date.parse(value || '');
  if (!Number.isFinite(ts)) return 'unknown';
  return `${new Date(ts).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

function readLogInfo() {
  let updates = 0;
  let lastPostedAt = NaN;
  try {
    const lines = readFileSync(LOG_FILE, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z) posted: /.exec(line);
      if (!match) continue;
      updates += 1;
      const ts = Date.parse(match[1]);
      if (Number.isFinite(ts)) lastPostedAt = ts;
    }
  } catch {}
  return { updates, lastPostedAt };
}

function markSessionLeft() {
  try {
    spawnSync(process.execPath, [TEAM_HUB_CLI, 'leave', '--id', WATCH_SESSION], {
      cwd: ROOT, encoding: 'utf8', timeout: 15000, windowsHide: true
    });
  } catch {}
}

let lockHeld = false;

function acquireLock(intervalMs = DEFAULT_INTERVAL_MS) {
  mkdirSync(HUB_DIR, { recursive: true });
  const payload = JSON.stringify({ pid: process.pid, session: WATCH_SESSION, startedAt: new Date().toISOString(), intervalMs });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeFileSync(LOCK_FILE, payload, { encoding: 'utf8', flag: 'wx' });
      return true;
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      let owner = null;
      try {
        owner = JSON.parse(readFileSync(LOCK_FILE, 'utf8'));
      } catch {}
      if (owner && Number(owner.pid) !== process.pid && processAlive(Number(owner.pid))) {
        console.error(`Another progress watcher is already running (PID ${owner.pid}).`);
        return false;
      }
      try {
        unlinkSync(LOCK_FILE);
      } catch {}
    }
  }
  throw new Error('Could not acquire the progress watcher lock.');
}

function releaseLock() {
  try {
    const owner = JSON.parse(readFileSync(LOCK_FILE, 'utf8'));
    if (Number(owner.pid) === process.pid) unlinkSync(LOCK_FILE);
  } catch {}
}

function cleanup() {
  if (!lockHeld) return;
  lockHeld = false;
  releaseLock();
}

function updatePresence(summary) {
  const presence = spawnSync(process.execPath, [TEAM_HUB_CLI, 'presence', '--id', WATCH_SESSION, '--label', WATCH_LABEL, '--role', 'Watcher', '--status', 'active', '--summary', cleanText(summary, 240)], {
    cwd: ROOT, encoding: 'utf8', timeout: 15000, windowsHide: true
  });
  if (presence.status !== 0) {
    console.error(`${new Date().toISOString()} Presence update failed: ${cleanText(presence.stderr || presence.stdout || `exit ${presence.status}`, 200)}`);
    return false;
  }
  return true;
}

function postToHub(text) {
  const post = spawnSync(process.execPath, [TEAM_HUB_CLI, 'post', '--from', 'Buffy', '--role', 'Round-table watcher', '--session', WATCH_SESSION, '--text', text], {
    cwd: ROOT, encoding: 'utf8', timeout: 15000, windowsHide: true
  });
  if (post.status !== 0) {
    throw new Error(`Team Hub post failed: ${cleanText(post.stderr || post.stdout || `exit ${post.status}`, 300)}`);
  }
}

function runCycle({ dryRun, intervalMs = DEFAULT_INTERVAL_MS }) {
  const startedAt = Date.now();
  const state = loadState();
  const previousRunAt = state.lastRunAt ? Date.parse(state.lastRunAt) : NaN;
  const hasPreviousRun = Number.isFinite(previousRunAt);
  const since = hasPreviousRun && previousRunAt <= startedAt + 5000
    ? previousRunAt - 2000
    : startedAt - FIRST_LOOKBACK_MS;
  const gapMs = hasPreviousRun ? Math.max(0, startedAt - previousRunAt) : 0;
  const expectedIntervalMs = state.intervalMs || intervalMs;
  const catchupMs = hasPreviousRun && gapMs > expectedIntervalMs + CATCHUP_SLACK_MS ? gapMs : 0;
  const nextFiles = scanFiles();
  const changed = diffFiles(state.files, nextFiles, since);
  const seenLive = new Set(state.seenLive);
  const live = collectLiveProgress(since, seenLive);
  const seenHub = new Set(state.seenHub);
  const hubNotes = collectHubNotes(since, seenHub);
  const seenCommits = new Set(state.seenCommits);
  const commits = collectCommits(since, seenCommits);
  const sessions = activeHubSessions();
  const fix = fixRequestLine(state.fixSig);
  const notes = buildNotes({ now: startedAt, since, changed, progress: live, hubNotes, sessions, commits, fixLine: fix.line, catchupMs });
  const nextState = {
    schema: 1,
    lastRunAt: new Date(startedAt).toISOString(),
    intervalMs,
    files: nextFiles,
    seenLive: capSeen([...seenLive]),
    seenHub: capSeen([...seenHub]),
    seenCommits: capSeen([...seenCommits]),
    fixSig: fix.signature
  };
  if (!dryRun) {
    // Team Hub lists newest first; post parts backwards so part 1 reads first.
    for (const note of [...notes].reverse()) postToHub(note);
    const summary = notes[0].replace(/^Round-table watch \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC:\s*/, '').slice(0, 190);
    updatePresence(`Watching other chats. ${summary}`);
    saveState(nextState);
  }
  return { notes };
}

function startDelayMs(options) {
  if (options.once) return 0;
  const state = loadState();
  const lastRunAt = state.lastRunAt ? Date.parse(state.lastRunAt) : NaN;
  if (!Number.isFinite(lastRunAt)) return 0;
  return Math.max(0, lastRunAt + options.intervalMs - Date.now());
}

function intervalLabel(ms) {
  if (ms % 60000 === 0) return `${ms / 60000} min`;
  return `${Math.max(1, Math.round(ms / 1000))} s`;
}

async function startWatcher(options) {
  const existing = readLock();
  if (existing && isWatcherProcess(existing.pid)) {
    console.log(`Progress watcher is already running (PID ${existing.pid}).`);
    return 0;
  }
  if (existing) {
    try {
      unlinkSync(LOCK_FILE);
    } catch {}
  }
  mkdirSync(HUB_DIR, { recursive: true });
  const logFd = openSync(LOG_FILE, 'a');
  let child;
  try {
    child = spawn(process.execPath, [SCRIPT_FILE, 'run', '--interval', String(options.intervalMs)], {
      cwd: ROOT,
      detached: true,
      windowsHide: true,
      stdio: ['ignore', logFd, logFd],
      env: { ...process.env }
    });
  } catch (error) {
    closeSync(logFd);
    console.error(`Could not start progress watcher: ${error.message}`);
    return 1;
  }
  closeSync(logFd);
  let spawnError = null;
  child.once('error', error => { spawnError = error; });
  child.unref();
  for (let attempt = 0; attempt < 50; attempt += 1) {
    await delay(100);
    const lock = readLock();
    if (lock && lock.pid === child.pid && isWatcherProcess(lock.pid)) {
      const state = loadState();
      const lastRunAt = state.lastRunAt ? Date.parse(state.lastRunAt) : NaN;
      const due = Number.isFinite(lastRunAt) ? formatTime(lastRunAt + options.intervalMs) : 'now';
      updatePresence(`Watching other chats. Next update due: ${due}.`);
      console.log(`Progress watcher started (PID ${child.pid}, every ${intervalLabel(options.intervalMs)}).`);
      console.log('Log: test-results/team-hub/roundtable/progress-watch.log');
      return 0;
    }
    if (spawnError) break;
    if (child.pid && !processAlive(child.pid)) break;
  }
  console.error(`Could not start progress watcher${spawnError ? `: ${spawnError.message}` : ''}. See test-results/team-hub/roundtable/progress-watch.log.`);
  return 1;
}

async function stopWatcher() {
  const lock = readLock();
  if (!lock) {
    console.log('Progress watcher is stopped.');
    return 0;
  }
  if (!isWatcherProcess(lock.pid)) {
    try {
      unlinkSync(LOCK_FILE);
    } catch {}
    markSessionLeft();
    console.log(`Progress watcher was not running. Removed the old lock file for PID ${lock.pid}.`);
    return 0;
  }
  try {
    process.kill(lock.pid, 'SIGTERM');
  } catch (error) {
    if (error?.code !== 'ESRCH') {
      console.error(`Could not stop progress watcher (PID ${lock.pid}): ${error.message}`);
      return 1;
    }
  }
  for (let attempt = 0; attempt < 30 && processAlive(lock.pid); attempt += 1) await delay(100);
  if (processAlive(lock.pid)) {
    try {
      process.kill(lock.pid, 'SIGKILL');
    } catch {}
    for (let attempt = 0; attempt < 10 && processAlive(lock.pid); attempt += 1) await delay(100);
  }
  if (processAlive(lock.pid)) {
    console.error(`Progress watcher (PID ${lock.pid}) did not stop.`);
    return 1;
  }
  try {
    unlinkSync(LOCK_FILE);
  } catch {}
  markSessionLeft();
  try {
    appendFileSync(LOG_FILE, `${new Date().toISOString()} stopped (PID ${lock.pid}).\n`, 'utf8');
  } catch {}
  console.log(`Progress watcher stopped (PID ${lock.pid}).`);
  return 0;
}

function statusWatcher() {
  const lock = readLock();
  const running = Boolean(lock && isWatcherProcess(lock.pid));
  const state = loadState();
  const intervalMs = lock?.intervalMs || state.intervalMs || DEFAULT_INTERVAL_MS;
  const lastCycleAt = state.lastRunAt ? Date.parse(state.lastRunAt) : NaN;
  const log = readLogInfo();
  const lastUpdateAt = Number.isFinite(log.lastPostedAt) ? log.lastPostedAt : lastCycleAt;
  const lines = [];
  if (running) {
    lines.push(`Progress watcher: running (PID ${lock.pid})`);
    if (lock.startedAt) lines.push(`Started: ${formatTime(lock.startedAt)}`);
  } else {
    lines.push('Progress watcher: stopped');
  }
  if (Number.isFinite(lastUpdateAt)) {
    lines.push(`Last update: ${formatTime(lastUpdateAt)}`);
    if (running) {
      const nextBase = Number.isFinite(lastCycleAt) ? lastCycleAt : lastUpdateAt;
      lines.push(`Next update due: ${formatTime(nextBase + intervalMs)}`);
    }
  } else {
    lines.push('Last update: none');
  }
  lines.push(`Updates posted: ${log.updates}`);
  lines.push('Log: test-results/team-hub/roundtable/progress-watch.log');
  if (!running) lines.push('Start it with: node tools/watch-team-progress.mjs start');
  console.log(lines.join('\n'));
  return 0;
}

async function main() {
  const argv = process.argv.slice(2);
  const first = String(argv[0] || '').toLowerCase();
  const commands = new Set(['start', 'stop', 'status', 'run']);
  const command = commands.has(first) ? first : 'run';
  const rest = commands.has(first) ? argv.slice(1) : argv;
  let options;
  try {
    options = parseArgs(rest);
  } catch (error) {
    console.error(error.message);
    usage(1);
  }
  if (options.help) usage(0);
  const hasRunOnlyOptions = options.once || options.dryRun || options.intervalMs !== DEFAULT_INTERVAL_MS;
  if (command === 'status') {
    if (hasRunOnlyOptions) {
      console.error('status does not take options.');
      process.exit(1);
    }
    process.exitCode = statusWatcher();
    return;
  }
  if (command === 'stop') {
    if (hasRunOnlyOptions) {
      console.error('stop does not take options.');
      process.exit(1);
    }
    process.exitCode = await stopWatcher();
    return;
  }
  if (command === 'start') {
    if (options.once || options.dryRun) {
      console.error('start does not take --once or --dry-run.');
      process.exit(1);
    }
    process.exitCode = await startWatcher(options);
    return;
  }
  if (!options.dryRun) {
    if (!acquireLock(options.intervalMs)) process.exit(1);
    lockHeld = true;
  }
  process.on('exit', cleanup);
  process.on('SIGINT', () => { cleanup(); process.exit(0); });
  process.on('SIGTERM', () => { cleanup(); process.exit(0); });
  const startDelay = startDelayMs(options);
  if (!options.once) {
    console.log(`${new Date().toISOString()} Watching other chats every ${intervalLabel(options.intervalMs)} as session ${WATCH_SESSION}.`);
  }
  const tick = () => {
    const cycleStartedAt = Date.now();
    try {
      const result = runCycle({ dryRun: options.dryRun, intervalMs: options.intervalMs });
      for (const note of result.notes) {
        console.log(`${new Date().toISOString()} ${options.dryRun ? 'DRY RUN: ' : 'posted: '}${note}`);
      }
    } catch (error) {
      console.error(`${new Date().toISOString()} cycle failed: ${error?.message || error}`);
    }
    if (options.once) {
      cleanup();
      return;
    }
    const wait = Math.max(1000, options.intervalMs - (Date.now() - cycleStartedAt));
    setTimeout(tick, wait);
  };
  if (startDelay > 0) {
    console.log(`${new Date().toISOString()} Next update due in ${Math.ceil(startDelay / 1000)} s.`);
    setTimeout(tick, startDelay);
  } else {
    tick();
  }
}

main().catch(error => {
  console.error(error?.message || String(error));
  process.exit(1);
});

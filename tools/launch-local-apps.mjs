#!/usr/bin/env node
// Launcher for every local HTML app. Starts the Local App Shelf (127.0.0.1:4440)
// if it is not already running; the shelf starts the round table (127.0.0.1:4417)
// and serves all local apps at /, /mvgo/, /live/, /action-tracker/ and so on.
// Then it opens the shelf hub page in the default browser.
//
// Usage:
//   node tools/launch-local-apps.mjs [--port 4440] [--no-open] [--check]
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_PORT = 4440;
const argv = process.argv.slice(2);
const noOpen = argv.includes('--no-open');
const checkOnly = argv.includes('--check');
const help = argv.includes('--help') || argv.includes('-h');
const portIndex = argv.indexOf('--port');
const port = portIndex >= 0 && Number(argv[portIndex + 1]) > 0 ? Number(argv[portIndex + 1]) : DEFAULT_PORT;
const roundtablePort = Number(process.env.ROUNDTABLE_PORT) > 0 ? Number(process.env.ROUNDTABLE_PORT) : 4417;
const apiPort = Number(process.env.ROUNDTABLE_API_PORT) > 0 ? Number(process.env.ROUNDTABLE_API_PORT) : 4418;
const shelfUrl = `http://127.0.0.1:${port}/`;
const apiUrl = `http://127.0.0.1:${apiPort}/`;
const controlUrl = `http://127.0.0.1:${port}/roundtable-control.html`;
const roundtableUrl = `http://127.0.0.1:${roundtablePort}/agent-roundtable.html`;

if (help) {
  console.log('Launch all local HTML apps.\n\nUsage: Launch Local Apps.exe [--port 4440] [--no-open] [--check]\n  --port <n>   Shelf port (default 4440)\n  --no-open    Start the servers but do not open the browser\n  --check      Show the project folder and current server state only');
  process.exit(0);
}

function findRoot() {
  const candidates = [];
  if (process.argv[1]) {
    try { candidates.push(dirname(resolve(process.argv[1]))); } catch { /* ignore */ }
  }
  try {
    const here = fileURLToPath(import.meta.url);
    if (!here.includes('/$bunfs/') && !here.includes('\\Bun\\')) candidates.push(resolve(dirname(here), '..'));
  } catch { /* compiled binary */ }
  candidates.push(dirname(process.execPath), resolve(dirname(process.execPath), '..'));
  candidates.push(process.cwd(), resolve(process.cwd(), '..'));
  for (const candidate of candidates) {
    try {
      if (existsSync(join(candidate, 'tools', 'local_apps_server.mjs')) && existsSync(join(candidate, 'local-apps.html'))) return candidate;
    } catch { /* skip */ }
  }
  return null;
}

async function shelfUp() {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(1200), cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    return data?.ok === true && Array.isArray(data.apps);
  } catch {
    return false;
  }
}

async function roundtableUp() {
  try {
    const res = await fetch(`http://127.0.0.1:${roundtablePort}/api/health`, { signal: AbortSignal.timeout(1200), cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

function pickRuntime() {
  const candidates = [];
  // When run from source, execPath is node itself. A compiled exe cannot run JS directly.
  if (!process.versions.bun) candidates.push(process.execPath);
  candidates.push('node');
  if (process.env.FREEBUFF_BUN) candidates.push(process.env.FREEBUFF_BUN);
  candidates.push('bun');
  for (const runtime of candidates) {
    if ((runtime.includes('/') || runtime.includes('\\')) && !existsSync(runtime)) continue;
    try {
      const probe = spawnSync(runtime, ['--version'], { timeout: 3000, windowsHide: true, encoding: 'utf8' });
      if (probe.status === 0) return runtime;
    } catch { /* try the next runtime */ }
  }
  return null;
}

function startServer(root) {
  const server = join(root, 'tools', 'local_apps_server.mjs');
  const runtime = pickRuntime();
  if (!runtime) return { ok: false, runtime: '', pid: null, errors: ['no node or bun runtime found on PATH'] };
  try {
    const child = spawn(runtime, [server], {
      cwd: root,
      env: { ...process.env, PORT: String(port), ROUNDTABLE_PORT: String(roundtablePort) },
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    child.on('error', () => {});
    child.unref();
    return { ok: true, runtime, pid: child.pid || null, errors: [] };
  } catch (error) {
    return { ok: false, runtime: '', pid: null, errors: [`${runtime}: ${error?.message || error}`] };
  }
}

function openBrowser(url) {
  if (process.platform === 'win32') {
    const child = spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
  } else if (process.platform === 'darwin') {
    const child = spawn('open', [url], { detached: true, stdio: 'ignore' });
    child.unref();
  } else {
    const child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    child.unref();
  }
}

async function waitFor(check, timeoutMs, stepMs = 300) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await new Promise(done => setTimeout(done, stepMs));
  }
  return false;
}

const root = findRoot();
if (!root) {
  console.error('Could not find the project folder (tools/local_apps_server.mjs and local-apps.html). Keep the exe in the project root.');
  process.exit(1);
}

const upBefore = await shelfUp();
if (checkOnly) {
  console.log(`Project folder: ${root}`);
  console.log(`Shelf: ${shelfUrl} (${upBefore ? 'running' : 'not running'})`);
  console.log(`Round table: ${roundtableUrl} (${await roundtableUp() ? 'running' : 'not running'})`);
  console.log(`Browser open: ${noOpen ? 'off' : 'on'}`);
  process.exit(0);
}

if (!upBefore) {
  const started = startServer(root);
  if (!started.ok) {
    console.error(`Could not start the Local App Shelf: ${started.errors.join('; ') || 'no runtime found'}`);
    process.exit(1);
  }
  console.log(`Started Local App Shelf on ${shelfUrl} (${started.runtime}, PID ${started.pid ?? 'unknown'}).`);
  const ready = await waitFor(shelfUp, 15000);
  if (!ready) {
    console.error(`The Local App Shelf did not answer on ${shelfUrl}. Check that port ${port} is free.`);
    process.exit(1);
  }
} else {
  console.log(`Local App Shelf is already running on ${shelfUrl}.`);
}

const roundtableReady = await waitFor(roundtableUp, 10000);
console.log(`Round table: ${roundtableReady ? 'running' : 'not answering yet'} at ${roundtableUrl}`);

// Start the round-table publish API if not already running.
async function apiUp() { try { const r = await fetch(`${apiUrl}api/health`, { signal: AbortSignal.timeout(1200), cache: 'no-store' }); return r.ok; } catch { return false; } }
if (!(await apiUp())) {
  try {
    const child = spawn(pickRuntime() || 'node', [join(root, 'tools', 'roundtable-api.mjs')], {
      cwd: root, env: { ...process.env, ROUNDTABLE_API_PORT: String(apiPort) },
      detached: true, stdio: 'ignore', windowsHide: true,
    });
    child.on('error', () => {}); child.unref();
    await waitFor(apiUp, 10000);
    console.log(`Round-table API: running on ${apiUrl}`);
  } catch (e) { console.log(`Round-table API: failed to start (${e?.message || e})`); }
} else {
  console.log(`Round-table API: already running on ${apiUrl}`);
}
// Start the round-table publisher daemon (publishes snapshot every 5 min to roundtable-updates) if not running.
const publisherLock = join(root, '.roundtable-publisher.lock');
let publisherRunning = false;
try {
  const pid = Number(readFileSync(publisherLock, 'utf8').trim());
  if (pid > 0) { try { process.kill(pid, 0); publisherRunning = true; } catch { publisherRunning = false; } }
} catch {}
if (!publisherRunning) {
  try {
    const child = spawn(pickRuntime() || 'node', [join(root, 'tools', 'roundtable-publish.mjs')], {
      cwd: root, detached: true, stdio: 'ignore', windowsHide: true,
    });
    child.on('error', () => {});
    child.unref();
    try { writeFileSync(publisherLock, String(child.pid)); } catch {}
    console.log('Round-table publisher: started (every 5 min).');
  } catch (e) { console.log(`Round-table publisher: failed to start (${e?.message || e})`); }
} else {
  console.log('Round-table publisher: already running.');
}

console.log('All local HTML apps are listed on the shelf page.');
if (!noOpen) {
  openBrowser(shelfUrl);
  console.log(`Opened ${shelfUrl} in the default browser.`);
}

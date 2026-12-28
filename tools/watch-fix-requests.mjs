#!/usr/bin/env node
// Small local watcher for the agent-roundtable fix-request queue.
// Polls fix-requests.json, prints new requests, and appends them to an inbox file.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  FIX_REQUESTS_FILE, FIX_REQUEST_WATCH_FILE, FIX_REQUEST_INBOX_FILE,
  parseFixRequestsPayload, formatFixRequestEvent, requeueStaleFixRequests
} from './roundtable-fix-requests.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HUB_DIR = join(ROOT, 'test-results', 'team-hub', 'roundtable');
const DEFAULT_QUEUE = join(HUB_DIR, FIX_REQUESTS_FILE);
const DEFAULT_STATE = join(HUB_DIR, FIX_REQUEST_WATCH_FILE);
const DEFAULT_INBOX = join(HUB_DIR, FIX_REQUEST_INBOX_FILE);
const DEFAULT_INTERVAL_MS = 1000;

function usage(exitCode = 0) {
  const text = `Watch the local agent-roundtable fix-request queue.

Usage:
  node tools/watch-fix-requests.mjs [options]

Options:
  --once              Check once, print new requests, update state, and exit
  --json              Print each new request as one JSON line
  --interval <ms>     Poll interval in milliseconds (default: 1000, minimum: 100)
  --file <path>       Queue file (default: test-results/team-hub/roundtable/fix-requests.json)
  --state <path>      Seen-request state file (default: test-results/team-hub/roundtable/fix-request-watch.json)
  --inbox <path>      New-request inbox file (default: test-results/team-hub/roundtable/fix-request-inbox.jsonl)
  --no-inbox          Do not append new requests to an inbox file
  --help, -h          Show this help

The watcher reads the same file that the round-table page and Team Hub CLI write.
It prints new requests and appends them to the inbox so the next agent pass can read them.
The round-table server starts this watcher automatically. Use 'node tools/team-hub.mjs inbox'
to show new inbox events.`;
  console.log(text);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const args = {
    interval: DEFAULT_INTERVAL_MS,
    once: false,
    json: false,
    file: DEFAULT_QUEUE,
    state: DEFAULT_STATE,
    inbox: DEFAULT_INBOX
  };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--help' || token === '-h') { args.help = true; continue; }
    if (token === '--once') { args.once = true; continue; }
    if (token === '--json') { args.json = true; continue; }
    if (token === '--no-inbox') { args.inbox = null; continue; }
    if (!token.startsWith('--')) throw new Error(`Unexpected argument: ${token}`);
    const key = token.slice(2);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`Missing value for --${key}`);
    index += 1;
    if (key === 'interval') {
      const number = Number(value);
      if (!Number.isFinite(number) || number < 100) throw new Error('--interval must be at least 100 ms.');
      args.interval = Math.floor(number);
    } else if (key === 'file') {
      args.file = resolve(value);
    } else if (key === 'state') {
      args.state = resolve(value);
    } else if (key === 'inbox') {
      args.inbox = resolve(value);
    } else {
      throw new Error(`Unknown option: --${key}`);
    }
  }
  return args;
}

function normalizeOptions(options = {}) {
  const interval = Number(options.interval);
  return {
    file: options.file ? resolve(options.file) : DEFAULT_QUEUE,
    state: options.state ? resolve(options.state) : DEFAULT_STATE,
    inbox: options.inbox === null || options.inbox === false ? null : (options.inbox ? resolve(options.inbox) : DEFAULT_INBOX),
    interval: Number.isFinite(interval) ? Math.max(100, Math.floor(interval)) : DEFAULT_INTERVAL_MS,
    json: Boolean(options.json),
    source: typeof options.source === 'string' && options.source ? options.source : 'watcher',
    log: typeof options.log === 'function' ? options.log : console.log,
    warn: typeof options.warn === 'function' ? options.warn : console.error
  };
}

function readState(filePath) {
  try {
    if (!existsSync(filePath)) return { seen: {} };
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    const seen = parsed && typeof parsed.seen === 'object' && !Array.isArray(parsed.seen) ? parsed.seen : {};
    return { seen };
  } catch {
    return { seen: {} };
  }
}

function writeState(filePath, seen) {
  mkdirSync(dirname(filePath), { recursive: true });
  const payload = { schema: 1, updatedAt: new Date().toISOString(), seen };
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  renameSync(tempPath, filePath);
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

function watcherLockPath(statePath) {
  return `${statePath.replace(/\.json$/i, '')}.lock`;
}

function acquireWatcherLock(statePath, source) {
  const lockPath = watcherLockPath(statePath);
  mkdirSync(dirname(lockPath), { recursive: true });
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const payload = { pid: process.pid, token, source, startedAt: new Date().toISOString() };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeFileSync(lockPath, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
      let released = false;
      return {
        ok: true,
        lockPath,
        release() {
          if (released) return;
          released = true;
          try {
            const current = JSON.parse(readFileSync(lockPath, 'utf8'));
            if (current?.token === token) unlinkSync(lockPath);
          } catch {
            // The lock is already gone or unreadable.
          }
        }
      };
    } catch (error) {
      if (error?.code !== 'EEXIST') return { ok: false, reason: `could not create lock: ${error?.message || error}` };
      let owner = null;
      try { owner = JSON.parse(readFileSync(lockPath, 'utf8')); } catch { owner = null; }
      if (owner && processAlive(Number(owner.pid))) {
        return { ok: false, reason: 'another watcher is already running', owner };
      }
      try { unlinkSync(lockPath); } catch {}
    }
  }
  return { ok: false, reason: 'could not acquire watcher lock' };
}

function lockMessage(result) {
  if (result.reason === 'another watcher is already running') {
    const owner = result.owner || {};
    const who = owner.pid ? `PID ${owner.pid}${owner.source ? ` (${owner.source})` : ''}` : 'another process';
    return `Another fix-request watcher is already running (${who}). Use node tools/team-hub.mjs inbox to read events.`;
  }
  return `Could not start fix-request watcher: ${result.reason || 'unknown error'}`;
}

function readQueue(filePath) {
  if (!existsSync(filePath)) return { ok: false, reason: 'file not found', requests: [] };
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return { ok: false, reason: 'invalid JSON', requests: [] };
  }
  return { ok: true, requests: parseFixRequestsPayload(parsed).requests };
}

function requestVersion(request) {
  return `${request.status}|${request.updatedAt || request.ts || ''}`;
}

function emitRequest(request, event, detectedAt, args) {
  const entry = { detectedAt, event, request };
  try {
    if (args.json) args.log(JSON.stringify(entry));
    else args.log(formatFixRequestEvent(entry));
  } catch (error) {
    args.warn(`Could not print watcher event: ${error.message}`);
    return false;
  }
  if (!args.inbox) return true;
  try {
    mkdirSync(dirname(args.inbox), { recursive: true });
    appendFileSync(args.inbox, `${JSON.stringify(entry)}\n`, 'utf8');
    return true;
  } catch (error) {
    args.warn(`Could not write inbox: ${error.message}`);
    return false;
  }
}

function pollOnce(args, state) {
  try {
    requeueStaleFixRequests(args.file);
  } catch {
    // A read-only or missing queue is reported by readQueue below.
  }
  const queue = readQueue(args.file);
  if (!queue.ok) return { ok: false, reason: queue.reason, events: [] };
  const currentIds = new Set(queue.requests.map(request => request.id));
  const events = [];
  for (const request of queue.requests) {
    const previous = state.seen[request.id];
    const version = requestVersion(request);
    if (!previous) {
      events.push({ event: 'new', request });
    } else {
      const previousVersion = previous.version || `${previous.status || ''}|${previous.updatedAt || ''}`;
      if (previousVersion !== version) {
        events.push({ event: previous.status === 'done' && request.status === 'open' ? 'reopened' : 'updated', request });
      }
    }
  }
  const detectedAt = new Date().toISOString();
  const emitted = [];
  for (const item of events) {
    if (!emitRequest(item.request, item.event, detectedAt, args)) continue;
    state.seen[item.request.id] = { status: item.request.status, version: requestVersion(item.request) };
    emitted.push(item);
  }
  const nextSeen = {};
  for (const id of currentIds) {
    if (state.seen[id]) nextSeen[id] = state.seen[id];
  }
  const changed = emitted.length > 0 || Object.keys(nextSeen).length !== Object.keys(state.seen).length;
  state.seen = nextSeen;
  if (changed) {
    try {
      writeState(args.state, state.seen);
    } catch (error) {
      args.warn(`Could not save watcher state: ${error.message}`);
    }
  }
  return { ok: true, events: emitted, failed: events.length - emitted.length };
}

export function startFixRequestWatcher(options = {}) {
  const args = normalizeOptions(options);
  const lock = acquireWatcherLock(args.state, args.source);
  if (!lock.ok) return { ok: false, reason: lock.reason, owner: lock.owner, stop() {} };
  const state = readState(args.state);
  let stopped = false;
  let timer = null;
  let lastNotice = '';
  const poll = () => {
    if (stopped) return { ok: false, reason: 'stopped', events: [] };
    try {
      const result = pollOnce(args, state);
      if (!result.ok) {
        const notice = `Queue not ready (${result.reason}): ${args.file}`;
        if (notice !== lastNotice) {
          args.warn(notice);
          lastNotice = notice;
        }
      } else {
        lastNotice = '';
      }
      return result;
    } catch (error) {
      args.warn(`Watcher error: ${error.message}`);
      return { ok: false, reason: 'error', events: [] };
    }
  };
  const schedule = () => {
    if (stopped) return;
    timer = setTimeout(() => {
      poll();
      schedule();
    }, args.interval);
  };
  poll();
  schedule();
  const release = () => lock.release();
  process.once('exit', release);
  return {
    ok: true,
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
      release();
    }
  };
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    usage(1);
  }
  if (parsed.help) usage(0);
  const args = normalizeOptions(parsed);

  if (parsed.once) {
    const lock = acquireWatcherLock(args.state, 'cli-once');
    if (!lock.ok) {
      console.error(lockMessage(lock));
      process.exitCode = 1;
      return;
    }
    try {
      const state = readState(args.state);
      const result = pollOnce(args, state);
      if (!result.ok) {
        console.error(`Queue not ready (${result.reason}): ${args.file}`);
        process.exitCode = 1;
        return;
      }
      if (result.failed) process.exitCode = 1;
      if (!result.events.length && !args.json) console.log('No new fix requests.');
    } finally {
      lock.release();
    }
    return;
  }

  const queueLabel = relative(ROOT, args.file) || args.file;
  console.log(`Watching ${queueLabel} every ${args.interval} ms.`);
  console.log(args.inbox ? `Inbox: ${relative(ROOT, args.inbox) || args.inbox}` : 'Inbox: off');
  console.log('Press Ctrl+C to stop.');
  const watcher = startFixRequestWatcher({ ...args, source: 'cli' });
  if (!watcher.ok) {
    console.error(lockMessage(watcher));
    process.exitCode = 1;
    return;
  }
  const stop = () => watcher.stop();
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  main().catch(error => {
    console.error(error?.message || String(error));
    process.exit(1);
  });
}

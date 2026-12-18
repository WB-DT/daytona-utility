#!/usr/bin/env node
// Repeatable local checks for the progress watcher commands: start, duplicate start,
// status, stop, double stop, stale lock cleanup, lock PID safety, and update filtering.
// Runs against an isolated temporary copy so the live watcher is not touched.
// Run from any folder: node tools/check-watch-team-progress.mjs
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function check(name, condition, detail = '') {
  const pass = Boolean(condition);
  results.push({ name, pass });
  if (!pass) console.log('FAIL', name, detail);
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}
function readJson(filePath, fallback) {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}
async function waitFor(condition, timeoutMs = 10000, stepMs = 100) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (condition()) return true;
    await sleep(stepMs);
  }
  return Boolean(condition());
}
async function deadPid() {
  const child = spawn(process.execPath, ['-e', 'process.exit(0)'], { stdio: 'ignore', windowsHide: true });
  const pid = child.pid;
  await new Promise(resolve => child.once('exit', resolve));
  if (Number.isInteger(pid) && pid > 0 && !isAlive(pid)) return pid;
  for (let candidate = 999990; candidate < 1000000; candidate += 1) {
    if (!isAlive(candidate)) return candidate;
  }
  return 2147480000;
}

const tempRoot = mkdtempSync(join(tmpdir(), 'watch-progress-check-'));
const tempTools = join(tempRoot, 'tools');
const tempHub = join(tempRoot, 'test-results', 'team-hub', 'roundtable');
const tempScript = join(tempTools, 'watch-team-progress.mjs');
const lockPath = join(tempHub, 'progress-watch.lock');
const statePath = join(tempHub, 'progress-watch.json');
const feedPath = join(tempHub, 'feed.json');
const sessionsPath = join(tempHub, 'sessions.json');
const tempLogPath = join(tempHub, 'progress-watch.log');
const liveLockPath = join(ROOT, 'test-results', 'team-hub', 'roundtable', 'progress-watch.lock');
const liveLockBefore = existsSync(liveLockPath) ? readFileSync(liveLockPath, 'utf8') : null;
const knownPids = new Set();

function runCli(args) {
  const result = spawnSync(process.execPath, [tempScript, ...args], {
    cwd: tempRoot,
    encoding: 'utf8',
    timeout: 30000,
    windowsHide: true
  });
  const stdout = result.stdout || '';
  const errorText = result.error ? String(result.error.message || result.error) : '';
  const stderr = `${result.stderr || ''}${errorText ? `${result.stderr ? '\n' : ''}${errorText}` : ''}`;
  return { status: result.status, stdout, stderr, output: `${stdout}${stderr}`.trim() };
}
function pidFromOutput(text) {
  const match = /PID (\d+)/.exec(text || '');
  return match ? Number(match[1]) : null;
}
function trackPid(pid) {
  if (Number.isInteger(pid) && pid > 0) knownPids.add(pid);
}
function feedCount() {
  const feed = readJson(feedPath, { messages: [] });
  return Array.isArray(feed?.messages) ? feed.messages.length : 0;
}
function writeLock(pid) {
  mkdirSync(tempHub, { recursive: true });
  writeFileSync(lockPath, `${JSON.stringify({ pid, session: 'buffy-watch', startedAt: new Date().toISOString(), intervalMs: 300000 })}\n`, 'utf8');
}

let dummy = null;
try {
  mkdirSync(join(tempTools, 'roundtable'), { recursive: true });
  for (const rel of [
    'watch-team-progress.mjs',
    'team-hub.mjs',
    'roundtable-tracker.mjs',
    'roundtable-fix-requests.mjs',
    join('roundtable', 'tracker-rules.js')
  ]) {
    copyFileSync(join(ROOT, 'tools', rel), join(tempTools, rel));
  }

  // Fixture files: real source changes grouped by project, plus test noise that must be ignored.
  const fixtureReal = [
    'release/daytona-utility-main/ACTPrerelease.html',
    'tests/performance-review-portal.spec.js',
    'test-results/performance-review/FINAL-10-REPORT.md',
    'test-results/performance-review/roundtable/tracker.json',
    'test-results/team-hub/PROJECT-TRACKING.md'
  ];
  const fixtureNoise = [
    'test-results/action-tracker/demo/01-executive-summary.png',
    'test-results/reporting-suite/playwright-result.json',
    'test-results/reporting-suite/trace.zip',
    'test-results/zip-smoke/index.html',
    'test-results/a11y/act-axe.md',
    'test-results/evals/evals.md',
    'test-results/workforce/final-agents/mobile/mobile-check.json',
    'test-results/pbi-suite/extract/suite-data-summary.json',
    'test-results/visual/act-flow-direct.png',
    'test-results/docx-demo.png',
    'tests/.cache/sync-warns-and-resets-KPI-rows.png'
  ];
  for (const rel of [...fixtureReal, ...fixtureNoise]) {
    mkdirSync(dirname(join(tempRoot, rel)), { recursive: true });
    writeFileSync(join(tempRoot, rel), 'fixture\n', 'utf8');
  }

  // 1. Start in the background.
  const start = runCli(['start']);
  const lockAfterStart = readJson(lockPath, null);
  const firstPid = Number(lockAfterStart?.pid);
  const startedPid = pidFromOutput(start.stdout);
  trackPid(startedPid);
  trackPid(firstPid);
  check('start exits cleanly', start.status === 0, start.output);
  check('start prints the watcher PID', /Progress watcher started \(PID \d+/.test(start.stdout) && startedPid === firstPid && firstPid > 0 && isAlive(firstPid), JSON.stringify({ stdout: start.stdout, stderr: start.stderr, firstPid }));
  check('start writes the lock file', lockAfterStart?.session === 'buffy-watch' && lockAfterStart?.intervalMs === 300000, JSON.stringify(lockAfterStart));
  const firstCycleDone = await waitFor(() => feedCount() >= 1 && Boolean(readJson(statePath, null)?.lastRunAt), 10000);
  check('start posts the first update and saves state', firstCycleDone && feedCount() === 1, JSON.stringify({ firstCycleDone, feedCount: feedCount() }));
  const sessionsAfterStart = readJson(sessionsPath, { sessions: [] });
  check('start marks the watcher session active', (sessionsAfterStart.sessions || []).some(session => session.id === 'buffy-watch' && session.status === 'active'), JSON.stringify(sessionsAfterStart.sessions || []));
  const firstNoteText = String(readJson(feedPath, { messages: [] })?.messages?.[0]?.text || '');
  const noiseNames = fixtureNoise.map(rel => rel.split('/').pop());
  check('first update ignores test screenshots, browser output and generated reports', noiseNames.every(name => !firstNoteText.includes(name)), firstNoteText);
  const expectedGroups = [
    ['ACTPrerelease.html', 'ACT + Manager Console'],
    ['performance-review-portal.spec.js', 'Performance Review Portal']
  ];
  check(
    'first update groups real changes by project',
    expectedGroups.every(([file, group]) => firstNoteText.includes(file) && firstNoteText.includes(group)) &&
      firstNoteText.includes('Team Hub + round table'),
    firstNoteText
  );
  const stateFileKeys = Object.keys(readJson(statePath, null)?.files || {});
  check(
    'watcher state skips test noise files',
    fixtureNoise.every(rel => !stateFileKeys.includes(rel)) &&
      !stateFileKeys.includes('test-results/team-hub/roundtable/progress-watch.json'),
    JSON.stringify(fixtureNoise.filter(rel => stateFileKeys.includes(rel)))
  );
  check(
    'watcher state keeps real docs and roundtable files',
    fixtureReal.every(rel => stateFileKeys.includes(rel)),
    JSON.stringify(fixtureReal.filter(rel => !stateFileKeys.includes(rel)))
  );

  // 2. Status while running.
  const status = runCli(['status']);
  check('status shows running state and PID', status.status === 0 && status.stdout.includes(`Progress watcher: running (PID ${firstPid})`), status.output);
  check(
    'status shows last update, next update and posted count',
    /Last update: \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC/.test(status.stdout) &&
      /Next update due: \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC/.test(status.stdout) &&
      /Updates posted: 1\b/.test(status.stdout),
    status.output
  );

  // 3. Duplicate start.
  const feedBeforeDuplicate = feedCount();
  const duplicate = runCli(['start']);
  await sleep(300);
  const lockAfterDuplicate = readJson(lockPath, null);
  const logAfterDuplicate = existsSync(tempLogPath) ? readFileSync(tempLogPath, 'utf8') : '';
  check('duplicate start reports the running watcher', duplicate.status === 0 && duplicate.stdout.includes(`already running (PID ${firstPid})`), duplicate.output);
  check(
    'duplicate start launches no second watcher',
    Number(lockAfterDuplicate?.pid) === firstPid &&
      feedCount() === feedBeforeDuplicate &&
      (logAfterDuplicate.match(/Watching other chats every/g) || []).length === 1 &&
      !logAfterDuplicate.includes('Another progress watcher is already running'),
    JSON.stringify({ lockAfterDuplicate, feedBeforeDuplicate, feedAfter: feedCount() })
  );

  // 4. Stop.
  const stop = runCli(['stop']);
  check('stop stops the watcher and removes the lock', stop.status === 0 && stop.stdout.includes(`Progress watcher stopped (PID ${firstPid})`) && !existsSync(lockPath) && !isAlive(firstPid), JSON.stringify({ stdout: stop.stdout, stderr: stop.stderr, alive: isAlive(firstPid) }));
  const sessionsAfterStop = readJson(sessionsPath, { sessions: [] });
  check('stop removes the watcher session', !(sessionsAfterStop.sessions || []).some(session => session.id === 'buffy-watch'), JSON.stringify(sessionsAfterStop.sessions || []));
  const statusStopped = runCli(['status']);
  check('status shows stopped after stop', statusStopped.status === 0 && statusStopped.stdout.includes('Progress watcher: stopped'), statusStopped.output);

  // 5. Double stop.
  const stopAgain = runCli(['stop']);
  check('double stop is safe', stopAgain.status === 0 && stopAgain.stdout.includes('Progress watcher is stopped.') && !existsSync(lockPath), stopAgain.output);

  // 6. Stale lock cleanup with a dead PID.
  const dead = await deadPid();
  writeLock(dead);
  const statusStale = runCli(['status']);
  check('status ignores a stale lock', statusStale.status === 0 && statusStale.stdout.includes('Progress watcher: stopped'), statusStale.output);
  const startAfterStale = runCli(['start']);
  const lockAfterStale = readJson(lockPath, null);
  const secondPid = Number(lockAfterStale?.pid);
  trackPid(pidFromOutput(startAfterStale.stdout));
  trackPid(secondPid);
  check('start replaces a stale lock', startAfterStale.status === 0 && secondPid > 0 && secondPid !== dead && secondPid !== firstPid && isAlive(secondPid), JSON.stringify({ stdout: startAfterStale.stdout, stderr: startAfterStale.stderr, lockAfterStale }));
  const sessionsAfterRestart = readJson(sessionsPath, { sessions: [] });
  check(
    'start restores the watcher session at once',
    startAfterStale.status === 0 &&
      feedCount() === 1 &&
      (sessionsAfterRestart.sessions || []).some(session => session.id === 'buffy-watch' && session.status === 'active'),
    JSON.stringify({ feedCount: feedCount(), sessions: sessionsAfterRestart.sessions || [] })
  );
  const stopAfterStale = runCli(['stop']);
  check('stop cleans up the restarted watcher', stopAfterStale.status === 0 && !existsSync(lockPath) && !isAlive(secondPid), JSON.stringify({ stdout: stopAfterStale.stdout, alive: isAlive(secondPid) }));

  // 7. Old noise paths saved in state before filtering must not appear as removed files.
  const oldNoisePaths = [
    'test-results/action-tracker/demo/old-shot.png',
    'test-results/evals/old-result.json',
    'tests/.cache/old-cache.png'
  ];
  const stateBeforeOldNoise = readJson(statePath, null);
  if (stateBeforeOldNoise) {
    stateBeforeOldNoise.files = stateBeforeOldNoise.files || {};
    for (const rel of oldNoisePaths) stateBeforeOldNoise.files[rel] = [Date.now(), 12];
    stateBeforeOldNoise.lastRunAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    writeFileSync(statePath, `${JSON.stringify(stateBeforeOldNoise)}\n`, 'utf8');
  }
  const startAfterOldNoise = runCli(['start']);
  const thirdPid = Number(readJson(lockPath, null)?.pid);
  trackPid(pidFromOutput(startAfterOldNoise.stdout));
  trackPid(thirdPid);
  const oldNoiseCycleDone = await waitFor(() => feedCount() >= 2, 10000);
  const oldNoiseNote = String(readJson(feedPath, { messages: [] })?.messages?.[0]?.text || '');
  const stateAfterOldNoise = Object.keys(readJson(statePath, null)?.files || {});
  check(
    'old ignored files in saved state are not reported as changes',
    startAfterOldNoise.status === 0 &&
      oldNoiseCycleDone &&
      !oldNoiseNote.includes('Other work') &&
      oldNoisePaths.map(rel => rel.split('/').pop()).every(name => !oldNoiseNote.includes(name)) &&
      oldNoisePaths.every(rel => !stateAfterOldNoise.includes(rel)),
    JSON.stringify({ stdout: startAfterOldNoise.stdout, oldNoiseCycleDone, oldNoiseNote, stateAfterOldNoise })
  );
  const stopAfterOldNoise = runCli(['stop']);
  check('stop cleans up the old-noise test watcher', stopAfterOldNoise.status === 0 && !existsSync(lockPath) && !isAlive(thirdPid), JSON.stringify({ stdout: stopAfterOldNoise.stdout, alive: isAlive(thirdPid) }));

  // 8. A lock that points to another live process must not be killed.
  dummy = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true });
  await waitFor(() => isAlive(dummy.pid), 3000);
  writeLock(dummy.pid);
  const statusForeign = runCli(['status']);
  const stopForeign = runCli(['stop']);
  check(
    'stop ignores a lock that points to another process',
    statusForeign.stdout.includes('Progress watcher: stopped') &&
      stopForeign.status === 0 &&
      stopForeign.stdout.includes('was not running') &&
      isAlive(dummy.pid) &&
      !existsSync(lockPath),
    JSON.stringify({ status: statusForeign.stdout, stop: stopForeign.stdout, dummyAlive: isAlive(dummy.pid), lockExists: existsSync(lockPath) })
  );
  dummy.kill();
  dummy = null;
} catch (error) {
  check('check script completed without an exception', false, error?.stack || String(error));
} finally {
  if (dummy) {
    try {
      dummy.kill();
    } catch {}
  }
  const lock = readJson(lockPath, null);
  if (lock && Number.isInteger(Number(lock.pid))) knownPids.add(Number(lock.pid));
  for (const pid of knownPids) {
    if (!isAlive(pid)) continue;
    try {
      process.kill(pid, 'SIGKILL');
    } catch {}
  }
  for (let attempt = 0; attempt < 10; attempt += 1) {
    if (![...knownPids].some(isAlive)) break;
    await sleep(100);
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      rmSync(tempRoot, { recursive: true, force: true });
    } catch {}
    if (!existsSync(tempRoot)) break;
    await sleep(100);
  }
}
const liveLockAfter = existsSync(liveLockPath) ? readFileSync(liveLockPath, 'utf8') : null;
check('live watcher lock is unchanged', liveLockBefore === liveLockAfter, JSON.stringify({ liveLockBefore, liveLockAfter }));

const failed = results.filter(result => !result.pass);
console.log(`Progress watcher checks: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log(JSON.stringify(failed));
  process.exitCode = 1;
}

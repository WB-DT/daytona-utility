#!/usr/bin/env node
// Isolated checks for the round-table snapshot publisher:
// 1. local main is behind origin/main -> snapshot is built on the remote tip and pushed
// 2. origin/main moves during the first push attempt -> publisher retries on the new tip
// 3. local main has an unpushed commit -> snapshot is pushed first, then the commit is replayed on it
// 4. local work conflicts with the new snapshot -> snapshot is pushed, sync is skipped, local work stays
//    (4a: replay conflict on a local commit, 4b: staged change on a snapshot file)
// Runs in a temporary git repo with a stub round-table API server, so the live repo is not touched.
// Each run uses its own temp folder and a free port, so parallel runs do not collide.
// Run from any folder: node tools/check-roundtable-publish.mjs
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function check(name, condition, detail = '') {
  const pass = Boolean(condition);
  results.push({ name, pass });
  if (!pass) console.log('FAIL', name, detail);
}

// Remove Git repo env vars that could point child git commands at another repo.
const env = { ...process.env };
for (const key of [
  'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_QUARANTINE_PATH', 'GIT_PREFIX',
]) delete env[key];

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env });
}
function rev(cwd, ref) {
  return git(cwd, ['rev-parse', ref]).trim();
}
function subject(cwd, ref) {
  return git(cwd, ['log', '-1', '--format=%s', ref]).trim();
}
function status(cwd) {
  return git(cwd, ['status', '--porcelain']);
}
function write(dir, name, text) {
  writeFileSync(join(dir, name), text, 'utf8');
}
function readText(path) {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}
function configure(dir) {
  // core.autocrlf mirrors the live repo; true also exercises CRLF worktree vs LF blob paths.
  git(dir, ['config', 'core.autocrlf', 'true']);
  git(dir, ['config', 'user.email', 'check@example.com']);
  git(dir, ['config', 'user.name', 'Check']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
}
function commitFiles(dir, message, files) {
  git(dir, ['add', '--', ...files]);
  git(dir, ['commit', '-q', '-m', message]);
}
function isAncestor(cwd, prefix, ancestor, descendant) {
  const result = spawnSync('git', [...prefix, 'merge-base', '--is-ancestor', ancestor, descendant], { cwd, env });
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new Error(`git merge-base --is-ancestor failed: ${result.stderr || result.error}`);
}

const base = mkdtempSync(join(tmpdir(), 'roundtable-publish-check-'));
const origin = join(base, 'origin.git');
const work = join(base, 'work');
const other = join(base, 'other');
const posix = path => path.replace(/\\/g, '/');
const originGit = args => git(base, ['--git-dir', origin, ...args]);
const originTrim = args => originGit(args).trim();
let server = null;
let apiPort = 0;
let stateCount = 0;
let mediaScenario = 0;

// Simulates another session: resets its clone to origin/main, commits files, pushes to main.
function pushOther(message, files) {
  git(other, ['fetch', '-q', 'origin', 'main']);
  git(other, ['reset', '-q', '--hard', 'origin/main']);
  for (const [name, text] of Object.entries(files)) write(other, name, text);
  commitFiles(other, message, Object.keys(files));
  git(other, ['push', '-q', 'origin', 'main']);
  return rev(other, 'HEAD');
}

// Checks that origin/main is a snapshot commit on expectedParent and that the stub state reached it.
function checkRemoteSnapshot(prefix, expectedParent, expectedCount) {
  const tip = originTrim(['rev-parse', 'main']);
  const parent = originTrim(['rev-parse', 'main~1']);
  const title = originTrim(['log', '-1', '--format=%s', 'main']);
  check(
    `${prefix}: remote tip is a snapshot on the expected commit`,
    /^chore\(roundtable\): publish snapshot /.test(title) && parent === expectedParent,
    `${title} @ ${parent} (want parent ${expectedParent})`,
  );
  const state = JSON.parse(originGit(['show', 'main:roundtable-published/state.json']));
  check(`${prefix}: snapshot carries state count ${expectedCount}`, state.count === expectedCount, JSON.stringify(state));
  return tip;
}

function checkPublished(prefix, clean) {
  const output = status(work);
  const dirty = /roundtable-published\//.test(output);
  check(
    `${prefix}: roundtable-published is ${clean ? 'clean after sync' : 'left dirty for the next sync'}`,
    clean ? !dirty : dirty,
    output,
  );
}

function runPublisher() {
  return new Promise(resolveRun => {
    const child = spawn(
      process.execPath,
      [join(work, 'tools', 'roundtable-publish.mjs'), '--once', '--port', String(apiPort)],
      { cwd: work, env },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    const timer = setTimeout(() => { try { child.kill(); } catch {} }, 60000);
    const finish = (code, extra = '') => {
      clearTimeout(timer);
      resolveRun({ status: code, stdout, stderr: stderr + extra });
    };
    child.on('error', error => finish(null, String(error)));
    child.on('close', code => finish(code));
  });
}

try {
  // Temp repos: bare origin, local work repo, and a second clone that acts as another session.
  git(base, ['init', '-q', '--bare', '--initial-branch=main', origin]);
  git(base, ['init', '-q', '-b', 'main', work]);
  configure(work);
  git(work, ['remote', 'add', 'origin', posix(origin)]);
  mkdirSync(join(work, 'tools'), { recursive: true });
  mkdirSync(join(work, 'roundtable-published'), { recursive: true });
  copyFileSync(join(ROOT, 'tools', 'roundtable-publish.mjs'), join(work, 'tools', 'roundtable-publish.mjs'));
  write(work, 'roundtable-published/state.json', '{"count":0}\n');
  write(work, 'roundtable-published/team-hub.json', '{"teams":[]}\n');
  write(work, 'roundtable-published/meta.json', '{"publishedAt":"2026-01-01T00:00:00.000Z","port":0}\n');
  write(work, 'README.md', 'base\n');
  write(work, 'keep.txt', 'keep\n');
  commitFiles(work, 'base', ['tools', 'roundtable-published', 'README.md', 'keep.txt']);
  git(work, ['push', '-q', 'origin', 'main']);

  git(base, ['clone', '-q', posix(origin), other]);
  configure(other);

  // Stub round-table API server for the publisher.
  server = http.createServer((req, res) => {
    const send = body => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.url === '/api/state') {
      let apps = [];
      if (mediaScenario === 1) {
        apps = [{ id: 'demo', feed: [{ id: 'm1', screenshots: { before: { src: 'screenshots/exists.png' }, after: { src: 'screenshots/missing.png' } } }] }];
      } else if (mediaScenario === 2) {
        apps = [{ id: 'demo', feed: [{ id: 'm2', screenshots: { before: { src: 'screenshots/big.png' } } }] }];
      }
      return send({ count: stateCount, items: [{ id: 1 }], apps });
    }
    if (req.url === '/api/team-hub') return send({ teams: [], messages: [] });
    if (req.url === '/api/health') return send({ ok: true });
    res.writeHead(404);
    res.end('not found');
  });
  await new Promise(listen => server.listen(0, '127.0.0.1', listen));
  apiPort = server.address().port;

  // Case 1: local main is behind origin/main.
  write(work, 'keep.txt', 'dirty local\n');
  const otherCommit = pushOther('other session commit', { 'README.md': 'other session\n', 'other-file.txt': 'new\n' });
  stateCount = 1;
  let run = await runPublisher();
  check('behind: publisher exits 0', run.status === 0, run.stderr);
  let tip = checkRemoteSnapshot('behind', otherCommit, 1);
  check('behind: local main fast-forwards to the remote tip', rev(work, 'HEAD') === tip);
  checkPublished('behind', true);
  check('behind: unrelated dirty file is kept', readFileSync(join(work, 'keep.txt'), 'utf8') === 'dirty local\n');

  // Case 2: origin/main moves while the publisher's first push is in flight.
  const prevTip = tip;
  const hooksDir = join(base, 'hooks');
  mkdirSync(hooksDir, { recursive: true });
  const hookLog = posix(join(base, 'hook.log'));
  const marker = posix(join(base, 'race.marker'));
  // Git for Windows runs pre-push through its bundled sh; this hook needs that POSIX shell.
  writeFileSync(join(hooksDir, 'pre-push'), [
    '#!/bin/sh',
    'unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES GIT_QUARANTINE_PATH',
    `printf 'hook\\n' >> '${hookLog}'`,
    `if [ ! -f '${marker}' ]; then`,
    `  touch '${marker}'`,
    `  cd '${posix(other)}' || exit 0`,
    '  git fetch -q origin main',
    '  git reset -q --hard origin/main',
    "  printf 'race\\n' > race.txt",
    '  git add race.txt',
    "  git commit -q -m 'concurrent session commit'",
    '  git push -q origin main',
    'fi',
    'exit 0',
    '',
  ].join('\n'), 'utf8');
  git(work, ['config', 'core.hooksPath', posix(hooksDir)]);
  stateCount = 2;
  run = await runPublisher();
  const hookRuns = existsSync(hookLog) ? readFileSync(hookLog, 'utf8').trim().split('\n').filter(Boolean).length : 0;
  check('race: publisher exits 0', run.status === 0, run.stderr);
  check('race: hook ran on both push attempts', hookRuns >= 2, `hook runs: ${hookRuns}`);
  const raceCommit = rev(other, 'HEAD');
  check(
    'race: competing commit sits on the previous snapshot',
    subject(other, 'HEAD') === 'concurrent session commit' && rev(other, 'HEAD^') === prevTip,
    `${subject(other, 'HEAD')} @ ${rev(other, 'HEAD^')}`,
  );
  tip = checkRemoteSnapshot('race', raceCommit, 2);
  check('race: snapshot contains the competing commit change', originGit(['show', 'main:race.txt']) === 'race\n');
  check('race: local main fast-forwards to the new snapshot', rev(work, 'HEAD') === tip);
  checkPublished('race', true);

  // Case 3: local main has an unpushed commit (diverged from origin/main).
  git(work, ['config', '--unset', 'core.hooksPath']);
  write(work, 'local-note.txt', 'local note\n');
  write(work, 'README.md', 'other session\nlocal edit\n');
  commitFiles(work, 'local app change', ['local-note.txt', 'README.md']);
  const localCommit = rev(work, 'HEAD');
  write(work, 'local-note.txt', 'local note dirty\n');
  const remoteCommit3 = pushOther('remote session commit', { 'remote-note.txt': 'remote note\n' });
  stateCount = 3;
  run = await runPublisher();
  const replayedTip = rev(work, 'HEAD');
  check('replay: publisher exits 0', run.status === 0, run.stderr);
  check('replay: publisher logs the replay', run.stdout.includes('local commits replayed on origin/main'), run.stdout);
  tip = checkRemoteSnapshot('replay', remoteCommit3, 3);
  check(
    'replay: local main moved to a replayed commit on the snapshot',
    replayedTip !== localCommit && replayedTip !== tip && rev(work, 'HEAD^') === tip && subject(work, 'HEAD') === 'local app change',
    `${replayedTip} parent ${rev(work, 'HEAD^')} subject ${subject(work, 'HEAD')}`,
  );
  // Both commits exist in the work repo, so merge-base can tell a real "no" from an error.
  check('replay: local commit is not pushed', !isAncestor(work, [], localCommit, 'origin/main'));
  check(
    'replay: replayed commit keeps both local and remote changes',
    git(work, ['show', 'HEAD:README.md']) === 'other session\nlocal edit\n'
      && git(work, ['show', 'HEAD:local-note.txt']) === 'local note\n'
      && git(work, ['show', 'HEAD:remote-note.txt']) === 'remote note\n',
  );
  checkPublished('replay', true);
  check(
    'replay: dirty local files are kept',
    readFileSync(join(work, 'local-note.txt'), 'utf8') === 'local note dirty\n'
      && readFileSync(join(work, 'keep.txt'), 'utf8') === 'dirty local\n',
  );

  // Case 4a: the local commit conflicts with a new remote change, so replay is skipped.
  const conflictingCommit = pushOther('remote readme change', { 'README.md': 'remote rewrite\n' });
  stateCount = 4;
  run = await runPublisher();
  check('conflict: publisher exits 0', run.status === 0, run.stderr);
  const snapshot4Tip = checkRemoteSnapshot('conflict', conflictingCommit, 4);
  check('conflict: publisher logs no sync', !/local main (fast-forwarded|updated)/.test(run.stdout), run.stdout);
  check('conflict: local main is unchanged', rev(work, 'HEAD') === replayedTip, rev(work, 'HEAD'));
  check(
    'conflict: local work is kept',
    readText(join(work, 'README.md')) === 'other session\nlocal edit\n'
      && readFileSync(join(work, 'local-note.txt'), 'utf8') === 'local note dirty\n'
      && readFileSync(join(work, 'keep.txt'), 'utf8') === 'dirty local\n',
  );
  checkPublished('conflict', false);

  // Case 4b: local main is behind, but a staged change on a snapshot file blocks the update.
  git(work, ['reset', '-q', '--hard', snapshot4Tip]);
  write(work, 'roundtable-published/state.json', '{"staged":true}\n');
  git(work, ['add', 'roundtable-published/state.json']);
  stateCount = 5;
  run = await runPublisher();
  check('staged conflict: publisher exits 0', run.status === 0, run.stderr);
  checkRemoteSnapshot('staged conflict', snapshot4Tip, 5);
  check('staged conflict: publisher logs no sync', !/local main (fast-forwarded|updated)/.test(run.stdout), run.stdout);
  check('staged conflict: local main is unchanged', rev(work, 'HEAD') === snapshot4Tip, rev(work, 'HEAD'));
  check('staged conflict: staged change is kept', git(work, ['show', ':roundtable-published/state.json']) === '{"staged":true}\n');
  check('staged conflict: worktree keeps the new snapshot file', JSON.parse(readText(join(work, 'roundtable-published/state.json'))).count === 5);

  // Case: cleanup of unreferenced media files + missing screenshot warning.
  mkdirSync(join(work, 'test-results', 'demo', 'roundtable', 'screenshots'), { recursive: true });
  writeFileSync(join(work, 'test-results', 'demo', 'roundtable', 'screenshots', 'exists.png'), 'img');
  mkdirSync(join(work, 'roundtable-published', 'media', 'demo'), { recursive: true });
  writeFileSync(join(work, 'roundtable-published', 'media', 'demo', 'stale.png'), 'stale');
  mediaScenario = 1;
  stateCount = 6;
  run = await runPublisher();
  check('media-cleanup: publisher exits 0', run.status === 0, run.stderr);
  check('media-cleanup: warns on missing screenshot', run.stderr.includes('missing screenshot file'), run.stderr);
  check('media-cleanup: referenced file is copied', existsSync(join(work, 'roundtable-published', 'media', 'demo', 'exists.png')));
  check('media-cleanup: stale file is removed', !existsSync(join(work, 'roundtable-published', 'media', 'demo', 'stale.png')));

  // Case: 20 MB size limit failure.
  mkdirSync(join(work, 'test-results', 'demo', 'roundtable', 'screenshots'), { recursive: true });
  writeFileSync(join(work, 'test-results', 'demo', 'roundtable', 'screenshots', 'big.png'), Buffer.alloc(21 * 1024 * 1024));
  mediaScenario = 2;
  stateCount = 7;
  run = await runPublisher();
  check('media-size: publisher exits non-zero', run.status !== 0, `status=${run.status}`);
  check('media-size: logs exceeds limit', run.stderr.includes('exceeds limit') || run.stdout.includes('exceeds limit'), run.stderr + run.stdout);
  checkPublished('staged conflict', false);
} catch (error) {
  check('check script ran without errors', false, error?.stack || String(error));
} finally {
  try { server?.closeAllConnections?.(); } catch {}
  if (server) await new Promise(done => server.close(() => done()));
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try { rmSync(base, { recursive: true, force: true }); } catch {}
    if (!existsSync(base)) break;
    await new Promise(done => setTimeout(done, 200));
  }
}

const failed = results.filter(result => !result.pass);
console.log(`Round-table publish checks: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log(JSON.stringify(failed, null, 2));
  process.exitCode = 1;
}

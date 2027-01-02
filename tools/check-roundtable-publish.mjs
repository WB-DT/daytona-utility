#!/usr/bin/env node
// Isolated checks for the round-table snapshot publisher:
// 1. update branch is missing -> one snapshot commit is created directly on the main tip, main is unchanged
// 2. update branch moves during the first push attempt -> lease rejects it and the publisher retries on main
// 3. local main has an unpushed commit and dirty files -> branch uses remote main, local main and work stay as they are
// 4. staged change on a snapshot file -> publisher still publishes and keeps the staged change
// plus branch tree freshness, media cleanup, missing screenshot warning, and the 20 MB size limit.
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
const BRANCH = 'roundtable-updates';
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
  'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_QUARANTINE_PATH', 'GIT_PREFIX', 'ROUNDTABLE_PUBLISH_BRANCH',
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
function write(dir, name, text) {
  const path = join(dir, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, 'utf8');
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

// Checks that the update branch tip is one snapshot commit directly on expectedParent (current main) and that the stub state reached it.
function checkRemoteSnapshot(prefix, expectedParent, expectedCount) {
  const tip = originTrim(['rev-parse', BRANCH]);
  const parent = originTrim(['rev-parse', `${BRANCH}~1`]);
  const title = originTrim(['log', '-1', '--format=%s', BRANCH]);
  const branchAboveMain = originTrim(['rev-list', '--count', `${expectedParent}..${BRANCH}`]);
  check(
    `${prefix}: update branch tip is a single snapshot commit on the expected commit`,
    /^chore\(roundtable\): publish snapshot /.test(title) && parent === expectedParent && branchAboveMain === '1',
    `${title} @ ${parent} (want parent ${expectedParent}; commits above main ${branchAboveMain})`,
  );
  const state = JSON.parse(originGit(['show', `${BRANCH}:roundtable-published/state.json`]));
  check(`${prefix}: snapshot carries state count ${expectedCount}`, state.count === expectedCount, JSON.stringify(state));
  return tip;
}

function checkLocalSnapshot(prefix, expectedCount) {
  const state = JSON.parse(readText(join(work, 'roundtable-published/state.json')));
  check(`${prefix}: local snapshot file shows state count ${expectedCount}`, state.count === expectedCount, JSON.stringify(state));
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
  copyFileSync(join(ROOT, 'tools', 'roundtable-backup.mjs'), join(work, 'tools', 'roundtable-backup.mjs'));
  write(work, 'roundtable-published/state.json', '{"count":0}\n');
  write(work, 'roundtable-published/team-hub.json', '{"teams":[]}\n');
  write(work, 'roundtable-published/meta.json', '{"publishedAt":"2026-01-01T00:00:00.000Z","port":0}\n');
  write(work, 'README.md', 'base\n');
  write(work, 'keep.txt', 'keep\n');
  commitFiles(work, 'base', ['tools', 'roundtable-published', 'README.md', 'keep.txt']);
  git(work, ['push', '-q', 'origin', 'main']);
  const baseCommit = rev(work, 'HEAD');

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

  // Case 1: update branch is missing; another session pushes to main.
  write(work, 'keep.txt', 'dirty local\n');
  const otherCommit = pushOther('other session commit', {
    'README.md': 'other session\n',
    'other-file.txt': 'new\n',
    'roundtable-published/media/demo/main-stale.png': 'old main media\n',
  });
  stateCount = 1;
  let run = await runPublisher();
  check('new branch: publisher exits 0', run.status === 0, run.stderr);
  check('new branch: origin/main keeps the other session commit', originTrim(['rev-parse', 'main']) === otherCommit, originTrim(['rev-parse', 'main']));
  let tip = checkRemoteSnapshot('new branch', otherCommit, 1);
  check('new branch: branch drops main\'s stale snapshot media', originGit(['ls-tree', '--name-only', BRANCH, 'roundtable-published/media/demo/main-stale.png']) === '');
  check('new branch: local main is not moved', rev(work, 'HEAD') === baseCommit, rev(work, 'HEAD'));
  check('new branch: index is untouched', git(work, ['diff', '--cached', '--name-only']) === '');
  check('new branch: unrelated dirty file is kept', readFileSync(join(work, 'keep.txt'), 'utf8') === 'dirty local\n');
  checkLocalSnapshot('new branch', 1);

  // Case 2: update branch moves while the publisher's first push is in flight.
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
    `  git fetch -q origin +refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}`,
    `  git reset -q --hard refs/remotes/origin/${BRANCH}`,
    "  printf 'race\\n' > race.txt",
    '  git add race.txt',
    "  git commit -q -m 'concurrent session commit'",
    `  git push -q origin HEAD:refs/heads/${BRANCH}`,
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
  tip = checkRemoteSnapshot('race', otherCommit, 2);
  check('race: branch drops the competing branch-only file', originGit(['ls-tree', '--name-only', BRANCH, 'race.txt']) === '');
  check('race: origin/main is unchanged', originTrim(['rev-parse', 'main']) === otherCommit, originTrim(['rev-parse', 'main']));
  check('race: local main is not moved', rev(work, 'HEAD') === baseCommit, rev(work, 'HEAD'));
  checkLocalSnapshot('race', 2);

  // Case 3: local main has an unpushed commit and dirty files while main and the update branch move.
  git(work, ['config', '--unset', 'core.hooksPath']);
  write(work, 'local-note.txt', 'local note\n');
  write(work, 'README.md', 'local edit\n');
  commitFiles(work, 'local app change', ['local-note.txt', 'README.md']);
  const localCommit = rev(work, 'HEAD');
  write(work, 'local-note.txt', 'local note dirty\n');
  const remoteCommit3 = pushOther('remote session commit', { 'README.md': 'remote rewrite\n', 'remote-note.txt': 'remote note\n' });
  stateCount = 3;
  run = await runPublisher();
  check('local work: publisher exits 0', run.status === 0, run.stderr);
  tip = checkRemoteSnapshot('local work', remoteCommit3, 3);
  check('local work: origin/main keeps the remote session commit', originTrim(['rev-parse', 'main']) === remoteCommit3, originTrim(['rev-parse', 'main']));
  check('local work: branch app file comes from remote main', originGit(['show', `${BRANCH}:README.md`]) === 'remote rewrite\n');
  check('local work: branch drops the previous branch-only file', originGit(['ls-tree', '--name-only', BRANCH, 'race.txt']) === '');
  check('local work: local main stays on the local commit', rev(work, 'HEAD') === localCommit, rev(work, 'HEAD'));
  check('local work: local commit is not pushed', !isAncestor(work, [], localCommit, tip));
  check(
    'local work: local files are kept',
    readText(join(work, 'README.md')) === 'local edit\n'
      && readFileSync(join(work, 'local-note.txt'), 'utf8') === 'local note dirty\n'
      && readFileSync(join(work, 'keep.txt'), 'utf8') === 'dirty local\n',
  );
  checkLocalSnapshot('local work', 3);

  // Case 4: a staged change on a snapshot file does not block publishing and is kept.
  write(work, 'roundtable-published/state.json', '{"staged":true}\n');
  git(work, ['add', 'roundtable-published/state.json']);
  stateCount = 4;
  run = await runPublisher();
  check('staged snapshot: publisher exits 0', run.status === 0, run.stderr);
  tip = checkRemoteSnapshot('staged snapshot', remoteCommit3, 4);
  check('staged snapshot: local main stays on the local commit', rev(work, 'HEAD') === localCommit, rev(work, 'HEAD'));
  check('staged snapshot: staged change is kept', git(work, ['show', ':roundtable-published/state.json']) === '{"staged":true}\n');
  check('staged snapshot: origin/main is unchanged', originTrim(['rev-parse', 'main']) === remoteCommit3, originTrim(['rev-parse', 'main']));
  check('staged snapshot: worktree keeps the new snapshot file', JSON.parse(readText(join(work, 'roundtable-published/state.json'))).count === 4);

  // Case: cleanup of unreferenced media files + missing screenshot warning.
  mkdirSync(join(work, 'test-results', 'demo', 'roundtable', 'screenshots'), { recursive: true });
  writeFileSync(join(work, 'test-results', 'demo', 'roundtable', 'screenshots', 'exists.png'), 'img');
  mkdirSync(join(work, 'roundtable-published', 'media', 'demo'), { recursive: true });
  writeFileSync(join(work, 'roundtable-published', 'media', 'demo', 'stale.png'), 'stale');
  mediaScenario = 1;
  stateCount = 5;
  run = await runPublisher();
  check('media-cleanup: publisher exits 0', run.status === 0, run.stderr);
  check('media-cleanup: warns on missing screenshot', run.stderr.includes('missing screenshot file'), run.stderr);
  check('media-cleanup: referenced file is copied', existsSync(join(work, 'roundtable-published', 'media', 'demo', 'exists.png')));
  check('media-cleanup: stale file is removed', !existsSync(join(work, 'roundtable-published', 'media', 'demo', 'stale.png')));
  tip = checkRemoteSnapshot('media-cleanup', remoteCommit3, 5);
  check('media-cleanup: stale local file is not in the snapshot branch', originGit(['ls-tree', '--name-only', BRANCH, 'roundtable-published/media/demo/stale.png']) === '');
  check('media-cleanup: snapshot branch carries the referenced file', originGit(['show', `${BRANCH}:roundtable-published/media/demo/exists.png`]) === 'img');
  check('media-cleanup: branch does not keep main\'s stale media', originGit(['ls-tree', '--name-only', BRANCH, 'roundtable-published/media/demo/main-stale.png']) === '');

  // Online app served from main reads snapshot details from the update branch.
  const coreSource = readText(join(ROOT, 'tools', 'roundtable', 'core.js'));
  const roomSource = readText(join(ROOT, 'tools', 'roundtable', 'room.js'));
  const talkSource = readText(join(ROOT, 'tools', 'roundtable', 'talk.js'));
  const htmlSource = readText(join(ROOT, 'agent-roundtable.html'));
  check('online app: points at the update branch', coreSource.includes(`'${BRANCH}'`) && coreSource.includes('raw.githubusercontent.com'));
  check('online app: reads snapshot state from the update branch', (roomSource.match(/fetchPublishedState\(\)/g) || []).length >= 3 && !roomSource.includes('./roundtable-published/state.json'));
  check('online app: reads snapshot media from the update branch', talkSource.includes('publishedUrl(') && !talkSource.includes('./roundtable-published/media/'));
  const onlinePollMs = Number((coreSource.match(/PUBLISHED_POLL_MS\s*=\s*(\d+)/) || [])[1]);
  check(
    'online app: GitHub Pages polls every 30-60 seconds',
    onlinePollMs >= 30000 && onlinePollMs <= 60000 && coreSource.includes('pollMs: GITHUB_PAGES ? PUBLISHED_POLL_MS : 1500'),
    `poll ms: ${onlinePollMs}`,
  );
  check(
    'online app: GitHub Pages keeps its poll interval after state loads',
    roomSource.includes("!isGitHubPages && typeof payload.pollMs === 'number' && payload.pollMs > 0"),
  );
  check(
    'online app: published snapshot poll uses one stable cached URL',
    roomSource.includes("return fetch(publishedUrl('state.json'), { cache: 'default' });") && !roomSource.includes("publishedUrl('state.json')}?"),
  );
  check(
    'online app: reads snapshot publish time from meta.json',
    roomSource.includes("fetch(publishedUrl('meta.json'), { cache: 'default' })") && roomSource.includes('fetchPublishedMeta()'),
  );
  check(
    'online app: shows snapshot publish time and an old-snapshot warning',
    htmlSource.includes('id="snapshot-meta"') && htmlSource.includes('id="snapshot-banner"')
      && coreSource.includes('SNAPSHOT_STALE_MS = 15 * 60 * 1000') && roomSource.includes('The snapshot is old.')
      && roomSource.includes('The publisher may have stopped.'),
  );

  // Case: 20 MB size limit failure.
  mkdirSync(join(work, 'test-results', 'demo', 'roundtable', 'screenshots'), { recursive: true });
  writeFileSync(join(work, 'test-results', 'demo', 'roundtable', 'screenshots', 'big.png'), Buffer.alloc(21 * 1024 * 1024));
  mediaScenario = 2;
  stateCount = 6;
  run = await runPublisher();
  check('media-size: publisher exits non-zero', run.status !== 0, `status=${run.status}`);
  check('media-size: logs exceeds limit', run.stderr.includes('exceeds limit') || run.stdout.includes('exceeds limit'), run.stderr + run.stdout);
  check('media-size: update branch tip is unchanged', originTrim(['rev-parse', BRANCH]) === tip, originTrim(['rev-parse', BRANCH]));

  // Case: tracked backup protects reviewer reports and tracker updates from cleanup.
  mediaScenario = 0;
  rmSync(join(work, 'test-results', 'demo', 'roundtable', 'screenshots', 'big.png'), { force: true });
  mkdirSync(join(work, 'test-results', 'demo', 'final-agents'), { recursive: true });
  mkdirSync(join(work, 'test-results', 'demo', 'roundtable'), { recursive: true });
  write(work, 'test-results/demo/final-agents/newbie.md', '# Newbie report\n\n15 of 15 checks passed.\n');
  write(work, 'test-results/demo/roundtable/tracker.json', '{"schema":1,"days":{"2026-12-31":{"work":9}}}\n');
  stateCount = 7;
  run = await runPublisher();
  check('backup: publisher exits 0', run.status === 0, run.stderr);
  tip = checkRemoteSnapshot('backup', remoteCommit3, 7);
  check(
    'backup: branch carries the reviewer report backup',
    originGit(['show', `${BRANCH}:roundtable-backup/test-results/demo/final-agents/newbie.md`]) === '# Newbie report\n\n15 of 15 checks passed.\n',
    JSON.stringify(originGit(['show', `${BRANCH}:roundtable-backup/test-results/demo/final-agents/newbie.md`])),
  );
  check(
    'backup: branch carries the tracker backup',
    originGit(['show', `${BRANCH}:roundtable-backup/test-results/demo/roundtable/tracker.json`]).includes('"work":9'),
  );
  const backupManifest = JSON.parse(originGit(['show', `${BRANCH}:roundtable-backup/manifest.json`]));
  check(
    'backup: manifest lists one report and one tracker',
    backupManifest.counts?.reports === 1 && backupManifest.counts?.trackers === 1 && backupManifest.files?.['test-results/demo/final-agents/newbie.md']?.sha256?.length === 64,
    JSON.stringify(backupManifest),
  );

  // A cleanup deletes local reports, trackers and the local backup copy.
  rmSync(join(work, 'test-results', 'demo', 'final-agents'), { recursive: true, force: true });
  rmSync(join(work, 'test-results', 'demo', 'roundtable', 'tracker.json'), { force: true });
  rmSync(join(work, 'roundtable-backup'), { recursive: true, force: true });
  stateCount = 8;
  run = await runPublisher();
  check('cleanup: publisher exits 0', run.status === 0, run.stderr);
  check('cleanup: publisher logs the restore', /restored \d+ round-table file/.test(run.stdout), run.stdout + run.stderr);
  check(
    'cleanup: local reviewer report is restored from the tracked backup',
    existsSync(join(work, 'test-results/demo/final-agents/newbie.md')) && readText(join(work, 'test-results/demo/final-agents/newbie.md')) === '# Newbie report\n\n15 of 15 checks passed.\n',
    existsSync(join(work, 'test-results/demo/final-agents/newbie.md')) ? readText(join(work, 'test-results/demo/final-agents/newbie.md')) : 'missing',
  );
  check(
    'cleanup: local tracker is restored from the tracked backup',
    existsSync(join(work, 'test-results/demo/roundtable/tracker.json')) && JSON.parse(readText(join(work, 'test-results/demo/roundtable/tracker.json'))).days?.['2026-12-31']?.work === 9,
    existsSync(join(work, 'test-results/demo/roundtable/tracker.json')) ? readText(join(work, 'test-results/demo/roundtable/tracker.json')) : 'missing',
  );
  check(
    'cleanup: branch backup keeps the report after local cleanup',
    originGit(['show', `${BRANCH}:roundtable-backup/test-results/demo/final-agents/newbie.md`]) === '# Newbie report\n\n15 of 15 checks passed.\n',
  );
  tip = checkRemoteSnapshot('cleanup', remoteCommit3, 8);

  // Standalone restore keeps newer local files unless --force is given.
  write(work, 'test-results/demo/final-agents/newbie.md', '# Edited report\n');
  const restore = args => execFileSync(process.execPath, [join(work, 'tools', 'roundtable-backup.mjs'), ...args], { cwd: work, env, encoding: 'utf8' });
  const keptOutput = restore(['--restore']);
  check('restore: default keeps an existing local report', readText(join(work, 'test-results/demo/final-agents/newbie.md')) === '# Edited report\n' && keptOutput.includes('1 kept'), keptOutput);
  const forceOutput = restore(['--restore', '--force']);
  check('restore: --force restores the backed-up report', readText(join(work, 'test-results/demo/final-agents/newbie.md')) === '# Newbie report\n\n15 of 15 checks passed.\n' && forceOutput.includes('1 overwritten'), forceOutput);
  rmSync(join(work, 'test-results/demo/final-agents', 'newbie.md'), { force: true });
  const missingOutput = restore(['--restore']);
  check('restore: missing local report comes back from backup', existsSync(join(work, 'test-results/demo/final-agents/newbie.md')) && missingOutput.includes('1 restored'), missingOutput);
  rmSync(join(work, 'test-results/demo/final-agents', 'newbie.md'), { force: true });
  const backupOutput = execFileSync(process.execPath, [join(work, 'tools', 'roundtable-backup.mjs')], { cwd: work, env, encoding: 'utf8' });
  check('backup: missing local report does not delete the backup entry', existsSync(join(work, 'roundtable-backup/test-results/demo/final-agents/newbie.md')) && backupOutput.includes('1 kept from backup only'), backupOutput);
  rmSync(join(work, 'roundtable-backup'), { recursive: true, force: true });
  const branchOutput = restore(['--restore', '--from-branch']);
  check(
    'restore: --from-branch pulls backup and restores the missing report',
    existsSync(join(work, 'test-results/demo/final-agents/newbie.md'))
      && existsSync(join(work, 'roundtable-backup/test-results/demo/final-agents/newbie.md'))
      && branchOutput.includes('1 restored') && branchOutput.includes('Branch backup files pulled'),
    branchOutput,
  );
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

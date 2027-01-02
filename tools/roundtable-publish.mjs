#!/usr/bin/env node
// Publishes the local round-table snapshot to the roundtable-updates branch on
// GitHub every 5 minutes (override with ROUNDTABLE_PUBLISH_BRANCH). Each
// snapshot is one fresh commit whose parent is the current origin/main tip and
// whose tree is origin/main plus the local roundtable-published snapshot and
// the tracked roundtable-backup copy. The branch is replaced with a
// lease-protected force push, so the branch rules and app files stay current
// and its history stays one commit deep. Each snapshot carries the tracked
// roundtable-backup copies of reviewer reports and tracker updates. Before
// publishing, the publisher recovers missing local reports and trackers from
// that backup and refreshes the backup from current local files, so a cleanup
// like the Dec 30 one cannot empty the round table. The publisher never
// commits to main and never moves local branches or the index, so developer
// commits and pushes on main are not interrupted. If main or the update branch
// moves before the push lands, the snapshot commit is rebuilt and retried.
// Usage:
//   node tools/roundtable-publish.mjs [--once] [--dry-run] [--port 4417]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { backupRoundTable, listBackupFiles, pullBranchBackup, restoreRoundTable } from './roundtable-backup.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const once = argv.includes('--once');
const dryRun = argv.includes('--dry-run');
const portIdx = argv.indexOf('--port');
const PORT = portIdx >= 0 && Number(argv[portIdx + 1]) > 0 ? Number(argv[portIdx + 1]) : (Number(process.env.ROUNDTABLE_PORT) || 4417);
const BRANCH = (process.env.ROUNDTABLE_PUBLISH_BRANCH || 'roundtable-updates').trim() || 'roundtable-updates';
const PUBLISH_DIR = join(ROOT, 'roundtable-published');
const MEDIA_DIR = join(PUBLISH_DIR, 'media');
const BACKUP_DIR = join(ROOT, 'roundtable-backup');
const SNAPSHOT_FILES = ['state.json', 'team-hub.json', 'meta.json'];
const PUSH_ATTEMPTS = 3;
const MEDIA_SIZE_LIMIT_BYTES = 20 * 1024 * 1024;
const INTERVAL_MS = 5 * 60 * 1000;

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, ...opts });
}

function git(args, opts) {
  return run('git', args, opts);
}

async function fetchState() {
  const base = `http://127.0.0.1:${PORT}`;
  const [stateRes, healthRes] = await Promise.all([
    fetch(`${base}/api/state`, { cache: 'no-store' }).catch(() => null),
    fetch(`${base}/api/health`, { cache: 'no-store' }).catch(() => null),
  ]);
  if (!stateRes || !stateRes.ok) throw new Error('round-table server not reachable on port ' + PORT);
  const state = await stateRes.json();
  let teamHub = null;
  try {
    const hubRes = await fetch(`${base}/api/team-hub`, { cache: 'no-store' });
    if (hubRes.ok) teamHub = await hubRes.json();
  } catch {}
  return { state, teamHub, fetchedAt: new Date().toISOString() };
}

function collectMediaFiles(dir, base, out) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collectMediaFiles(full, base, out);
    else if (entry.isFile()) out.push({ path: full, repoPath: 'roundtable-published/' + full.slice(base.length + 1).split(String.fromCharCode(92)).join('/') });
  }
}

function writeSnapshot(snapshot) {
  mkdirSync(PUBLISH_DIR, { recursive: true });
  writeFileSync(join(PUBLISH_DIR, 'state.json'), JSON.stringify(snapshot.state, null, 2) + '\n', 'utf8');
  if (snapshot.teamHub) writeFileSync(join(PUBLISH_DIR, 'team-hub.json'), JSON.stringify(snapshot.teamHub, null, 2) + '\n', 'utf8');
  writeFileSync(join(PUBLISH_DIR, 'meta.json'), JSON.stringify({ publishedAt: snapshot.fetchedAt, port: PORT }, null, 2) + '\n', 'utf8');
  // Copy screenshot files referenced by app feeds so online images stay in sync.
  mkdirSync(MEDIA_DIR, { recursive: true });
  const referencedMedia = new Set();
  for (const app of (snapshot && snapshot.state && snapshot.state.apps) || []) {
    if (!app || !app.id) continue;
    for (const message of (app.feed || [])) {
      const shots = (message && message.screenshots) || {};
      for (const slot of ['before', 'after']) {
        const src = shots[slot] && typeof shots[slot].src === 'string' ? shots[slot].src : '';
        if (!src) continue;
        const file = src.split('/').pop();
        if (!file) continue;
        const srcPath = join(ROOT, 'test-results', app.id, 'roundtable', src);
        if (!existsSync(srcPath)) {
          console.warn(`[roundtable-publish] missing screenshot file: ${srcPath} (referenced by ${app.id})`);
          continue;
        }
        const dstDir = join(MEDIA_DIR, app.id);
        mkdirSync(dstDir, { recursive: true });
        const dstPath = join(dstDir, file);
        try { copyFileSync(srcPath, dstPath); } catch (e) {}
        referencedMedia.add('roundtable-published/media/' + app.id + '/' + file);
      }
    }
  }

  const allMedia = [];
  collectMediaFiles(MEDIA_DIR, PUBLISH_DIR, allMedia);
  for (const item of allMedia) {
    if (referencedMedia.has(item.repoPath)) continue;
    try { rmSync(item.path, { force: true }); } catch (e) {}
  }
  // Remove now-empty app folders.
  if (existsSync(MEDIA_DIR)) {
    for (const entry of readdirSync(MEDIA_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = join(MEDIA_DIR, entry.name);
      try {
        if (readdirSync(dir).length === 0) rmSync(dir, { recursive: true, force: true });
      } catch (e) {}
    }
  }
}

function snapshotFiles() {
  const files = SNAPSHOT_FILES
    .filter(name => existsSync(join(PUBLISH_DIR, name)))
    .map(name => ({ path: join(PUBLISH_DIR, name), repoPath: `roundtable-published/${name}` }));
  const media = [];
  collectMediaFiles(MEDIA_DIR, PUBLISH_DIR, media);
  const backup = listBackupFiles(BACKUP_DIR).map(file => ({ path: file.path, repoPath: `roundtable-backup/${file.rel}` }));
  return files.concat(media, backup);
}

// Keeps the tracked backup current. Missing local reports or trackers are first
// recovered from the backup branch (or the local backup copy), then current
// local files refresh the backup, and finally missing local files are restored
// so a cleanup cannot empty the round table.
function syncBackup() {
  let pulled = null;
  try {
    pulled = pullBranchBackup({ root: ROOT, branch: BRANCH, backupRoot: BACKUP_DIR });
  } catch {}
  const backup = backupRoundTable({ root: ROOT, backupRoot: BACKUP_DIR });
  const restored = restoreRoundTable({ root: ROOT, backupRoot: BACKUP_DIR });
  return { pulled, backup, restored };
}

// Fetches the current main tip and, when it exists, the current update branch
// tip. The branch tip is the expected value for the force-with-lease push.
function remoteTips() {
  const branchRef = `refs/heads/${BRANCH}`;
  const listed = git(['ls-remote', '--heads', 'origin', 'refs/heads/main', branchRef]);
  const refs = new Map();
  for (const line of listed.split(/\r?\n/)) {
    const [sha, ref] = line.trim().split(/\s+/);
    if (sha && ref) refs.set(ref, sha);
  }
  if (!refs.get('refs/heads/main')) throw new Error('origin/main not found');
  git(['fetch', 'origin', '+refs/heads/main:refs/remotes/origin/main', '--quiet']);
  const main = git(['rev-parse', 'refs/remotes/origin/main']).trim();
  let branch = '';
  if (refs.has(branchRef)) {
    git(['fetch', 'origin', `+${branchRef}:refs/remotes/origin/${BRANCH}`, '--quiet']);
    branch = git(['rev-parse', `refs/remotes/origin/${BRANCH}`]).trim();
  }
  return { main, branch };
}

function remoteMainTip() {
  const out = git(['ls-remote', '--heads', 'origin', 'refs/heads/main']).trim();
  return out ? out.split(/\s+/)[0] : '';
}

// Builds one snapshot commit on top of base (origin/main). The snapshot folder
// from main is dropped before the current local snapshot is added, so media
// that main still tracks does not leak into the update branch tree. Returns ''
// when the branch tip is already a single commit on base with this tree.
function buildSnapshotCommit(base, branchTip, files, message, indexEnv) {
  git(['read-tree', base], { env: indexEnv });
  git(['rm', '--cached', '-r', '-q', '--ignore-unmatch', '--', 'roundtable-published'], { env: indexEnv });
  for (const file of files) {
    const blob = git(['hash-object', '-w', '--no-filters', file.path]).trim();
    git(['update-index', '--add', '--cacheinfo', `100644,${blob},${file.repoPath}`], { env: indexEnv });
  }
  const tree = git(['write-tree'], { env: indexEnv }).trim();
  if (branchTip) {
    const branchTree = git(['rev-parse', `${branchTip}^{tree}`]).trim();
    const parents = git(['rev-list', '--parents', '-n', '1', branchTip]).trim().split(/\s+/).slice(1);
    if (tree === branchTree && parents.length === 1 && parents[0] === base) return '';
  }
  return git(['commit-tree', tree, '-p', base, '-m', message]).trim();
}

function pushSnapshot(commit, expectedBranchTip) {
  const ref = `refs/heads/${BRANCH}`;
  // A lease makes the replacement safe: reject the push if another writer moved
  // the branch after it was fetched. An empty expected value requires no branch.
  git(['push', `--force-with-lease=${ref}:${expectedBranchTip}`, 'origin', `${commit}:${ref}`]);
}

function wait(ms) {
  return new Promise(resolveWait => setTimeout(resolveWait, ms));
}

async function publishSnapshot(snapshot) {
  const files = snapshotFiles();
  if (!files.length) return { ok: false, reason: 'no snapshot files to publish' };
  const totalMediaBytes = files.reduce((sum, file) => {
    try { return sum + statSync(file.path).size; } catch (e) { return sum; }
  }, 0);
  if (totalMediaBytes > MEDIA_SIZE_LIMIT_BYTES) {
    return { ok: false, reason: `media size ${totalMediaBytes} bytes exceeds limit ${MEDIA_SIZE_LIMIT_BYTES} bytes` };
  }
  const message = `chore(roundtable): publish snapshot ${snapshot.fetchedAt}`;
  const tempDir = mkdtempSync(join(tmpdir(), 'roundtable-publish-'));
  const indexEnv = { ...process.env, GIT_INDEX_FILE: join(tempDir, 'index') };
  let lastReason = '';
  try {
    for (let attempt = 1; attempt <= PUSH_ATTEMPTS; attempt += 1) {
      let tips = null;
      try {
        tips = remoteTips();
      } catch (e) {
        lastReason = 'fetch failed: ' + (e?.message || e);
      }
      if (tips) {
        try {
          rmSync(indexEnv.GIT_INDEX_FILE, { force: true });
          const commit = buildSnapshotCommit(tips.main, tips.branch, files, message, indexEnv);
          if (!commit) return { ok: true, changed: false };
          if (remoteMainTip() !== tips.main) {
            lastReason = 'origin/main moved before push; retrying on the new main tip';
          } else {
            try {
              pushSnapshot(commit, tips.branch);
              return { ok: true, changed: true };
            } catch (e) {
              lastReason = 'push failed: ' + (e?.message || e);
            }
          }
        } catch (e) {
          lastReason = 'commit failed: ' + (e?.message || e);
        }
      }
      if (attempt < PUSH_ATTEMPTS) await wait(750 * attempt);
    }
    return { ok: false, reason: lastReason || 'publish failed' };
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

async function publishOnce() {
  const started = Date.now();
  const synced = syncBackup();
  if (synced.restored.restored > 0) {
    console.log(`[${new Date().toISOString()}] restored ${synced.restored.restored} round-table file(s) from the tracked backup`);
  }
  let snapshot;
  try {
    snapshot = await fetchState();
  } catch (e) {
    console.error(`[${new Date().toISOString()}] publish skipped: ${e?.message || e}`);
    return { ok: false, reason: String(e?.message || e) };
  }
  writeSnapshot(snapshot);
  if (dryRun) {
    console.log(`[${new Date().toISOString()}] dry-run: snapshot written, no git push`);
    return { ok: true, dryRun: true };
  }
  const result = await publishSnapshot(snapshot);
  if (!result.ok) {
    console.error(`[${new Date().toISOString()}] publish failed: ${result.reason}`);
    return result;
  }
  if (!result.changed) {
    console.log(`[${new Date().toISOString()}] no changes to publish to ${BRANCH}`);
    return result;
  }
  console.log(`[${new Date().toISOString()}] published to ${BRANCH} in ${Date.now() - started}ms`);
  return result;
}

if (once) {
  publishOnce().then(r => process.exit(r.ok ? 0 : 1));
} else {
  console.log(`Round-table publisher started. Publishing every ${INTERVAL_MS / 60000} minutes to ${BRANCH}. Ctrl+C to stop.`);
  publishOnce();
  setInterval(publishOnce, INTERVAL_MS);
}

#!/usr/bin/env node
// Publishes the local round-table snapshot to GitHub every 5 minutes.
// Each snapshot commit is built on top of the current origin/main tip with a
// temporary index and pushed without force. Other sessions can push to main
// and local main can fall behind without stopping the publisher. If main moves
// before the push lands, the snapshot commit is rebuilt on the new tip and
// retried. After a successful publish, local main is moved to origin/main when
// this is safe: fast-forward when local main is an ancestor, or replay local
// commits on top of origin/main when the branches diverged. Local commits are
// kept and unrelated uncommitted files are left alone. When local changes
// conflict with the update, local main is left as is.
// Usage:
//   node tools/roundtable-publish.mjs [--once] [--dry-run] [--port 4417]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const once = argv.includes('--once');
const dryRun = argv.includes('--dry-run');
const portIdx = argv.indexOf('--port');
const PORT = portIdx >= 0 && Number(argv[portIdx + 1]) > 0 ? Number(argv[portIdx + 1]) : (Number(process.env.ROUNDTABLE_PORT) || 4417);
const PUBLISH_DIR = join(ROOT, 'roundtable-published');
const MEDIA_DIR = join(PUBLISH_DIR, 'media');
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
    else if (entry.isFile()) out.push({ path: full, repoPath: 'roundtable-published/' + full.slice(base.length + 1).replace(String.fromCharCode(92), '/') });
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

  // Remove media files that are no longer referenced by any feed.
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
  return files.concat(media);
}

// Builds a snapshot commit whose parent is the fetched origin/main tip.
// Returns '' when the remote tree already matches the snapshot.
function buildSnapshotCommit(remote, files, message, indexEnv) {
  git(['read-tree', remote], { env: indexEnv });
  for (const file of files) {
    const blob = git(['hash-object', '-w', '--no-filters', file.path]).trim();
    git(['update-index', '--add', '--cacheinfo', `100644,${blob},${file.repoPath}`], { env: indexEnv });
  }
  const tree = git(['write-tree'], { env: indexEnv }).trim();
  const remoteTree = git(['rev-parse', `${remote}^{tree}`]).trim();
  if (tree === remoteTree) return '';
  return git(['commit-tree', tree, '-p', remote, '-m', message]).trim();
}

function wait(ms) {
  return new Promise(resolveWait => setTimeout(resolveWait, ms));
}

function isAncestor(ancestor, descendant) {
  try {
    git(['merge-base', '--is-ancestor', ancestor, descendant]);
    return true;
  } catch {
    return false;
  }
}

// Replays local-only commits (base..head) on top of target with a temporary
// index. Returns the new local tip, or '' when the commits cannot be replayed
// cleanly (merge commits or patch conflicts).
function replayLocalCommits(head, target) {
  const base = git(['merge-base', head, target]).trim();
  if (!base || base === target) return '';
  if (git(['rev-list', '--merges', `${base}..${head}`]).trim()) return '';
  const commits = git(['rev-list', '--reverse', `${base}..${head}`]).trim().split('\n').filter(Boolean);
  if (!commits.length) return '';
  const tempDir = mkdtempSync(join(tmpdir(), 'roundtable-rebase-'));
  const indexEnv = { ...process.env, GIT_INDEX_FILE: join(tempDir, 'index') };
  try {
    let parent = target;
    for (const c of commits) {
      rmSync(indexEnv.GIT_INDEX_FILE, { force: true });
      git(['read-tree', parent], { env: indexEnv });
      const patch = git(['diff', '--binary', `${c}^`, c]);
      if (patch.trim()) {
        git(['apply', '--cached', '--3way', '-'], { env: indexEnv, input: patch, stdio: ['pipe', 'pipe', 'pipe'] });
      }
      const tree = git(['write-tree'], { env: indexEnv }).trim();
      const meta = git(['log', '-1', '--format=%B%x00%an%x00%ae%x00%aI%x00%cn%x00%ce%x00%cI', c]).split('\0');
      const env = {
        ...process.env,
        GIT_AUTHOR_NAME: meta[1].trim(),
        GIT_AUTHOR_EMAIL: meta[2].trim(),
        GIT_AUTHOR_DATE: meta[3].trim(),
        GIT_COMMITTER_NAME: meta[4].trim(),
        GIT_COMMITTER_EMAIL: meta[5].trim(),
        GIT_COMMITTER_DATE: meta[6].trim(),
      };
      parent = git(['commit-tree', tree, '-p', parent, '-m', meta[0].replace(/\n+$/, '')], { env }).trim();
    }
    return parent;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

// Moves local main from head to target and updates the index and worktree for
// paths that differ, but only when this is safe. For every path that differs,
// the path must be clean (checked out from target) or its worktree file must
// already match target (for example the snapshot files this run just wrote).
// Any other local change on those paths makes the sync skip; no local work is
// overwritten. Returns true when local main was moved.
function applyTreeUpdate(head, target) {
  try {
    const tokens = git(['diff', '--name-status', '-z', '--no-renames', head, target]).split('\0');
    const changes = [];
    for (let i = 0; i + 1 < tokens.length; i += 2) {
      if (!tokens[i]) break;
      changes.push({ status: tokens[i][0], path: tokens[i + 1] });
    }
    const paths = changes.map(c => c.path);
    const statusMap = new Map();
    for (const rec of git(['status', '--porcelain=v1', '-z', '--no-renames', '--', ...paths]).split('\0')) {
      if (rec.length > 3) statusMap.set(rec.slice(3), rec.slice(0, 2));
    }
    const actions = [];
    const matchesTarget = (path, blob) => {
      try {
        return git(['hash-object', `--path=${path}`, '--', path]).trim() === blob;
      } catch {
        return false;
      }
    };
    for (const { status, path } of changes) {
      if (status !== 'A' && status !== 'M' && status !== 'D') return false;
      const xy = statusMap.get(path) || '  ';
      if (xy !== '??' && xy[0] !== ' ') return false;
      if (status === 'D') {
        if (xy === '  ') actions.push({ type: 'remove', path });
        else if (xy[1] === 'D') actions.push({ type: 'unindex', path });
        else return false;
        continue;
      }
      const row = git(['ls-tree', target, '--', path]).trim();
      const m = row.match(/^(\d+) blob ([0-9a-f]+)\t/);
      if (!m) return false;
      const entry = `${m[1]},${m[2]},${path}`;
      if (xy === '??') {
        if (!matchesTarget(path, m[2])) return false;
        actions.push({ type: 'index', entry });
      } else if (xy === '  ') {
        actions.push({ type: 'checkout', path });
      } else if (xy === ' M') {
        if (!matchesTarget(path, m[2])) return false;
        actions.push({ type: 'index', entry });
      } else {
        return false;
      }
    }
    for (const action of actions) {
      if (action.type === 'index') git(['update-index', '--add', '--cacheinfo', action.entry]);
      else if (action.type === 'checkout') git(['checkout', target, '--', action.path]);
      else if (action.type === 'remove') git(['rm', '-q', '--', action.path]);
      else git(['update-index', '--force-remove', '--', action.path]);
    }
    git(['update-ref', '-m', 'roundtable publisher: sync main with origin/main', 'refs/heads/main', target, head]);
    return true;
  } catch {
    return false;
  }
}

// Moves local main to origin/main after a publish when it is safe. Returns a
// short log message, or '' when skipped.
function syncLocalMain() {
  try {
    if (git(['symbolic-ref', '--quiet', '--short', 'HEAD']).trim() !== 'main') return '';
    const head = git(['rev-parse', 'HEAD']).trim();
    const remote = git(['rev-parse', 'origin/main']).trim();
    if (!head || !remote || head === remote) return '';
    if (isAncestor(head, remote)) {
      return applyTreeUpdate(head, remote) ? `local main fast-forwarded to ${remote.slice(0, 8)}` : '';
    }
    if (isAncestor(remote, head)) return '';
    const rebased = replayLocalCommits(head, remote);
    if (!rebased) return '';
    return applyTreeUpdate(head, rebased) ? `local main updated to ${rebased.slice(0, 8)} (local commits replayed on origin/main)` : '';
  } catch {
    return '';
  }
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
      let remote = '';
      try {
        git(['fetch', 'origin', 'main', '--quiet']);
        remote = git(['rev-parse', 'origin/main']).trim();
      } catch (e) {
        lastReason = 'fetch failed: ' + (e?.message || e);
      }
      if (remote) {
        try {
          rmSync(indexEnv.GIT_INDEX_FILE, { force: true });
          const commit = buildSnapshotCommit(remote, files, message, indexEnv);
          if (!commit) return { ok: true, changed: false };
          try {
            git(['push', 'origin', `${commit}:refs/heads/main`]);
            try { git(['fetch', 'origin', 'main', '--quiet']); } catch {}
            return { ok: true, changed: true };
          } catch (e) {
            lastReason = 'push failed: ' + (e?.message || e);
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
  const syncMsg = syncLocalMain();
  if (syncMsg) console.log(`[${new Date().toISOString()}] ${syncMsg}`);
  if (!result.changed) {
    console.log(`[${new Date().toISOString()}] no changes to publish`);
    return result;
  }
  console.log(`[${new Date().toISOString()}] published in ${Date.now() - started}ms`);
  return result;
}

if (once) {
  publishOnce().then(r => process.exit(r.ok ? 0 : 1));
} else {
  console.log(`Round-table publisher started. Publishing every ${INTERVAL_MS / 60000} minutes. Ctrl+C to stop.`);
  publishOnce();
  setInterval(publishOnce, INTERVAL_MS);
}

#!/usr/bin/env node
// Tracks a backup of round-table reviewer reports and tracker updates outside the
// git-ignored test-results folder. The backup mirrors the local source paths:
//   roundtable-backup/test-results/<app>/final-agents/<seat>.md
//   roundtable-backup/test-results/<app>/roundtable/tracker.json
// Backup never deletes an entry when the local source file is missing, so a
// cleanup like the Dec 30 one cannot empty the backup. Restore copies missing
// local files back from the backup and keeps newer local files unless --force is given.
// Usage:
//   node tools/roundtable-backup.mjs [--backup] [--restore] [--force] [--from-branch]
//     [--branch roundtable-updates] [--dry-run] [--backup-dir roundtable-backup] [--json]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_BACKUP_DIR = 'roundtable-backup';

function toPosix(value) {
  return String(value).split(sep).join('/').split('\\').join('/');
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function git(root, args, opts = {}) {
  return execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, ...opts });
}

function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function isTrackedSourceKey(key) {
  return /^test-results\/[^/]+\/final-agents\/[^/]+\.md$/.test(key)
    || /^test-results\/[^/]+\/roundtable\/tracker\.json$/.test(key);
}

// Finds the local reviewer reports and tracker updates that the backup protects.
export function discoverBackupSources(root = SCRIPT_ROOT) {
  const resultsDir = join(root, 'test-results');
  const sources = new Map();
  if (!existsSync(resultsDir)) return sources;
  let apps;
  try {
    apps = readdirSync(resultsDir, { withFileTypes: true });
  } catch {
    return sources;
  }
  for (const appEntry of apps) {
    if (!appEntry.isDirectory() || appEntry.name.startsWith('.')) continue;
    const appDir = join(resultsDir, appEntry.name);
    const reportDir = join(appDir, 'final-agents');
    if (existsSync(reportDir)) {
      let files = [];
      try {
        files = readdirSync(reportDir, { withFileTypes: true });
      } catch {}
      for (const file of files) {
        if (!file.isFile() || !file.name.toLowerCase().endsWith('.md')) continue;
        const key = `test-results/${appEntry.name}/final-agents/${file.name}`;
        sources.set(key, join(reportDir, file.name));
      }
    }
    const trackerPath = join(appDir, 'roundtable', 'tracker.json');
    if (existsSync(trackerPath)) {
      try {
        if (statSync(trackerPath).isFile()) sources.set(`test-results/${appEntry.name}/roundtable/tracker.json`, trackerPath);
      } catch {}
    }
  }
  return sources;
}

function backupPathFor(backupRoot, key) {
  return join(backupRoot, ...key.split('/'));
}

function readManifest(backupRoot) {
  const manifestPath = join(backupRoot, 'manifest.json');
  if (!existsSync(manifestPath)) return { schema: 1, updatedAt: '', files: {} };
  try {
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.schema === 1 && parsed.files && typeof parsed.files === 'object') return parsed;
  } catch {}
  return { schema: 1, updatedAt: '', files: {} };
}

// Lists every file that belongs in the published backup (manifest plus data files).
export function listBackupFiles(backupRoot) {
  if (!existsSync(backupRoot)) return [];
  const out = [];
  for (const full of walkFiles(backupRoot)) {
    const rel = toPosix(relative(backupRoot, full));
    if (rel !== 'manifest.json' && !isTrackedSourceKey(rel)) continue;
    out.push({ path: full, rel });
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function backupDataFiles(backupRoot) {
  const out = new Map();
  for (const file of listBackupFiles(backupRoot)) {
    if (file.rel === 'manifest.json') continue;
    out.set(file.rel, file.path);
  }
  return out;
}

// Copies current local reports and trackers into the tracked backup. Existing
// backup entries stay when the local file is missing; changed local files win.
export function backupRoundTable({ root = SCRIPT_ROOT, backupRoot = join(root, DEFAULT_BACKUP_DIR), now = new Date().toISOString(), dryRun = false } = {}) {
  const sources = discoverBackupSources(root);
  const existing = backupDataFiles(backupRoot);
  const previous = readManifest(backupRoot);
  const files = {};
  const summary = { reports: 0, trackers: 0, total: 0, added: 0, updated: 0, unchanged: 0, kept: 0, manifestPath: join(backupRoot, 'manifest.json') };
  let highestUpdatedAt = '';
  const bump = ts => { if (ts && ts > highestUpdatedAt) highestUpdatedAt = ts; };

  for (const key of [...sources.keys()].sort()) {
    const srcPath = sources.get(key);
    const destPath = backupPathFor(backupRoot, key);
    const content = readFileSync(srcPath);
    const hash = sha256(content);
    const oldEntry = previous.files[key];
    const exists = existsSync(destPath);
    const same = exists && sha256(readFileSync(destPath)) === hash;
    let entryUpdatedAt = oldEntry && oldEntry.sha256 === hash ? oldEntry.updatedAt || '' : '';
    if (!exists) {
      summary.added += 1;
      entryUpdatedAt = entryUpdatedAt || now;
    } else if (!same) {
      summary.updated += 1;
      entryUpdatedAt = now;
    } else {
      summary.unchanged += 1;
      entryUpdatedAt = entryUpdatedAt || oldEntry?.updatedAt || now;
    }
    if (!same && !dryRun) {
      mkdirSync(dirname(destPath), { recursive: true });
      writeFileSync(destPath, content);
    }
    files[key] = { sha256: hash, size: content.length, updatedAt: entryUpdatedAt };
    bump(entryUpdatedAt);
    if (key.endsWith('/roundtable/tracker.json')) summary.trackers += 1;
    else summary.reports += 1;
  }

  for (const [key, destPath] of existing) {
    if (sources.has(key)) continue;
    summary.kept += 1;
    const content = readFileSync(destPath);
    const hash = sha256(content);
    const oldEntry = previous.files[key];
    const entryUpdatedAt = oldEntry && oldEntry.sha256 === hash ? oldEntry.updatedAt || now : now;
    files[key] = { sha256: hash, size: content.length, updatedAt: entryUpdatedAt };
    bump(entryUpdatedAt);
    if (key.endsWith('/roundtable/tracker.json')) summary.trackers += 1;
    else summary.reports += 1;
  }

  summary.total = summary.reports + summary.trackers;
  const manifest = {
    schema: 1,
    updatedAt: highestUpdatedAt || previous.updatedAt || now,
    counts: { reports: summary.reports, trackers: summary.trackers, total: summary.total },
    files,
  };
  const manifestPath = summary.manifestPath;
  if (!dryRun && summary.total > 0) {
    mkdirSync(backupRoot, { recursive: true });
    const serialized = JSON.stringify(manifest, null, 2) + '\n';
    let current = '';
    try { current = readFileSync(manifestPath, 'utf8'); } catch {}
    if (current !== serialized) writeFileSync(manifestPath, serialized, 'utf8');
  }
  return summary;
}

// Restores missing local reports and trackers from the backup. Existing local
// files are kept unless force is true.
export function restoreRoundTable({ root = SCRIPT_ROOT, backupRoot = join(root, DEFAULT_BACKUP_DIR), force = false, dryRun = false } = {}) {
  const backupFiles = backupDataFiles(backupRoot);
  const summary = { restored: 0, overwritten: 0, unchanged: 0, skippedExisting: 0, missing: 0, files: [] };
  for (const key of [...backupFiles.keys()].sort()) {
    const srcPath = backupFiles.get(key);
    const destPath = join(root, ...key.split('/'));
    const content = readFileSync(srcPath);
    if (!existsSync(destPath)) {
      summary.restored += 1;
      summary.files.push(key);
      if (!dryRun) {
        mkdirSync(dirname(destPath), { recursive: true });
        copyFileSync(srcPath, destPath);
      }
      continue;
    }
    const local = readFileSync(destPath);
    if (sha256(local) === sha256(content)) {
      summary.unchanged += 1;
    } else if (force) {
      summary.overwritten += 1;
      summary.files.push(key);
      if (!dryRun) copyFileSync(srcPath, destPath);
    } else {
      summary.skippedExisting += 1;
    }
  }
  return summary;
}

// Copies backup files that exist on the publisher branch but are missing locally.
// Local backup files stay as they are. Returns ok=false when the branch cannot be
// read (no branch yet or no network); callers can continue with the local backup.
export function pullBranchBackup({ root = SCRIPT_ROOT, branch = (process.env.ROUNDTABLE_PUBLISH_BRANCH || 'roundtable-updates').trim() || 'roundtable-updates', backupRoot = join(root, DEFAULT_BACKUP_DIR) } = {}) {
  const relBackup = toPosix(relative(root, backupRoot));
  if (!relBackup || relBackup.startsWith('..')) return { ok: false, reason: 'backup folder is outside the repo', pulled: 0 };
  const ref = `refs/remotes/origin/${branch}`;
  try {
    git(root, ['fetch', 'origin', `+refs/heads/${branch}:${ref}`, '--quiet']);
  } catch (e) {
    return { ok: false, reason: String(e?.message || e), pulled: 0 };
  }
  let listed = '';
  try {
    listed = git(root, ['ls-tree', '-r', '--name-only', ref, '--', relBackup], { encoding: 'utf8' });
  } catch (e) {
    return { ok: false, reason: String(e?.message || e), pulled: 0 };
  }
  let pulled = 0;
  let kept = 0;
  for (const line of listed.split(/\r?\n/)) {
    const repoPath = line.trim();
    if (!repoPath) continue;
    const key = repoPath.startsWith(relBackup + '/') ? repoPath.slice(relBackup.length + 1) : '';
    if (key !== 'manifest.json' && !isTrackedSourceKey(key)) continue;
    const destPath = key === 'manifest.json' ? join(backupRoot, 'manifest.json') : backupPathFor(backupRoot, key);
    if (existsSync(destPath)) {
      kept += 1;
      continue;
    }
    try {
      const content = git(root, ['show', `${ref}:${repoPath}`], { maxBuffer: 64 * 1024 * 1024 });
      mkdirSync(dirname(destPath), { recursive: true });
      writeFileSync(destPath, content);
      pulled += 1;
    } catch {}
  }
  return { ok: true, pulled, kept };
}

function parseCli(argv) {
  const opts = {
    action: 'backup',
    root: SCRIPT_ROOT,
    backupRoot: '',
    force: false,
    fromBranch: false,
    branch: (process.env.ROUNDTABLE_PUBLISH_BRANCH || 'roundtable-updates').trim() || 'roundtable-updates',
    dryRun: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--backup' || arg === 'backup') opts.action = 'backup';
    else if (arg === '--restore' || arg === 'restore') opts.action = 'restore';
    else if (arg === '--force') opts.force = true;
    else if (arg === '--from-branch') opts.fromBranch = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--branch') opts.branch = argv[++i] || opts.branch;
    else if (arg === '--root') opts.root = resolve(argv[++i] || opts.root);
    else if (arg === '--backup-dir') opts.backupRoot = resolve(argv[++i] || '');
  }
  opts.backupRoot = opts.backupRoot || join(opts.root, DEFAULT_BACKUP_DIR);
  return opts;
}

const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const opts = parseCli(process.argv.slice(2));
  let pulled = null;
  if (opts.fromBranch) pulled = pullBranchBackup({ root: opts.root, branch: opts.branch, backupRoot: opts.backupRoot });
  if (opts.action === 'restore') {
    const result = restoreRoundTable({ root: opts.root, backupRoot: opts.backupRoot, force: opts.force, dryRun: opts.dryRun });
    if (opts.json) console.log(JSON.stringify({ pulled, result }, null, 2));
    else console.log(`Round-table restore${opts.dryRun ? ' (dry run)' : ''}: ${result.restored} restored, ${result.overwritten} overwritten, ${result.unchanged} unchanged, ${result.skippedExisting} kept (local file exists).${opts.fromBranch && pulled ? ` Branch backup files pulled: ${pulled.pulled}.` : ''}`);
    process.exitCode = 0;
  } else {
    const result = backupRoundTable({ root: opts.root, backupRoot: opts.backupRoot, dryRun: opts.dryRun });
    if (opts.json) console.log(JSON.stringify({ pulled, result }, null, 2));
    else console.log(`Round-table backup${opts.dryRun ? ' (dry run)' : ''}: ${result.reports} reports, ${result.trackers} trackers; ${result.added} added, ${result.updated} updated, ${result.unchanged} unchanged, ${result.kept} kept from backup only.${opts.fromBranch && pulled ? ` Branch backup files pulled: ${pulled.pulled}.` : ''}`);
    process.exitCode = 0;
  }
}

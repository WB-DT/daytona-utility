// Shared screenshot path, format, and metadata rules for the round table.
// One definition used by the server, the log CLI, and the release-director skill.
import { statSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCREENSHOT_DIR = 'screenshots';
export const SCREENSHOT_SLOTS = ['before', 'after'];
export const SCREENSHOT_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};
export const MAX_SCREENSHOT_BYTES = 15 * 1024 * 1024;
export const MAX_SCREENSHOT_ALT = 240;
const SAFE_REL = /^screenshots\/[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const SAFE_APP_ID = /^[A-Za-z0-9](?:[A-Za-z0-9_-]|\.[A-Za-z0-9_-])*$/;
export function isSafeAppId(appId) {
  return typeof appId === 'string' && appId.length > 0 && appId.length <= 80 && SAFE_APP_ID.test(appId);
}
const formatLabel = extension => {
  const base = extension.slice(1);
  return base === 'webp' ? 'WebP' : base.toUpperCase();
};
const SCREENSHOT_FORMATS = Object.freeze(Object.keys(SCREENSHOT_TYPES).map(formatLabel));
export const SCREENSHOT_RULES = Object.freeze({
  directory: `test-results/<app>/roundtable/${SCREENSHOT_DIR}/`,
  slots: SCREENSHOT_SLOTS,
  formats: SCREENSHOT_FORMATS,
  extensions: Object.keys(SCREENSHOT_TYPES),
  maxBytes: MAX_SCREENSHOT_BYTES,
  maxAlt: MAX_SCREENSHOT_ALT,
  relativePattern: SAFE_REL.source,
  note: 'Existing image files only. Paths must stay inside roundtable/screenshots.'
});

export function screenshotRuleText() {
  const megabytes = MAX_SCREENSHOT_BYTES / (1024 * 1024);
  const labels = [];
  for (let i = 0; i < SCREENSHOT_FORMATS.length; i += 1) {
    const label = SCREENSHOT_FORMATS[i];
    if (label === 'JPG' && SCREENSHOT_FORMATS[i + 1] === 'JPEG') {
      labels.push('JPG/JPEG');
      i += 1;
    } else {
      labels.push(label);
    }
  }
  const list = labels.length > 1 ? `${labels.slice(0, -1).join(', ')} or ${labels.at(-1)}` : (labels[0] || 'image');
  return `an existing ${list} file under test-results/<app>/roundtable/screenshots/ (${megabytes} MB max)`;
}

export function cleanScreenshotRel(raw) {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (!clean || clean.length > 200 || clean.startsWith('/') || clean.includes('..') || clean.includes('\0') || clean.includes('//')) return '';
  if (!SAFE_REL.test(clean)) return '';
  if (clean.split('/').some(part => !part || part === '.' || part.startsWith('.'))) return '';
  if (!SCREENSHOT_TYPES[extname(clean).toLowerCase()]) return '';
  return clean;
}

export function cleanScreenshotAlt(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Keep underscores: they are common in URLs and file names.
    .replace(/[`*~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SCREENSHOT_ALT)
    .trim();
}

export function resolveScreenshot(app, raw) {
  const rel = cleanScreenshotRel(raw);
  if (!rel || !app || typeof app.dir !== 'string') return null;
  const root = resolve(app.dir, 'roundtable', SCREENSHOT_DIR);
  const full = resolve(app.dir, 'roundtable', rel);
  if (!full.startsWith(root + sep)) return null;
  try {
    const stat = statSync(full);
    if (!stat.isFile() || stat.size > MAX_SCREENSHOT_BYTES) return null;
    return {
      rel,
      filePath: full,
      type: SCREENSHOT_TYPES[extname(rel).toLowerCase()],
      bytes: stat.size
    };
  } catch {
    return null;
  }
}

export function safeScreenshotPath(app, raw) {
  return resolveScreenshot(app, raw)?.rel || '';
}

function normalizeScreenshotEntry(raw) {
  if (typeof raw === 'string') return { src: raw, alt: '' };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return {
    src: typeof raw.src === 'string' ? raw.src : '',
    alt: cleanScreenshotAlt(raw.alt)
  };
}

export function normalizeScreenshots(app, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const clean = {};
  for (const slot of SCREENSHOT_SLOTS) {
    const entry = normalizeScreenshotEntry(raw[slot]);
    if (!entry) continue;
    const src = safeScreenshotPath(app, entry.src);
    if (!src) continue;
    clean[slot] = entry.alt ? { src, alt: entry.alt } : { src };
  }
  return clean.before || clean.after ? clean : null;
}

function runCli() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('-h') || args.includes('--help') || args.includes('--rules')) {
    console.log(JSON.stringify(SCREENSHOT_RULES, null, 2));
    return;
  }
  if (args[0] === '--check' && args[1] && args[2] && args.length === 3) {
    const appId = args[1];
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const resultsDir = resolve(root, 'test-results');
    const appDir = resolve(resultsDir, appId);
    const validApp = isSafeAppId(appId) && appDir.startsWith(resultsDir + sep);
    const shot = validApp ? resolveScreenshot({ id: appId, dir: appDir }, args[2]) : null;
    if (!shot) {
      console.error(`Invalid screenshot. Expected ${screenshotRuleText()}.`);
      process.exit(1);
    }
    console.log(JSON.stringify({ ok: true, app: appId, ...shot }, null, 2));
    return;
  }
  console.error('Usage: node tools/roundtable-media.mjs --rules | --check <app-id> <screenshots/file>');
  process.exit(1);
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) runCli();

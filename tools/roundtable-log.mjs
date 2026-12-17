#!/usr/bin/env node
// Append one running update to a round-table live log.
// Usage: node tools/roundtable-log.mjs --app performance-review --agent runner --text "Checking the archive scroll."
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREENSHOT_SLOTS, isSafeAppId, normalizeScreenshots, screenshotRuleText } from './roundtable-media.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SPEAKERS = new Set(['newbie', 'power', 'chaos', 'a11y', 'mobile', 'debug', 'table', 'runner', 'buffy']);
const KINDS = new Set(['talk', 'update', 'progress']);
const LOG_FILE = 'live-log.jsonl';

function usage(exitCode = 0) {
  const text = `Usage: node tools/roundtable-log.mjs --app <app-id> [options]

Append a running update to test-results/<app-id>/roundtable/${LOG_FILE}.

Options:
  --app <id>       App folder under test-results (required)
  --text <text>    Update text (required, or pass --text - to read stdin)
  --agent <id>     runner (default), buffy, table, newbie, power, chaos, a11y, mobile, debug,
                   or a bot id declared in the app's roundtable/bots.json
  --kind <kind>    update (default), progress or talk
  --path <path>    Optional local file path attached to the log line
  --before <path>  Optional before screenshot under roundtable/screenshots/ (e.g. screenshots/name-before.png)
  --before-alt <text>  Optional alt text for the before screenshot
  --after <path>   Optional after screenshot under roundtable/screenshots/ (e.g. screenshots/name-after.png)
  --after-alt <text>   Optional alt text for the after screenshot
  (screenshot rules live in tools/roundtable-media.mjs; validate one with --check)
  --id <id>        Optional fixed log id

Example:
  node tools/roundtable-log.mjs --app performance-review --text "Verification passed."`;
  console.log(text);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--help' || token === '-h') usage(0);
    if (!token.startsWith('--')) throw new Error(`Unexpected argument: ${token}`);
    const key = token.slice(2);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`Missing value for --${key}`);
    args[key] = value;
    i += 1;
  }
  return args;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    usage(1);
  }
  const app = String(args.app || '').trim();
  if (!app) {
    console.error('--app is required.');
    usage(1);
  }
  if (!isSafeAppId(app)) {
    console.error('App id must start with a letter or number and may only contain letters, numbers, single dots, underscores and hyphens.');
    process.exit(1);
  }
  const resultsDir = resolve(ROOT, 'test-results');
  const appDir = resolve(resultsDir, app);
  if (appDir === resultsDir || !appDir.startsWith(resultsDir + sep)) {
    console.error('App id must stay inside test-results.');
    process.exit(1);
  }
  if (!existsSync(appDir) || !statSync(appDir).isDirectory()) {
    console.error(`App folder not found: test-results/${app}`);
    process.exit(1);
  }

  let text = args.text;
  if (text === '-' || (text === undefined && !process.stdin.isTTY)) text = await readStdin();
  text = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    console.error('--text is required.');
    usage(1);
  }
  const agent = String(args.agent || 'runner').toLowerCase();
  const botIds = new Set();
  try {
    const botsPath = join(appDir, 'roundtable', 'bots.json');
    if (existsSync(botsPath)) {
      const parsed = JSON.parse(readFileSync(botsPath, 'utf8'));
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.bots) ? parsed.bots : []);
      for (const item of list) {
        const id = String(item?.id || '').trim().toLowerCase();
        if (/^[a-z0-9][a-z0-9._-]{0,39}$/.test(id)) botIds.add(id);
      }
    }
  } catch {
    // A malformed bots.json only removes the extra bot speakers; core speakers still work.
  }
  if (!SPEAKERS.has(agent) && !botIds.has(agent)) {
    console.error(`Unknown agent: ${agent}`);
    process.exit(1);
  }
  const kind = String(args.kind || 'update').toLowerCase();
  if (!KINDS.has(kind)) {
    console.error(`Unknown kind: ${kind}`);
    process.exit(1);
  }
  const entry = {
    id: args.id || `live-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    ts: new Date().toISOString(),
    app,
    agent,
    kind,
    text: text.slice(0, 4000),
    source: 'live'
  };
  if (args.path) entry.path = String(args.path).slice(0, 300);

  const roundtableDir = join(appDir, 'roundtable');
  mkdirSync(roundtableDir, { recursive: true });
  const screenshots = {};
  for (const slot of SCREENSHOT_SLOTS) {
    if (!args[slot]) continue;
    const normalized = normalizeScreenshots({ dir: appDir }, {
      [slot]: { src: args[slot], alt: args[`${slot}-alt`] }
    });
    if (!normalized || !normalized[slot]) {
      console.error(`--${slot} must be ${screenshotRuleText()}.`);
      process.exit(1);
    }
    screenshots[slot] = normalized[slot];
  }
  if (Object.keys(screenshots).length) entry.screenshots = screenshots;
  appendFileSync(join(roundtableDir, LOG_FILE), `${JSON.stringify(entry)}\n`, 'utf8');
  console.log(JSON.stringify(entry));
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});

#!/usr/bin/env node
// Repeatable checks for the round-table page, server, shared rules, and workbook export.
// Run from any folder: node tools/check-roundtable.mjs
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { chromium } from 'playwright';
import {
  combineTrackers, entryHasData, normalizeTrackerEntry, summarizeHistory, totalsOf
} from './roundtable-tracker.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const results = [];
function check(name, condition, detail = '') {
  results.push({ name, pass: Boolean(condition) });
  if (!condition) console.log('FAIL', name, detail);
}
function freePort() {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolvePort(port));
    });
  });
}
async function waitForHealth(base, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolveWait => setTimeout(resolveWait, 80));
  }
  throw new Error('The round-table server did not start in time.');
}
async function getJson(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, body };
}

// Browser modules parse and have no duplicate top-level function declarations.
const modulePaths = ['tracker-rules.js', 'core.js', 'avatars.js', 'talk.js', 'charts.js', 'tracker.js', 'tracker-dialog.js', 'horde.js', 'room.js', 'boot.js'];
for (const name of modulePaths) {
  const source = readFileSync(join(ROOT, 'tools', 'roundtable', name), 'utf8');
  let parses = true;
  try { new Script(source); } catch { parses = false; }
  const names = [...source.matchAll(/^\s*(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/gm)].map(match => match[1]);
  const duplicates = [...new Set(names.filter((item, index) => names.indexOf(item) !== index))];
  check(`${name} parses with no duplicate function declarations`, parses && duplicates.length === 0, JSON.stringify(duplicates));
}
const duplicateRuleOwners = modulePaths.filter(name => {
  if (name === 'tracker-rules.js') return false;
  const source = readFileSync(join(ROOT, 'tools', 'roundtable', name), 'utf8');
  return /\bfunction\s+(?:normalizeTrackerEntry|entryHasData|totalsOf|summarizeHistory|combineTrackers)\b/.test(source);
});
check('browser modules do not duplicate shared tracker rules', duplicateRuleOwners.length === 0, JSON.stringify(duplicateRuleOwners));

// Shared rules.
const sampleTracker = { days: {
  '2026-12-10': { work: 2, checks: 17, hoursSaved: 1, costSavings: 50, notes: 'first' },
  'bad-date': { work: 100 },
  '2026-12-11': { work: 4.4, bugFixes: 3, hoursSaved: 1.255, costSavings: 10.555, notes: '  second  ' }
} };
const sampleHistory = summarizeHistory(sampleTracker);
check('shared rules summarize valid days only', sampleHistory.daysLogged === 2 && sampleHistory.first === '2026-12-10' && sampleHistory.last === '2026-12-11' && sampleHistory.totals.work === 6 && sampleHistory.totals.hoursSaved === 2.25 && sampleHistory.totals.costSavings === 60.56, JSON.stringify(sampleHistory));
check('shared rules normalize notes and values', normalizeTrackerEntry({ work: -3, notes: ' a\r\nb ' }).work === 0 && normalizeTrackerEntry({ notes: ' a\r\nb ' }).notes === 'a\nb' && entryHasData({ work: 1 }) && !entryHasData({ notes: '  ' }));
const combinedSample = combineTrackers([{ id: 'a', name: 'Alpha', tracker: sampleTracker }, { id: 'b', name: 'Beta', tracker: { days: { '2026-12-10': { work: 1, notes: 'beta note' } } } }]);
check('shared rules combine apps and label notes', combinedSample.days['2026-12-10'].work === 3 && combinedSample.days['2026-12-10'].notes.includes('Alpha: first') && combinedSample.days['2026-12-10'].notes.includes('Beta: beta note'));
check('shared rules totals', totalsOf([{ work: 1, checks: 2 }, { work: 0, notes: '  ' }]).daysLogged === 1 && totalsOf([{ work: 1, checks: 2 }]).activity === 3);

let server;
let browser;
let tempRoot = '';
const scratchId = 'roundtable-check-tmp';
let scratchDir = '';
try {
  // Run against an isolated copy so checks never write watcher logs into real projects.
  tempRoot = mkdtempSync(join(tmpdir(), 'roundtable-check-'));
  cpSync(join(ROOT, 'agent-roundtable.html'), join(tempRoot, 'agent-roundtable.html'));
  mkdirSync(join(tempRoot, 'tools'), { recursive: true });
  for (const rel of ['agent-roundtable-server.mjs', 'xlsx-export.mjs', 'roundtable-tracker.mjs', 'roundtable-media.mjs', 'roundtable-log.mjs']) {
    cpSync(join(ROOT, 'tools', rel), join(tempRoot, 'tools', rel));
  }
  cpSync(join(ROOT, 'tools', 'roundtable'), join(tempRoot, 'tools', 'roundtable'), { recursive: true });
  for (const appId of ['act-managers', 'workforce', 'performance-review']) {
    const from = join(ROOT, 'test-results', appId, 'roundtable');
    const to = join(tempRoot, 'test-results', appId, 'roundtable');
    cpSync(from, to, { recursive: true });
  }
  scratchDir = join(tempRoot, 'test-results', scratchId);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [join(tempRoot, 'tools', 'agent-roundtable-server.mjs'), '--port', String(port)], { cwd: tempRoot, stdio: ['ignore', 'pipe', 'pipe'] });
  let serverErrors = '';
  server.stderr.on('data', chunk => { serverErrors += chunk.toString(); });
  await waitForHealth(base);
  check('server health endpoint', (await getJson(`${base}/api/health`)).body.ok === true);

  // API state, history, assets, and export.
  const stateResponse = await getJson(`${base}/api/state`);
  const state = stateResponse.body;
  check('state has three apps and count', stateResponse.status === 200 && state.appCount === 3 && state.apps.length === 3);
  for (const app of state.apps) {
    check(`history summary matches tracker for ${app.id}`, JSON.stringify(app.history) === JSON.stringify(summarizeHistory(app.tracker)));
  }
  const expectedCombined = combineTrackers(state.apps.map(app => ({ id: app.id, name: app.name, tracker: app.tracker })));
  check('state combined tracker uses shared rules', JSON.stringify(state.tracker) === JSON.stringify(expectedCombined));
  const allTracker = await getJson(`${base}/api/tracker?app=all`);
  check('tracker API returns combined tracker and history', JSON.stringify(allTracker.body.tracker) === JSON.stringify(expectedCombined) && allTracker.body.history.length === 3);
  const assets = ['tracker-rules.js', 'core.js', 'avatars.js', 'talk.js', 'charts.js', 'tracker.js', 'tracker-dialog.js', 'horde.js', 'room.js', 'boot.js', 'roundtable.css'];
  for (const asset of assets) {
    const response = await fetch(`${base}/tools/roundtable/${asset}`);
    check(`asset ${asset} serves with nosniff`, response.status === 200 && response.headers.get('x-content-type-options') === 'nosniff' && (response.headers.get('content-type') || '').startsWith(asset.endsWith('.css') ? 'text/css' : 'text/javascript'));
  }
  for (const badPath of ['/tools/roundtable/missing.js', '/tools/roundtable/..%2Froundtable-tracker.mjs', '/tools/roundtable/core.js%00.txt']) {
    check(`blocked asset ${badPath}`, (await fetch(base + badPath)).status === 404);
  }
  const exportResponse = await fetch(`${base}/api/export.xlsx?app=all&all=1`);
  const exportBytes = Buffer.from(await exportResponse.arrayBuffer());
  check('all-projects all-months XLSX downloads', exportResponse.status === 200 && exportBytes.length > 20000 && exportBytes[0] === 0x50 && exportBytes[1] === 0x4b);

  // Server save, conflict, and clear on a temporary scratch project.
  try {
    mkdirSync(join(scratchDir, 'roundtable', 'agents'), { recursive: true });
    writeFileSync(join(scratchDir, 'roundtable', 'app.json'), JSON.stringify({ displayName: 'Round Table Check' }));
    const save = await getJson(`${base}/api/tracker`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: scratchId, date: '2026-12-15', entry: { work: 3, hoursSaved: 1.5, costSavings: 75, notes: 'check save' } }) });
    check('save returns tracker, history, and combinedTracker', save.status === 200 && save.body.history.totals.work === 3 && save.body.combinedTracker.days['2026-12-15'].work === 24 && save.body.combinedTracker.days['2026-12-15'].notes.includes('Round Table Check: check save'));
    const conflict = await getJson(`${base}/api/tracker`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: scratchId, date: '2026-12-15', baseUpdatedAt: 'wrong', entry: { work: 9 } }) });
    check('stale save is rejected with 409', conflict.status === 409);
    const afterSave = await getJson(`${base}/api/tracker?app=${scratchId}`);
    const clear = await getJson(`${base}/api/tracker`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: scratchId, date: '2026-12-15', delete: true, baseUpdatedAt: afterSave.body.tracker.days['2026-12-15'].updatedAt }) });
    check('clear returns empty history and restored combined total', clear.status === 200 && clear.body.history.daysLogged === 0 && clear.body.combinedTracker.days['2026-12-15'].work === 21);
    const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
    const shotDir = join(scratchDir, 'roundtable', 'screenshots');
    mkdirSync(shotDir, { recursive: true });
    writeFileSync(join(shotDir, 'test-before.png'), tinyPng);
    writeFileSync(join(shotDir, 'test-after.png'), tinyPng);
    writeFileSync(join(scratchDir, 'roundtable', 'feed.json'), JSON.stringify({ messages: [{
      id: 'media-check', ts: new Date().toISOString(), agent: 'buffy', kind: 'talk', text: 'Screenshot check update.',
      screenshots: {
        before: { src: 'screenshots/test-before.png', alt: 'Before check' },
        after: { src: 'screenshots/test-after.png', alt: 'After check' },
        bad: { src: '../feed.json' }
      }
    }] }));
    const mediaState = (await getJson(`${base}/api/state`)).body.apps.find(app => app.id === scratchId);
    const mediaMessage = mediaState?.feed.find(item => item.id === 'media-check');
    check('feed screenshots return as safe before/after media metadata', mediaMessage?.screenshots?.before?.src === 'screenshots/test-before.png' && mediaMessage?.screenshots?.before?.alt === 'Before check' && mediaMessage?.screenshots?.after?.src === 'screenshots/test-after.png' && !mediaMessage?.screenshots?.bad, JSON.stringify(mediaMessage?.screenshots));
    const mediaResponse = await fetch(`${base}/api/media?app=${scratchId}&path=${encodeURIComponent('screenshots/test-before.png')}`);
    const mediaBytes = Buffer.from(await mediaResponse.arrayBuffer());
    check('screenshot media endpoint serves PNG with nosniff', mediaResponse.status === 200 && mediaResponse.headers.get('content-type') === 'image/png' && mediaResponse.headers.get('x-content-type-options') === 'nosniff' && mediaBytes.equals(tinyPng), JSON.stringify({ status: mediaResponse.status, type: mediaResponse.headers.get('content-type'), bytes: mediaBytes.length }));
    for (const [label, requestPath, expected] of [
      ['missing screenshot', `/api/media?app=${scratchId}&path=screenshots%2Fmissing.png`, 404],
      ['traversal path', `/api/media?app=${scratchId}&path=..%2Ffeed.json`, 404],
      ['non-image file', `/api/media?app=${scratchId}&path=screenshots%2F..%2Ffeed.json`, 404],
      ['unsafe app id', '/api/media?app=..%2F..%2Fetc&path=screenshots%2Ftest-before.png', 400]
    ]) {
      check(`media endpoint blocks ${label}`, (await fetch(base + requestPath)).status === expected);
    }
    const mediaRulesCli = spawnSync(process.execPath, [join(tempRoot, 'tools', 'roundtable-media.mjs'), '--rules'], { cwd: tempRoot, encoding: 'utf8' });
    let mediaRules = {};
    try { mediaRules = JSON.parse(mediaRulesCli.stdout); } catch { mediaRules = {}; }
    const mediaCheckCli = spawnSync(process.execPath, [join(tempRoot, 'tools', 'roundtable-media.mjs'), '--check', scratchId, 'screenshots/test-before.png'], { cwd: tempRoot, encoding: 'utf8' });
    const mediaBadCli = spawnSync(process.execPath, [join(tempRoot, 'tools', 'roundtable-media.mjs'), '--check', scratchId, 'screenshots/../feed.json'], { cwd: tempRoot, encoding: 'utf8' });
    const logBadCli = spawnSync(process.execPath, [join(tempRoot, 'tools', 'roundtable-log.mjs'), '--app', scratchId, '--text', 'Bad CLI media check', '--before', 'screenshots/../feed.json'], { cwd: tempRoot, encoding: 'utf8' });
    const logGoodCli = spawnSync(process.execPath, [join(tempRoot, 'tools', 'roundtable-log.mjs'), '--app', scratchId, '--text', 'Shared CLI media check', '--before', 'screenshots/test-before.png', '--after', 'screenshots/test-after.png', '--before-alt', ' Before   CLI ', '--after-alt', 'After CLI'], { cwd: tempRoot, encoding: 'utf8' });
    let logCliEntry = {};
    try { logCliEntry = JSON.parse(logGoodCli.stdout); } catch { logCliEntry = {}; }
    const badUpdate = await getJson(`${base}/api/updates`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: scratchId, text: 'Bad media check', screenshots: { before: { src: '../feed.json' } } }) });
    check('updates endpoint rejects screenshots outside roundtable/screenshots', badUpdate.status === 400, JSON.stringify(badUpdate.body));
    const goodUpdate = await getJson(`${base}/api/updates`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: scratchId, text: 'Media upload check', screenshots: { before: { src: 'screenshots/test-before.png', alt: 'Before upload' } } }) });
    check('updates endpoint accepts a safe screenshot and CLIs share media rules', goodUpdate.status === 201 && goodUpdate.body.entry?.screenshots?.before?.src === 'screenshots/test-before.png' && goodUpdate.body.entry?.screenshots?.before?.alt === 'Before upload' && mediaRulesCli.status === 0 && mediaRules.formats?.join(',') === 'PNG,JPG,JPEG,WebP,GIF' && mediaCheckCli.status === 0 && mediaBadCli.status !== 0 && logBadCli.status !== 0 && logGoodCli.status === 0 && logCliEntry.screenshots?.before?.src === 'screenshots/test-before.png' && logCliEntry.screenshots?.before?.alt === 'Before CLI' && logCliEntry.screenshots?.after?.alt === 'After CLI', JSON.stringify({ goodUpdate: goodUpdate.body, mediaRules: mediaRules.formats, mediaCheck: mediaCheckCli.status, mediaBad: mediaBadCli.status, logBad: logBadCli.status, logGood: logGoodCli.status, logScreens: logCliEntry.screenshots }));
    writeFileSync(join(scratchDir, 'roundtable', 'feed.json'), JSON.stringify({ messages: [
      { id: 'media-check', ts: new Date().toISOString(), agent: 'buffy', kind: 'talk', text: 'Screenshot check update.', screenshots: { before: { src: 'screenshots/test-before.png', alt: 'Before check' }, after: { src: 'screenshots/test-after.png', alt: 'After check' } } },
      { id: 'dup-check', ts: new Date().toISOString(), agent: 'buffy', kind: 'talk', text: 'Media upload check' }
    ] }));
    const mergedState = (await getJson(`${base}/api/state`)).body.apps.find(app => app.id === scratchId);
    const mergedDuplicates = (mergedState?.feed || []).filter(item => item.text === 'Media upload check');
    const mergedNote = mergedDuplicates[0];
    check('live-log screenshots merge into a duplicate-text feed note', mergedDuplicates.length === 1 && mergedNote?.screenshots?.before?.src === 'screenshots/test-before.png' && mergedNote?.screenshots?.before?.alt === 'Before upload', JSON.stringify({ count: mergedDuplicates.length, screenshots: mergedNote?.screenshots }));
  } finally {
    rmSync(scratchDir, { recursive: true, force: true });
  }
  await new Promise(resolveWait => setTimeout(resolveWait, 120));
  check('scratch project is removed from state', (await getJson(`${base}/api/state`)).body.appCount === 3);

  browser = await chromium.launch();
  async function openPage(viewport = { width: 1280, height: 1000 }) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
    page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
    return { context, page, errors };
  }
  async function waitReady(page) {
    await page.goto(`${base}/agent-roundtable.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelectorAll('.horde-member').length === 18 && document.querySelectorAll('#app-stats-body tr').length === 3, null, { timeout: 10000 });
  }
  async function waitForStatePoll(page) {
    await page.waitForResponse(response => response.url().includes('/api/state?') && response.status() === 200, { timeout: 6000 });
    await page.waitForTimeout(150);
  }

  // Main page: features, idle DOM stability, axe, mobile layout.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    check('page uses shared tracker rules', await page.evaluate(() => Boolean(window.RoundTableTracker) && window.RoundTable.trackerRules === window.RoundTableTracker && window.RoundTableTracker.normalizeTrackerEntry({ notes: ' a\r\nb ' }).notes === 'a\nb'));
    check('default All projects scope shows 18 seats and 3 groups', await page.locator('.horde-member').count() === 18 && await page.locator('.horde-group').count() === 3 && await page.locator('.app-switch[data-app="all"]').getAttribute('aria-pressed') === 'true');
    const statRows = await page.locator('#app-stats-body tr').evaluateAll(rows => rows.map(row => [...row.querySelectorAll('th,td')].map(cell => cell.textContent.replace(/\s+/g, ' ').trim())));
    const footRow = await page.locator('#app-stats-foot tr').evaluateAll(rows => rows.map(row => [...row.querySelectorAll('th,td')].map(cell => cell.textContent.replace(/\s+/g, ' ').trim())));
    check('Stats by app rows use server history', statRows.length === 3 && statRows[0].slice(1).join('|') === '16|39|0|245|13 h|$650' && statRows[1].slice(1).join('|') === '5|21|1|85|3 h|$150' && statRows[2].slice(1).join('|') === '25|74|0|758|21 h|$1,050', JSON.stringify(statRows));
    check('Stats by app total row exact', footRow.length === 1 && footRow[0].slice(1).join('|') === '46|134|1|1,088|37 h|$1,850', JSON.stringify(footRow));
    check('month KPIs and charts exact', await page.locator('.kpi-card[data-metric="work"] .kpi-value').textContent() === '46' && await page.locator('.kpi-card[data-metric="checks"] .kpi-value').textContent() === '1,088' && await page.locator('.kpi-card[data-metric="costSavings"] .kpi-value').textContent() === '$1,850' && await page.locator('#chart-savings svg').count() === 1 && await page.locator('#chart-activity svg').count() === 1 && await page.locator('#chart-mix svg').count() === 1);

    // Idle polls must not rebuild key DOM nodes.
    await page.evaluate(() => {
      window.__rtMutations = [];
      const selectors = ['#project-tracker', '#horde-roster', '#table-talk', '#app-switcher', '#tracker-kpis', '#app-stats-body', '#seats'];
      window.__rtSame = {};
      for (const selector of selectors) { const node = document.querySelector(selector); if (node) window.__rtSame[selector] = node; }
      window.__rtObserver = new MutationObserver(records => {
        for (const record of records) {
          const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
          window.__rtMutations.push({ id: target?.id || target?.className || target?.tagName || '', type: record.type, attr: record.attributeName || '' });
        }
      });
      for (const selector of selectors) { const node = document.querySelector(selector); if (node) window.__rtObserver.observe(node, { subtree: true, childList: true, characterData: true, attributes: true }); }
    });
    await page.waitForTimeout(3200);
    const idle = await page.evaluate(() => {
      window.__rtObserver.disconnect();
      return {
        same: Object.entries(window.__rtSame).every(([selector, node]) => document.querySelector(selector) === node),
        structural: window.__rtMutations.filter(item => item.id !== 'poll-meta' && !String(item.id).includes('bubble'))
      };
    });
    check('idle polls keep the same DOM nodes', idle.same);
    check('idle polls make no structural DOM mutations', idle.structural.length === 0, JSON.stringify(idle.structural));

    // Archive and day filter.
    const expectedTalk = await page.evaluate(() => {
      const { state, AGENT_BY_ID, SPEAKER_NAMES, dateKeyLocal } = window.RoundTable;
      const messages = state.messages;
      const replies = messages.filter(message => {
        if (!message.replyTo) return false;
        const targetId = String(message.replyTo);
        const knownAgent = AGENT_BY_ID.has(targetId) || SPEAKER_NAMES[targetId];
        const targetMessage = messages.find(item => item.id === targetId || item.id.endsWith(`:${targetId}`));
        const targetAgent = targetMessage?.agent || (knownAgent ? targetId : '');
        return Boolean(targetAgent && targetAgent !== message.agent);
      }).length;
      const days = new Set(messages.filter(message => message.ts).map(message => dateKeyLocal(new Date(message.ts)))).size;
      return { count: messages.length, replies, days };
    });
    await page.evaluate(() => { let guard = 0; while (document.getElementById('talk-more') && guard < 80) { document.getElementById('talk-more').click(); guard += 1; } });
    const talkSummary = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      replies: [...document.querySelectorAll('.talk-reply')].map(node => node.textContent).filter(text => text.startsWith('Replying to ')).length,
      days: document.querySelectorAll('.talk-day').length
    }));
    check('archive renders every talk note with reply labels and day dividers', talkSummary.items === expectedTalk.count && talkSummary.replies === expectedTalk.replies && talkSummary.days === expectedTalk.days && expectedTalk.count >= 134 && expectedTalk.replies >= 53 && expectedTalk.days >= 4, JSON.stringify({ expectedTalk, talkSummary }));
    await page.selectOption('#tracker-day-filter', '2026-12-11');
    await page.waitForFunction(() => document.querySelector('#tracker-daily-note')?.textContent.includes('2 of 3 projects logged'));
    check('day filter Dec 11 shows two logged projects', await page.locator('#tracker-tbody tr.has-data').count() === 2);
    await page.selectOption('#tracker-day-filter', '');

    await page.addScriptTag({ content: readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8') });
    const axeAll = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id));
    check('axe desktop All projects has 0 violations', axeAll.length === 0, JSON.stringify(axeAll));

    const desktopTalk = await page.evaluate(() => {
      const room = document.querySelector('.room-card')?.getBoundingClientRect();
      const talk = document.querySelector('.talk-card')?.getBoundingClientRect();
      const list = document.querySelector('.talk-list')?.getBoundingClientRect();
      return { roomH: Math.round(room?.height || 0), talkH: Math.round(talk?.height || 0), listH: Math.round(list?.height || 0) };
    });
    check('desktop Table talk card matches the room card height', Math.abs(desktopTalk.roomH - desktopTalk.talkH) <= 2 && desktopTalk.listH > 310, JSON.stringify(desktopTalk));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const mobile = await page.evaluate(() => ({ docWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, seats: [...document.querySelectorAll('.horde-member')].filter(el => el.getBoundingClientRect().width > 40).length }));
    check('390 px layout has no overflow and all seats visible', mobile.docWidth <= 390 && mobile.innerWidth === 390 && mobile.seats === 18, JSON.stringify(mobile));
    const mobileTalk = await page.evaluate(() => {
      const room = document.querySelector('.room-card')?.getBoundingClientRect();
      const talk = document.querySelector('.talk-card')?.getBoundingClientRect();
      const list = document.querySelector('.talk-list')?.getBoundingClientRect();
      return { roomH: Math.round(room?.height || 0), talkH: Math.round(talk?.height || 0), listH: Math.round(list?.height || 0) };
    });
    check('mobile Table talk card stays stacked at its own height', Math.abs(mobileTalk.listH - 300) <= 1 && Math.abs(mobileTalk.talkH - mobileTalk.roomH) > 50, JSON.stringify(mobileTalk));
    const mobileShotId = await page.evaluate(() => [...document.querySelectorAll('.talk-item')].find(item => item.querySelector('.talk-shots'))?.dataset.messageId || '');
    await page.locator(`.talk-item[data-message-id="${mobileShotId}"]`).click();
    await page.waitForFunction(() => !document.getElementById('talk-board')?.hidden && [...document.querySelectorAll('#talk-board .talk-frame img')].length === 2 && [...document.querySelectorAll('#talk-board .talk-frame img')].every(img => img.complete && img.naturalWidth > 0), null, { timeout: 8000 });
    const mobileBoard = await page.evaluate(() => {
      const board = document.getElementById('talk-board');
      const br = board.getBoundingClientRect();
      const imgs = [...board.querySelectorAll('.talk-frame img')].map(img => { const r = img.getBoundingClientRect(); return { w: Math.round(r.width), right: Math.round(r.right), naturalWidth: img.naturalWidth }; });
      return { docWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, boardW: Math.round(br.width), boardH: Math.round(br.height), images: imgs, focus: document.activeElement?.id || '' };
    });
    check('mobile storyboard fits 390 px with stacked before/after frames', mobileBoard.docWidth <= 390 && mobileBoard.innerWidth === 390 && mobileBoard.images.length === 2 && mobileBoard.images.every(img => img.right <= 390 && img.w > 100) && mobileBoard.focus === 'talk-board-back', JSON.stringify(mobileBoard));
    await page.locator('#talk-board-back').click();
    await page.waitForFunction(() => document.getElementById('talk-board').hidden && !document.getElementById('talk-panel').hidden);
    await page.locator('#tracker-log').click();
    await page.locator('#day-dialog').waitFor({ state: 'visible' });
    const dialogBox = await page.locator('#day-dialog').boundingBox();
    const dialogState = await page.evaluate(() => ({ focus: document.activeElement?.id || '', docWidth: document.documentElement.scrollWidth }));
    check('day dialog fits 390 px and focuses project field', dialogBox && dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= 390 && dialogState.docWidth <= 390 && dialogState.focus === 'mProject', JSON.stringify({ dialogBox, dialogState }));
    const axeDialog = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id));
    check('axe mobile open dialog has 0 violations', axeDialog.length === 0, JSON.stringify(axeDialog));
    await page.keyboard.press('Escape');
    await page.locator('#day-dialog').waitFor({ state: 'hidden' });
    check('main page has no console or page errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Storyboard opens on conversation note click with before and after screenshots.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    const picked = await page.evaluate(() => {
      const notes = [...document.querySelectorAll('.talk-item')];
      const withShot = notes.find(item => item.querySelector('.talk-shots'));
      const plain = notes.find(item => !item.querySelector('.talk-shots'));
      return {
        id: withShot?.dataset.messageId || '',
        badge: withShot?.querySelector('.talk-shots')?.textContent || '',
        plainId: plain?.dataset.messageId || ''
      };
    });
    const note = page.locator(`.talk-item[data-message-id="${picked.id}"]`);
    const initial = await page.evaluate(() => ({
      boardHidden: document.getElementById('talk-board').hidden,
      panelHidden: document.getElementById('talk-panel').hidden
    }));
    check('conversation note shows the before/after badge in Table talk', picked.id && picked.badge === 'Before + after' && picked.plainId && initial.boardHidden && !initial.panelHidden, JSON.stringify({ picked, initial }));
    await note.click();
    await page.waitForFunction(() => !document.getElementById('talk-board')?.hidden && document.querySelectorAll('#talk-board .talk-frame img[src]').length === 2, null, { timeout: 8000 });
    await page.waitForFunction(() => [...document.querySelectorAll('#talk-board .talk-frame img')].every(img => img.complete && img.naturalWidth > 0), null, { timeout: 8000 });
    const open = await page.evaluate(() => {
      const board = document.getElementById('talk-board');
      return {
        boardHidden: board.hidden,
        panelHidden: document.getElementById('talk-panel').hidden,
        labelledby: document.getElementById('table-talk').getAttribute('aria-labelledby'),
        focus: document.activeElement?.id || '',
        text: document.getElementById('talk-board-text')?.textContent || '',
        frames: [...document.querySelectorAll('#talk-board .talk-frame')].map(frame => ({
          slot: frame.dataset.shot,
          tag: frame.querySelector('.talk-frame-tag')?.textContent || '',
          caption: frame.querySelector('[data-shot-caption]')?.textContent || '',
          src: frame.querySelector('img')?.getAttribute('src') || '',
          naturalWidth: frame.querySelector('img')?.naturalWidth || 0,
          naturalHeight: frame.querySelector('img')?.naturalHeight || 0,
          zoomHidden: frame.querySelector('.talk-frame-zoom')?.hidden
        })),
        emptyHidden: document.getElementById('talk-board-empty')?.hidden,
        columns: getComputedStyle(document.querySelector('#talk-board .talk-board-frames')).gridTemplateColumns.split(' ').length,
        overflow: board.scrollWidth - board.clientWidth
      };
    });
    check('clicking a conversation item replaces Table talk with its before/after storyboard',
      !open.boardHidden && open.panelHidden && open.focus === 'talk-board-back' && open.labelledby === 'talk-board-title'
      && open.frames.length === 2 && open.columns === 1 && open.frames[0].tag === 'Before' && open.frames[1].tag === 'After'
      && open.frames.every(frame => frame.naturalWidth > 0 && frame.naturalHeight > 0 && frame.src.includes('/api/media?app=performance-review') && frame.zoomHidden === false)
      && open.text.toLowerCase().includes('storyboard') && open.emptyHidden && open.overflow <= 1, JSON.stringify(open));
    const beforeOpen = page.locator('#talk-board .talk-frame[data-shot="before"] [data-shot-open]');
    await beforeOpen.click();
    await page.waitForFunction(() => document.getElementById('shot-dialog')?.open === true && document.getElementById('shot-dialog-img')?.complete && document.getElementById('shot-dialog-img')?.naturalWidth > 0, null, { timeout: 8000 });
    const dialog = await page.evaluate(() => {
      const img = document.getElementById('shot-dialog-img');
      const frameImg = document.querySelector('#talk-board .talk-frame[data-shot="before"] img');
      return {
        open: document.getElementById('shot-dialog').open,
        title: document.getElementById('shot-dialog-title').textContent,
        caption: document.getElementById('shot-dialog-caption').textContent,
        sameSrc: img.getAttribute('src') === frameImg.getAttribute('src'),
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        closeText: document.getElementById('shot-dialog-close').textContent
      };
    });
    check('storyboard frame opens a full-size screenshot dialog', dialog.open && dialog.title === 'Before screenshot' && dialog.sameSrc && dialog.naturalWidth > 0 && dialog.caption.length > 0 && dialog.closeText === 'Close', JSON.stringify(dialog));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('shot-dialog')?.open === false && document.activeElement?.hasAttribute?.('data-shot-open'));
    const dialogClosed = await page.evaluate(() => ({
      open: document.getElementById('shot-dialog').open,
      focusSlot: document.activeElement?.closest?.('.talk-frame')?.dataset?.shot || '',
      boardHidden: document.getElementById('talk-board').hidden
    }));
    check('Escape closes the full-size dialog and returns focus to its frame', !dialogClosed.open && dialogClosed.focusSlot === 'before' && !dialogClosed.boardHidden, JSON.stringify(dialogClosed));
    await page.addScriptTag({ content: readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8') });
    const axeBoard = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id));
    check('axe desktop open storyboard has 0 violations', axeBoard.length === 0, JSON.stringify(axeBoard));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('talk-board').hidden && !document.getElementById('talk-panel').hidden);
    const escaped = await page.evaluate(() => ({
      focusId: document.activeElement?.dataset?.messageId || '',
      panelHidden: document.getElementById('talk-panel').hidden,
      boardHidden: document.getElementById('talk-board').hidden,
      labelledby: document.getElementById('table-talk').getAttribute('aria-labelledby')
    }));
    check('Escape closes the storyboard and returns focus to the conversation item', escaped.boardHidden && !escaped.panelHidden && escaped.focusId === picked.id && escaped.labelledby === 'talk-title', JSON.stringify({ picked, escaped }));
    await note.click();
    await page.locator('#talk-board-back').waitFor({ state: 'visible' });
    await page.locator('#talk-board-back').click();
    const backed = await page.evaluate(() => ({ focusId: document.activeElement?.dataset?.messageId || '', boardHidden: document.getElementById('talk-board').hidden }));
    check('Back to Table talk closes the storyboard and returns focus', backed.boardHidden && backed.focusId === picked.id, JSON.stringify({ picked, backed }));
    await page.locator(`.talk-item[data-message-id="${picked.plainId}"]`).click();
    await page.waitForFunction(() => !document.getElementById('talk-board')?.hidden);
    const legacyBoard = await page.evaluate(() => ({
      emptyHidden: document.getElementById('talk-board-empty').hidden,
      emptyText: document.getElementById('talk-board-empty').textContent,
      frameErrors: [...document.querySelectorAll('#talk-board .talk-frame [data-shot-error]')].map(node => ({ hidden: node.hidden, text: node.textContent })),
      imageCount: document.querySelectorAll('#talk-board .talk-frame img[src]').length,
      buttonsDisabled: [...document.querySelectorAll('#talk-board [data-shot-open]')].every(button => button.disabled)
    }));
    check('storyboard shows a clear placeholder for a note without screenshots', !legacyBoard.emptyHidden && legacyBoard.emptyText.includes('no before or after screenshots') && legacyBoard.imageCount === 0 && legacyBoard.buttonsDisabled && legacyBoard.frameErrors.every(item => !item.hidden && item.text.startsWith('No ')), JSON.stringify(legacyBoard));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('talk-board').hidden);
    await page.route('**/api/media*', route => route.abort());
    await note.click();
    await page.waitForFunction(() => !document.getElementById('talk-board')?.hidden && document.querySelectorAll('#talk-board .talk-frame.is-missing').length === 2, null, { timeout: 8000 });
    const failed = await page.evaluate(() => ({
      missing: document.querySelectorAll('#talk-board .talk-frame.is-missing').length,
      errors: [...document.querySelectorAll('#talk-board [data-shot-error]')].map(node => node.textContent),
      disabled: [...document.querySelectorAll('#talk-board [data-shot-open]')].every(button => button.disabled),
      srcs: [...document.querySelectorAll('#talk-board .talk-frame img')].map(img => img.getAttribute('src') || '')
    }));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('talk-board').hidden);
    await page.unroute('**/api/media*');
    await note.click();
    await page.waitForFunction(() => !document.getElementById('talk-board')?.hidden && [...document.querySelectorAll('#talk-board .talk-frame img')].every(img => img.complete && img.naturalWidth > 0), null, { timeout: 8000 });
    const retried = await page.evaluate(() => ({
      missing: document.querySelectorAll('#talk-board .talk-frame.is-missing').length,
      loaded: [...document.querySelectorAll('#talk-board .talk-frame img')].filter(img => img.naturalWidth > 0).length,
      srcs: [...document.querySelectorAll('#talk-board .talk-frame img')].map(img => img.getAttribute('src') || '')
    }));
    check('failed screenshots show an error and retry when the storyboard reopens', failed.missing === 2 && failed.errors.every(text => text.includes('could not load')) && failed.disabled && retried.missing === 0 && retried.loaded === 2 && retried.srcs.every(src => src.includes('&v=') && !failed.srcs.includes(src)), JSON.stringify({ failed, retried }));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('talk-board').hidden);
    const unexpectedStoryErrors = errors.filter(item => !item.includes('net::ERR_FAILED'));
    check('storyboard checks have no errors', unexpectedStoryErrors.length === 0, JSON.stringify(unexpectedStoryErrors));
    await context.close();
  }

  // Stats by app polling, scope activation, and focus retention.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    await page.evaluate(() => {
      window.__statsMutations = [];
      window.__statsObserver = new MutationObserver(records => { window.__statsMutations.push(...records.map(record => record.type)); });
      window.__statsObserver.observe(document.querySelector('#app-stats-card'), { subtree: true, childList: true, characterData: true, attributes: true });
    });
    await page.locator('.app-stat-link[data-app="workforce"]').focus();
    await page.evaluate(() => { window.__statsLinkNode = document.querySelector('.app-stat-link[data-app="workforce"]'); });
    await waitForStatePoll(page);
    const statsPoll = await page.evaluate(() => ({
      sameLink: document.querySelector('.app-stat-link[data-app="workforce"]') === window.__statsLinkNode,
      activeApp: document.activeElement?.dataset?.app || '',
      activeClass: document.activeElement?.className || '',
      mutations: window.__statsMutations.slice()
    }));
    check('Stats by app keeps the link and focus across a 1.5 s poll', statsPoll.sameLink && statsPoll.activeApp === 'workforce' && statsPoll.activeClass === 'app-stat-link' && statsPoll.mutations.length === 0, JSON.stringify(statsPoll));

    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.app-switch[data-app="workforce"]')?.getAttribute('aria-pressed') === 'true' && document.querySelectorAll('.horde-member').length === 6);
    const statsEnter = await page.evaluate(() => ({
      activeApp: document.activeElement?.dataset?.app || '',
      activeClass: document.activeElement?.className || '',
      inTable: Boolean(document.activeElement?.closest?.('#app-stats-body')),
      rebuilt: document.activeElement !== window.__statsLinkNode,
      selected: document.querySelector('#app-stats-body tr.is-selected')?.dataset?.app || ''
    }));
    check('Enter on a Stats by app link moves focus to the newly selected link', statsEnter.activeApp === 'workforce' && statsEnter.activeClass === 'app-stat-link' && statsEnter.inTable && statsEnter.rebuilt && statsEnter.selected === 'workforce', JSON.stringify(statsEnter));
    await page.evaluate(() => { window.__statsMutations = []; });
    await waitForStatePoll(page);
    const statsEnterPoll = await page.evaluate(() => ({
      activeApp: document.activeElement?.dataset?.app || '',
      activeClass: document.activeElement?.className || '',
      mutations: window.__statsMutations.slice()
    }));
    check('Stats by app focus stays after the poll that follows scope activation', statsEnterPoll.activeApp === 'workforce' && statsEnterPoll.activeClass === 'app-stat-link' && statsEnterPoll.mutations.length === 0, JSON.stringify(statsEnterPoll));

    await page.evaluate(() => {
      document.activeElement?.blur();
      document.querySelector('.app-stat-link[data-app="performance-review"]').click();
    });
    await page.waitForFunction(() => document.querySelector('.app-switch[data-app="performance-review"]')?.getAttribute('aria-pressed') === 'true');
    const statsClick = await page.evaluate(() => ({
      activeApp: document.activeElement?.dataset?.app || '',
      activeClass: document.activeElement?.className || '',
      inTable: Boolean(document.activeElement?.closest?.('#app-stats-body')),
      selected: document.querySelector('#app-stats-body tr.is-selected')?.dataset?.app || ''
    }));
    check('programmatic scope activation moves focus to the selected Stats by app link', statsClick.activeApp === 'performance-review' && statsClick.activeClass === 'app-stat-link' && statsClick.inTable && statsClick.selected === 'performance-review', JSON.stringify(statsClick));

    await page.locator('.app-switch[data-app="all"]').click();
    await page.waitForFunction(() => document.querySelectorAll('.horde-member').length === 18);
    await page.locator('.app-stat-link[data-app="act-managers"]').focus();
    const statsPayload = JSON.parse(JSON.stringify(state));
    const statsAct = statsPayload.apps.find(app => app.id === 'act-managers');
    statsAct.history = JSON.parse(JSON.stringify(statsAct.history));
    statsAct.history.totals.work += 1;
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(statsPayload) }));
    await page.waitForFunction(() => document.querySelector('#app-stats-body tr[data-app="act-managers"] td:nth-child(2)')?.textContent === '17', null, { timeout: 6000 });
    const statsDataUpdate = await page.evaluate(() => ({
      activeApp: document.activeElement?.dataset?.app || '',
      activeClass: document.activeElement?.className || '',
      inTable: Boolean(document.activeElement?.closest?.('#app-stats-body')),
      workCell: document.querySelector('#app-stats-body tr[data-app="act-managers"] td:nth-child(2)')?.textContent || ''
    }));
    check('Stats by app rebuild keeps focus on the same project link', statsDataUpdate.activeApp === 'act-managers' && statsDataUpdate.activeClass === 'app-stat-link' && statsDataUpdate.inTable && statsDataUpdate.workCell === '17', JSON.stringify(statsDataUpdate));
    check('Stats by app focus checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    await page.locator('.app-stat-link[data-app="performance-review"]').focus();
    const removedPayload = JSON.parse(JSON.stringify(state));
    removedPayload.apps = removedPayload.apps.filter(app => app.id !== 'performance-review');
    removedPayload.appCount = removedPayload.apps.length;
    removedPayload.tracker = combineTrackers(removedPayload.apps.map(app => ({ id: app.id, name: app.name, tracker: app.tracker })));
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(removedPayload) }));
    await page.waitForFunction(() => document.querySelectorAll('#app-stats-body tr').length === 2, null, { timeout: 6000 });
    const removedFocus = await page.evaluate(() => ({
      activeApp: document.activeElement?.dataset?.app || '',
      activeClass: document.activeElement?.className || '',
      inTable: Boolean(document.activeElement?.closest?.('#app-stats-body'))
    }));
    check('Stats by app rebuild falls back to a remaining project link when the focused project disappears', removedFocus.activeApp === 'act-managers' && removedFocus.activeClass === 'app-stat-link' && removedFocus.inTable, JSON.stringify(removedFocus));
    check('Stats by app removed-project focus check has no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Talk archive keyboard focus retention.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    await page.evaluate(() => document.getElementById('talk-more').focus({ preventScroll: true }));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.talk-item').length === 8);
    check('archive focus stays on Load older after Enter', await page.evaluate(() => document.activeElement?.id === 'talk-more'));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.talk-item').length === 12);
    check('archive focus stays on Load older after a second Enter', await page.evaluate(() => document.activeElement?.id === 'talk-more'));
    const talkTotal = await page.evaluate(() => window.RoundTable.state.messages.length);
    const archiveStart = Math.max(4, talkTotal - 4);
    await page.evaluate(count => { window.RoundTable.state.visibleCount = count; window.RoundTable.renderFeed('keep'); }, archiveStart);
    await page.waitForFunction(count => document.querySelectorAll('.talk-item').length === count, archiveStart);
    await page.evaluate(() => document.getElementById('talk-more').focus({ preventScroll: true }));
    await page.keyboard.press('Enter');
    await page.waitForFunction(total => document.querySelectorAll('.talk-item').length === total && !document.getElementById('talk-more'), talkTotal);
    const archiveEndFocus = await page.evaluate(() => ({ index: document.activeElement?.dataset?.index || '', cls: document.activeElement?.className || '' }));
    check('archive focus moves to first newly loaded note at archive end', archiveEndFocus.index === String(archiveStart) && archiveEndFocus.cls.includes('talk-item'), JSON.stringify({ archiveStart, archiveEndFocus }));
    check('talk archive focus checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Live update focus retention for talk and tracker.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    const focusedId = await page.locator('.talk-item').nth(2).getAttribute('data-message-id');
    await page.locator('.talk-item').nth(2).focus();
    let livePayload = JSON.parse(JSON.stringify(state));
    livePayload.apps[0].feed.unshift({ id: 'check-live-001', ts: new Date().toISOString(), agent: 'buffy', kind: 'talk', text: 'Focus check live update.', source: 'feed' });
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(livePayload) }));
    await page.waitForFunction(() => document.querySelector('.talk-item .talk-text')?.textContent.includes('Focus check live update.'), null, { timeout: 6000 });
    const liveFocus = await page.evaluate(() => ({ id: document.activeElement?.dataset?.messageId || '', isNewFirst: document.querySelector('.talk-item')?.classList.contains('is-new'), live: document.getElementById('live-region')?.textContent || '' }));
    check('live update keeps focus on the same talk note', liveFocus.id === focusedId && liveFocus.isNewFirst && liveFocus.live.includes('shared a new update'), JSON.stringify({ focusedId, liveFocus }));
    livePayload = JSON.parse(JSON.stringify(state));
    livePayload.apps.forEach(app => { app.feed = (app.feed || []).filter(item => `${app.id}:${item.id}` !== focusedId); });
    await page.waitForFunction(id => ![...document.querySelectorAll('.talk-item')].some(item => item.dataset.messageId === id) && document.activeElement?.classList.contains('talk-item'), focusedId, { timeout: 6000 });
    const talkFallback = await page.evaluate(() => ({
      cls: document.activeElement?.className || '',
      id: document.activeElement?.dataset?.messageId || '',
      firstId: document.querySelector('.talk-item')?.dataset?.messageId || ''
    }));
    check('talk rebuild falls back to the first note when the focused note disappears', talkFallback.cls.includes('talk-item') && talkFallback.id === talkFallback.firstId && talkFallback.id !== focusedId, JSON.stringify({ focusedId, talkFallback }));
    check('live update focus check has no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    await page.selectOption('#tracker-day-filter', '2026-12-11');
    await page.waitForFunction(() => document.querySelector('#tracker-daily-note')?.textContent.includes('2 of 3 projects logged'));
    await page.locator('.day-action[data-tracker-date="2026-12-11"][data-tracker-app="act-managers"]').focus();
    const trackerPayload = JSON.parse(JSON.stringify(state));
    const actApp = trackerPayload.apps.find(app => app.id === 'act-managers');
    actApp.tracker.days['2026-12-11'].checks += 1;
    actApp.history = summarizeHistory(actApp.tracker);
    trackerPayload.tracker = combineTrackers(trackerPayload.apps.map(app => ({ id: app.id, name: app.name, tracker: app.tracker })));
    let trackerPollPayload = trackerPayload;
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(trackerPollPayload) }));
    await page.waitForFunction(() => document.querySelector('.kpi-card[data-metric="checks"] .kpi-value')?.textContent === '1,089', null, { timeout: 6000 });
    const trackerFocus = await page.evaluate(() => ({
      cls: document.activeElement?.className || '',
      date: document.activeElement?.dataset?.trackerDate || '',
      app: document.activeElement?.dataset?.trackerApp || '',
      rowChecks: [...document.querySelectorAll('#tracker-tbody tr[data-app="act-managers"] td')].map(td => td.textContent.trim())[4] || ''
    }));
    check('tracker data update keeps focus on the same day action', trackerFocus.cls.includes('day-action') && trackerFocus.date === '2026-12-11' && trackerFocus.app === 'act-managers' && trackerFocus.rowChecks === '21', JSON.stringify(trackerFocus));
    const removedTrackerPayload = JSON.parse(JSON.stringify(state));
    removedTrackerPayload.apps = removedTrackerPayload.apps.filter(app => app.id !== 'act-managers');
    removedTrackerPayload.appCount = removedTrackerPayload.apps.length;
    removedTrackerPayload.tracker = combineTrackers(removedTrackerPayload.apps.map(app => ({ id: app.id, name: app.name, tracker: app.tracker })));
    trackerPollPayload = removedTrackerPayload;
    await page.waitForFunction(() => document.querySelectorAll('#tracker-tbody tr').length === 2 && document.activeElement?.id === 'tracker-day-filter', null, { timeout: 6000 });
    const trackerRemovedFocus = await page.evaluate(() => ({
      id: document.activeElement?.id || '',
      cls: document.activeElement?.className || '',
      rows: document.querySelectorAll('#tracker-tbody tr').length,
      logged: document.querySelectorAll('#tracker-tbody tr.has-data').length
    }));
    check('tracker rebuild falls back to the day filter when the focused day row disappears', trackerRemovedFocus.id === 'tracker-day-filter' && trackerRemovedFocus.rows === 2 && trackerRemovedFocus.logged === 1, JSON.stringify(trackerRemovedFocus));
    check('tracker update focus check has no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Stubbed browser save and clear keep day-action focus and update totals.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    await page.locator('#live-toggle').click();
    await page.waitForFunction(() => document.querySelector('#live-label')?.textContent === 'Paused');
    await page.selectOption('#tracker-day-filter', '2026-12-11');
    await page.waitForFunction(() => document.querySelector('#tracker-daily-note')?.textContent.includes('2 of 3 projects logged'));
    const originalAct = state.apps.find(app => app.id === 'act-managers');
    const savedTracker = JSON.parse(JSON.stringify(originalAct.tracker));
    savedTracker.days['2026-12-11'].work += 1;
    savedTracker.updatedAt = new Date().toISOString();
    const savedResponse = {
      app: 'act-managers',
      tracker: savedTracker,
      history: summarizeHistory(savedTracker),
      combinedTracker: combineTrackers(state.apps.map(app => app.id === 'act-managers'
        ? { id: app.id, name: app.name, tracker: savedTracker }
        : { id: app.id, name: app.name, tracker: app.tracker }))
    };
    const restoredResponse = {
      app: 'act-managers',
      tracker: originalAct.tracker,
      history: originalAct.history,
      combinedTracker: state.tracker
    };
    let trackerResponse = savedResponse;
    await page.route('**/api/tracker', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(trackerResponse) }));
    const dayAction = page.locator('.day-action[data-tracker-date="2026-12-11"][data-tracker-app="act-managers"]');
    await dayAction.click();
    await page.locator('#day-dialog').waitFor({ state: 'visible' });
    await page.locator('#day-save').click();
    await page.waitForFunction(() => document.querySelector('.kpi-card[data-metric="work"] .kpi-value')?.textContent === '47' && document.querySelector('#app-stats-foot tr td:nth-child(2)')?.textContent === '47' && document.querySelector('#day-dialog')?.open === false && document.activeElement?.classList.contains('day-action'), null, { timeout: 6000 });
    const saveFocus = await page.evaluate(() => ({
      cls: document.activeElement?.className || '',
      date: document.activeElement?.dataset?.trackerDate || '',
      app: document.activeElement?.dataset?.trackerApp || '',
      work: document.querySelector('.kpi-card[data-metric="work"] .kpi-value')?.textContent || '',
      statsTotal: document.querySelector('#app-stats-foot tr td:nth-child(2)')?.textContent || ''
    }));
    check('stubbed browser save raises totals to 47 and restores day-action focus', saveFocus.cls.includes('day-action') && saveFocus.date === '2026-12-11' && saveFocus.app === 'act-managers' && saveFocus.work === '47' && saveFocus.statsTotal === '47', JSON.stringify(saveFocus));
    await dayAction.click();
    await page.locator('#day-dialog').waitFor({ state: 'visible' });
    await page.evaluate(() => { window.confirm = () => true; });
    trackerResponse = restoredResponse;
    await page.locator('#day-clear').click();
    await page.waitForFunction(() => document.querySelector('.kpi-card[data-metric="work"] .kpi-value')?.textContent === '46' && document.querySelector('#app-stats-foot tr td:nth-child(2)')?.textContent === '46' && document.querySelector('#day-dialog')?.open === false && document.activeElement?.classList.contains('day-action'), null, { timeout: 6000 });
    const clearFocus = await page.evaluate(() => ({
      cls: document.activeElement?.className || '',
      date: document.activeElement?.dataset?.trackerDate || '',
      app: document.activeElement?.dataset?.trackerApp || '',
      work: document.querySelector('.kpi-card[data-metric="work"] .kpi-value')?.textContent || '',
      statsTotal: document.querySelector('#app-stats-foot tr td:nth-child(2)')?.textContent || ''
    }));
    check('stubbed browser clear restores totals to 46 and day-action focus', clearFocus.cls.includes('day-action') && clearFocus.date === '2026-12-11' && clearFocus.app === 'act-managers' && clearFocus.work === '46' && clearFocus.statsTotal === '46', JSON.stringify(clearFocus));
    check('browser save and clear focus checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Empty states move focus from removed lists and cards to the live toggle.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    const fastState = JSON.parse(JSON.stringify(state));
    fastState.pollMs = 200;
    const emptyAppsState = { ...fastState, appCount: 0, apps: [], tracker: { schema: 1, currency: 'USD', days: {} } };
    const emptyFeedState = JSON.parse(JSON.stringify(fastState));
    emptyFeedState.apps.forEach(app => { app.feed = []; });
    let emptyPollPayload = fastState;
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(emptyPollPayload) }));
    await page.waitForFunction(() => window.RoundTable.state.pollMs === 200, null, { timeout: 6000 });
    const scenarios = [];
    for (const target of [
      { name: 'talk note', selector: '.talk-item' },
      { name: 'tracker day action', selector: '.day-action' },
      { name: 'project stats link', selector: '.app-stat-link' },
      { name: 'horde member', selector: '.horde-member' }
    ]) {
      await page.locator(target.selector).first().focus();
      emptyPollPayload = emptyAppsState;
      await page.waitForFunction(() => document.querySelector('#app-stats-card')?.hidden === true && document.activeElement?.id === 'live-toggle', null, { timeout: 6000 });
      scenarios.push({ name: target.name, focus: await page.evaluate(() => document.activeElement?.id || '') });
      emptyPollPayload = fastState;
      await page.waitForFunction(() => document.querySelectorAll('.horde-member').length === 18 && document.querySelectorAll('#app-stats-body tr').length === 3, null, { timeout: 6000 });
    }
    await page.locator('.talk-item').first().focus();
    emptyPollPayload = emptyFeedState;
    await page.waitForFunction(() => !document.getElementById('talk-empty')?.hidden && document.activeElement?.id === 'live-toggle', null, { timeout: 6000 });
    scenarios.push({ name: 'empty talk feed', focus: await page.evaluate(() => document.activeElement?.id || '') });
    check('empty states move removed-control focus to the live toggle', scenarios.length === 5 && scenarios.every(item => item.focus === 'live-toggle'), JSON.stringify(scenarios));
    check('empty-state focus checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Scope switcher, stats link, and horde member keyboard focus; offline recovery.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    await page.locator('.app-switch[data-app="workforce"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.app-switch[data-app="workforce"]')?.getAttribute('aria-pressed') === 'true' && document.querySelectorAll('.horde-member').length === 6);
    check('app switcher keeps focus on the chosen scope button', await page.evaluate(() => document.activeElement?.classList.contains('app-switch') && document.activeElement?.dataset?.app === 'workforce'));
    await page.locator('.app-stat-link[data-app="performance-review"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.app-switch[data-app="performance-review"]')?.getAttribute('aria-pressed') === 'true');
    check('stats link keeps focus after scope switch', await page.evaluate(() => document.activeElement?.classList.contains('app-stat-link') && document.activeElement?.dataset?.app === 'performance-review'));
    await page.locator('.horde-member[data-agent="debug"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#bubble-name')?.textContent === 'Debug' && document.querySelector('.horde-member[data-agent="debug"]')?.classList.contains('is-active'));
    check('horde member keeps focus and opens report with Enter', await page.evaluate(() => document.activeElement?.dataset?.hordeKey === 'performance-review:debug' && document.activeElement?.classList.contains('is-active')));
    await page.addScriptTag({ content: readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8') });
    const axeProject = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id));
    check('axe single project scope has 0 violations', axeProject.length === 0, JSON.stringify(axeProject));
    check('scope focus checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }
  {
    const { context, page, errors } = await openPage();
    let block = true;
    await page.route('**/api/state*', route => (block ? route.abort() : route.continue()));
    await page.goto(`${base}/agent-roundtable.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.classList.contains('is-offline') && !document.querySelector('#server-banner')?.hidden, null, { timeout: 8000 });
    check('offline banner explains how to start the server', (await page.locator('#server-banner').textContent()).includes('node tools/agent-roundtable-server.mjs'));
    block = false;
    await page.locator('#live-toggle').click();
    await page.locator('#live-toggle').click();
    await page.waitForFunction(() => document.querySelectorAll('.horde-member').length === 18, null, { timeout: 8000 });
    check('offline banner clears immediately when a poll succeeds', await page.evaluate(() => !document.body.classList.contains('is-offline') && document.querySelector('#server-banner').hidden));
    const unexpectedErrors = errors.filter(item => !item.includes('net::ERR_FAILED'));
    check('offline recovery has no script errors', unexpectedErrors.length === 0, JSON.stringify(unexpectedErrors));
    await context.close();
  }

  check('spawned server reported no stderr output', serverErrors.trim() === '', serverErrors.trim());
} catch (error) {
  check('check script completed without an exception', false, error?.stack || String(error));
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server && server.exitCode === null) {
    server.kill();
    await Promise.race([once(server, 'exit'), new Promise(resolveWait => setTimeout(resolveWait, 1500))]);
    if (server.exitCode === null) server.kill('SIGKILL');
  }
  if (tempRoot) rmSync(tempRoot, { recursive: true, force: true });
}

const passed = results.filter(item => item.pass).length;
console.log(JSON.stringify({ total: results.length, passed, failed: results.filter(item => !item.pass) }));
if (passed !== results.length) process.exitCode = 1;

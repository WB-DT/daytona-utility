#!/usr/bin/env node
// Repeatable checks for the round-table page, server, shared rules, and workbook export.
// Run from any folder: node tools/check-roundtable.mjs
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { chromium } from 'playwright';
import {
  combineTrackers, entryHasData, normalizeTrackerEntry, summarizeHistory, totalsOf
} from './roundtable-tracker.mjs';
import {
  CONVERSATION_WINDOW_MS, localDateKey, recordConversationWork, summarizeConversationSavings
} from './team-hub-conversations.mjs';
import {
  fixRequestsState, normalizeFixStatus
} from './roundtable-fix-requests.mjs';
import {
  attachTrackerReminders, attachWorkflowSummary, buildTrackerReminders, matchTrackerProject
} from './roundtable-workflows.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const results = [];
function check(name, condition, detail = '') {
  results.push({ name, pass: Boolean(condition) });
  if (!condition) console.log('FAIL', name, detail);
}
const matchingSummary = (shown, total) => shown >= total
  ? `Showing all ${total} matching ${total === 1 ? 'note' : 'notes'}`
  : `Showing ${shown} of ${total} matching notes`;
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
async function waitForFileText(filePath, text, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (existsSync(filePath) && readFileSync(filePath, 'utf8').includes(text)) return true;
    } catch {}
    await new Promise(resolveWait => setTimeout(resolveWait, 100));
  }
  return false;
}
async function waitForText(getText, text, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (String(getText() || '').includes(text)) return true;
    await new Promise(resolveWait => setTimeout(resolveWait, 50));
  }
  return false;
}
async function getJson(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, body };
}
async function fetchAllHubNotes(base, filterQuery = '') {
  const notes = [];
  let before = '';
  for (let guard = 0; guard < 1000; guard += 1) {
    const parts = [];
    if (filterQuery) parts.push(filterQuery);
    parts.push('limit=60');
    if (before) parts.push(`before=${encodeURIComponent(before)}`);
    const query = parts.join('&');
    const { status, body } = await getJson(`${base}/api/team-hub/notes?${query}`);
    if (status !== 200 || !Array.isArray(body?.notes)) break;
    notes.push(...body.notes);
    if (!body.notesHasMore || !body.nextBefore || body.nextBefore === before) break;
    before = body.nextBefore;
  }
  return notes;
}

// Browser modules parse and have no duplicate top-level function declarations.
const modulePaths = ['tracker-rules.js', 'xlsx-builder.js', 'talk-filter-rules.js', 'core.js', 'avatars.js', 'talk.js', 'charts.js', 'tracker.js', 'tracker-dialog.js', 'horde.js', 'team-hub.js', 'bot-crew.js', 'fix-requests.js', 'workflows.js', 'watcher-inbox.js', 'room.js', 'boot.js'];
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
const duplicateTalkRuleOwners = modulePaths.filter(name => {
  if (name === 'talk-filter-rules.js') return false;
  const source = readFileSync(join(ROOT, 'tools', 'roundtable', name), 'utf8');
  return /\bfunction\s+(?:normalizeQuery|isFixRequestNote|isChatNote|isScreenshotNote|messageMatchesTalkType|messageMatchesTalkProject|projectTagMatches|projectForTag|projectLabel|hasActiveFilters)\b/.test(source);
});
check('browser modules do not duplicate shared Table talk filter rules', duplicateTalkRuleOwners.length === 0, JSON.stringify(duplicateTalkRuleOwners));
const serverTalkSource = readFileSync(join(ROOT, 'tools', 'agent-roundtable-server.mjs'), 'utf8');
check('server imports shared Table talk filter rules', serverTalkSource.includes("import talkFilterRules from './roundtable/talk-filter-rules.js'") && !/\bfunction\s+(?:teamHubNoteMatchesFilters|teamHubNoteProjectLabel|teamHubAppForTag|teamHubAppName)\b/.test(serverTalkSource));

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
  for (const rel of ['agent-roundtable-server.mjs', 'xlsx-export.mjs', 'roundtable-tracker.mjs', 'roundtable-media.mjs', 'roundtable-log.mjs', 'team-hub.mjs', 'team-hub-conversations.mjs', 'roundtable-fix-requests.mjs', 'roundtable-workflows.mjs', 'watch-fix-requests.mjs']) {
    cpSync(join(ROOT, 'tools', rel), join(tempRoot, 'tools', rel));
  }
  cpSync(join(ROOT, 'tools', 'roundtable'), join(tempRoot, 'tools', 'roundtable'), { recursive: true });
  for (const appId of ['act-managers', 'workforce', 'performance-review', 'team-hub']) {
    const from = join(ROOT, 'test-results', appId, 'roundtable');
    const to = join(tempRoot, 'test-results', appId, 'roundtable');
    cpSync(from, to, { recursive: true });
  }
  // The live server owns watcher state; the isolated copy must start clean.
  for (const name of ['fix-request-watch.lock', 'fix-request-watch.json', 'fix-request-inbox.jsonl', 'fix-request-inbox-read.json', 'fix-requests.json', 'workflows.json', 'conversation-savings.json', 'conversation-savings.json.tmp']) {
    rmSync(join(tempRoot, 'test-results', 'team-hub', 'roundtable', name), { force: true });
  }
  // Seed older Team Hub notes so the full history reaches Table talk beyond the newest 60.
  const seedFeedPath = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'feed.json');
  const seedFeed = JSON.parse(readFileSync(seedFeedPath, 'utf8'));
  const seededMessages = Array.isArray(seedFeed.messages) ? seedFeed.messages : [];
  // Ignore live project tags so the seeded tag counts stay fixed.
  seededMessages.forEach(message => { if (message && typeof message === 'object') delete message.project; });
  const archiveBase = Date.parse('2026-12-01T00:00:00.000Z');
  const seededProjects = { 10: 'Workforce Project', 11: 'case test tag', 12: 'Special Projects Lab', 13: 'Case Test Tag', 16: 'all', 17: 'team-hub' };
  for (let index = 1; index <= 70; index += 1) {
    const seededProject = seededProjects[index] || (index % 7 === 0 ? 'performance-review' : (index % 5 === 0 ? 'workforce' : ''));
    seededMessages.push({
      id: `hub-archive-${String(index).padStart(3, '0')}`,
      ts: new Date(archiveBase + index * 60000).toISOString(),
      from: 'Archive chat',
      role: 'History',
      session: 'chat-archive',
      ...(seededProject ? { project: seededProject } : {}),
      text: `Archived chat note ${index} for full Table talk history.`,
      source: 'team-hub'
    });
  }
  seededMessages.push({
    id: 'hub-archive-000',
    ts: new Date(archiveBase - 60000).toISOString(),
    from: 'Early Sender',
    role: 'History',
    session: 'chat-archive',
    text: 'Old-only sender note for the filter list.',
    source: 'team-hub'
  });
  writeFileSync(seedFeedPath, `${JSON.stringify({ ...seedFeed, schema: 1, updatedAt: new Date().toISOString(), messages: seededMessages }, null, 2)}\n`);
  // Conversation savings and fix-request auto-queue unit rules.
  {
    const conversationUnitFile = join(tempRoot, 'conversation-unit.json');
    const convBase = Date.parse('2026-12-15T10:00:00.000Z');
    const unitEvent = (offsetMs, extra = {}) => recordConversationWork(conversationUnitFile, {
      session: 'chat-unit', label: 'Unit chat', role: 'QA', at: convBase + offsetMs, ...extra
    });
    const unitFirst = unitEvent(0);
    const unitCapped = unitEvent(7 * 60 * 1000);
    const unitWaiting = unitEvent(8 * 60 * 1000, { working: false });
    const unitResumed = unitEvent(18 * 60 * 1000);
    const unitAfterResume = unitEvent(20 * 60 * 1000);
    const unitWatcher = recordConversationWork(conversationUnitFile, {
      session: 'buffy-watch', label: 'Round-table watch', role: 'Watcher', from: 'Watcher', at: convBase + 21 * 60 * 1000
    });
    const unitDay = localDateKey(new Date(convBase + 20 * 60 * 1000));
    const unitSummary = summarizeConversationSavings(conversationUnitFile, { todayKey: unitDay });
    check('conversation savings cap working time, pause while waiting and skip watcher sessions', unitFirst?.activeMs === 0 && unitCapped?.activeMs === CONVERSATION_WINDOW_MS && unitWaiting?.activeMs === CONVERSATION_WINDOW_MS && unitResumed?.activeMs === CONVERSATION_WINDOW_MS && unitAfterResume?.activeMs === CONVERSATION_WINDOW_MS + 120000 && unitWatcher === null && unitSummary.conversations.length === 1 && unitSummary.conversations[0]?.id === 'chat-unit' && !unitSummary.conversations.some(item => item.id === 'buffy-watch') && unitSummary.conversations[0]?.days?.[unitDay] === 420000 && unitSummary.totals.hoursSaved === 0.12 && unitSummary.totals.costSavings === 6 && unitSummary.today.hoursSaved === 0.12 && unitSummary.today.costSavings === 6, JSON.stringify({ unitFirst, unitCapped, unitWaiting, unitResumed, unitAfterResume, unitSummary }));

    const requeueUnitFile = join(tempRoot, 'fix-requeue-unit.json');
    const requeueNow = Date.now();
    writeFileSync(requeueUnitFile, JSON.stringify({ schema: 1, requests: [
      { id: 'unit-stale', ts: new Date(requeueNow - 3 * 60 * 60 * 1000).toISOString(), updatedAt: new Date(requeueNow - 40 * 60 * 1000).toISOString(), severity: 'high', title: 'Stale claim', status: 'in_progress', claimedBy: 'Old agent', claimedAt: new Date(requeueNow - 40 * 60 * 1000).toISOString() },
      { id: 'unit-fresh', ts: new Date(requeueNow - 20 * 60 * 1000).toISOString(), updatedAt: new Date(requeueNow - 5 * 60 * 1000).toISOString(), severity: 'medium', title: 'Fresh claim', status: 'in_progress', claimedBy: 'Active agent', claimedAt: new Date(requeueNow - 5 * 60 * 1000).toISOString() },
      { id: 'unit-waiting', ts: new Date(requeueNow - 10 * 60 * 1000).toISOString(), updatedAt: new Date(requeueNow - 10 * 60 * 1000).toISOString(), severity: 'low', title: 'Waiting alias', status: 'waiting' }
    ] }));
    const requeuedUnit = fixRequestsState(requeueUnitFile, '', requeueNow);
    const unitStale = requeuedUnit.requests.find(item => item.id === 'unit-stale');
    const unitFresh = requeuedUnit.requests.find(item => item.id === 'unit-fresh');
    const unitAlias = requeuedUnit.requests.find(item => item.id === 'unit-waiting');
    check('waiting statuses map to the open queue and stale claims requeue while fresh claims stay in progress', normalizeFixStatus('waiting') === 'open' && normalizeFixStatus('queued') === 'open' && normalizeFixStatus('pending') === 'open' && normalizeFixStatus('stale') === 'open' && unitStale?.status === 'open' && unitStale?.claimedBy === '' && unitStale?.claimedAt === null && typeof unitStale?.requeuedAt === 'string' && /stale/i.test(unitStale?.requeueReason || '') && unitFresh?.status === 'in_progress' && unitFresh?.claimedBy === 'Active agent' && unitAlias?.status === 'open' && requeuedUnit.counts.open === 2 && requeuedUnit.counts.inProgress === 1, JSON.stringify({ unitStale, unitFresh, unitAlias, counts: requeuedUnit.counts }));
  }
  // Tracker reminder unit rules: match projects, flag missing or stale today entries, attach to workflows.
  {
    const reminderApps = [
      { id: 'workforce', name: 'Workforce Project', tracker: { days: {} } },
      { id: 'act-managers', name: 'ACT + Manager Console', tracker: { days: {} } },
      { id: 'performance-review', name: 'Performance Review Portal', tracker: { days: {} } }
    ];
    const reminderRequests = [
      { id: 'fix-rem-1', status: 'done', title: 'Workforce fix', app: 'Workforce', completedAt: '2026-12-30T12:00:00' },
      { id: 'fix-rem-2', status: 'done', title: 'Portal fix', app: 'Portal', completedAt: '2026-12-30T12:05:00' },
      { id: 'fix-rem-3', status: 'done', title: 'Round table work', app: 'Round table', completedAt: '2026-12-30T12:10:00' },
      { id: 'fix-rem-4', status: 'open', title: 'Workforce open', app: 'Workforce', completedAt: null }
    ];
    const remindersMissing = buildTrackerReminders({ requests: reminderRequests, apps: reminderApps, todayKey: '2026-12-30' });
    check('tracker reminder matches projects by linked id, name or alias and skips unmatched or open requests',
      matchTrackerProject({ app: 'ACT' }, reminderApps)?.id === 'act-managers'
      && matchTrackerProject({ app: 'Performance Review Portal' }, reminderApps)?.id === 'performance-review'
      && matchTrackerProject({ app: 'Round table', projectId: 'workforce', title: 'Portal note' }, reminderApps)?.id === 'workforce'
      && matchTrackerProject({ app: 'Round table', title: 'Round table update' }, reminderApps) === null
      && remindersMissing.has('fix-rem-1') && remindersMissing.get('fix-rem-1')?.appId === 'workforce'
      && remindersMissing.get('fix-rem-1')?.appName === 'Workforce Project' && remindersMissing.get('fix-rem-1')?.reason === 'missing'
      && remindersMissing.get('fix-rem-2')?.appId === 'performance-review'
      && !remindersMissing.has('fix-rem-3') && !remindersMissing.has('fix-rem-4'),
      JSON.stringify([...remindersMissing.values()]));
    const reminderAppsSaved = reminderApps.map(app => {
      if (app.id === 'workforce') return { ...app, tracker: { days: { '2026-12-30': { work: 2, notes: 'Finished', updatedAt: '2026-12-30T12:30:00' } } } };
      if (app.id === 'performance-review') return { ...app, tracker: { days: { '2026-12-30': { work: 1, notes: 'Earlier', updatedAt: '2026-12-30T09:00:00' } } } };
      return app;
    });
    const remindersSaved = buildTrackerReminders({ requests: reminderRequests, apps: reminderAppsSaved, todayKey: '2026-12-30' });
    const attached = attachTrackerReminders({
      id: 'workflows', counts: { total: 2 },
      workflows: [
        { id: 'wf-rem-1', requestId: 'fix-rem-1', status: 'done' },
        { id: 'wf-rem-2', requestId: 'fix-rem-2', status: 'done' }
      ]
    }, { requests: reminderRequests, apps: reminderAppsSaved, todayKey: '2026-12-30' });
    check('tracker reminder clears after today\'s entry is saved and stays for a stale entry',
      !remindersSaved.has('fix-rem-1') && remindersSaved.get('fix-rem-2')?.reason === 'stale'
      && remindersSaved.get('fix-rem-2')?.message.includes('before this fix was marked done')
      && remindersSaved.get('fix-rem-2')?.message.includes('Performance Review Portal'),
      JSON.stringify([...remindersSaved.values()]));
    check('tracker reminders attach to workflow state and per-workflow items',
      attached.trackerReminders?.count === 1 && attached.trackerReminders?.reminders?.[0]?.requestId === 'fix-rem-2'
      && attached.workflows?.[0]?.trackerReminder === null && attached.workflows?.[1]?.trackerReminder?.requestId === 'fix-rem-2',
      JSON.stringify({ reminders: attached.trackerReminders, workflows: attached.workflows.map(item => item.trackerReminder) }));
    const usageApps = [
      { id: 'workforce', name: 'Workforce Project', tracker: { days: {} } },
      { id: 'performance-review', name: 'Performance Review Portal', tracker: { days: {} } },
      { id: 'act-managers', name: 'ACT + Manager Console', tracker: { days: {} } },
      { id: 'bevlytiq-sales-hub', name: 'BevLytiq Sales Hub', tracker: { days: {} } }
    ];
    const usageState = attachWorkflowSummary({
      id: 'workflows',
      workflows: [
        { id: 'wf-use-1', app: 'Workforce', title: 'Workforce fix', updatedAt: '2026-12-30T10:00:00' },
        { id: 'wf-use-2', app: 'Portal', title: 'Portal old fix', updatedAt: '2026-12-22T10:00:00' },
        { id: 'wf-use-3', app: 'Round table', title: 'Round table work', updatedAt: '2026-12-29T10:00:00' },
        { id: 'wf-use-4', app: 'ACT', title: 'ACT old fix', updatedAt: '2026-12-01T10:00:00' }
      ]
    }, { apps: usageApps, now: new Date('2026-12-30T12:00:00') });
    const usageSummary = usageState.usageSummary || {};
    check('workflow usage summary counts this week and lists projects with no workflow',
      usageSummary.weekStart === '2026-12-28' && usageSummary.weekEnd === '2027-01-03'
      && usageSummary.usedThisWeek === 2 && usageSummary.projectWorkflowsThisWeek === 1 && usageSummary.internalWorkflowsThisWeek === 1 && usageSummary.totalWorkflows === 4
      && usageSummary.withoutCount === 1 && usageSummary.projectsWithoutWorkflow?.length === 1
      && usageSummary.projectsWithoutWorkflow[0]?.id === 'bevlytiq-sales-hub'
      && usageSummary.projectsWithoutWorkflow[0]?.name === 'BevLytiq Sales Hub'
      && usageSummary.projectsWithWorkflow?.map(item => item.id).join(',') === 'workforce,performance-review,act-managers'
      && usageSummary.withoutActivityCount === 3
      && usageSummary.projectsWithoutActivityThisWeek?.map(item => item.id).join(',') === 'performance-review,act-managers,bevlytiq-sales-hub',
      JSON.stringify(usageSummary));
    const linkedUsageSummary = attachWorkflowSummary({
      id: 'workflows',
      workflows: [
        { id: 'wf-link-1', app: 'Round table', projectId: 'workforce', title: 'Mentions ACT', updatedAt: '2026-12-30T11:00:00' },
        { id: 'wf-link-2', app: 'Round table', title: 'Internal work', updatedAt: '2026-12-30T11:05:00' }
      ]
    }, { apps: usageApps, now: new Date('2026-12-30T12:00:00') }).usageSummary || {};
    check('workflow summary uses linked project ids before app names',
      linkedUsageSummary.usedThisWeek === 2
      && linkedUsageSummary.projectWorkflowsThisWeek === 1
      && linkedUsageSummary.internalWorkflowsThisWeek === 1
      && linkedUsageSummary.usedProjectIds?.join(',') === 'workforce'
      && linkedUsageSummary.withoutActivityCount === 3,
      JSON.stringify(linkedUsageSummary));
  }
  scratchDir = join(tempRoot, 'test-results', scratchId);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [join(tempRoot, 'tools', 'agent-roundtable-server.mjs'), '--port', String(port)], { cwd: tempRoot, stdio: ['ignore', 'pipe', 'pipe'] });
  let serverErrors = '';
  let serverStdout = '';
  server.stdout.on('data', chunk => { serverStdout += chunk.toString(); });
  server.stderr.on('data', chunk => { serverErrors += chunk.toString(); });
  await waitForHealth(base);
  const runCli = (...cliArgs) => spawnSync(process.execPath, [join(tempRoot, 'tools', 'team-hub.mjs'), ...cliArgs], { cwd: tempRoot, encoding: 'utf8' });
  const health = await getJson(`${base}/api/health`);
  check('server health endpoint', health.body.ok === true && health.body.fixRequestWatcher === true, JSON.stringify(health.body));

  // API state, history, assets, and export.
  const stateResponse = await getJson(`${base}/api/state`);
  const state = stateResponse.body;
  check('state has three apps and count', stateResponse.status === 200 && state.appCount === 3 && state.apps.length === 3);
  for (const app of state.apps) {
    check(`history summary matches tracker for ${app.id}`, JSON.stringify(app.history) === JSON.stringify(summarizeHistory(app.tracker)));
  }
  const expectedCombined = combineTrackers(state.apps.map(app => ({ id: app.id, name: app.name, tracker: app.tracker })));
  check('state combined tracker uses shared rules', JSON.stringify(state.tracker) === JSON.stringify(expectedCombined));
  const safeNumber = value => { const number = Number(value); return Number.isFinite(number) && number > 0 ? number : 0; };
  const round2 = value => Math.round(safeNumber(value) * 100) / 100;
  const fmtCount = value => Math.round(safeNumber(value)).toLocaleString('en-US');
  const fmtHours = value => `${safeNumber(value).toLocaleString('en-US', { maximumFractionDigits: 2 })} h`;
  const fmtMoney = value => safeNumber(value).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: safeNumber(value) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const nowDate = new Date();
  const monthPrefix = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
  const sumTrackerDays = (tracker, prefix = '') => {
    const totals = { days: 0, work: 0, bugFixes: 0, aiIntegrations: 0, checks: 0, hoursSaved: 0, costSavings: 0 };
    for (const [key, entry] of Object.entries(tracker?.days || {})) {
      if (prefix && !key.startsWith(prefix)) continue;
      totals.days += 1;
      for (const field of ['work', 'bugFixes', 'aiIntegrations', 'checks', 'hoursSaved', 'costSavings']) totals[field] += safeNumber(entry?.[field]);
    }
    for (const field of ['work', 'bugFixes', 'aiIntegrations', 'checks', 'hoursSaved', 'costSavings']) totals[field] = round2(totals[field]);
    return totals;
  };
  const monthTotals = sumTrackerDays(state.tracker, monthPrefix);
  const decMonthTotals = sumTrackerDays(state.tracker, '2026-12');
  const allTotals = sumTrackerDays(state.tracker);
  const allTracker = await getJson(`${base}/api/tracker?app=all`);
  check('tracker API returns combined tracker and history', JSON.stringify(allTracker.body.tracker) === JSON.stringify(expectedCombined) && allTracker.body.history.length === 3);
  const assets = ['tracker-rules.js', 'xlsx-builder.js', 'talk-filter-rules.js', 'core.js', 'avatars.js', 'talk.js', 'charts.js', 'tracker.js', 'tracker-dialog.js', 'horde.js', 'team-hub.js', 'bot-crew.js', 'fix-requests.js', 'workflows.js', 'watcher-inbox.js', 'room.js', 'boot.js', 'roundtable.css'];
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

  // Shared Team Hub: exclusion from apps, live stats, notes, presence and CLI.
  {
    const hub = state.teamHub;
    const metricKeys = ['work', 'bugFixes', 'aiIntegrations', 'checks', 'hoursSaved', 'costSavings'];
    const metricsTotal = (rows) => {
      const totals = Object.fromEntries(metricKeys.map(key => [key, 0]));
      for (const entry of rows) for (const key of metricKeys) totals[key] += Number(entry?.[key]) || 0;
      for (const key of metricKeys) totals[key] = Math.round(totals[key] * 100) / 100;
      return totals;
    };
    const todayDate = new Date();
    const todayKey = `${todayDate.getFullYear()}-${String(todayDate.getMonth() + 1).padStart(2, '0')}-${String(todayDate.getDate()).padStart(2, '0')}`;
    const expectedAllTotals = metricsTotal(state.apps.flatMap(app => Object.values(app.tracker.days || {})));
    const expectedTodayTotals = metricsTotal(state.apps.map(app => app.tracker.days?.[todayKey]).filter(Boolean));
    check('team hub is excluded from apps and exposes live shared totals', stateResponse.status === 200 && state.apps.every(app => app.id !== 'team-hub') && hub?.id === 'team-hub' && hub?.stats?.todayKey === todayKey && metricKeys.every(key => hub.stats.totals[key] === expectedAllTotals[key] && hub.stats.today[key] === expectedTodayTotals[key]) && hub.stats.apps.length === 3 && hub.stats.apps.every(item => state.apps.some(app => app.id === item.id && app.name === item.name)), JSON.stringify({ totals: hub?.stats?.totals, expectedAllTotals, today: hub?.stats?.today }));
    const fullHub = (await getJson(`${base}/api/team-hub`)).body;
    const allHubFeedNotes = await fetchAllHubNotes(base);
    const seedHubNote = allHubFeedNotes.find(note => note.id === 'hub-seed-1');
    check('team hub starts with the shared seed note and a valid session list', Boolean(seedHubNote?.text?.includes('Team Hub is live')) && hub?.noteCount >= 1 && Array.isArray(hub?.sessions) && hub.sessions.every(session => typeof session.id === 'string') && typeof hub?.updatedAt === 'string', JSON.stringify({ seedHubNote, sessions: hub?.sessions }));
    const hubStateNotes = hub?.notes || [];
    const hubApiNotes = fullHub?.notes || [];
    const stateNewestMatches = hubStateNotes.length === 60 && allHubFeedNotes.length === hub.noteCount && hubStateNotes.every((note, index) => note.id === allHubFeedNotes[index]?.id) && !hubStateNotes.some(note => note.id === 'hub-archive-001') && allHubFeedNotes.some(note => note.id === 'hub-archive-001');
    check('team hub state sends the newest 60 notes while the hub API keeps full history', hub?.noteCount === allHubFeedNotes.length && hub.noteCount > 60 && hubStateNotes.length === 60 && hub.notesLimit === 60 && hub.notesHasMore === true && stateNewestMatches && hub.senders?.includes('Early Sender') && hub.senders?.includes('Archive chat') && hubApiNotes.length === fullHub.noteCount && fullHub.noteCount === hub.noteCount && fullHub.notesHasMore === false && hubApiNotes[0]?.id === hubStateNotes[0]?.id && hubApiNotes[hubApiNotes.length - 1]?.id === 'hub-archive-000' && new Set(allHubFeedNotes.map(note => note.id)).size === allHubFeedNotes.length, JSON.stringify({ stateNotes: hubStateNotes.length, noteCount: hub?.noteCount, apiNotes: hubApiNotes.length, totalFetched: allHubFeedNotes.length, senders: hub?.senders?.length }));
    const olderPage = await getJson(`${base}/api/team-hub/notes?before=${encodeURIComponent(hubStateNotes[hubStateNotes.length - 1].id)}&limit=20`);
    const olderPageNotes = olderPage.body?.notes || [];
    check('team hub notes endpoint pages older notes from a cursor', olderPage.status === 200 && olderPageNotes.length === 20 && olderPage.body.noteCount === hub.noteCount && olderPage.body.matchCount === hub.noteCount && olderPage.body.notesHasMore === true && olderPage.body.nextBefore === olderPageNotes[19]?.id && olderPageNotes.every(note => !hubStateNotes.some(item => item.id === note.id)) && olderPageNotes.every((note, index, list) => index === 0 || Date.parse(list[index - 1].ts) >= Date.parse(note.ts)) && (await getJson(`${base}/api/team-hub/notes?limit=bad`)).status === 400 && (await getJson(`${base}/api/team-hub/notes?limit=61`)).status === 400, JSON.stringify({ status: olderPage.status, count: olderPageNotes.length, hasMore: olderPage.body?.notesHasMore, nextBefore: olderPage.body?.nextBefore }));
    const tagFilterPage = await getJson(`${base}/api/team-hub/notes?tag=${encodeURIComponent('special projects lab')}`);
    const searchFilterPage = await getJson(`${base}/api/team-hub/notes?q=${encodeURIComponent('archived chat note 70')}`);
    const combinedFilterPage = await getJson(`${base}/api/team-hub/notes?tag=${encodeURIComponent('special projects lab')}&sender=${encodeURIComponent('archive chat')}&type=chat&q=${encodeURIComponent('archive chat note 12')}`);
    const tagFilterNotes = tagFilterPage.body?.notes || [];
    const searchFilterNotes = searchFilterPage.body?.notes || [];
    const combinedFilterNotes = combinedFilterPage.body?.notes || [];
    check('Team Hub notes endpoint filters by custom tag, search and combined filters', tagFilterPage.status === 200 && tagFilterNotes.length === 1 && tagFilterNotes[0]?.id === 'hub-archive-012' && tagFilterPage.body.noteCount === hub.noteCount && tagFilterPage.body.matchCount === 1 && tagFilterPage.body.notesHasMore === false && searchFilterPage.status === 200 && searchFilterNotes.length === 1 && searchFilterNotes[0]?.id === 'hub-archive-070' && searchFilterPage.body.matchCount === 1 && searchFilterPage.body.notesHasMore === false && combinedFilterPage.status === 200 && combinedFilterNotes.length === 1 && combinedFilterNotes[0]?.id === 'hub-archive-012' && combinedFilterPage.body.matchCount === 1 && combinedFilterPage.body.notesHasMore === false, JSON.stringify({ tag: tagFilterNotes.map(note => note.id), search: searchFilterNotes.map(note => note.id), combined: combinedFilterNotes.map(note => note.id) }));
    const senderPageOne = await getJson(`${base}/api/team-hub/notes?sender=${encodeURIComponent('archive chat')}&limit=20`);
    const senderPageTwo = await getJson(`${base}/api/team-hub/notes?sender=${encodeURIComponent('archive chat')}&limit=20&before=${encodeURIComponent(senderPageOne.body?.nextBefore || '')}`);
    const senderOne = senderPageOne.body?.notes || [];
    const senderTwo = senderPageTwo.body?.notes || [];
    const senderAll = (fullHub.notes || []).filter(note => String(note.from || '').trim().toLowerCase() === 'archive chat');
    const scopePage = await getJson(`${base}/api/team-hub/notes?scope=workforce&sender=${encodeURIComponent('archive chat')}&limit=60`);
    const scopeNotes = scopePage.body?.notes || [];
    const scopeAll = senderAll.filter(note => !note.project || ['workforce', 'workforce project'].includes(String(note.project).trim().toLowerCase()));
    const scopeExpected = Math.min(60, scopeAll.length);
    const badTypePage = await getJson(`${base}/api/team-hub/notes?type=bad`);
    check('Team Hub notes endpoint pages filtered sender and scope results and rejects bad types', senderPageOne.status === 200 && senderOne.length === 20 && senderPageOne.body.noteCount === hub.noteCount && senderPageOne.body.matchCount === senderAll.length && senderPageOne.body.notesHasMore === true && senderOne.every(note => note.from === 'Archive chat') && senderPageTwo.status === 200 && senderTwo.length === 20 && senderPageTwo.body.matchCount === senderAll.length && senderTwo.every(note => note.from === 'Archive chat') && senderTwo.every(note => !senderOne.some(first => first.id === note.id)) && senderPageTwo.body.nextBefore === senderTwo[19]?.id && scopePage.status === 200 && scopeNotes.length === scopeExpected && scopeExpected > 0 && scopePage.body.matchCount === scopeAll.length && scopeNotes.every(note => !note.project || ['workforce', 'workforce project'].includes(String(note.project).trim().toLowerCase())) && badTypePage.status === 400, JSON.stringify({ senderPageOne: senderOne.length, senderPageTwo: senderTwo.length, senderMatchCount: senderPageOne.body.matchCount, scope: scopeNotes.length, scopeMatchCount: scopePage.body.matchCount, scopeExpected, badType: badTypePage.status }));

    const notePost = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', from: 'Horde', role: 'QA', text: 'Team Hub API check <b>live</b> <script>window.__hubApiXss=1</script>', session: 'check-chat' }) });
    check('team hub API posts and sanitizes a shared note', notePost.status === 201 && notePost.body.ok === true && notePost.body.entry?.from === 'Horde' && notePost.body.entry?.role === 'QA' && notePost.body.entry?.session === 'check-chat' && notePost.body.entry?.text === 'Team Hub API check live' && notePost.body.teamHub?.notes?.[0]?.id === notePost.body.entry.id, JSON.stringify({ status: notePost.status, entry: notePost.body.entry }));
    const feedPath = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'feed.json');
    const logPath = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'live-log.jsonl');
    const savedFeed = JSON.parse(readFileSync(feedPath, 'utf8'));
    const stateAfterNote = (await getJson(`${base}/api/state`)).body.teamHub;
    check('team hub note is newest first in state, feed file and live log', stateAfterNote.notes[0]?.id === notePost.body.entry.id && stateAfterNote.notes[0]?.text === 'Team Hub API check live' && savedFeed.messages[0]?.id === notePost.body.entry.id && readFileSync(logPath, 'utf8').includes(notePost.body.entry.id) && (await getJson(`${base}/api/team-hub`)).body.notes[0]?.id === notePost.body.entry.id, JSON.stringify({ first: stateAfterNote.notes[0] }));
    const emptyNote = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', text: '   ' }) });
    const badType = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'mystery', text: 'x' }) });
    const malformed = await fetch(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
    check('team hub API rejects empty notes, unknown types and bad JSON', emptyNote.status === 400 && badType.status === 400 && malformed.status === 400, JSON.stringify({ empty: emptyNote.status, badType: badType.status, malformed: malformed.status }));

    const presencePost = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'presence', id: 'chat-check', label: 'Check chat', role: 'QA', status: 'reviewing', summary: 'Testing team hub' }) });
    const sessionsAfterPresence = (await getJson(`${base}/api/state`)).body.teamHub.sessions;
    check('team hub API registers and returns an active session', presencePost.status === 200 && presencePost.body.ok === true && presencePost.body.session?.id === 'chat-check' && presencePost.body.session?.active === true && presencePost.body.session?.stale === false && sessionsAfterPresence.some(item => item.id === 'chat-check' && item.label === 'Check chat' && item.role === 'QA' && item.status === 'reviewing' && item.summary === 'Testing team hub' && item.active === true), JSON.stringify({ presence: presencePost.body.session, sessions: sessionsAfterPresence }));
    const sessionsPath = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'sessions.json');
    const currentSessions = JSON.parse(readFileSync(sessionsPath, 'utf8')).sessions;
    writeFileSync(sessionsPath, JSON.stringify({ schema: 1, updatedAt: new Date().toISOString(), sessions: [...currentSessions.filter(item => item.id !== 'chat-old'), { id: 'chat-old', label: 'Old chat', role: 'UX', status: 'active', summary: 'Left open', updatedAt: '2020-01-01T00:00:00.000Z' }] }));
    const staleSession = (await getJson(`${base}/api/state`)).body.teamHub.sessions.find(item => item.id === 'chat-old');
    check('team hub marks sessions older than five minutes as recent', staleSession?.active === false && staleSession?.stale === true && staleSession?.label === 'Old chat', JSON.stringify(staleSession));
    const leaveOld = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'presence', id: 'chat-old', status: 'left' }) });
    check('team hub API leave removes a session', leaveOld.status === 200 && leaveOld.body.left === true && !leaveOld.body.teamHub.sessions.some(item => item.id === 'chat-old'), JSON.stringify(leaveOld.body.session));

    const cliPost = runCli('post', '--from', 'UI Agent', '--role', 'UX', '--text', 'CLI note live', '--session', 'chat-cli', '--project', 'workforce');
    let cliEntry = {};
    try { cliEntry = JSON.parse(cliPost.stdout); } catch { cliEntry = {}; }
    const cliNoteState = (await getJson(`${base}/api/team-hub`)).body;
    check('team hub CLI posts a note with an optional project tag that appears newest first in state', cliPost.status === 0 && cliEntry.from === 'UI Agent' && cliEntry.role === 'UX' && cliEntry.project === 'workforce' && cliEntry.text === 'CLI note live' && cliEntry.session === 'chat-cli' && cliNoteState.notes[0]?.id === cliEntry.id && cliNoteState.notes[0]?.project === 'workforce' && cliNoteState.notes[0]?.text === 'CLI note live', JSON.stringify({ status: cliPost.status, stderr: cliPost.stderr, cliEntry, first: cliNoteState.notes[0] }));
    const cliPresence = runCli('presence', '--id', 'chat-cli', '--label', 'CLI chat', '--role', 'UX', '--status', 'active', '--summary', 'CLI check');
    const cliHubSessions = (await getJson(`${base}/api/state`)).body.teamHub.sessions;
    check('team hub CLI registers an active session', cliPresence.status === 0 && cliHubSessions.some(item => item.id === 'chat-cli' && item.label === 'CLI chat' && item.role === 'UX' && item.summary === 'CLI check' && item.active === true), JSON.stringify({ status: cliPresence.status, stderr: cliPresence.stderr, sessions: cliHubSessions }));
    const cliStatus = runCli('status');
    let cliStatusJson = {};
    try { cliStatusJson = JSON.parse(cliStatus.stdout); } catch { cliStatusJson = {}; }
    check('team hub CLI status reports notes, sessions and live totals', cliStatus.status === 0 && cliStatusJson.noteCount >= 3 && cliStatusJson.notes?.[0]?.text === 'CLI note live' && cliStatusJson.notes?.[0]?.project === 'workforce' && cliStatusJson.sessions?.some(item => item.id === 'chat-cli' && item.active) && cliStatusJson.sessions?.some(item => item.id === 'chat-check' && item.active) && metricKeys.every(key => cliStatusJson.stats?.totals?.[key] === expectedAllTotals[key]), JSON.stringify({ status: cliStatus.status, stderr: cliStatus.stderr, noteCount: cliStatusJson.noteCount, sessions: cliStatusJson.sessions, totals: cliStatusJson.stats?.totals }));
    const cliLeave = runCli('leave', '--id', 'chat-cli');
    const afterCliLeave = (await getJson(`${base}/api/team-hub`)).body.sessions;
    check('team hub CLI leave removes the session from state', cliLeave.status === 0 && !afterCliLeave.some(item => item.id === 'chat-cli') && afterCliLeave.some(item => item.id === 'chat-check'), JSON.stringify({ status: cliLeave.status, sessions: afterCliLeave.map(item => item.id) }));

    const waitingPresence = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'presence', id: 'chat-wait-test', label: 'Waiting chat', role: 'QA', status: 'waiting', summary: 'Waiting on input' }) });
    const waitingState = (await getJson(`${base}/api/team-hub`)).body.sessions.find(item => item.id === 'chat-wait-test');
    check('team hub keeps waiting sessions visible but not active', waitingPresence.status === 200 && waitingPresence.body.session?.status === 'waiting' && waitingPresence.body.session?.active === false && waitingPresence.body.session?.working === false && waitingPresence.body.session?.stale === false && waitingState?.status === 'waiting' && waitingState?.active === false && waitingState?.stale === false, JSON.stringify({ response: waitingPresence.body.session, listed: waitingState }));
    await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'presence', id: 'chat-wait-test', status: 'left' }) });

    const cliWaiting = runCli('presence', '--id', 'chat-cli-wait', '--label', 'CLI waiting', '--role', 'QA', '--status', 'waiting', '--summary', 'Waiting in CLI');
    let cliWaitingJson = {};
    try { cliWaitingJson = JSON.parse(cliWaiting.stdout); } catch { cliWaitingJson = {}; }
    const cliWaitingState = (await getJson(`${base}/api/team-hub`)).body.sessions.find(item => item.id === 'chat-cli-wait');
    check('team hub CLI waiting presence is not active', cliWaiting.status === 0 && cliWaitingJson.session?.status === 'waiting' && cliWaitingJson.session?.active === false && cliWaitingJson.session?.working === false && cliWaitingState?.status === 'waiting' && cliWaitingState?.active === false, JSON.stringify({ status: cliWaiting.status, stderr: cliWaiting.stderr, response: cliWaitingJson.session, listed: cliWaitingState }));
    runCli('leave', '--id', 'chat-cli-wait');

    // Conversation savings update as work happens for all conversations.
    const savingsPath = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'conversation-savings.json');
    const savingsNow = Date.now();
    const savingsToday = localDateKey(new Date(savingsNow));
    const seedSavings = (id, label, role) => ({
      id, label, role, activeMs: 0,
      lastAt: new Date(savingsNow - 10 * 60 * 1000).toISOString(), lastWorking: true,
      days: {}, updatedAt: new Date(savingsNow - 10 * 60 * 1000).toISOString()
    });
    writeFileSync(savingsPath, `${JSON.stringify({ schema: 1, updatedAt: new Date(savingsNow).toISOString(), conversations: { 'chat-check': seedSavings('chat-check', 'Check chat', 'QA') } }, null, 2)}\n`);
    const savingsPost = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', from: 'Savings Bot', role: 'QA', text: 'Savings accrual check', session: 'chat-check' }) });
    const savingsLedger = JSON.parse(readFileSync(savingsPath, 'utf8'));
    const savingsHub = savingsPost.body.teamHub;
    const savingsSession = savingsHub?.sessions?.find(item => item.id === 'chat-check');
    check('conversation savings accrue capped working time and return live hub totals', savingsPost.status === 201 && savingsLedger.conversations?.['chat-check']?.activeMs === CONVERSATION_WINDOW_MS && savingsLedger.conversations?.['chat-check']?.days?.[savingsToday] === CONVERSATION_WINDOW_MS && savingsHub?.stats?.conversationSavings?.totals?.hoursSaved === 0.08 && savingsHub?.stats?.conversationSavings?.totals?.costSavings === 4 && savingsHub?.stats?.conversationSavings?.count === 1 && savingsHub?.stats?.totals?.hoursSaved === round2(expectedAllTotals.hoursSaved + 0.08) && savingsHub?.stats?.totals?.costSavings === round2(expectedAllTotals.costSavings + 4) && savingsHub?.stats?.today?.costSavings === round2(expectedTodayTotals.costSavings + 4) && savingsSession?.costSavings === 4 && savingsSession?.hoursSaved === 0.08 && savingsSession?.active === true, JSON.stringify({ ledger: savingsLedger.conversations?.['chat-check'], conversationSavings: savingsHub?.stats?.conversationSavings?.totals, totals: savingsHub?.stats?.totals, session: savingsSession }));

    const secondConversation = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', from: 'Second Chat', role: 'UX', text: 'First update from another chat', session: 'chat-second' }) });
    const ledgerSecond = JSON.parse(readFileSync(savingsPath, 'utf8'));
    check('every conversation joins the savings ledger while the first update starts its clock at zero', secondConversation.status === 201 && ledgerSecond.conversations?.['chat-second']?.activeMs === 0 && ledgerSecond.conversations?.['chat-second']?.lastWorking === true && secondConversation.body.teamHub?.stats?.conversationSavings?.count === 2 && secondConversation.body.teamHub?.stats?.conversationSavings?.totals?.costSavings === 4, JSON.stringify({ entry: ledgerSecond.conversations?.['chat-second'], conversationSavings: secondConversation.body.teamHub?.stats?.conversationSavings?.totals, count: secondConversation.body.teamHub?.stats?.conversationSavings?.count }));

    const watcherSavings = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', from: 'Round-table watcher', role: 'Watcher', text: 'Routine watcher savings exclusion check', session: 'buffy-watch' }) });
    const ledgerWatcher = JSON.parse(readFileSync(savingsPath, 'utf8'));
    check('watcher notes are excluded from conversation savings', watcherSavings.status === 201 && !ledgerWatcher.conversations?.['buffy-watch'] && watcherSavings.body.teamHub?.stats?.conversationSavings?.count === 2 && watcherSavings.body.teamHub?.stats?.conversationSavings?.totals?.hoursSaved === 0.08 && watcherSavings.body.teamHub?.stats?.conversationSavings?.totals?.costSavings === 4, JSON.stringify({ ledgerKeys: Object.keys(ledgerWatcher.conversations || {}), conversationSavings: watcherSavings.body.teamHub?.stats?.conversationSavings }));

    const cliSavingsLedger = JSON.parse(readFileSync(savingsPath, 'utf8'));
    cliSavingsLedger.conversations['chat-cli-savings'] = seedSavings('chat-cli-savings', 'CLI savings chat', 'QA');
    writeFileSync(savingsPath, `${JSON.stringify(cliSavingsLedger, null, 2)}\n`);
    const cliSavingsPost = runCli('post', '--from', 'CLI Savings', '--role', 'QA', '--text', 'CLI savings accrual check', '--session', 'chat-cli-savings');
    const ledgerAfterCliPost = JSON.parse(readFileSync(savingsPath, 'utf8'));
    check('Team Hub CLI post accrues conversation savings in the shared ledger', cliSavingsPost.status === 0 && ledgerAfterCliPost.conversations?.['chat-cli-savings']?.activeMs === CONVERSATION_WINDOW_MS && ledgerAfterCliPost.conversations?.['chat-cli-savings']?.days?.[savingsToday] === CONVERSATION_WINDOW_MS, JSON.stringify({ status: cliSavingsPost.status, stderr: cliSavingsPost.stderr, entry: ledgerAfterCliPost.conversations?.['chat-cli-savings'] }));
    const cliSavingsStatus = runCli('status');
    let cliSavingsStatusJson = {};
    try { cliSavingsStatusJson = JSON.parse(cliSavingsStatus.stdout); } catch { cliSavingsStatusJson = {}; }
    const cliSavingsHub = (await getJson(`${base}/api/team-hub`)).body;
    const expectedConvHours = round2((2 * CONVERSATION_WINDOW_MS) / 3600000);
    const expectedConvCost = round2(expectedConvHours * 50);
    const cliSavingsSession = cliSavingsStatusJson.sessions?.find(item => item.id === 'chat-check');
    check('Team Hub CLI status includes conversation savings for every conversation and matches the server', cliSavingsStatus.status === 0 && cliSavingsStatusJson.stats?.conversationSavings?.totals?.hoursSaved === expectedConvHours && cliSavingsStatusJson.stats?.conversationSavings?.totals?.costSavings === expectedConvCost && cliSavingsStatusJson.stats?.conversationSavings?.conversations?.some(item => item.id === 'chat-cli-savings' && item.activeMs === CONVERSATION_WINDOW_MS) && cliSavingsStatusJson.stats?.totals?.hoursSaved === round2(expectedAllTotals.hoursSaved + expectedConvHours) && cliSavingsStatusJson.stats?.totals?.costSavings === round2(expectedAllTotals.costSavings + expectedConvCost) && cliSavingsSession?.hoursSaved === 0.08 && cliSavingsSession?.costSavings === 4 && JSON.stringify(cliSavingsStatusJson.stats?.totals) === JSON.stringify(cliSavingsHub.stats?.totals) && JSON.stringify(cliSavingsStatusJson.stats?.today) === JSON.stringify(cliSavingsHub.stats?.today), JSON.stringify({ status: cliSavingsStatus.status, stderr: cliSavingsStatus.stderr, conversationSavings: cliSavingsStatusJson.stats?.conversationSavings?.totals, totals: cliSavingsStatusJson.stats?.totals, hubTotals: cliSavingsHub.stats?.totals, session: cliSavingsSession }));

    // Fix requests: severity-sorted queue, API, auto chat notes and CLI workflow.
    const fixPath = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'fix-requests.json');
    rmSync(fixPath, { force: true });
    const emptyFix = await getJson(`${base}/api/fix-requests`);
    check('fix requests start empty', emptyFix.status === 200 && emptyFix.body.requests.length === 0 && emptyFix.body.counts.active === 0 && emptyFix.body.counts.nextId === null, JSON.stringify(emptyFix.body.counts));
    writeFileSync(fixPath, JSON.stringify({
      schema: 1,
      updatedAt: '2026-12-16T10:05:00.000Z',
      requests: [
        { id: 'fix-low-1', ts: '2026-12-16T10:00:00.000Z', severity: 'low', title: 'Low old', status: 'open' },
        { id: 'fix-med-1', ts: '2026-12-16T10:01:00.000Z', severity: 'medium', title: 'Medium old', status: 'open' },
        { id: 'fix-high-new', ts: '2026-12-16T10:03:00.000Z', severity: 'high', title: 'High newer', status: 'open' },
        { id: 'fix-high-old', ts: '2026-12-16T10:02:00.000Z', severity: 'high', title: 'High older', status: 'open' }
      ]
    }));
    const sortedFix = await getJson(`${base}/api/fix-requests`);
    check('fix requests sort High to Low and oldest first within severity', sortedFix.status === 200 && sortedFix.body.requests.map(item => item.id).join(',') === 'fix-high-old,fix-high-new,fix-med-1,fix-low-1' && sortedFix.body.counts.active === 4 && sortedFix.body.counts.highOpen === 2 && sortedFix.body.counts.nextId === 'fix-high-old' && (await getJson(`${base}/api/state`)).body.fixRequests?.requests?.[0]?.id === 'fix-high-old', JSON.stringify({ order: sortedFix.body.requests.map(item => item.id), counts: sortedFix.body.counts }));

    const addedFix = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'add', severity: 'urgent', title: 'Fix <b>button</b> <script>window.__fixApiXss=1</script>', details: 'Save <img src=x onerror=window.__fixApiXss=1> drops note', app: 'ACT', from: 'QA', session: 'chat-fix' }) });
    const addedFixId = addedFix.body.request?.id || '';
    const fixFeedAfterAdd = (await getJson(`${base}/api/team-hub`)).body.notes.find(note => note.id === addedFix.body.entry?.id);
    check('fix request API adds a sanitized high request and posts a chat note', addedFix.status === 201 && addedFixId.startsWith('fix-') && addedFix.body.request?.severity === 'high' && addedFix.body.request?.title === 'Fix button' && addedFix.body.request?.details === 'Save drops note' && addedFix.body.request?.app === 'ACT' && addedFix.body.request?.from === 'QA' && addedFix.body.request?.status === 'open' && addedFix.body.fixRequests?.counts?.active === 5 && addedFix.body.fixRequests?.counts?.highOpen === 3 && fixFeedAfterAdd?.id === addedFix.body.entry?.id && fixFeedAfterAdd?.from === 'QA' && fixFeedAfterAdd?.session === 'chat-fix' && fixFeedAfterAdd?.text.startsWith('New fix request [HIGH] Fix button (ACT) — Save drops note'), JSON.stringify({ status: addedFix.status, request: addedFix.body.request, note: fixFeedAfterAdd }));
    const savedFix = JSON.parse(readFileSync(fixPath, 'utf8'));
    check('fix request API saves the queue and appends the hub log', savedFix.requests.some(item => item.id === addedFixId) && readFileSync(logPath, 'utf8').includes(addedFixId) && readFileSync(logPath, 'utf8').includes('"kind":"fix-request"'), JSON.stringify({ saved: savedFix.requests.map(item => item.id) }));
    const defaultInbox = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'fix-request-inbox.jsonl');
    const autoWatcherSeen = await waitForFileText(defaultInbox, addedFixId, 4000);
    check('round-table server starts the fix-request watcher automatically', autoWatcherSeen && readFileSync(defaultInbox, 'utf8').includes(addedFixId), JSON.stringify({ autoWatcherSeen, addedFixId }));
    const autoWatcherLogged = await waitForText(() => serverStdout, addedFixId, 4000);
    check('round-table server prints new watcher events in its terminal', autoWatcherLogged && serverStdout.includes('[NEW] HIGH'), JSON.stringify({ autoWatcherLogged, tail: serverStdout.slice(-500) }));
    const inboxApi = await getJson(`${base}/api/fix-request-inbox`);
    const stateInbox = (await getJson(`${base}/api/state`)).body.fixRequestInbox;
    const badInboxAction = await getJson(`${base}/api/fix-request-inbox`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'explode' }) });
    check('watcher inbox API exposes unread events in state and rejects unknown actions', inboxApi.status === 200 && inboxApi.body.unread >= 1 && inboxApi.body.unreadEvents?.some(item => item.request?.id === addedFixId) && stateInbox?.unread >= 1 && stateInbox?.unreadEvents?.some(item => item.request?.id === addedFixId) && badInboxAction.status === 400, JSON.stringify({ api: { total: inboxApi.body.total, unread: inboxApi.body.unread }, state: { total: stateInbox?.total, unread: stateInbox?.unread }, bad: badInboxAction.status }));
    const inboxRaceKey = inboxApi.body.lastKey || '';
    appendFileSync(defaultInbox, `${JSON.stringify({ detectedAt: new Date().toISOString(), event: 'new', request: { id: 'inbox-race-1', ts: new Date().toISOString(), severity: 'low', title: 'Inbox cursor race', status: 'open', from: 'Check', session: 'check' } })}\n`);
    const markPartial = await getJson(`${base}/api/fix-request-inbox`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'mark-read', lastKey: inboxRaceKey }) });
    const markReadFile = JSON.parse(readFileSync(join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'fix-request-inbox-read.json'), 'utf8'));
    check('watcher inbox mark-read keeps events added after the shown snapshot unread', Boolean(inboxRaceKey) && markPartial.status === 200 && markPartial.body.fixRequestInbox?.unread >= 1 && markPartial.body.fixRequestInbox?.unreadEvents?.some(item => item.request?.id === 'inbox-race-1') && markReadFile.lastKey === inboxRaceKey, JSON.stringify({ inboxRaceKey, unread: markPartial.body.fixRequestInbox?.unread, readKey: markReadFile.lastKey }));

    const badFixSeverity = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'add', severity: 'super', title: 'Bad' }) });
    const badFixTitle = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'add', severity: 'low', title: '   ' }) });
    const badFixId = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'claim' }) });
    const unknownFix = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'claim', id: 'missing-fix' }) });
    const badFixAction = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'explode', id: 'fix-high-old' }) });
    const malformedFix = await fetch(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
    const unknownProjectFix = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'add', severity: 'low', title: 'Bad project', projectId: 'missing-project' }) });
    check('fix request API rejects invalid input', badFixSeverity.status === 400 && badFixTitle.status === 400 && badFixId.status === 400 && unknownFix.status === 404 && badFixAction.status === 400 && malformedFix.status === 400 && unknownProjectFix.status === 400 && /Unknown monitored project/.test(unknownProjectFix.body?.error || ''), JSON.stringify({ severity: badFixSeverity.status, title: badFixTitle.status, id: badFixId.status, unknown: unknownFix.status, action: badFixAction.status, malformed: malformedFix.status, project: unknownProjectFix.status, projectError: unknownProjectFix.body?.error }));

    const claimedFix = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'claim', id: 'fix-high-old', by: 'Buffy' }) });
    const claimNote = (await getJson(`${base}/api/team-hub`)).body.notes.find(note => note.id === claimedFix.body.entry?.id);
    check('fix request API claim marks work in progress and posts a chat note', claimedFix.status === 200 && claimedFix.body.request?.status === 'in_progress' && claimedFix.body.request?.claimedBy === 'Buffy' && claimedFix.body.fixRequests?.counts?.inProgress === 1 && claimNote?.from === 'Buffy' && claimNote?.role === 'Agent' && claimNote?.text === 'Picked up fix request [HIGH] High older [fix-high-old]', JSON.stringify({ request: claimedFix.body.request, note: claimNote }));

    const doneFix = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'done', id: 'fix-high-old', by: 'Buffy', note: 'Checked the record <b>list</b>' }) });
    const doneNote = (await getJson(`${base}/api/team-hub`)).body.notes.find(note => note.id === doneFix.body.entry?.id);
    check('fix request API done stores the result and posts a chat note', doneFix.status === 200 && doneFix.body.request?.status === 'done' && doneFix.body.request?.resolution === 'Checked the record list' && typeof doneFix.body.request?.completedAt === 'string' && doneFix.body.fixRequests?.counts?.done === 1 && doneFix.body.fixRequests?.counts?.active === 4 && doneFix.body.fixRequests?.requests?.[0]?.id === 'fix-high-new' && doneFix.body.fixRequests?.requests?.at(-1)?.id === 'fix-high-old' && doneNote?.text === 'Fixed fix request [HIGH] High older — Checked the record list [fix-high-old]', JSON.stringify({ request: doneFix.body.request, note: doneNote }));
    const claimDone = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'claim', id: 'fix-high-old' }) });
    check('fix request API refuses to claim a done request', claimDone.status === 409, JSON.stringify(claimDone.body));
    const reopenedFix = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'reopen', id: 'fix-high-old', by: 'Buffy' }) });
    check('fix request API reopen clears done state and restores priority order', reopenedFix.status === 200 && reopenedFix.body.request?.status === 'open' && reopenedFix.body.request?.claimedBy === '' && reopenedFix.body.request?.completedAt === null && reopenedFix.body.fixRequests?.counts?.done === 0 && reopenedFix.body.fixRequests?.requests?.[0]?.id === 'fix-high-old', JSON.stringify({ request: reopenedFix.body.request, counts: reopenedFix.body.fixRequests?.counts }));

    const cliAddFix = runCli('request-add', '--severity', 'low', '--title', 'CLI low fix', '--details', 'From CLI', '--app', 'portal', '--from', 'QA CLI', '--session', 'chat-cli-fix');
    let cliFix = {};
    try { cliFix = JSON.parse(cliAddFix.stdout); } catch { cliFix = {}; }
    const cliFixId = cliFix.request?.id || '';
    const cliFixState = (await getJson(`${base}/api/fix-requests`)).body;
    const cliFixNote = (await getJson(`${base}/api/team-hub`)).body.notes.find(note => note.id === cliFix.entry?.id);
    check('fix request CLI adds a request and posts a shared note', cliAddFix.status === 0 && cliFixId.startsWith('fix-') && cliFix.request?.severity === 'low' && cliFix.request?.from === 'QA CLI' && cliFix.request?.session === 'chat-cli-fix' && cliFixState.requests.some(item => item.id === cliFixId) && cliFixNote?.text === 'New fix request [LOW] CLI low fix (portal) — From CLI [' + cliFixId + ']' && cliFixNote?.from === 'QA CLI', JSON.stringify({ status: cliAddFix.status, stderr: cliAddFix.stderr, request: cliFix.request, note: cliFixNote }));
    const cliClaimFix = runCli('request-claim', '--id', cliFixId, '--by', 'Buffy');
    let cliClaim = {};
    try { cliClaim = JSON.parse(cliClaimFix.stdout); } catch { cliClaim = {}; }
    check('fix request CLI claims a request', cliClaimFix.status === 0 && cliClaim.request?.status === 'in_progress' && cliClaim.request?.claimedBy === 'Buffy', JSON.stringify({ status: cliClaimFix.status, stderr: cliClaimFix.stderr, request: cliClaim.request }));
    const cliDoneFix = runCli('request-done', '--id', cliFixId, '--note', 'CLI check passed');
    let cliDone = {};
    try { cliDone = JSON.parse(cliDoneFix.stdout); } catch { cliDone = {}; }
    const cliDoneHub = (await getJson(`${base}/api/team-hub`)).body;
    const cliDoneNote = cliDoneHub.notes.find(note => note.id === cliDone.entry?.id);
    check('fix request CLI completes a request with a result note', cliDoneFix.status === 0 && cliDone.request?.status === 'done' && cliDone.request?.resolution === 'CLI check passed' && cliDoneNote?.text === 'Fixed fix request [LOW] CLI low fix (portal) — CLI check passed [' + cliFixId + ']', JSON.stringify({ status: cliDoneFix.status, stderr: cliDoneFix.stderr, request: cliDone.request, note: cliDoneNote, entryId: cliDone.entry?.id, noteCount: cliDoneHub.notes?.length, newest: (cliDoneHub.notes || []).slice(0, 3).map(note => note.id + ' ' + note.text.slice(0, 40)) }));
    const cliFixList = runCli('requests');
    let cliFixListJson = {};
    try { cliFixListJson = JSON.parse(cliFixList.stdout); } catch { cliFixListJson = {}; }
    const cliFixAll = runCli('requests', '--all');
    let cliFixAllJson = {};
    try { cliFixAllJson = JSON.parse(cliFixAll.stdout); } catch { cliFixAllJson = {}; }
    const cliNext = runCli('request-next');
    let cliNextJson = {};
    try { cliNextJson = JSON.parse(cliNext.stdout); } catch { cliNextJson = {}; }
    const nextExpected = (await getJson(`${base}/api/fix-requests`)).body.counts.nextId;
    check('fix request CLI lists active priority order and next request', cliFixList.status === 0 && cliFixListJson.requests?.length > 0 && cliFixListJson.requests.every(item => item.status !== 'done') && cliFixListJson.requests[0]?.id === 'fix-high-old' && cliFixAll.status === 0 && cliFixAllJson.requests?.some(item => item.id === cliFixId && item.status === 'done') && cliNext.status === 0 && cliNextJson.request?.id === nextExpected && cliNextJson.request?.id === 'fix-high-old', JSON.stringify({ status: cliFixList.status, active: cliFixListJson.requests?.map(item => item.id), allDone: cliFixAllJson.requests?.filter(item => item.status === 'done').map(item => item.id), next: cliNextJson.request?.id, nextExpected }));

    const projectCliRoot = join(tempRoot, 'cli-project-check');
    mkdirSync(join(projectCliRoot, 'tools', 'roundtable'), { recursive: true });
    mkdirSync(join(projectCliRoot, 'test-results', 'act-managers', 'roundtable'), { recursive: true });
    for (const rel of ['team-hub.mjs', 'roundtable-tracker.mjs', 'roundtable-fix-requests.mjs', 'roundtable-workflows.mjs', 'team-hub-conversations.mjs']) {
      cpSync(join(ROOT, 'tools', rel), join(projectCliRoot, 'tools', rel));
    }
    cpSync(join(ROOT, 'tools', 'roundtable', 'tracker-rules.js'), join(projectCliRoot, 'tools', 'roundtable', 'tracker-rules.js'));
    writeFileSync(join(projectCliRoot, 'test-results', 'act-managers', 'roundtable', 'app.json'), JSON.stringify({ id: 'act-managers', displayName: 'ACT + Manager Console' }));
    const runProjectCli = (...cliArgs) => spawnSync(process.execPath, [join(projectCliRoot, 'tools', 'team-hub.mjs'), ...cliArgs], { cwd: projectCliRoot, encoding: 'utf8' });
    const projectCliQueuePath = join(projectCliRoot, 'test-results', 'team-hub', 'roundtable', 'fix-requests.json');
    const cliLinkedRaw = runProjectCli('request-add', '--severity', 'medium', '--title', 'Linked CLI fix', '--details', 'Project link from CLI', '--project', 'act-managers', '--from', 'CLI Bot', '--session', 'cli-linked');
    let cliLinked = {};
    try { cliLinked = JSON.parse(cliLinkedRaw.stdout); } catch { cliLinked = {}; }
    const cliLinkedSaved = existsSync(projectCliQueuePath) ? JSON.parse(readFileSync(projectCliQueuePath, 'utf8')) : {};
    const cliLinkedRequest = (cliLinkedSaved.requests || []).find(item => item.id === cliLinked.request?.id);
    check('fix request CLI links a monitored project by id and sets its app name', cliLinkedRaw.status === 0 && cliLinked.request?.projectId === 'act-managers' && cliLinked.request?.app === 'ACT + Manager Console' && (cliLinked.entry?.text || '').includes('(ACT + Manager Console)') && cliLinkedRequest?.projectId === 'act-managers' && cliLinkedRequest?.app === 'ACT + Manager Console', JSON.stringify({ status: cliLinkedRaw.status, stderr: cliLinkedRaw.stderr, request: cliLinked.request, entry: cliLinked.entry, saved: cliLinkedRequest }));
    const cliBadProjectRaw = runProjectCli('request-add', '--severity', 'low', '--title', 'Bad CLI project', '--project-id', 'missing-project');
    const cliBadSaved = existsSync(projectCliQueuePath) ? JSON.parse(readFileSync(projectCliQueuePath, 'utf8')) : {};
    check('fix request CLI rejects an unknown monitored project id', cliBadProjectRaw.status !== 0 && /Unknown monitored project "missing-project"/.test(cliBadProjectRaw.stderr || '') && /act-managers/.test(cliBadProjectRaw.stderr || '') && (cliBadSaved.requests || []).length === (cliLinkedSaved.requests || []).length, JSON.stringify({ status: cliBadProjectRaw.status, stderr: cliBadProjectRaw.stderr, before: (cliLinkedSaved.requests || []).length, after: (cliBadSaved.requests || []).length }));

    // Automated workflows: every fix request becomes a five-stage workflow driven by request state.
    const wfPath = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'workflows.json');
    const wfAdded = addedFix.body.workflows?.workflows?.find(item => item.requestId === addedFixId);
    const wfClaimed = claimedFix.body.workflows?.workflows?.find(item => item.requestId === 'fix-high-old');
    const wfDone = doneFix.body.workflows?.workflows?.find(item => item.requestId === 'fix-high-old');
    const wfReopened = reopenedFix.body.workflows?.workflows?.find(item => item.requestId === 'fix-high-old');
    const stagesOf = workflow => (workflow?.stages || []).map(stage => stage.status).join(',');
    check('workflow starts automatically for a new fix request with Triage done and Plan active', Boolean(wfAdded) && wfAdded.status === 'active' && stagesOf(wfAdded) === 'done,active,pending,pending,pending' && wfAdded.currentStage?.id === 'plan' && wfAdded.currentStage?.role === 'Architect' && wfAdded.progress === 20 && existsSync(wfPath) && readFileSync(wfPath, 'utf8').includes(addedFixId), JSON.stringify({ wfAdded, counts: addedFix.body.workflows?.counts }));
    check('workflow advances to Build when a fix request is claimed', wfClaimed?.status === 'active' && stagesOf(wfClaimed) === 'done,done,active,pending,pending' && wfClaimed.currentStage?.id === 'build' && wfClaimed.currentStage?.owner === 'Buffy' && wfClaimed.owner === 'Buffy' && wfClaimed.progress === 40, JSON.stringify(wfClaimed));
    check('workflow completes all stages when the fix request is done', wfDone?.status === 'done' && stagesOf(wfDone) === 'done,done,done,done,done' && wfDone.progress === 100 && typeof wfDone.completedAt === 'string' && wfDone.stages.find(stage => stage.id === 'build')?.note.includes('Checked the record list'), JSON.stringify(wfDone));
    check('workflow restarts Plan when a done request is reopened', wfReopened?.status === 'active' && stagesOf(wfReopened) === 'done,active,pending,pending,pending' && wfReopened.currentStage?.id === 'plan' && wfReopened.completedAt === null && wfReopened.progress === 20, JSON.stringify(wfReopened));
    const wfHubNotes = (await getJson(`${base}/api/team-hub`)).body.notes.filter(note => note.session === 'workflow-fix-high-old');
    const wfStartNotes = (await getJson(`${base}/api/team-hub`)).body.notes.filter(note => note.session === `workflow-${addedFixId}`);
    check('workflow stage changes post live Team Hub notes with stage roles', wfHubNotes.some(note => note.role === 'Workflow · Plan' && note.text.includes('Plan ready for [HIGH]')) && wfHubNotes.some(note => note.role === 'Workflow · Build' && note.from === 'Buffy' && note.text.includes('Build complete')) && wfHubNotes.some(note => note.role === 'Workflow · Verify' && note.text.includes('Verify passed')) && wfHubNotes.some(note => note.role === 'Workflow · Report' && note.text.includes('Workflow complete')) && wfHubNotes.some(note => note.text.includes('Workflow reopened')) && wfStartNotes.some(note => note.role === 'Workflow · Plan' && note.text.includes('Workflow started')), JSON.stringify({ hubNotes: wfHubNotes.map(note => note.role), startNotes: wfStartNotes.map(note => note.role) }));
    const wfApi = await getJson(`${base}/api/workflows`);
    const wfState = (await getJson(`${base}/api/state`)).body.workflows;
    const wfNote = await getJson(`${base}/api/workflows`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'note', id: addedFixId, by: 'Flow Checker', text: 'Checked the button layout' }) });
    const wfNoteFeed = (await getJson(`${base}/api/team-hub`)).body.notes.find(note => note.id === wfNote.body.entries?.[0]?.id);
    const wfBadAction = await getJson(`${base}/api/workflows`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'explode', id: addedFixId }) });
    const wfUnknown = await getJson(`${base}/api/workflows`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'note', id: 'missing-wf', text: 'x' }) });
    check('workflow API and state expose workflows, accept live notes and reject bad input', wfApi.status === 200 && wfApi.body.counts?.total >= 5 && wfApi.body.counts?.stagesTotal === wfApi.body.counts?.total * 5 && wfState?.workflows?.some(item => item.requestId === addedFixId) && wfNote.status === 200 && wfNote.body.workflow?.latestEvent === 'Flow Checker: Checked the button layout' && wfNoteFeed?.text === 'Checked the button layout' && wfNoteFeed?.from === 'Flow Checker' && wfBadAction.status === 400 && wfUnknown.status === 404, JSON.stringify({ api: wfApi.body.counts, stateCount: wfState?.workflows?.length, note: { status: wfNote.status, latest: wfNote.body.workflow?.latestEvent, feed: wfNoteFeed?.text }, bad: wfBadAction.status, unknown: wfUnknown.status }));
    const reminderApi = await getJson(`${base}/api/workflows`);
    check('workflow API exposes tracker reminders for today', reminderApi.status === 200 && reminderApi.body.trackerReminders?.dateKey === todayKey && Array.isArray(reminderApi.body.trackerReminders?.reminders) && reminderApi.body.trackerReminders.count === reminderApi.body.trackerReminders.reminders.length && reminderApi.body.workflows?.every(item => 'trackerReminder' in item), JSON.stringify(reminderApi.body.trackerReminders));
    const usageApi = await getJson(`${base}/api/workflows`);
    const usage = usageApi.body.usageSummary || {};
    check('workflow API exposes weekly usage summary and projects without workflows', usageApi.status === 200 && usage.weekStart <= todayKey && todayKey <= usage.weekEnd && Number.isInteger(usage.usedThisWeek) && usage.usedThisWeek >= 1 && usage.totalWorkflows === usageApi.body.workflows?.length && usage.withoutCount === (usage.projectsWithoutWorkflow || []).length && (usage.projectsWithoutWorkflow || []).every(item => typeof item.id === 'string' && typeof item.name === 'string') && usage.withoutActivityCount === (usage.projectsWithoutActivityThisWeek || []).length && (usage.projectsWithoutActivityThisWeek || []).every(item => typeof item.id === 'string' && typeof item.name === 'string') && Number.isInteger(usage.projectWorkflowsThisWeek) && usage.projectWorkflowsThisWeek >= 0 && Number.isInteger(usage.internalWorkflowsThisWeek) && usage.internalWorkflowsThisWeek >= 0 && usage.projectWorkflowsThisWeek + usage.internalWorkflowsThisWeek === usage.usedThisWeek, JSON.stringify(usage));
    const cliWorkflows = runCli('workflows');
    let cliWorkflowsJson = {};
    try { cliWorkflowsJson = JSON.parse(cliWorkflows.stdout); } catch { cliWorkflowsJson = {}; }
    const cliWorkflowNote = runCli('workflow-note', '--id', addedFixId, '--by', 'CLI Bot', '--text', 'CLI progress note');
    let cliWorkflowNoteJson = {};
    try { cliWorkflowNoteJson = JSON.parse(cliWorkflowNote.stdout); } catch { cliWorkflowNoteJson = {}; }
    const cliWfFeed = (await getJson(`${base}/api/team-hub`)).body.notes.find(note => note.id === cliWorkflowNoteJson.entries?.[0]?.id);
    check('team hub CLI lists workflows and adds a live workflow note', cliWorkflows.status === 0 && cliWorkflowsJson.id === 'workflows' && cliWorkflowsJson.workflows?.some(item => item.requestId === addedFixId) && cliWorkflowNote.status === 0 && cliWorkflowNoteJson.workflow?.latestEvent === 'CLI Bot: CLI progress note' && cliWfFeed?.text === 'CLI progress note' && cliWfFeed?.from === 'CLI Bot' && cliWfFeed?.role === 'Workflow · Plan', JSON.stringify({ listStatus: cliWorkflows.status, listCount: cliWorkflowsJson.workflows?.length, noteStatus: cliWorkflowNote.status, note: cliWorkflowNoteJson.workflow?.latestEvent, feed: cliWfFeed }));

    // Auto-queue: the live API requeues waiting aliases and stale claims, but keeps fresh claims.
    const fixQueueSnapshot = readFileSync(fixPath, 'utf8');
    const autoQueueNow = Date.now();
    writeFileSync(fixPath, JSON.stringify({ schema: 1, updatedAt: new Date(autoQueueNow).toISOString(), requests: [
      { id: 'fix-stale-claim', ts: new Date(autoQueueNow - 2 * 60 * 60 * 1000).toISOString(), updatedAt: new Date(autoQueueNow - 40 * 60 * 1000).toISOString(), severity: 'high', title: 'Stale claim', status: 'in_progress', claimedBy: 'Old agent', claimedAt: new Date(autoQueueNow - 40 * 60 * 1000).toISOString() },
      { id: 'fix-fresh-claim', ts: new Date(autoQueueNow - 20 * 60 * 1000).toISOString(), updatedAt: new Date(autoQueueNow - 5 * 60 * 1000).toISOString(), severity: 'medium', title: 'Fresh claim', status: 'in_progress', claimedBy: 'Active agent', claimedAt: new Date(autoQueueNow - 5 * 60 * 1000).toISOString() },
      { id: 'fix-waiting-alias', ts: new Date(autoQueueNow - 10 * 60 * 1000).toISOString(), updatedAt: new Date(autoQueueNow - 10 * 60 * 1000).toISOString(), severity: 'low', title: 'Waiting alias', status: 'waiting' }
    ] }));
    const autoQueuedFix = await getJson(`${base}/api/fix-requests`);
    const apiStale = autoQueuedFix.body.requests.find(item => item.id === 'fix-stale-claim');
    const apiFresh = autoQueuedFix.body.requests.find(item => item.id === 'fix-fresh-claim');
    const apiWaiting = autoQueuedFix.body.requests.find(item => item.id === 'fix-waiting-alias');
    check('fix request API auto-queues waiting entries and stale claims but keeps fresh claims', autoQueuedFix.status === 200 && apiStale?.status === 'open' && apiStale?.claimedBy === '' && apiStale?.claimedAt === null && typeof apiStale?.requeuedAt === 'string' && /stale/i.test(apiStale?.requeueReason || '') && apiFresh?.status === 'in_progress' && apiFresh?.claimedBy === 'Active agent' && typeof apiFresh?.claimedAt === 'string' && apiWaiting?.status === 'open' && autoQueuedFix.body.counts.open === 2 && autoQueuedFix.body.counts.inProgress === 1 && autoQueuedFix.body.counts.active === 3, JSON.stringify({ stale: apiStale, fresh: apiFresh, waiting: apiWaiting, counts: autoQueuedFix.body.counts }));
    writeFileSync(fixPath, fixQueueSnapshot);

    const watchQueue = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-queue.json');
    const watchState = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-state.json');
    const watchInbox = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-inbox.jsonl');
    const runWatch = (...watchArgs) => spawnSync(process.execPath, [join(tempRoot, 'tools', 'watch-fix-requests.mjs'), ...watchArgs], { cwd: tempRoot, encoding: 'utf8' });
    writeFileSync(watchQueue, JSON.stringify({ schema: 1, updatedAt: '2026-12-16T10:10:00.000Z', requests: [{ id: 'watch-1', ts: '2026-12-16T10:10:00.000Z', severity: 'high', title: 'Watcher first', status: 'open' }] }));
    const watchFirst = runWatch('--once', '--file', watchQueue, '--state', watchState, '--inbox', watchInbox);
    const watchSecond = runWatch('--once', '--file', watchQueue, '--state', watchState, '--inbox', watchInbox);
    writeFileSync(watchQueue, JSON.stringify({ schema: 1, updatedAt: '2026-12-16T10:11:00.000Z', requests: [{ id: 'watch-1', ts: '2026-12-16T10:10:00.000Z', severity: 'high', title: 'Watcher first', status: 'open' }, { id: 'watch-2', ts: '2026-12-16T10:11:00.000Z', severity: 'medium', title: 'Watcher second', status: 'open' }] }));
    const watchThird = runWatch('--once', '--file', watchQueue, '--state', watchState, '--inbox', watchInbox);
    writeFileSync(watchQueue, JSON.stringify({ schema: 1, updatedAt: '2026-12-16T10:12:00.000Z', requests: [{ id: 'watch-1', ts: '2026-12-16T10:10:00.000Z', updatedAt: '2026-12-16T10:12:00.000Z', severity: 'high', title: 'Watcher first', status: 'done' }, { id: 'watch-2', ts: '2026-12-16T10:11:00.000Z', severity: 'medium', title: 'Watcher second', status: 'open' }] }));
    const watchDone = runWatch('--once', '--file', watchQueue, '--state', watchState, '--inbox', watchInbox);
    writeFileSync(watchQueue, JSON.stringify({ schema: 1, updatedAt: '2026-12-16T10:13:00.000Z', requests: [{ id: 'watch-1', ts: '2026-12-16T10:10:00.000Z', updatedAt: '2026-12-16T10:13:00.000Z', severity: 'high', title: 'Watcher first', status: 'open' }, { id: 'watch-2', ts: '2026-12-16T10:11:00.000Z', severity: 'medium', title: 'Watcher second', status: 'open' }] }));
    const watchReopened = runWatch('--once', '--file', watchQueue, '--state', watchState, '--inbox', watchInbox);
    const watchInboxLines = readFileSync(watchInbox, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    check('fix request watcher prints new requests once and records an inbox', watchFirst.status === 0 && watchFirst.stdout.includes('[NEW] HIGH watch-1') && watchSecond.status === 0 && watchSecond.stdout.includes('No new fix requests.') && watchThird.status === 0 && watchThird.stdout.includes('[NEW] MEDIUM watch-2') && !watchThird.stdout.includes('watch-1') && watchInboxLines.length === 4 && watchInboxLines[0].request.id === 'watch-1' && watchInboxLines[1].request.id === 'watch-2' && watchInboxLines[0].event === 'new' && watchInboxLines[1].event === 'new', JSON.stringify({ first: watchFirst.stdout, second: watchSecond.stdout, third: watchThird.stdout, inbox: watchInboxLines.map(item => `${item.event}:${item.request.id}`) }));
    check('fix request watcher emits status updates and reopened requests', watchDone.status === 0 && watchDone.stdout.includes('[UPDATED] HIGH watch-1') && watchReopened.status === 0 && watchReopened.stdout.includes('[REOPENED] HIGH watch-1') && watchInboxLines[2].event === 'updated' && watchInboxLines[2].request.id === 'watch-1' && watchInboxLines[3].event === 'reopened' && watchInboxLines[3].request.id === 'watch-1', JSON.stringify({ done: watchDone.stdout, reopened: watchReopened.stdout, inbox: watchInboxLines.map(item => `${item.event}:${item.request.id}`) }));

    const watchLock = watchState.replace(/\.json$/i, '') + '.lock';
    writeFileSync(watchLock, JSON.stringify({ pid: process.pid, token: 'test-lock', source: 'check' }));
    const watchLocked = runWatch('--once', '--file', watchQueue, '--state', watchState, '--inbox', watchInbox);
    rmSync(watchLock, { force: true });
    writeFileSync(watchLock, JSON.stringify({ pid: 999999, token: 'stale-lock', source: 'check' }));
    const watchStale = runWatch('--once', '--file', watchQueue, '--state', watchState, '--inbox', watchInbox);
    check('fix request watcher refuses a second live instance and clears a stale lock', watchLocked.status !== 0 && watchLocked.stderr.includes('Another fix-request watcher is already running') && watchStale.status === 0 && !existsSync(watchLock), JSON.stringify({ locked: watchLocked.stderr, stale: watchStale.stdout, staleRemoved: !existsSync(watchLock) }));

    const autoRequeueQueue = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-requeue-queue.json');
    const autoRequeueState = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-requeue-state.json');
    const autoRequeueInbox = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-requeue-inbox.jsonl');
    const staleWatchMs = Date.now() - 40 * 60 * 1000;
    writeFileSync(autoRequeueQueue, JSON.stringify({ schema: 1, updatedAt: new Date().toISOString(), requests: [{ id: 'watch-stale', ts: new Date(staleWatchMs - 60000).toISOString(), updatedAt: new Date(staleWatchMs).toISOString(), severity: 'high', title: 'Stale watcher claim', status: 'in_progress', claimedBy: 'Old agent', claimedAt: new Date(staleWatchMs).toISOString() }] }));
    const autoRequeueRun = runWatch('--once', '--file', autoRequeueQueue, '--state', autoRequeueState, '--inbox', autoRequeueInbox);
    const autoRequeueAfter = JSON.parse(readFileSync(autoRequeueQueue, 'utf8'));
    check('fix request watcher returns stale claims to the queue automatically', autoRequeueRun.status === 0 && autoRequeueRun.stdout.includes('[NEW] HIGH watch-stale') && autoRequeueAfter.requests?.[0]?.status === 'open' && autoRequeueAfter.requests?.[0]?.claimedBy === '' && typeof autoRequeueAfter.requests?.[0]?.requeuedAt === 'string' && /stale/i.test(autoRequeueAfter.requests?.[0]?.requeueReason || ''), JSON.stringify({ stdout: autoRequeueRun.stdout, stderr: autoRequeueRun.stderr, request: autoRequeueAfter.requests?.[0] }));

    const retryQueue = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-retry-queue.json');
    const retryState = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-retry-state.json');
    const retryInbox = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-retry-inbox.jsonl');
    writeFileSync(retryQueue, JSON.stringify({ schema: 1, updatedAt: '2026-12-16T10:40:00.000Z', requests: [{ id: 'retry-1', ts: '2026-12-16T10:40:00.000Z', severity: 'high', title: 'Retry event', status: 'open' }] }));
    const retryFail = runWatch('--once', '--file', retryQueue, '--state', retryState, '--inbox', tempRoot);
    const retryOk = runWatch('--once', '--file', retryQueue, '--state', retryState, '--inbox', retryInbox);
    const retryInboxLines = existsSync(retryInbox) ? readFileSync(retryInbox, 'utf8').trim().split('\n').filter(Boolean) : [];
    check('fix request watcher retries an event when the inbox write fails', retryFail.status !== 0 && retryOk.status === 0 && retryOk.stdout.includes('[NEW] HIGH retry-1') && retryInboxLines.length === 1 && retryInboxLines[0].includes('retry-1'), JSON.stringify({ failStatus: retryFail.status, failStderr: retryFail.stderr, okStdout: retryOk.stdout, inboxLines: retryInboxLines.length }));

    const inboxRead = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-inbox-read.json');
    const inboxFirst = runCli('inbox', '--file', watchInbox, '--read', inboxRead);
    const inboxSecond = runCli('inbox', '--file', watchInbox, '--read', inboxRead);
    const inboxAll = runCli('inbox', '--all', '--file', watchInbox, '--read', inboxRead);
    const inboxJson = runCli('inbox', '--json', '--all', '--file', watchInbox, '--read', inboxRead);
    let inboxJsonBody = {};
    try { inboxJsonBody = JSON.parse(inboxJson.stdout); } catch { inboxJsonBody = {}; }
    check('team hub inbox shows unread watcher events and marks them read', inboxFirst.status === 0 && inboxFirst.stdout.includes('[NEW] HIGH watch-1') && inboxFirst.stdout.includes('[REOPENED] HIGH watch-1') && inboxSecond.status === 0 && inboxSecond.stdout.includes('No new watcher events.'), JSON.stringify({ first: inboxFirst.stdout, second: inboxSecond.stdout, stderr: inboxFirst.stderr }));
    check('team hub inbox --all and --json show every watcher event', inboxAll.status === 0 && inboxAll.stdout.includes('[NEW] HIGH watch-1') && inboxAll.stdout.includes('[UPDATED] HIGH watch-1') && inboxAll.stdout.includes('[REOPENED] HIGH watch-1') && inboxJson.status === 0 && inboxJsonBody.id === 'fix-request-inbox' && inboxJsonBody.total === 4 && inboxJsonBody.events?.length === 4 && inboxJsonBody.events[0]?.request?.id === 'watch-1' && inboxJsonBody.events[3]?.event === 'reopened', JSON.stringify({ all: inboxAll.stdout, json: inboxJsonBody, stderr: inboxJson.stderr }));

    const inboxJsonRead = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-inbox-json-read.json');
    const inboxJsonPeek = runCli('inbox', '--json', '--file', watchInbox, '--read', inboxJsonRead);
    const inboxAfterPeek = runCli('inbox', '--json', '--file', watchInbox, '--read', inboxJsonRead);
    const inboxJsonMark = runCli('inbox', '--json', '--mark-read', '--file', watchInbox, '--read', inboxJsonRead);
    const inboxAfterMark = runCli('inbox', '--json', '--file', watchInbox, '--read', inboxJsonRead);
    let inboxPeekBody = {}, inboxAfterPeekBody = {}, inboxMarkBody = {}, inboxAfterMarkBody = {};
    try { inboxPeekBody = JSON.parse(inboxJsonPeek.stdout); } catch { inboxPeekBody = {}; }
    try { inboxAfterPeekBody = JSON.parse(inboxAfterPeek.stdout); } catch { inboxAfterPeekBody = {}; }
    try { inboxMarkBody = JSON.parse(inboxJsonMark.stdout); } catch { inboxMarkBody = {}; }
    try { inboxAfterMarkBody = JSON.parse(inboxAfterMark.stdout); } catch { inboxAfterMarkBody = {}; }
    check('team hub inbox --json does not consume events unless --mark-read is set', inboxJsonPeek.status === 0 && inboxPeekBody.events?.length === 4 && inboxAfterPeek.status === 0 && inboxAfterPeekBody.events?.length === 4 && inboxJsonMark.status === 0 && inboxMarkBody.events?.length === 4 && inboxAfterMark.status === 0 && inboxAfterMarkBody.events?.length === 0, JSON.stringify({ peek: inboxPeekBody.events?.length, afterPeek: inboxAfterPeekBody.events?.length, mark: inboxMarkBody.events?.length, afterMark: inboxAfterMarkBody.events?.length }));

    const customInbox = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-custom.jsonl');
    const customRead = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-custom-read.json');
    writeFileSync(customInbox, `${JSON.stringify({ detectedAt: '2026-12-16T10:20:00.000Z', event: 'new', request: { id: 'custom-1', severity: 'high', title: 'Custom first', status: 'open' } })}\n`);
    const customFirst = runCli('inbox', '--file', customInbox);
    writeFileSync(customInbox, `${JSON.stringify({ detectedAt: '2026-12-16T10:21:00.000Z', event: 'new', request: { id: 'custom-2', severity: 'medium', title: 'Custom second', status: 'open' } })}\n`);
    const customSecond = runCli('inbox', '--file', customInbox);
    check('team hub inbox derives read state from --file and detects replaced inbox events', customFirst.status === 0 && customFirst.stdout.includes('custom-1') && existsSync(customRead) && customSecond.status === 0 && customSecond.stdout.includes('custom-2') && !customSecond.stdout.includes('custom-1'), JSON.stringify({ first: customFirst.stdout, second: customSecond.stdout, readExists: existsSync(customRead) }));

    const legacyInbox = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-legacy.jsonl');
    const legacyRead = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'watch-legacy-read.json');
    writeFileSync(legacyInbox, `${JSON.stringify({ detectedAt: '2026-12-16T10:30:00.000Z', event: 'new', request: { id: 'legacy-1', severity: 'high', title: 'Legacy first', status: 'open' } })}\n`);
    writeFileSync(legacyRead, JSON.stringify({ schema: 1, readLines: 1, updatedAt: '2026-12-16T10:30:01.000Z' }));
    writeFileSync(legacyInbox, `${JSON.stringify({ detectedAt: '2026-12-16T10:31:00.000Z', event: 'new', request: { id: 'legacy-2', severity: 'high', title: 'Legacy second', status: 'open' } })}\n`);
    const legacyResult = runCli('inbox', '--file', legacyInbox, '--read', legacyRead);
    let legacyReadState = {};
    try { legacyReadState = JSON.parse(readFileSync(legacyRead, 'utf8')); } catch { legacyReadState = {}; }
    check('team hub inbox migrates a legacy line cursor without skipping replaced events', legacyResult.status === 0 && legacyResult.stdout.includes('legacy-2') && legacyReadState.schema === 2 && typeof legacyReadState.lastKey === 'string' && legacyReadState.lastKey.includes('legacy-2'), JSON.stringify({ stdout: legacyResult.stdout, readState: legacyReadState }));
  }

  // Server save, conflict, and clear on a temporary scratch project.
  try {
    mkdirSync(join(scratchDir, 'roundtable', 'agents'), { recursive: true });
    writeFileSync(join(scratchDir, 'roundtable', 'app.json'), JSON.stringify({ displayName: 'Round Table Check' }));
    // The other projects' trackers come from live test-results data, so read the
    // current combined total instead of hardcoding it.
    const beforeSave = await getJson(`${base}/api/tracker?app=all`);
    const combinedWorkBefore = beforeSave.body.tracker.days['2026-12-15'].work;
    const save = await getJson(`${base}/api/tracker`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: scratchId, date: '2026-12-15', entry: { work: 3, hoursSaved: 1.5, costSavings: 75, notes: 'check save' } }) });
    check('save returns tracker, history, combinedTracker and refreshed Team Hub totals', save.status === 200 && save.body.history.totals.work === 3 && save.body.combinedTracker.days['2026-12-15'].work === combinedWorkBefore + 3 && save.body.combinedTracker.days['2026-12-15'].notes.includes('Round Table Check: check save') && typeof save.body.teamHub?.stats?.totals?.costSavings === 'number' && save.body.teamHub?.stats?.conversationSavings?.count >= 2, JSON.stringify({ combinedWorkBefore, combinedWork: save.body.combinedTracker.days['2026-12-15'].work, teamHubTotals: save.body.teamHub?.stats?.totals, conversationCount: save.body.teamHub?.stats?.conversationSavings?.count }));
    const conflict = await getJson(`${base}/api/tracker`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: scratchId, date: '2026-12-15', baseUpdatedAt: 'wrong', entry: { work: 9 } }) });
    check('stale save is rejected with 409', conflict.status === 409);
    const afterSave = await getJson(`${base}/api/tracker?app=${scratchId}`);
    const clear = await getJson(`${base}/api/tracker`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: scratchId, date: '2026-12-15', delete: true, baseUpdatedAt: afterSave.body.tracker.days['2026-12-15'].updatedAt }) });
    check('clear returns empty history and restored combined total', clear.status === 200 && clear.body.history.daysLogged === 0 && clear.body.combinedTracker.days['2026-12-15'].work === combinedWorkBefore, JSON.stringify({ combinedWorkBefore, combinedWork: clear.body.combinedTracker.days['2026-12-15'].work }));
    writeFileSync(join(scratchDir, 'roundtable', 'agents', 'debug.md'), [
      '# Debug report',
      '',
      '- Result: 1 fixed, 1 open and 1 live-test note.',
      '',
      '| ID | Severity | Status | Finding |',
      '|---|---|---|---|',
      '| DEBUG-01 | High | **Fixed** | Resolved. |',
      '| DEBUG-02 | Low | **Needs live test** | Live tenant check. |',
      '| DEBUG-03 | Medium | **Open** | Still broken. |',
      ''
    ].join('\n'));
    const withReport = (await getJson(`${base}/api/state`)).body.apps.find(app => app.id === scratchId);
    const debugAgent = withReport?.agents.find(agent => agent.id === 'debug');
    check('live-test findings are noted but not counted as open', debugAgent?.counts.fixed === 1 && debugAgent?.counts.openTotal === 1 && debugAgent?.counts.live === 1 && debugAgent?.counts.mediumOpen === 1 && debugAgent?.counts.lowOpen === 0 && withReport?.openTotal === 1 && withReport?.liveTotal === 1, JSON.stringify({ counts: debugAgent?.counts, openTotal: withReport?.openTotal, liveTotal: withReport?.liveTotal }));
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
    appendFileSync(join(scratchDir, 'roundtable', 'live-log.jsonl'), [
      { id: 'repeat-1', ts: '2026-12-16T10:00:00.000Z', app: scratchId, agent: 'buffy', kind: 'progress', text: 'Repeated check-in message.', source: 'live' },
      { id: 'repeat-2', ts: '2026-12-16T10:05:00.000Z', app: scratchId, agent: 'buffy', kind: 'progress', text: 'Repeated check-in message.', source: 'live' }
    ].map(entry => JSON.stringify(entry)).join('\n') + '\n');
    const repeatedState = (await getJson(`${base}/api/state`)).body.apps.find(app => app.id === scratchId);
    const repeatedMessages = (repeatedState?.feed || []).filter(item => item.text === 'Repeated check-in message.');
    check('same-text updates at different times stay in the feed', repeatedMessages.length === 2 && repeatedMessages.some(item => item.id === 'repeat-2'), JSON.stringify(repeatedMessages.map(item => item.id)));
    writeFileSync(join(scratchDir, 'roundtable', 'bots.json'), JSON.stringify([{ id: 'repeatbot', name: 'Repeat Bot', role: 'Cadence' }]));
    appendFileSync(join(scratchDir, 'roundtable', 'live-log.jsonl'), [
      { id: 'bot-repeat-1', ts: '2026-12-16T11:00:00.000Z', app: scratchId, agent: 'repeatbot', kind: 'progress', text: 'Bot check-in text.', source: 'live' },
      { id: 'bot-repeat-2', ts: '2026-12-16T11:05:00.000Z', app: scratchId, agent: 'repeatbot', kind: 'progress', text: 'Bot check-in text.', source: 'live' }
    ].map(entry => JSON.stringify(entry)).join('\n') + '\n');
    const botState = (await getJson(`${base}/api/state`)).body.apps.find(app => app.id === scratchId);
    const repeatBot = (botState?.bots || []).find(bot => bot.id === 'repeatbot');
    check('bot response counts keep repeated check-ins at different times', repeatBot?.responseCount === 2 && repeatBot?.latestResponse?.id === 'bot-repeat-2', JSON.stringify({ count: repeatBot?.responseCount, latest: repeatBot?.latestResponse?.id }));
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
  async function chooseTrackerDay(page, day) {
    const month = day.slice(0, 7);
    await page.evaluate(month => {
      const input = document.getElementById('tracker-month');
      input.value = month;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, month);
    await page.waitForFunction(({ month, day }) => document.getElementById('tracker-month')?.value === month && [...document.querySelectorAll('#tracker-day-filter option')].some(option => option.value === day), { month, day }, { timeout: 5000 });
    await page.selectOption('#tracker-day-filter', day);
  }

  // Main page: features, idle DOM stability, axe, mobile layout.
  {
    const { context, page, errors } = await openPage();
    const archiveRequests = [];
    page.on('request', request => { if (request.url().includes('/api/team-hub/notes')) archiveRequests.push(request.url()); });
    await waitReady(page);
    check('page uses shared tracker rules', await page.evaluate(() => Boolean(window.RoundTableTracker) && window.RoundTable.trackerRules === window.RoundTableTracker && window.RoundTableTracker.normalizeTrackerEntry({ notes: ' a\r\nb ' }).notes === 'a\nb'));
    const snapshotStatusChecks = await page.evaluate(() => {
      const now = Date.parse('2026-12-31T12:00:00.000Z');
      const status = ageMin => window.RoundTable.snapshotStatus({ publishedAt: new Date(now - ageMin * 60000).toISOString() }, now);
      const fresh = status(5);
      const stale = status(16);
      const missing = window.RoundTable.snapshotStatus(null, now);
      return {
        staleMs: window.RoundTable.SNAPSHOT_STALE_MS,
        fresh,
        stale,
        missing,
        metaHidden: document.getElementById('snapshot-meta')?.hidden === true,
        bannerHidden: document.getElementById('snapshot-banner')?.hidden === true
      };
    });
    check(
      'snapshot publish time shows fresh, stale and unavailable states',
      snapshotStatusChecks.staleMs === 15 * 60000
        && snapshotStatusChecks.fresh.label.startsWith('Published ') && !snapshotStatusChecks.fresh.stale
        && snapshotStatusChecks.stale.stale
        && snapshotStatusChecks.missing.stale && !snapshotStatusChecks.missing.publishedAt && snapshotStatusChecks.missing.label.includes('unavailable')
        && snapshotStatusChecks.metaHidden && snapshotStatusChecks.bannerHidden,
      JSON.stringify(snapshotStatusChecks)
    );
    check('default All projects scope shows 18 seats and 3 groups', await page.locator('.horde-member').count() === 18 && await page.locator('.horde-group').count() === 3 && await page.locator('.app-switch[data-app="all"]').getAttribute('aria-pressed') === 'true');
    const statRows = await page.locator('#app-stats-body tr').evaluateAll(rows => rows.map(row => [...row.querySelectorAll('th,td')].map(cell => cell.textContent.replace(/\s+/g, ' ').trim())));
    const footRow = await page.locator('#app-stats-foot tr').evaluateAll(rows => rows.map(row => [...row.querySelectorAll('th,td')].map(cell => cell.textContent.replace(/\s+/g, ' ').trim())));
    const expectedStatRows = state.apps.map(app => [
      fmtCount(app.history.totals.work), fmtCount(app.history.totals.bugFixes), fmtCount(app.history.totals.aiIntegrations),
      fmtCount(app.history.totals.checks), fmtHours(app.history.totals.hoursSaved), fmtMoney(app.history.totals.costSavings)
    ].join('|'));
    check('Stats by app rows use server history', statRows.length === state.apps.length && statRows.every((row, index) => row[0].includes(`${state.apps[index].history.daysLogged} day`) && row.slice(1).join('|') === expectedStatRows[index]), JSON.stringify({ statRows, expectedStatRows }));
    const expectedFoot = [fmtCount(allTotals.work), fmtCount(allTotals.bugFixes), fmtCount(allTotals.aiIntegrations), fmtCount(allTotals.checks), fmtHours(allTotals.hoursSaved), fmtMoney(allTotals.costSavings)].join('|');
    const projectDays = state.apps.reduce((sum, app) => sum + (app.history.daysLogged || 0), 0);
    check('Stats by app total row exact', footRow.length === 1 && footRow[0][0].includes(`${projectDays} project-days`) && footRow[0].slice(1).join('|') === expectedFoot, JSON.stringify({ footRow, expectedFoot, projectDays }));
    check('month KPIs and charts exact', await page.locator('.kpi-card[data-metric="work"] .kpi-value').textContent() === fmtCount(monthTotals.work) && await page.locator('.kpi-card[data-metric="checks"] .kpi-value').textContent() === fmtCount(monthTotals.checks) && await page.locator('.kpi-card[data-metric="costSavings"] .kpi-value').textContent() === fmtMoney(monthTotals.costSavings) && await page.locator('#chart-savings svg').count() === 1 && await page.locator('#chart-activity svg').count() === 1 && await page.locator('#chart-mix svg').count() === 1);

    // Export XLSX builds the workbook in the browser so it also works on GitHub Pages.
    const exportBuilder = await page.evaluate(() => ({ api: Boolean(window.RoundTableXlsx && typeof window.RoundTableXlsx.buildAllProjectsWorkbook === 'function' && typeof window.RoundTableXlsx.buildTrackerWorkbook === 'function'), fn: typeof window.RoundTable.exportTrackerWorkbook === 'function' }));
    const uiToday = new Date();
    const uiMonth = `${uiToday.getFullYear()}-${String(uiToday.getMonth() + 1).padStart(2, '0')}`;
    const [monthDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 8000 }),
      page.locator('#tracker-export').click()
    ]);
    const monthBytes = readFileSync(await monthDownload.path());
    check('Export XLSX button downloads the monthly report built in the browser', exportBuilder.api && exportBuilder.fn && monthDownload.suggestedFilename() === `All-Projects-Tracker-${uiMonth}.xlsx` && monthBytes.length > 20000 && monthBytes[0] === 0x50 && monthBytes[1] === 0x4b && monthBytes.includes(Buffer.from('Project Progress Report')) && monthBytes.includes(Buffer.from('xl/worksheets/sheet1.xml')), JSON.stringify({ exportBuilder, name: monthDownload.suggestedFilename(), bytes: monthBytes.length }));
    const [allDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 8000 }),
      page.locator('#tracker-export-all').click()
    ]);
    const allBytes = readFileSync(await allDownload.path());
    check('All months button downloads every logged month', allDownload.suggestedFilename() === 'All-Projects-Tracker-all-months.xlsx' && allBytes.length > 20000 && allBytes[0] === 0x50 && allBytes[1] === 0x4b && allBytes.includes(Buffer.from('All logged months')), JSON.stringify({ name: allDownload.suggestedFilename(), bytes: allBytes.length }));
    const crewMain = await page.evaluate(() => ({
      rootHidden: document.getElementById('bot-crew')?.hidden === true,
      bodyHidden: document.getElementById('bot-crew-body')?.hidden === true,
      expanded: document.getElementById('bot-crew-toggle')?.getAttribute('aria-expanded') || '',
      toggle: document.getElementById('bot-crew-toggle')?.textContent || '',
      idleCards: document.querySelectorAll('#bot-crew-groups .bot-group--project .bot-card[data-bot-status="idle"], #bot-crew-groups .bot-group--project .bot-card[data-bot-status="waiting"]').length,
      count: document.getElementById('bot-crew-count')?.textContent || ''
    }));
    check('bot crew section is visible, collapsed and hides idle projects by default', crewMain.rootHidden === false && crewMain.bodyHidden === true && crewMain.expanded === 'false' && crewMain.toggle === 'Show active bots' && crewMain.idleCards === 0 && (crewMain.count === 'No active projects' || crewMain.count.includes('active project')), JSON.stringify(crewMain));

    // Idle polls must not rebuild key DOM nodes.
    await page.evaluate(() => {
      window.__rtMutations = [];
      const selectors = ['#project-tracker', '#team-hub', '#watcher-inbox', '#horde-roster', '#table-talk', '#app-switcher', '#tracker-kpis', '#app-stats-body', '#seats'];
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

    // Folder watch: a file change shows live in the default All projects scope.
    const watchNoteBefore = await page.evaluate(() => document.getElementById('event-note')?.textContent || '');
    const watchFile = join(tempRoot, 'test-results', 'workforce', 'roundtable', 'folder-watch-check.txt');
    writeFileSync(watchFile, 'folder watch check\n');
    await page.waitForFunction(() => (document.getElementById('event-note')?.textContent || '').includes('Workforce Project: Folder changed: folder-watch-check.txt'), null, { timeout: 8000 }).catch(() => {});
    const watchNote = await page.evaluate(() => {
      const events = window.RoundTable.state.app?.events || [];
      const note = document.getElementById('event-note');
      return {
        text: note?.textContent || '',
        title: note?.getAttribute('title') || '',
        idle: note?.classList.contains('is-idle'),
        events: events.length,
        chronological: events.every((event, index, list) => index === 0 || (Date.parse(list[index - 1].ts) || 0) <= (Date.parse(event.ts) || 0))
      };
    });
    check('All projects folder watch shows the latest file change live', !watchNote.idle && watchNote.text.includes('Workforce Project: Folder changed: folder-watch-check.txt') && watchNote.text !== watchNoteBefore && watchNote.title === 'roundtable/folder-watch-check.txt' && watchNote.events >= 1 && watchNote.chronological, JSON.stringify({ watchNoteBefore, watchNote }));
    rmSync(watchFile, { force: true });
    const watchCap = await page.evaluate(() => {
      const input = Array.from({ length: 20 }, (_, index) => ({
        ts: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
        text: `Event ${index}`,
        path: `file-${index}.txt`,
        kind: 'changed'
      })).reverse();
      const app = window.RoundTable.buildAllProjectsApp([{ id: 'cap', name: 'Cap App', agents: [], feed: [], events: input, updatedAt: input[0].ts }], null);
      return {
        count: app.events.length,
        first: app.events[0]?.text || '',
        last: app.events[app.events.length - 1]?.text || '',
        chronological: app.events.every((event, index, list) => index === 0 || list[index - 1].ts <= event.ts)
      };
    });
    check('All projects events keep the newest 12 in time order', watchCap.count === 12 && watchCap.first === 'Cap App: Event 8' && watchCap.last === 'Cap App: Event 19' && watchCap.chronological, JSON.stringify(watchCap));

    // Archive and day filter.
    const archiveStateNow = (await getJson(`${base}/api/state`)).body;
    const archiveHubNotesNow = await fetchAllHubNotes(base);
    const archiveExpectedTotal = archiveStateNow.apps.reduce((sum, app) => sum + (app.feed?.length || 0), 0) + archiveHubNotesNow.length;
    const pageArchiveRequestsBefore = archiveRequests.length;
    const initialArchive = await page.evaluate(() => ({
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      more: document.getElementById('talk-more')?.textContent || '',
      hubLoaded: Array.isArray(window.RoundTable.state.hubNotes) ? window.RoundTable.state.hubNotes.length : -1,
      hubHasMore: window.RoundTable.state.hubNotesHasMore === true,
      oldestHub: Boolean(document.querySelector('.talk-item[data-message-id="hub:hub-archive-001"]')),
      items: document.querySelectorAll('.talk-item').length
    }));
    check('Table talk starts with the newest 60 Team Hub notes and an archive button', initialArchive.hubLoaded === 60 && initialArchive.hubHasMore && !initialArchive.oldestHub && initialArchive.items === 4 && initialArchive.more === 'Load 20 older updates' && initialArchive.summary === `${archiveExpectedTotal} notes` && archiveRequests.length === pageArchiveRequestsBefore, JSON.stringify({ initialArchive, archiveExpectedTotal, requests: archiveRequests.length }));
    const openingTalk = await page.evaluate(() => {
      const rt = window.RoundTable;
      const items = [...document.querySelectorAll('#talk-list .talk-item')];
      const first = items[0];
      const ordered = rt.orderedTalkEntries(rt.state.messages);
      const flags = ordered.map(entry => entry.routine);
      const firstRoutine = flags.indexOf(true);
      const lastMeaningful = flags.lastIndexOf(false);
      return {
        items: items.length,
        watchers: items.filter(item => item.classList.contains('is-watcher')).length,
        roles: items.map(item => item.querySelector('.talk-role')?.textContent || ''),
        activeId: document.querySelector('.talk-item.is-active')?.dataset.messageId || '',
        firstId: first?.dataset.messageId || '',
        activeIndex: rt.state.activeIndex,
        firstIndex: Number(first?.dataset.index),
        bubbleName: document.getElementById('bubble-name')?.textContent || '',
        firstName: first?.querySelector('.talk-name')?.textContent || '',
        orderedCount: ordered.length,
        messageCount: rt.state.messages.length,
        routineCount: flags.filter(Boolean).length,
        firstRoutine,
        lastMeaningful
      };
    });
    check('Table talk opens on meaningful team updates before routine watcher check-ins', openingTalk.items === 4 && openingTalk.watchers === 0 && openingTalk.roles.every(role => !role.toLowerCase().includes('watcher')) && openingTalk.activeId === openingTalk.firstId && openingTalk.activeIndex === openingTalk.firstIndex && openingTalk.bubbleName === openingTalk.firstName && openingTalk.orderedCount === openingTalk.messageCount && openingTalk.routineCount > 0 && openingTalk.firstRoutine > 0 && openingTalk.lastMeaningful < openingTalk.firstRoutine, JSON.stringify(openingTalk));
    const scrollStart = await page.evaluate(() => {
      const rt = window.RoundTable;
      const list = document.getElementById('talk-list');
      rt.state.visibleCount = rt.state.messages.length;
      rt.renderFeed('keep');
      list.scrollTop = list.scrollHeight;
      list.dispatchEvent(new Event('scroll'));
      return { hub: rt.state.hubNotes.length, messages: rt.state.messages.length, hasMore: rt.state.hubNotesHasMore };
    });
    await page.waitForFunction(start => {
      const rt = window.RoundTable;
      return rt.state.hubNotes.length > start.hub && rt.state.messages.length > start.messages;
    }, scrollStart, { timeout: 8000 });
    const scrollLoaded = await page.evaluate(() => ({
      hub: window.RoundTable.state.hubNotes.length,
      messages: window.RoundTable.state.messages.length,
      items: document.querySelectorAll('.talk-item').length,
      more: document.getElementById('talk-more')?.textContent || ''
    }));
    check('Scrolling to the bottom of Table talk loads older Team Hub notes', scrollStart.hub === 60 && scrollStart.hasMore && scrollLoaded.hub > scrollStart.hub && scrollLoaded.messages > scrollStart.messages && scrollLoaded.items === scrollLoaded.messages && scrollLoaded.more.startsWith('Load '), JSON.stringify({ scrollStart, scrollLoaded }));
    let archiveClicks = 0;
    while (archiveClicks < 80) {
      const hasMoreButton = await page.evaluate(() => Boolean(document.getElementById('talk-more')));
      if (!hasMoreButton) break;
      const beforeItems = await page.evaluate(() => {
        const count = document.querySelectorAll('.talk-item').length;
        document.getElementById('talk-more')?.click();
        return count;
      });
      await page.waitForFunction(prev => {
        const button = document.getElementById('talk-more');
        return !button || document.querySelectorAll('.talk-item').length > prev;
      }, beforeItems, { timeout: 8000 });
      archiveClicks += 1;
    }
    const archiveEnd = await page.evaluate(() => ({
      hubLoaded: window.RoundTable.state.hubNotes.length,
      hubHasMore: window.RoundTable.state.hubNotesHasMore,
      hasMoreButton: Boolean(document.getElementById('talk-more')),
      archiveNote: document.getElementById('talk-archive-note')?.textContent || ''
    }));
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
    const talkSummary = await page.evaluate(() => {
      const divider = document.querySelector('.talk-routine-divider');
      const allItems = [...document.querySelectorAll('.talk-item')];
      const afterDivider = item => Boolean(divider && (divider.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING));
      return {
        items: allItems.length,
        replies: [...document.querySelectorAll('.talk-reply')].map(node => node.textContent).filter(text => text.startsWith('Replying to ')).length,
        days: document.querySelectorAll('.talk-day').length,
        oldestHub: document.querySelector('.talk-item[data-message-id="hub:hub-archive-001"] .talk-text')?.textContent || '',
        routineDividers: document.querySelectorAll('.talk-routine-divider').length,
        routineText: divider?.textContent || '',
        watchersBeforeDivider: allItems.filter(item => item.classList.contains('is-watcher') && !afterDivider(item)).length,
        nonWatchersAfterDivider: allItems.filter(item => !item.classList.contains('is-watcher') && afterDivider(item)).length,
        watchersAfterDivider: allItems.filter(item => item.classList.contains('is-watcher') && afterDivider(item)).length
      };
    });
    check('archive renders every talk note with reply labels and day dividers', talkSummary.items === expectedTalk.count && talkSummary.replies === expectedTalk.replies && talkSummary.days === expectedTalk.days && expectedTalk.count === archiveExpectedTotal && expectedTalk.count >= 134 && expectedTalk.replies >= 53 && expectedTalk.days >= 4, JSON.stringify({ expectedTalk, archiveExpectedTotal, talkSummary }));
    check('archive keeps routine watcher check-ins below a separate divider after all team updates', talkSummary.routineDividers === 1 && talkSummary.routineText === 'Routine watcher check-ins' && talkSummary.watchersBeforeDivider === 0 && talkSummary.nonWatchersAfterDivider === 0 && talkSummary.watchersAfterDivider > 0, JSON.stringify(talkSummary));
    check('Table talk archive fetches older Team Hub notes only when loading the archive', archiveRequests.length > pageArchiveRequestsBefore && archiveEnd.hubLoaded === archiveHubNotesNow.length && !archiveEnd.hubHasMore && !archiveEnd.hasMoreButton && archiveEnd.archiveNote === 'Start of conversation' && talkSummary.oldestHub.includes('Archived chat note 1 for full Table talk history.'), JSON.stringify({ archiveRequests: archiveRequests.length - pageArchiveRequestsBefore, archiveEnd, oldestHub: talkSummary.oldestHub }));
    await chooseTrackerDay(page, '2026-12-11');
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

  // Shared Team Hub section: notes, presence, live stats, composer and focus.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    await page.waitForFunction(() => document.querySelectorAll('#team-hub-notes .team-hub-note').length >= 3 && document.getElementById('team-hub-status')?.classList.contains('is-live'), null, { timeout: 8000 });
    const waitUiPresence = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'presence', id: 'chat-wait', label: 'Waiting chat', role: 'QA', status: 'waiting', summary: 'Waiting on input' }) });
    await page.waitForFunction(() => document.querySelector('#team-hub-sessions .team-hub-session[data-session-id="chat-wait"]')?.querySelector('.team-hub-session-state')?.textContent === 'Waiting' && document.querySelector('.bot-card[data-bot-source="team-hub"][data-bot-id="chat-check"]') && !document.querySelector('.bot-card[data-bot-source="team-hub"][data-bot-id="chat-wait"]'), null, { timeout: 8000 });
    const hubStateNow = (await getJson(`${base}/api/team-hub`)).body;
    const sectionOrder = await page.evaluate(() => {
      const hub = document.getElementById('team-hub');
      const tracker = document.getElementById('project-tracker');
      return {
        beforeTracker: Boolean(hub && tracker && (hub.compareDocumentPosition(tracker) & Node.DOCUMENT_POSITION_FOLLOWING)),
        heading: document.getElementById('team-hub-title')?.textContent || ''
      };
    });
    check('team hub section renders above the tracker with its heading', sectionOrder.beforeTracker && sectionOrder.heading === 'One team across every chat', JSON.stringify(sectionOrder));
    const hubView = await page.evaluate(() => ({
      stats: [...document.querySelectorAll('#team-hub-stats .team-hub-stat')].map(card => ({ metric: card.dataset.metric || '', value: card.querySelector('.team-hub-stat-value')?.textContent || '', sub: card.querySelector('.team-hub-stat-sub')?.textContent || '' })),
      notes: [...document.querySelectorAll('#team-hub-notes .team-hub-note')].map(note => ({ from: note.querySelector('.team-hub-note-from')?.textContent || '', role: note.querySelector('.team-hub-role')?.textContent || '', text: note.querySelector('.team-hub-note-text')?.textContent || '', id: note.dataset.noteId || '' })),
      sessions: [...document.querySelectorAll('#team-hub-sessions .team-hub-session')].map(item => ({ id: item.dataset.sessionId || '', label: item.querySelector('.team-hub-session-label')?.textContent || '', role: item.querySelector('.team-hub-role')?.textContent || '', state: item.querySelector('.team-hub-session-state')?.textContent || '', summary: item.querySelector('.team-hub-session-summary')?.textContent || '', className: item.className, savings: item.querySelector('.team-hub-session-savings')?.textContent || '' })),
      botCards: [...document.querySelectorAll('.bot-card')].map(card => ({ id: card.dataset.botId || '', source: card.dataset.botSource || '', status: card.dataset.botStatus || '', state: card.querySelector('.bot-state')?.textContent || '', borderLeft: getComputedStyle(card).borderLeftColor })),
      noteCount: document.getElementById('team-hub-note-count')?.textContent || '',
      status: document.getElementById('team-hub-status')?.textContent || '',
      apps: [...document.querySelectorAll('#team-hub-apps .team-hub-app')].map(node => node.dataset.app || '')
    }));
    const workValue = hubStateNow.stats.totals.work.toLocaleString('en-US');
    const checksValue = hubStateNow.stats.totals.checks.toLocaleString('en-US');
    const costValue = hubStateNow.stats.totals.costSavings.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: hubStateNow.stats.totals.costSavings % 1 ? 2 : 0, maximumFractionDigits: 2 });
    check('team hub shows live shared totals and project chips', hubView.stats.length === 6 && hubView.stats.find(item => item.metric === 'work')?.value === workValue && hubView.stats.find(item => item.metric === 'checks')?.value === checksValue && hubView.stats.find(item => item.metric === 'costSavings')?.value === costValue && hubView.stats.every(item => item.sub.startsWith('Today:')) && hubView.apps.length === 3, JSON.stringify(hubView.stats));
    check('team hub shows shared notes and active sessions from the server', hubView.notes.length >= 3 && hubView.notes.every((note, index) => note.id === hubStateNow.notes[index]?.id && note.text === hubStateNow.notes[index]?.text) && hubStateNow.notes.some(item => item.from === 'UI Agent' && item.text === 'CLI note live') && hubView.sessions.some(item => item.id === 'chat-check' && item.label === 'Check chat' && item.role === 'QA' && item.state === 'Active' && item.summary === 'Testing team hub') && hubView.noteCount.startsWith(`${hubStateNow.noteCount} note`) && hubView.status.startsWith('Live'), JSON.stringify({ notes: hubView.notes[0], sessions: hubView.sessions, noteCount: hubView.noteCount, status: hubView.status }));
    const hubCheckSession = hubView.sessions.find(item => item.id === 'chat-check');
    const hubWaitSession = hubView.sessions.find(item => item.id === 'chat-wait');
    const hubChatCard = hubView.botCards.find(item => item.source === 'team-hub' && item.id === 'chat-check');
    const hubWaitCard = hubView.botCards.find(item => item.source === 'team-hub' && item.id === 'chat-wait');
    check('team hub marks working sessions, labels waiting sessions, shows per-chat savings and hides inactive chats in Bot Crew', waitUiPresence.status === 200 && waitUiPresence.body.session?.active === false && hubCheckSession?.state === 'Active' && hubCheckSession?.className.includes('is-active') && hubCheckSession?.savings.startsWith('Saved 0.08 h') && hubCheckSession?.savings.includes('$4') && hubWaitSession?.state === 'Waiting' && hubWaitSession?.className.includes('is-waiting') && !hubWaitSession?.className.includes('is-active') && hubWaitSession?.savings === '' && hubChatCard?.status === 'live' && hubChatCard?.state === 'Reporting now' && hubChatCard?.borderLeft === 'rgb(46, 155, 103)' && !hubWaitCard && hubView.botCards.every(card => card.status === 'live' || card.status === 'recent'), JSON.stringify({ hubCheckSession, hubWaitSession, hubChatCard, botStatuses: hubView.botCards.map(card => `${card.source}:${card.id}:${card.status}`) }));
    const waitUiLeave = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'presence', id: 'chat-wait', status: 'left' }) });
    await page.waitForFunction(() => !document.querySelector('#team-hub-sessions .team-hub-session[data-session-id="chat-wait"]'), null, { timeout: 8000 });

    await page.locator('#team-hub-text').focus();
    await page.evaluate(() => {
      const session = document.querySelector('#team-hub-sessions .team-hub-session.is-active');
      window.__hubKeep = { session, dot: session ? session.querySelector('.team-hub-session-dot') : null };
    });
    const livePost = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', from: 'Runner', role: 'Live', text: 'Browser live hub check <script>window.__hubXss=1</script>', session: 'chat-live' }) });
    check('team hub live API post accepts a sanitized note', livePost.status === 201 && livePost.body.entry?.text === 'Browser live hub check', JSON.stringify(livePost.body.entry));
    await page.waitForFunction(() => document.querySelector('#team-hub-notes .team-hub-note .team-hub-note-text')?.textContent === 'Browser live hub check', null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelector('.talk-item .talk-text')?.textContent === 'Browser live hub check', null, { timeout: 8000 });
    const liveTalk = await page.evaluate(() => {
      const first = document.querySelector('.talk-item');
      return {
        id: first?.dataset.messageId || '',
        name: first?.querySelector('.talk-name')?.textContent || '',
        project: first?.querySelector('.talk-project')?.textContent || '',
        text: first?.querySelector('.talk-text')?.textContent || '',
        agent: first?.dataset.agent || '',
        role: first?.querySelector('.talk-role')?.textContent || '',
        sessionTitle: first?.querySelector('.talk-name')?.getAttribute('title') || '',
        pill: document.getElementById('poll-meta')?.textContent || '',
        isNew: first?.classList.contains('is-new'),
        hubItems: document.querySelectorAll('.talk-item[data-agent="team-hub"]').length,
        index: (window.RoundTable.state.messages || []).findIndex(item => item.author === 'Runner' && item.text === 'Browser live hub check')
      };
    });
    check('Team Hub chat note appears live as the newest Table talk update', liveTalk.name === 'Runner' && liveTalk.project === 'Team Hub' && liveTalk.text === 'Browser live hub check' && liveTalk.agent === 'team-hub' && liveTalk.role === 'Live' && liveTalk.sessionTitle === 'Session chat-live' && liveTalk.pill === 'updated just now' && liveTalk.isNew && liveTalk.hubItems >= 1 && liveTalk.index >= 0, JSON.stringify(liveTalk));
    const hubNodes = await page.evaluate(() => {
      const session = document.querySelector('#team-hub-sessions .team-hub-session.is-active');
      return {
        hadSession: Boolean(window.__hubKeep.session),
        dotSame: Boolean(window.__hubKeep.dot) && window.__hubKeep.dot === (session ? session.querySelector('.team-hub-session-dot') : null),
        sessionSame: Boolean(window.__hubKeep.session) && window.__hubKeep.session === session
      };
    });
    check('team hub live note keeps the active session node and pulse animation', hubNodes.hadSession && hubNodes.dotSame && hubNodes.sessionSame, JSON.stringify(hubNodes));
    const liveHub = await page.evaluate(() => ({ firstFrom: document.querySelector('#team-hub-notes .team-hub-note .team-hub-note-from')?.textContent || '', focus: document.activeElement?.id || '', xss: window.__hubXss, apiXss: window.__hubApiXss }));
    check('team hub updates live on the shared poll and keeps composer focus', liveHub.firstFrom === 'Runner' && liveHub.focus === 'team-hub-text' && liveHub.xss === undefined && liveHub.apiXss === undefined, JSON.stringify(liveHub));

    const linkPost = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', from: 'Link Check', role: 'QA', text: 'Report: https://example.com/report. Also (https://example.com/path), and javascript:alert(1) and data:text/html,bad.', session: 'chat-links' }) });
    const linkId = linkPost.body.entry?.id || '';
    await page.waitForFunction(id => Boolean(document.querySelector(`#team-hub-notes .team-hub-note[data-note-id="${id}"] .team-hub-note-link`)), linkId, { timeout: 8000 });
    const linkView = await page.evaluate(id => {
      const note = document.querySelector(`#team-hub-notes .team-hub-note[data-note-id="${id}"]`);
      const text = note?.querySelector('.team-hub-note-text');
      const links = [...(note?.querySelectorAll('.team-hub-note-link') || [])].map(link => ({
        href: link.getAttribute('href') || '',
        text: link.textContent || '',
        target: link.getAttribute('target') || '',
        rel: link.getAttribute('rel') || '',
        next: link.nextSibling?.nodeType === Node.TEXT_NODE ? link.nextSibling.nodeValue || '' : ''
      }));
      return { text: text?.textContent || '', links, details: Boolean(note?.querySelector('.team-hub-note-more')) };
    }, linkId);
    check('Team Hub notes render safe http(s) links and drop trailing punctuation', linkPost.status === 201 && Boolean(linkId) && linkView.links.length === 2 && linkView.links.every(link => /^https?:\/\//.test(link.href) && link.target === '_blank' && link.rel === 'noopener noreferrer') && linkView.links[0].href === 'https://example.com/report' && linkView.links[0].text === 'https://example.com/report' && linkView.links[0].next.startsWith('.') && linkView.links[1].href === 'https://example.com/path' && linkView.links[1].text === 'https://example.com/path' && linkView.links[1].next.startsWith('),') && linkView.text.includes('javascript:alert(1)') && linkView.text.includes('data:text/html,bad') && !linkView.links.some(link => /javascript:|data:/i.test(link.href)) && linkView.details === false, JSON.stringify({ status: linkPost.status, linkView }));

    await page.locator('#team-hub-text').fill('');
    await page.locator('#team-hub-post').click();
    const validation = await page.evaluate(() => ({ errorHidden: document.getElementById('team-hub-error')?.hidden, error: document.getElementById('team-hub-error')?.textContent || '', focus: document.activeElement?.id || '' }));
    check('team hub composer validates an empty update inline', validation.errorHidden === false && validation.error.includes('Write a short update') && validation.focus === 'team-hub-text', JSON.stringify(validation));
    await page.locator('#team-hub-from').fill('UX Tester');
    await page.locator('#team-hub-role').fill('QA');
    await page.waitForFunction(() => [...document.querySelectorAll('#team-hub-project option')].some(option => option.value === 'workforce'), null, { timeout: 8000 });
    await page.locator('#team-hub-project').selectOption('workforce');
    await page.locator('#team-hub-text').fill('Composer note from the team hub');
    await page.locator('#team-hub-post').click();
    await page.waitForFunction(() => document.querySelector('#team-hub-notes .team-hub-note .team-hub-note-text')?.textContent === 'Composer note from the team hub' && document.getElementById('team-hub-post')?.disabled === false && document.getElementById('team-hub-text')?.value === '', null, { timeout: 8000 });
    const composer = await page.evaluate(() => ({ firstFrom: document.querySelector('#team-hub-notes .team-hub-note .team-hub-note-from')?.textContent || '', role: document.querySelector('#team-hub-notes .team-hub-note .team-hub-role')?.textContent || '', projectTag: document.querySelector('#team-hub-notes .team-hub-note .team-hub-project-tag')?.textContent || '', projectValue: document.getElementById('team-hub-project')?.value || '', textarea: document.getElementById('team-hub-text')?.value || '', errorHidden: document.getElementById('team-hub-error')?.hidden, button: document.getElementById('team-hub-post')?.textContent || '', session: window.RoundTable.getTeamHubSessionId() }));
    const afterComposer = (await getJson(`${base}/api/team-hub`)).body;
    const composed = afterComposer.notes.find(note => note.text === 'Composer note from the team hub');
    check('team hub composer posts a note with an optional project tag and the local session id', composer.firstFrom === 'UX Tester' && composer.role === 'QA' && composer.projectTag === 'Workforce Project' && composer.projectValue === '' && composer.textarea === '' && composer.errorHidden === true && composer.button === 'Post update' && composed?.from === 'UX Tester' && composed?.role === 'QA' && composed?.project === 'workforce' && composed?.session === composer.session && composer.session.length > 4, JSON.stringify({ composer, composed }));

    const joinCli = runCli('presence', '--id', 'browser-cli-chat', '--label', 'Other chat', '--role', 'UX', '--status', 'active', '--summary', 'Live presence check');
    await page.waitForFunction(() => document.querySelector('#team-hub-sessions .team-hub-session[data-session-id="browser-cli-chat"] .team-hub-session-summary')?.textContent === 'Live presence check', null, { timeout: 8000 });
    const joined = await page.evaluate(() => ({ label: document.querySelector('#team-hub-sessions .team-hub-session[data-session-id="browser-cli-chat"] .team-hub-session-label')?.textContent || '', state: document.querySelector('#team-hub-sessions .team-hub-session[data-session-id="browser-cli-chat"] .team-hub-session-state')?.textContent || '' }));
    const leaveCli = runCli('leave', '--id', 'browser-cli-chat');
    await page.waitForFunction(() => !document.querySelector('#team-hub-sessions .team-hub-session[data-session-id="browser-cli-chat"]'), null, { timeout: 8000 });
    check('team hub sessions appear and leave live from the shared CLI', joinCli.status === 0 && leaveCli.status === 0 && joined.label === 'Other chat' && joined.state === 'Active', JSON.stringify({ joined, joinStatus: joinCli.status, leaveStatus: leaveCli.status }));

    const statsPayload = (await getJson(`${base}/api/state`)).body;
    statsPayload.teamHub.stats.totals.work += 1;
    statsPayload.teamHub.stats.today.work += 1;
    statsPayload.teamHub.updatedAt = new Date().toISOString();
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(statsPayload) }));
    const expectedWork = statsPayload.teamHub.stats.totals.work.toLocaleString('en-US');
    await page.waitForFunction(expected => document.querySelector('#team-hub-stats .team-hub-stat[data-metric="work"] .team-hub-stat-value')?.textContent === expected, expectedWork, { timeout: 6000 });
    const liveStat = await page.evaluate(() => ({ value: document.querySelector('#team-hub-stats .team-hub-stat[data-metric="work"] .team-hub-stat-value')?.textContent || '', sub: document.querySelector('#team-hub-stats .team-hub-stat[data-metric="work"] .team-hub-stat-sub')?.textContent || '' }));
    check('team hub stats refresh live from tracker updates', liveStat.value === expectedWork && liveStat.sub === `Today: ${statsPayload.teamHub.stats.today.work}`, JSON.stringify({ liveStat, expectedWork }));
    await page.unroute('**/api/state*');

    const usageServer = (await getJson(`${base}/api/workflows`)).body.usageSummary || {};
    await page.waitForFunction(counts => {
      const text = document.getElementById('workflow-usage-summary')?.textContent || '';
      return text.includes(`Project workflows used this week: ${counts.project}`) && text.includes(`Internal or unassigned workflows used this week: ${counts.internal}`);
    }, { project: usageServer.projectWorkflowsThisWeek, internal: usageServer.internalWorkflowsThisWeek }, { timeout: 8000 });
    const usageView = await page.evaluate(() => ({
      hidden: document.getElementById('workflow-usage-summary')?.hidden,
      inWorkflows: Boolean(document.querySelector('#workflows #workflow-usage-summary')),
      projectStat: document.querySelector('#workflow-usage-summary .workflow-usage-project')?.textContent || '',
      internalStat: document.querySelector('#workflow-usage-summary .workflow-usage-internal')?.textContent || '',
      missing: document.querySelector('#workflow-usage-summary .workflow-usage-missing:not(.workflow-usage-inactive)')?.textContent || '',
      inactive: document.querySelector('#workflow-usage-summary .workflow-usage-inactive')?.textContent || ''
    }));
    const missingProjectNames = (usageServer.projectsWithoutWorkflow || []).map(item => item.name);
    const inactiveProjectNames = (usageServer.projectsWithoutActivityThisWeek || []).map(item => item.name);
    check('Automated workflow summary splits weekly workflows and lists projects with no workflow', usageView.hidden === false && usageView.inWorkflows && usageView.projectStat === `Project workflows used this week: ${usageServer.projectWorkflowsThisWeek}` && usageView.internalStat === `Internal or unassigned workflows used this week: ${usageServer.internalWorkflowsThisWeek}` && usageView.missing.startsWith('Projects with no workflow: ') && (missingProjectNames.length ? missingProjectNames.every(name => usageView.missing.includes(name)) : usageView.missing === 'Projects with no workflow: none') && usageView.inactive.startsWith('Projects with no workflow activity this week: ') && (inactiveProjectNames.length ? inactiveProjectNames.every(name => usageView.inactive.includes(name)) : usageView.inactive === 'Projects with no workflow activity this week: none'), JSON.stringify({ usageView, usageServer }));

    // Fix requests section: severity order, composer, card actions and Team Hub notes.
    const fixServerBeforeUi = (await getJson(`${base}/api/fix-requests`)).body;
    const fixView = await page.evaluate(() => ({
      ids: [...document.querySelectorAll('#fix-requests-list .fix-request')].map(node => node.dataset.requestId || ''),
      severities: [...document.querySelectorAll('#fix-requests-list .fix-request')].slice(0, 3).map(node => node.dataset.severity || ''),
      firstTitle: document.querySelector('#fix-requests-list .fix-request .fix-request-title')?.textContent || '',
      summary: document.getElementById('fix-requests-summary')?.textContent || '',
      count: document.getElementById('fix-requests-count')?.textContent || '',
      emptyHidden: document.getElementById('fix-requests-empty')?.hidden
    }));
    check('fix requests section shows the severity-sorted queue from the server', fixView.ids.join(',') === fixServerBeforeUi.requests.map(item => item.id).join(',') && fixView.ids[0] === 'fix-high-old' && fixView.ids.at(-1) === fixServerBeforeUi.requests.at(-1)?.id && fixView.ids.length === fixServerBeforeUi.requests.length && fixView.severities.every(item => item === 'high') && fixView.firstTitle === 'High older' && fixView.summary.includes('5 active') && fixView.summary.includes('3 high') && fixView.summary.includes('1 done') && fixView.count === '6 requests' && fixView.emptyHidden === true, JSON.stringify({ fixView, expected: fixServerBeforeUi.requests.map(item => item.id) }));

    const fixDialogBefore = await page.evaluate(() => ({ open: document.getElementById('fix-request-dialog')?.open === true, inlineForm: Boolean(document.querySelector('#fix-requests #fix-request-form')) }));
    await page.locator('#fix-request-open').click();
    await page.waitForFunction(() => document.getElementById('fix-request-dialog')?.open === true, null, { timeout: 5000 });
    const fixDialogOpen = await page.evaluate(() => ({
      open: document.getElementById('fix-request-dialog')?.open === true,
      modal: document.getElementById('fix-request-dialog')?.matches(':modal') === true,
      focus: document.activeElement?.id || '',
      formInside: Boolean(document.querySelector('#fix-request-dialog #fix-request-form')),
      projectOptions: [...(document.getElementById('fix-request-project')?.options || [])].map(option => [option.value, option.textContent || '']),
      appInput: Boolean(document.getElementById('fix-request-app'))
    }));
    check('fix request button opens the new-request modal with the title focused and a monitored-project picker', fixDialogBefore.open === false && fixDialogBefore.inlineForm === false && fixDialogOpen.open && fixDialogOpen.modal && fixDialogOpen.focus === 'fix-request-title' && fixDialogOpen.formInside && fixDialogOpen.projectOptions.length === 4 && fixDialogOpen.projectOptions[0]?.[0] === '' && fixDialogOpen.projectOptions[0]?.[1] === 'Internal or unassigned' && fixDialogOpen.projectOptions.some(option => option[0] === 'act-managers' && option[1] === 'ACT + Manager Console') && fixDialogOpen.appInput === false, JSON.stringify({ fixDialogBefore, fixDialogOpen }));

    await page.locator('#fix-request-add').click();
    await page.waitForFunction(() => document.getElementById('fix-requests-error')?.hidden === false, null, { timeout: 5000 });
    const fixValidation = await page.evaluate(() => ({ error: document.getElementById('fix-requests-error')?.textContent || '', errorHidden: document.getElementById('fix-requests-error')?.hidden, focus: document.activeElement?.id || '', count: document.querySelectorAll('#fix-requests-list .fix-request').length, dialogOpen: document.getElementById('fix-request-dialog')?.open === true }));
    check('fix request form validates an empty title inline and keeps focus', fixValidation.errorHidden === false && fixValidation.error.includes('Add a short title') && fixValidation.focus === 'fix-request-title' && fixValidation.count === fixServerBeforeUi.requests.length && fixValidation.dialogOpen, JSON.stringify(fixValidation));

    await page.locator('#fix-request-severity').selectOption('high');
    await page.locator('#fix-request-project').selectOption('act-managers');
    await page.locator('#fix-request-title').fill('UI high fix <img src=x onerror=window.__fixUiXss=1>');
    await page.locator('#fix-request-details').fill('Details from UI');
    await page.locator('#fix-request-from').fill('UI Tester');
    await page.locator('#fix-request-add').click();
    await page.waitForFunction(() => document.getElementById('fix-request-title')?.value === '' && document.getElementById('fix-request-project')?.value === '' && document.getElementById('fix-request-add')?.disabled === false && document.getElementById('fix-request-dialog')?.open === false && [...document.querySelectorAll('#fix-requests-list .fix-request')].some(node => (node.querySelector('.fix-request-title')?.textContent || '') === 'UI high fix') && [...document.querySelectorAll('#team-hub-notes .team-hub-note-text')].some(node => (node.textContent || '').startsWith('New fix request [HIGH] UI high fix')), null, { timeout: 8000 });
    const fixServerAfterUi = (await getJson(`${base}/api/fix-requests`)).body;
    const uiFix = fixServerAfterUi.requests.find(item => item.title === 'UI high fix');
    const uiFixId = uiFix?.id || '';
    const uiSession = await page.evaluate(() => window.RoundTable.getTeamHubSessionId());
    const fixAdded = await page.evaluate(id => ({
      ids: [...document.querySelectorAll('#fix-requests-list .fix-request')].map(node => node.dataset.requestId || ''),
      titleValue: document.getElementById('fix-request-title')?.value || '',
      detailsValue: document.getElementById('fix-request-details')?.value || '',
      projectValue: document.getElementById('fix-request-project')?.value || '',
      cardProjectId: document.querySelector(`#fix-requests-list .fix-request[data-request-id="${id}"]`)?.dataset.projectId || '',
      cardMeta: document.querySelector(`#fix-requests-list .fix-request[data-request-id="${id}"] .fix-request-meta`)?.textContent || '',
      button: document.getElementById('fix-request-add')?.textContent || '',
      errorHidden: document.getElementById('fix-requests-error')?.hidden,
      dialogOpen: document.getElementById('fix-request-dialog')?.open === true,
      focus: document.activeElement?.id || '',
      hubFirst: [...document.querySelectorAll('#team-hub-notes .team-hub-note')].find(note => (note.querySelector('.team-hub-note-text')?.textContent || '').startsWith('New fix request [HIGH] UI high fix'))?.querySelector('.team-hub-note-text')?.textContent || '',
      hubFrom: [...document.querySelectorAll('#team-hub-notes .team-hub-note')].find(note => (note.querySelector('.team-hub-note-text')?.textContent || '').startsWith('New fix request [HIGH] UI high fix'))?.querySelector('.team-hub-note-from')?.textContent || '',
      xss: window.__fixUiXss
    }), uiFixId);
    check('fix request composer links the picked project, adds a high request, updates the queue and posts to Team Hub', Boolean(uiFix) && uiFix.severity === 'high' && uiFix.app === 'ACT + Manager Console' && uiFix.projectId === 'act-managers' && uiFix.from === 'UI Tester' && uiFix.details === 'Details from UI' && uiFix.session === uiSession && fixServerAfterUi.counts.highOpen === 4 && fixServerAfterUi.counts.active === 6 && fixAdded.ids.join(',') === fixServerAfterUi.requests.map(item => item.id).join(',') && fixAdded.ids.indexOf(uiFixId) === 3 && fixAdded.titleValue === '' && fixAdded.detailsValue === '' && fixAdded.projectValue === '' && fixAdded.cardProjectId === 'act-managers' && fixAdded.cardMeta.startsWith('ACT + Manager Console · ') && fixAdded.button === 'Add fix request' && fixAdded.errorHidden === true && fixAdded.dialogOpen === false && fixAdded.focus === 'fix-request-open' && fixAdded.hubFirst === `New fix request [HIGH] UI high fix (ACT + Manager Console) — Details from UI [${uiFixId}]` && fixAdded.hubFrom === 'UI Tester' && fixAdded.xss === undefined, JSON.stringify({ uiFix, fixAdded }));

    await page.locator(`#fix-requests-list .fix-request[data-request-id="${uiFixId}"] button[data-fix-action="done"]`).click();
    await page.waitForFunction(id => document.querySelector(`#fix-requests-list .fix-request[data-request-id="${id}"]`)?.classList.contains('is-done'), uiFixId, { timeout: 8000 });
    const fixDoneState = (await getJson(`${base}/api/fix-requests`)).body;
    const uiFixDone = fixDoneState.requests.find(item => item.id === uiFixId);
    const fixDoneView = await page.evaluate(id => {
      const item = document.querySelector(`#fix-requests-list .fix-request[data-request-id="${id}"]`);
      return { status: item?.querySelector('.fix-request-status')?.textContent || '', button: item?.querySelector('button[data-fix-action]')?.dataset.fixAction || '', hubFirst: [...document.querySelectorAll('#team-hub-notes .team-hub-note-text')].map(node => node.textContent || '').find(text => text.startsWith('Fixed fix request [HIGH] UI high fix')) || '' };
    }, uiFixId);
    check('fix request card marks done, updates counts and posts the fix note', uiFixDone?.status === 'done' && uiFixDone.completedAt && uiFixDone.resolution.includes('Marked done') && fixDoneState.counts.done === 2 && fixDoneView.status.startsWith('Done') && fixDoneView.button === 'reopen' && fixDoneView.hubFirst.startsWith('Fixed fix request [HIGH] UI high fix (ACT + Manager Console) — Marked done'), JSON.stringify({ uiFixDone, fixDoneView }));

    const reminderToday = localDateKey(new Date());
    const actTrackerPath = join(tempRoot, 'test-results', 'act-managers', 'roundtable', 'tracker.json');
    const actDayBeforeReminder = JSON.parse(readFileSync(actTrackerPath, 'utf8')).days?.[reminderToday] || null;
    await page.waitForFunction(id => {
      const banner = document.getElementById('workflow-tracker-reminders');
      const item = banner?.querySelector(`[data-tracker-reminder-request="${id}"]`);
      return Boolean(banner && !banner.hidden && item) && Boolean(document.querySelector(`#workflows-list .workflow-reminder[data-tracker-reminder-request="${id}"]`));
    }, uiFixId, { timeout: 10000 });
    const reminderUi = await page.evaluate(id => {
      const banner = document.getElementById('workflow-tracker-reminders');
      const item = banner?.querySelector(`[data-tracker-reminder-request="${id}"]`);
      const workflowItem = document.querySelector(`#workflows-list .workflow-reminder[data-tracker-reminder-request="${id}"]`);
      const button = item?.querySelector('button[data-tracker-reminder-action="open"]');
      return {
        hidden: banner?.hidden,
        title: banner?.querySelector('.workflow-reminders-title')?.textContent || '',
        text: item?.textContent || '',
        buttonLabel: button?.textContent || '',
        buttonAria: button?.getAttribute('aria-label') || '',
        buttonApp: button?.dataset.trackerReminderApp || '',
        buttonDate: button?.dataset.trackerReminderDate || '',
        workflowReminderText: workflowItem?.textContent || ''
      };
    }, uiFixId);
    check('completed fix request shows a tracker update reminder in Automated workflow', reminderUi.hidden === false && /^Tracker updates? needed/.test(reminderUi.title) && reminderUi.text.includes('ACT + Manager Console') && /tracker/i.test(reminderUi.text) && reminderUi.buttonLabel === 'Log progress' && reminderUi.buttonAria.includes('ACT + Manager Console') && reminderUi.buttonApp === 'act-managers' && reminderUi.buttonDate === reminderToday && reminderUi.workflowReminderText.includes('ACT + Manager Console'), JSON.stringify(reminderUi));
    await page.addScriptTag({ content: readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8') });
    const axeReminder = await page.evaluate(async () => (await window.axe.run(document.getElementById('workflows'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(violation => violation.id));
    check('workflow tracker reminder has 0 axe violations', axeReminder.length === 0, JSON.stringify(axeReminder));

    await page.locator(`#workflow-tracker-reminders [data-tracker-reminder-request="${uiFixId}"] button[data-tracker-reminder-action="open"]`).click();
    await page.waitForFunction(() => document.getElementById('day-dialog')?.open === true, null, { timeout: 5000 });
    const reminderDialog = await page.evaluate(() => ({
      open: document.getElementById('day-dialog')?.open === true,
      dialogApp: window.RoundTable.state.trackerDialogApp || '',
      dialogDate: window.RoundTable.state.trackerDialogDate || '',
      project: document.getElementById('mProject')?.value || '',
      projectHidden: document.getElementById('day-project-field')?.hidden === true,
      date: document.getElementById('day-dialog-date')?.textContent || '',
      title: document.getElementById('day-dialog-title')?.textContent || ''
    }));
    check('tracker reminder button opens today\'s tracker dialog for the request project', reminderDialog.open && reminderDialog.dialogApp === 'act-managers' && reminderDialog.dialogDate === reminderToday && reminderDialog.project === 'act-managers' && !reminderDialog.projectHidden && reminderDialog.date.includes('ACT + Manager Console') && reminderDialog.title.toLowerCase().includes('progress'), JSON.stringify({ reminderDialog, expectedDate: reminderToday }));

    const actNoteBefore = await page.locator('#mNotes').inputValue();
    await page.locator('#mNotes').fill(`${actNoteBefore ? `${actNoteBefore}\n` : ''}Tracker reminder UI check`);
    await page.locator('#day-save').click();
    await page.waitForFunction(() => document.getElementById('day-dialog')?.open === false, null, { timeout: 8000 });
    await page.waitForFunction(id => {
      const banner = document.getElementById('workflow-tracker-reminders');
      return !banner?.querySelector(`[data-tracker-reminder-request="${id}"]`) && !document.querySelector(`#workflows-list .workflow-reminder[data-tracker-reminder-request="${id}"]`);
    }, uiFixId, { timeout: 10000 });
    const reminderCleared = await page.evaluate(id => {
      const banner = document.getElementById('workflow-tracker-reminders');
      const bannerItems = banner?.querySelectorAll('.workflow-reminder-banner-item').length || 0;
      return {
        bannerHidden: banner?.hidden === true,
        bannerItems,
        bannerConsistent: banner?.hidden === (bannerItems === 0),
        bannerItem: Boolean(banner?.querySelector(`[data-tracker-reminder-request="${id}"]`)),
        workflowReminder: Boolean(document.querySelector(`#workflows-list .workflow-reminder[data-tracker-reminder-request="${id}"]`)),
        dialogOpen: document.getElementById('day-dialog')?.open === true
      };
    }, uiFixId);
    check('saving today\'s tracker entry clears the tracker reminder', reminderCleared.bannerConsistent && !reminderCleared.bannerItem && !reminderCleared.workflowReminder && !reminderCleared.dialogOpen, JSON.stringify(reminderCleared));
    if (actDayBeforeReminder) {
      await getJson(`${base}/api/tracker`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: 'act-managers', date: reminderToday, entry: {
        work: Number(actDayBeforeReminder.work) || 0,
        bugFixes: Number(actDayBeforeReminder.bugFixes) || 0,
        aiIntegrations: Number(actDayBeforeReminder.aiIntegrations) || 0,
        checks: Number(actDayBeforeReminder.checks) || 0,
        hoursSaved: Number(actDayBeforeReminder.hoursSaved) || 0,
        costSavings: Number(actDayBeforeReminder.costSavings) || 0,
        notes: actDayBeforeReminder.notes || ''
      } }) });
    } else {
      const currentActDay = (await getJson(`${base}/api/tracker?app=act-managers`)).body.tracker?.days?.[reminderToday];
      if (currentActDay?.updatedAt) {
        await getJson(`${base}/api/tracker`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: 'act-managers', date: reminderToday, delete: true, baseUpdatedAt: currentActDay.updatedAt }) });
      }
    }

    await page.locator(`#fix-requests-list .fix-request[data-request-id="${uiFixId}"] button[data-fix-action="reopen"]`).click();
    await page.waitForFunction(id => { const item = document.querySelector(`#fix-requests-list .fix-request[data-request-id="${id}"]`); return Boolean(item) && !item.classList.contains('is-done') && item.querySelector('button[data-fix-action]')?.dataset.fixAction === 'done'; }, uiFixId, { timeout: 8000 });
    const fixReopenState = (await getJson(`${base}/api/fix-requests`)).body;
    check('fix request card reopens and returns to severity order', fixReopenState.requests.find(item => item.id === uiFixId)?.status === 'open' && fixReopenState.counts.done === 1 && fixReopenState.counts.active === 6 && fixReopenState.requests[3]?.id === uiFixId, JSON.stringify({ counts: fixReopenState.counts, order: fixReopenState.requests.map(item => item.id) }));

    await page.locator('#fix-request-quick').click();
    await page.waitForFunction(() => document.getElementById('fix-request-dialog')?.open === true, null, { timeout: 5000 });
    await page.addScriptTag({ content: readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8') });
    const axeFixDialog = await page.evaluate(async () => (await window.axe.run(document.getElementById('fix-request-dialog'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(violation => violation.id));
    check('fix request modal has 0 axe violations', axeFixDialog.length === 0, JSON.stringify(axeFixDialog));
    await page.locator('#fix-request-cancel').click();
    await page.waitForFunction(() => document.getElementById('fix-request-dialog')?.open === false && document.activeElement?.id === 'fix-request-quick', null, { timeout: 5000 });
    const fixDialogClosed = await page.evaluate(() => ({ focus: document.activeElement?.id || '', errorHidden: document.getElementById('fix-requests-error')?.hidden }));
    await page.addScriptTag({ content: readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8') });
    const axeFix = await page.evaluate(async () => (await window.axe.run(document.getElementById('fix-requests'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(violation => violation.id));
    check('fix requests section has 0 axe violations', axeFix.length === 0 && fixDialogClosed.focus === 'fix-request-quick' && fixDialogClosed.errorHidden === true, JSON.stringify({ axeFix, fixDialogClosed }));
    check('team hub browser checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Watcher inbox card: shows new watcher events, updates live, and marks them read.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    await page.waitForFunction(() => document.querySelectorAll('#watcher-inbox-list .watcher-inbox-item').length > 0, null, { timeout: 8000 });
    const initialInbox = await page.evaluate(() => ({
      heading: document.getElementById('watcher-inbox-title')?.textContent || '',
      insideWorkflow: Boolean(document.querySelector('#workflows #watcher-inbox')),
      status: document.getElementById('watcher-inbox-status')?.textContent || '',
      items: [...document.querySelectorAll('#watcher-inbox-list .watcher-inbox-item')].map(item => ({
        id: item.dataset.requestId || '',
        event: item.dataset.event || '',
        severity: item.dataset.severity || '',
        title: item.querySelector('.watcher-inbox-title')?.textContent || '',
        meta: item.querySelector('.watcher-inbox-meta')?.textContent || ''
      })),
      markHidden: document.getElementById('watcher-inbox-mark-read')?.hidden,
      emptyHidden: document.getElementById('watcher-inbox-empty')?.hidden
    }));
    const inboxServer = (await getJson(`${base}/api/fix-request-inbox`)).body;
    check('watcher inbox lives inside Automated workflow and shows unread watcher events', initialInbox.insideWorkflow && initialInbox.heading === 'Watcher inbox' && initialInbox.items.length > 0 && initialInbox.status.includes('new event') && initialInbox.markHidden === false && initialInbox.emptyHidden === true && initialInbox.items.some(item => inboxServer.unreadEvents?.some(entry => entry.request?.id === item.id)), JSON.stringify({ initialInbox, serverUnread: inboxServer.unread }));

    const liveFix = await getJson(`${base}/api/fix-requests`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'add', severity: 'medium', title: 'Watcher inbox live check', details: 'Shows on the card without the CLI.', app: 'ACT', from: 'QA' }) });
    const liveFixId = liveFix.body.request?.id || '';
    await page.waitForFunction(id => [...document.querySelectorAll('#watcher-inbox-list .watcher-inbox-item')].some(item => item.dataset.requestId === id && (item.querySelector('.watcher-inbox-title')?.textContent || '') === 'Watcher inbox live check'), liveFixId, { timeout: 10000 });
    const liveInbox = await page.evaluate(id => {
      const item = [...document.querySelectorAll('#watcher-inbox-list .watcher-inbox-item')].find(node => node.dataset.requestId === id);
      return { title: item?.querySelector('.watcher-inbox-title')?.textContent || '', event: item?.dataset.event || '', severity: item?.dataset.severity || '', status: document.getElementById('watcher-inbox-status')?.textContent || '' };
    }, liveFixId);
    check('watcher inbox card updates live when the watcher records a new event', liveFix.status === 201 && liveInbox.title === 'Watcher inbox live check' && liveInbox.event === 'new' && liveInbox.severity === 'medium' && liveInbox.status.includes('new event'), JSON.stringify({ liveFixStatus: liveFix.status, liveInbox }));

    await page.locator('#watcher-inbox-mark-read').click();
    await page.waitForFunction(() => document.getElementById('watcher-inbox-empty')?.hidden === false && document.getElementById('watcher-inbox-status')?.textContent === 'No new events' && document.getElementById('watcher-inbox-mark-read')?.hidden === true, null, { timeout: 8000 });
    const markedInbox = await page.evaluate(() => ({ status: document.getElementById('watcher-inbox-status')?.textContent || '', items: document.querySelectorAll('#watcher-inbox-list .watcher-inbox-item').length, markHidden: document.getElementById('watcher-inbox-mark-read')?.hidden, errorHidden: document.getElementById('watcher-inbox-error')?.hidden }));
    const markedServer = (await getJson(`${base}/api/fix-request-inbox`)).body;
    const readState = JSON.parse(readFileSync(join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'fix-request-inbox-read.json'), 'utf8'));
    check('watcher inbox card marks all events read and updates the shared cursor', markedInbox.status === 'No new events' && markedInbox.items === 0 && markedInbox.markHidden === true && markedInbox.errorHidden === true && markedServer.unread === 0 && readState.schema === 2 && typeof readState.lastKey === 'string' && readState.lastKey.includes(liveFixId), JSON.stringify({ markedInbox, serverUnread: markedServer.unread, readState }));

    await page.addScriptTag({ content: readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8') });
    const axeInbox = await page.evaluate(async () => (await window.axe.run(document.getElementById('watcher-inbox'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id));
    check('watcher inbox card has 0 axe violations', axeInbox.length === 0, JSON.stringify(axeInbox));
    check('watcher inbox browser checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Storyboard opens on conversation note click with before and after screenshots.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    const picked = await page.evaluate(async () => {
      const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
      let guard = 0;
      while (!document.querySelector('.talk-item .talk-shots') && guard < 100) {
        const more = document.getElementById('talk-more');
        if (!more) break;
        more.click();
        guard += 1;
        // Older Team Hub notes load asynchronously; wait for the button to refresh.
        for (let attempt = 0; attempt < 60 && !document.querySelector('.talk-item .talk-shots'); attempt += 1) {
          await sleep(50);
          if (document.getElementById('talk-more') !== more) break;
        }
      }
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
      && open.frames.every(frame => frame.naturalWidth > 0 && frame.naturalHeight > 0 && frame.src.includes('/api/media?app=') && frame.zoomHidden === false)
      && open.text.trim().length > 0 && open.emptyHidden && open.overflow <= 1, JSON.stringify(open));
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
    const expectedStatsWork = fmtCount(statsAct.history.totals.work);
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(statsPayload) }));
    await page.waitForFunction(expected => document.querySelector('#app-stats-body tr[data-app="act-managers"] td:nth-child(2)')?.textContent === expected, expectedStatsWork, { timeout: 6000 });
    const statsDataUpdate = await page.evaluate(() => ({
      activeApp: document.activeElement?.dataset?.app || '',
      activeClass: document.activeElement?.className || '',
      inTable: Boolean(document.activeElement?.closest?.('#app-stats-body')),
      workCell: document.querySelector('#app-stats-body tr[data-app="act-managers"] td:nth-child(2)')?.textContent || ''
    }));
    check('Stats by app rebuild keeps focus on the same project link', statsDataUpdate.activeApp === 'act-managers' && statsDataUpdate.activeClass === 'app-stat-link' && statsDataUpdate.inTable && statsDataUpdate.workCell === expectedStatsWork, JSON.stringify({ ...statsDataUpdate, expectedStatsWork }));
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
    const feedCount = await page.evaluate(() => {
      const hub = (window.RoundTable.state.lastPayload?.teamHub?.notes || []).filter(note => note && note.id && note.text).length;
      const hubTotal = Number(window.RoundTable.state.lastPayload?.teamHub?.noteCount) || 0;
      return {
        client: window.RoundTable.state.messages.length,
        server: window.RoundTable.state.apps.reduce((sum, app) => sum + (app.feed || []).length, 0),
        hub,
        hubTotal,
        archive: document.getElementById('talk-archive-note')?.textContent || ''
      };
    });
    check('talk feed count matches the server feed plus the newest 60 Team Hub notes', feedCount.client === feedCount.server + feedCount.hub && feedCount.hub === 60 && feedCount.hubTotal > 60 && feedCount.archive.startsWith(`${feedCount.server + feedCount.hubTotal - 4} older update`), JSON.stringify(feedCount));
    const sortCheck = await page.evaluate(() => {
      const sorted = window.RoundTable.sortNewestFirst([
        { id: 'same-1', ts: '2026-12-16T10:00:00.000Z', text: 'Repeated update text.' },
        { id: 'same-2', ts: '2026-12-16T10:05:00.000Z', text: 'Repeated update text.' },
        { id: 'same-2', ts: '2026-12-16T10:05:00.000Z', text: 'Repeated update text.' }
      ]);
      return { count: sorted.length, ids: sorted.map(item => item.id) };
    });
    check('talk sort keeps repeated text from new updates and drops only duplicate ids', sortCheck.count === 2 && sortCheck.ids[0] === 'same-2' && sortCheck.ids[1] === 'same-1', JSON.stringify(sortCheck));
    const archiveBatch = await page.evaluate(() => ({
      pageSize: window.RoundTable.ARCHIVE_PAGE,
      archived: window.RoundTable.state.messages.length - document.querySelectorAll('.talk-item').length,
      label: document.getElementById('talk-more')?.textContent || ''
    }));
    const firstBatch = Math.min(archiveBatch.pageSize, archiveBatch.archived);
    const expectedBatchLabel = `Load ${firstBatch} older update${firstBatch === 1 ? '' : 's'}`;
    await page.evaluate(() => document.getElementById('talk-more').focus({ preventScroll: true }));
    await page.keyboard.press('Enter');
    await page.waitForFunction(count => document.querySelectorAll('.talk-item').length === count, 4 + archiveBatch.pageSize);
    const firstLoadCount = await page.evaluate(() => document.querySelectorAll('.talk-item').length);
    check('archive loads older updates in bigger batches than 4 per click', archiveBatch.pageSize === 20 && archiveBatch.archived >= archiveBatch.pageSize && archiveBatch.label === expectedBatchLabel && firstLoadCount === 4 + archiveBatch.pageSize, JSON.stringify({ archiveBatch, expectedBatchLabel, firstLoadCount }));
    check('archive focus stays on Load older after Enter', await page.evaluate(() => document.activeElement?.id === 'talk-more'));
    await page.keyboard.press('Enter');
    await page.waitForFunction(count => document.querySelectorAll('.talk-item').length === count, 4 + archiveBatch.pageSize * 2);
    check('archive focus stays on Load older after a second Enter', await page.evaluate(() => document.activeElement?.id === 'talk-more'));
    await page.evaluate(() => window.RoundTable.loadAllHubNotes());
    const talkTotal = await page.evaluate(() => window.RoundTable.state.messages.length);
    const archiveStart = Math.max(4, talkTotal - 3);
    await page.evaluate(count => { window.RoundTable.state.visibleCount = count; window.RoundTable.renderFeed('keep'); }, archiveStart);
    await page.waitForFunction(count => document.querySelectorAll('.talk-item').length === count, archiveStart);
    const lastBatchLabel = await page.evaluate(() => document.getElementById('talk-more')?.textContent || '');
    await page.evaluate(() => document.getElementById('talk-more').focus({ preventScroll: true }));
    await page.keyboard.press('Enter');
    await page.waitForFunction(total => document.querySelectorAll('.talk-item').length === total && !document.getElementById('talk-more'), talkTotal);
    const archiveEndFocus = await page.evaluate(count => {
      const items = [...document.querySelectorAll('.talk-item')];
      return {
        id: document.activeElement?.dataset?.messageId || '',
        expectedId: items[count]?.dataset?.messageId || '',
        cls: document.activeElement?.className || ''
      };
    }, archiveStart);
    check('archive focus moves to first newly loaded note at archive end', lastBatchLabel === 'Load 3 older updates' && archiveEndFocus.id === archiveEndFocus.expectedId && archiveEndFocus.cls.includes('talk-item'), JSON.stringify({ archiveStart, lastBatchLabel, archiveEndFocus }));
    check('talk archive focus checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Live update focus retention for talk and tracker.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    const focusedId = await page.locator('.talk-item').nth(2).getAttribute('data-message-id');
    await page.locator('.talk-item').nth(2).focus();
    let livePayload = (await getJson(`${base}/api/state`)).body;
    livePayload.apps[0].feed.unshift({ id: 'check-live-001', ts: new Date().toISOString(), agent: 'buffy', kind: 'talk', text: 'Focus check live update.', source: 'feed' });
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(livePayload) }));
    await page.waitForFunction(() => document.querySelector('.talk-item .talk-text')?.textContent.includes('Focus check live update.'), null, { timeout: 6000 });
    const liveFocus = await page.evaluate(() => ({ id: document.activeElement?.dataset?.messageId || '', isNewFirst: document.querySelector('.talk-item')?.classList.contains('is-new'), live: document.getElementById('live-region')?.textContent || '' }));
    check('live update keeps focus on the same talk note', liveFocus.id === focusedId && liveFocus.isNewFirst && liveFocus.live.includes('shared a new update'), JSON.stringify({ focusedId, liveFocus }));
    livePayload = (await getJson(`${base}/api/state`)).body;
    livePayload.apps.forEach(app => { app.feed = (app.feed || []).filter(item => `${app.id}:${item.id}` !== focusedId); });
    livePayload.teamHub.notes = (livePayload.teamHub.notes || []).filter(note => `hub:${note.id}` !== focusedId);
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

  // New updates keep the selected note or reviewer report in place.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    const baseState = (await getJson(`${base}/api/state`)).body;
    const selectedId = await page.locator('.talk-item').nth(1).getAttribute('data-message-id');
    await page.locator('.talk-item').nth(1).click();
    await page.waitForFunction(() => !document.getElementById('talk-board')?.hidden);
    const beforeNote = await page.evaluate(() => ({
      bubble: document.getElementById('bubble-text')?.textContent || '',
      boardText: document.getElementById('talk-board-text')?.textContent || ''
    }));
    const payloadOne = JSON.parse(JSON.stringify(baseState));
    payloadOne.apps[0].feed.unshift({ id: 'check-keep-001', ts: new Date(Date.now() + 1000).toISOString(), agent: 'buffy', kind: 'talk', text: 'Keep place first live update.', source: 'feed' });
    let keptPayload = payloadOne;
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(keptPayload) }));
    await page.waitForFunction(() => document.querySelector('.talk-item .talk-text')?.textContent.includes('Keep place first live update.'), null, { timeout: 6000 });
    const keptNote = await page.evaluate(id => ({
      activeId: window.RoundTable.state.messages[window.RoundTable.state.activeIndex]?.id || '',
      activeDomId: document.querySelector('.talk-item.is-active')?.dataset.messageId || '',
      boardOpen: !document.getElementById('talk-board')?.hidden,
      boardText: document.getElementById('talk-board-text')?.textContent || '',
      bubble: document.getElementById('bubble-text')?.textContent || '',
      firstNew: document.querySelector('.talk-item')?.classList.contains('is-new'),
      boardNewHidden: document.getElementById('talk-new-board')?.hidden,
      boardNewText: document.getElementById('talk-new-board')?.textContent || '',
      live: document.getElementById('live-region')?.textContent || ''
    }), selectedId);
    check('new Table talk update keeps the selected note and its storyboard open', keptNote.activeId === selectedId && keptNote.activeDomId === selectedId && keptNote.boardOpen && keptNote.boardText === beforeNote.boardText && keptNote.bubble === beforeNote.bubble && keptNote.firstNew && keptNote.boardNewHidden === false && keptNote.boardNewText === 'Show 1 new update' && keptNote.live.includes('Use the Show 1 new update button'), JSON.stringify({ selectedId, beforeNote, keptNote }));
    await page.locator('#talk-new-board').click();
    await page.waitForFunction(() => document.getElementById('talk-board')?.hidden && document.querySelector('.talk-item')?.classList.contains('is-active'));
    const jumped = await page.evaluate(() => ({
      activeId: window.RoundTable.state.messages[window.RoundTable.state.activeIndex]?.id || '',
      firstId: document.querySelector('.talk-item')?.dataset?.messageId || '',
      firstText: document.querySelector('.talk-item .talk-text')?.textContent || '',
      firstActive: document.querySelector('.talk-item')?.classList.contains('is-active'),
      firstCurrent: document.querySelector('.talk-item')?.getAttribute('aria-current') || '',
      firstNew: document.querySelector('.talk-item')?.classList.contains('is-new'),
      panelHidden: document.getElementById('talk-panel')?.hidden,
      panelNewHidden: document.getElementById('talk-new')?.hidden,
      boardNewHidden: document.getElementById('talk-new-board')?.hidden,
      bubble: document.getElementById('bubble-text')?.textContent || '',
      scrollTop: document.getElementById('talk-list')?.scrollTop ?? -1,
      focusFirst: document.activeElement === document.querySelector('.talk-item')
    }));
    check('new-updates button opens the newest note, clears the marker and returns focus', jumped.activeId === jumped.firstId && jumped.firstText.includes('Keep place first live update.') && jumped.firstActive && jumped.firstCurrent === 'true' && !jumped.firstNew && !jumped.panelHidden && jumped.panelNewHidden && jumped.boardNewHidden && jumped.bubble.includes('Keep place first live update') && jumped.scrollTop === 0 && jumped.focusFirst, JSON.stringify(jumped));
    await page.locator('.seat[data-agent="debug"]').click();
    await page.waitForFunction(() => document.getElementById('bubble-name')?.textContent === 'Debug' && document.querySelector('.seat[data-agent="debug"]')?.classList.contains('is-speaking'));
    const payloadTwo = JSON.parse(JSON.stringify(payloadOne));
    payloadTwo.apps[0].feed.unshift({ id: 'check-keep-002', ts: new Date(Date.now() + 2000).toISOString(), agent: 'buffy', kind: 'talk', text: 'Keep place report update one.', source: 'feed' });
    keptPayload = payloadTwo;
    await page.waitForFunction(() => document.querySelector('.talk-item .talk-text')?.textContent.includes('Keep place report update one.'), null, { timeout: 6000 });
    const reportBefore = await page.evaluate(() => ({
      bubble: document.getElementById('bubble-text')?.textContent || '',
      name: document.getElementById('bubble-name')?.textContent || '',
      meta: document.getElementById('bubble-meta')?.textContent || '',
      activeId: window.RoundTable.state.messages[window.RoundTable.state.activeIndex]?.id || ''
    }));
    const payloadThree = JSON.parse(JSON.stringify(payloadTwo));
    payloadThree.apps[0].feed.unshift({ id: 'check-keep-003', ts: new Date(Date.now() + 3000).toISOString(), agent: 'buffy', kind: 'talk', text: 'Keep place report update two.', source: 'feed' });
    keptPayload = payloadThree;
    await page.waitForFunction(() => document.querySelector('.talk-item .talk-text')?.textContent.includes('Keep place report update two.'), null, { timeout: 6000 });
    const keptReport = await page.evaluate(() => ({
      override: window.RoundTable.state.override?.mode || '',
      name: document.getElementById('bubble-name')?.textContent || '',
      bubble: document.getElementById('bubble-text')?.textContent || '',
      meta: document.getElementById('bubble-meta')?.textContent || '',
      speaking: document.querySelector('.seat[data-agent="debug"]')?.classList.contains('is-speaking') || false,
      activeId: window.RoundTable.state.messages[window.RoundTable.state.activeIndex]?.id || '',
      newItems: document.querySelectorAll('.talk-item.is-new').length,
      newLabel: document.getElementById('talk-new')?.textContent || '',
      newHidden: document.getElementById('talk-new')?.hidden,
      panelHidden: document.getElementById('talk-panel')?.hidden
    }));
    check('new updates keep a selected reviewer report and bubble in place', keptReport.override === 'report' && keptReport.name === reportBefore.name && keptReport.bubble === reportBefore.bubble && keptReport.meta === reportBefore.meta && keptReport.speaking && keptReport.activeId === reportBefore.activeId && keptReport.newItems === 2 && keptReport.newLabel === 'Show 2 new updates' && !keptReport.newHidden && !keptReport.panelHidden, JSON.stringify({ reportBefore, keptReport }));
    await page.locator('#talk-new').click();
    await page.waitForFunction(() => document.getElementById('talk-new')?.hidden && !window.RoundTable.state.override);
    const afterReport = await page.evaluate(() => ({
      override: window.RoundTable.state.override,
      activeId: window.RoundTable.state.messages[window.RoundTable.state.activeIndex]?.id || '',
      firstId: document.querySelector('.talk-item')?.dataset?.messageId || '',
      firstText: document.querySelector('.talk-item .talk-text')?.textContent || '',
      bubble: document.getElementById('bubble-text')?.textContent || '',
      newItems: document.querySelectorAll('.talk-item.is-new').length,
      newHidden: document.getElementById('talk-new')?.hidden,
      focusFirst: document.activeElement === document.querySelector('.talk-item')
    }));
    check('new-updates button clears the report, selects the newest note and hides the button', afterReport.override === null && afterReport.activeId === afterReport.firstId && afterReport.firstText.includes('Keep place report update two.') && afterReport.bubble.includes('Keep place report update two') && afterReport.newItems === 0 && afterReport.newHidden && afterReport.focusFirst, JSON.stringify(afterReport));
    await page.evaluate(() => { const rt = window.RoundTable; rt.state.visibleCount = Math.min(rt.state.messages.length, 12); rt.renderFeed('keep'); });
    const scrolled = await page.evaluate(() => {
      const list = document.getElementById('talk-list');
      list.scrollTop = Math.min(140, Math.max(0, list.scrollHeight - list.clientHeight));
      const listRect = list.getBoundingClientRect();
      const first = [...list.querySelectorAll('.talk-item')].find(item => item.getBoundingClientRect().bottom > listRect.top + 6);
      return { scrollTop: Math.round(list.scrollTop), firstId: first?.dataset.messageId || '', offset: first ? Math.round(first.getBoundingClientRect().top - listRect.top) : 0, scrollable: list.scrollHeight > list.clientHeight };
    });
    const payloadFour = JSON.parse(JSON.stringify(payloadThree));
    payloadFour.apps[0].feed.unshift({ id: 'check-keep-004', ts: new Date(Date.now() + 4000).toISOString(), agent: 'buffy', kind: 'talk', text: 'Keep place scroll update.', source: 'feed' });
    keptPayload = payloadFour;
    await page.waitForFunction(() => document.querySelector('.talk-item .talk-text')?.textContent.includes('Keep place scroll update.') && !document.getElementById('talk-new')?.hidden, null, { timeout: 6000 });
    const anchored = await page.evaluate(() => {
      const list = document.getElementById('talk-list');
      const listRect = list.getBoundingClientRect();
      const first = [...list.querySelectorAll('.talk-item')].find(item => item.getBoundingClientRect().bottom > listRect.top + 6);
      return { scrollTop: Math.round(list.scrollTop), firstId: first?.dataset.messageId || '', offset: first ? Math.round(first.getBoundingClientRect().top - listRect.top) : 0, activeId: window.RoundTable.state.messages[window.RoundTable.state.activeIndex]?.id || '', newLabel: document.getElementById('talk-new')?.textContent || '', newHidden: document.getElementById('talk-new')?.hidden };
    });
    check('new updates keep the scroll position on the same visible note', scrolled.scrollable && anchored.firstId === scrolled.firstId && Math.abs(anchored.offset - scrolled.offset) <= 2 && anchored.activeId === afterReport.activeId && anchored.newLabel === 'Show 1 new update' && !anchored.newHidden, JSON.stringify({ scrolled, anchored }));
    keptPayload = payloadThree;
    await page.waitForFunction(() => document.getElementById('talk-new')?.hidden && document.querySelectorAll('.talk-item.is-new').length === 0, null, { timeout: 6000 });
    const pruned = await page.evaluate(() => ({ pending: window.RoundTable.state.newIds.size, activeId: window.RoundTable.state.messages[window.RoundTable.state.activeIndex]?.id || '', newHidden: document.getElementById('talk-new')?.hidden, boardNewHidden: document.getElementById('talk-new-board')?.hidden }));
    check('removing a pending update hides the button and keeps the selected note', pruned.pending === 0 && pruned.activeId === afterReport.activeId && pruned.newHidden && pruned.boardNewHidden, JSON.stringify(pruned));
    const payloadSix = JSON.parse(JSON.stringify(payloadThree));
    payloadSix.apps[0].feed.unshift({ id: 'check-keep-006', ts: new Date(Date.now() + 6000).toISOString(), agent: 'buffy', kind: 'talk', text: 'Keep place newest pending.', source: 'feed' });
    payloadSix.apps[0].feed.unshift({ id: 'check-keep-005', ts: new Date(Date.now() + 5000).toISOString(), agent: 'buffy', kind: 'talk', text: 'Keep place older pending.', source: 'feed' });
    keptPayload = payloadSix;
    await page.waitForFunction(() => document.querySelectorAll('.talk-item.is-new').length === 2 && document.getElementById('talk-new')?.textContent === 'Show 2 new updates', null, { timeout: 6000 });
    const olderId = await page.locator('.talk-item').nth(1).getAttribute('data-message-id');
    await page.locator('.talk-item').nth(1).click();
    await page.waitForFunction(() => !document.getElementById('talk-board')?.hidden);
    const openedOlder = await page.evaluate(id => ({
      activeId: window.RoundTable.state.messages[window.RoundTable.state.activeIndex]?.id || '',
      openedNew: document.querySelector(`.talk-item[data-message-id="${CSS.escape(id)}"]`)?.classList.contains('is-new') || false,
      remainingNew: document.querySelectorAll('.talk-item.is-new').length,
      pending: window.RoundTable.state.newIds.size,
      boardLabel: document.getElementById('talk-new-board')?.textContent || ''
    }), olderId);
    check('opening one pending note clears its marker and lowers the pending count', openedOlder.activeId === olderId && !openedOlder.openedNew && openedOlder.remainingNew === 1 && openedOlder.pending === 1 && openedOlder.boardLabel === 'Show 1 new update', JSON.stringify({ olderId, openedOlder }));
    const payloadWatcher = JSON.parse(JSON.stringify(payloadSix));
    payloadWatcher.apps[0].feed.unshift({ id: 'check-keep-watch', ts: new Date(Date.now() + 7000).toISOString(), agent: 'buffy', role: 'Round-table watcher', kind: 'talk', session: 'buffy-watch', text: 'Round-table watch 2026-12-18 20:45 UTC: routine check-in.', source: 'feed' });
    keptPayload = payloadWatcher;
    await page.waitForFunction(() => window.RoundTable.state.messages.some(message => String(message.text || '').includes('routine check-in.')), null, { timeout: 6000 });
    const watcherLive = await page.evaluate(() => {
      const rt = window.RoundTable;
      const ordered = rt.orderedTalkEntries(rt.state.messages);
      const entry = ordered.find(item => String(item.message.text || '').includes('routine check-in.'));
      return {
        pending: rt.state.newIds.size,
        watcherPending: Boolean(entry && rt.state.newIds.has(entry.message.id)),
        boardLabel: document.getElementById('talk-new-board')?.textContent || '',
        boardHidden: document.getElementById('talk-new-board')?.hidden,
        watcherIndex: entry?.index,
        watcherRoutine: entry?.routine === true,
        firstRoutine: ordered.findIndex(item => item.routine),
        firstMeaningful: ordered[0]?.message.id || ''
      };
    });
    check('new routine watcher check-ins load below team updates without raising the new-update banner', watcherLive.pending === 1 && !watcherLive.watcherPending && watcherLive.boardLabel === 'Show 1 new update' && watcherLive.boardHidden === false && watcherLive.watcherIndex === 0 && watcherLive.watcherRoutine && watcherLive.firstRoutine > 0 && watcherLive.firstMeaningful !== '', JSON.stringify(watcherLive));
    check('kept place live-update checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    await chooseTrackerDay(page, '2026-12-11');
    await page.waitForFunction(() => document.querySelector('#tracker-daily-note')?.textContent.includes('2 of 3 projects logged'));
    await page.locator('.day-action[data-tracker-date="2026-12-11"][data-tracker-app="act-managers"]').focus();
    const trackerPayload = JSON.parse(JSON.stringify(state));
    const actApp = trackerPayload.apps.find(app => app.id === 'act-managers');
    const actDay11Checks = safeNumber(actApp.tracker.days['2026-12-11'].checks);
    actApp.tracker.days['2026-12-11'].checks += 1;
    actApp.history = summarizeHistory(actApp.tracker);
    trackerPayload.tracker = combineTrackers(trackerPayload.apps.map(app => ({ id: app.id, name: app.name, tracker: app.tracker })));
    let trackerPollPayload = trackerPayload;
    const expectedChecksAfter = fmtCount(decMonthTotals.checks + 1);
    const expectedActDay11Checks = fmtCount(actDay11Checks + 1);
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(trackerPollPayload) }));
    await page.waitForFunction(expected => document.querySelector('.kpi-card[data-metric="checks"] .kpi-value')?.textContent === expected, expectedChecksAfter, { timeout: 6000 });
    const trackerFocus = await page.evaluate(() => ({
      cls: document.activeElement?.className || '',
      date: document.activeElement?.dataset?.trackerDate || '',
      app: document.activeElement?.dataset?.trackerApp || '',
      rowChecks: [...document.querySelectorAll('#tracker-tbody tr[data-app="act-managers"] td')].map(td => td.textContent.trim())[4] || ''
    }));
    check('tracker data update keeps focus on the same day action', trackerFocus.cls.includes('day-action') && trackerFocus.date === '2026-12-11' && trackerFocus.app === 'act-managers' && trackerFocus.rowChecks === expectedActDay11Checks, JSON.stringify({ trackerFocus, expectedActDay11Checks }));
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
    await chooseTrackerDay(page, '2026-12-11');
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
    const expectedSavedWork = fmtCount(decMonthTotals.work + 1);
    const expectedSavedAllWork = fmtCount(allTotals.work + 1);
    await page.locator('#day-save').click();
    await page.waitForFunction(expected => document.querySelector('.kpi-card[data-metric="work"] .kpi-value')?.textContent === expected.month && document.querySelector('#app-stats-foot tr td:nth-child(2)')?.textContent === expected.all && document.querySelector('#day-dialog')?.open === false && document.activeElement?.classList.contains('day-action'), { month: expectedSavedWork, all: expectedSavedAllWork }, { timeout: 6000 });
    const saveFocus = await page.evaluate(() => ({
      cls: document.activeElement?.className || '',
      date: document.activeElement?.dataset?.trackerDate || '',
      app: document.activeElement?.dataset?.trackerApp || '',
      work: document.querySelector('.kpi-card[data-metric="work"] .kpi-value')?.textContent || '',
      statsTotal: document.querySelector('#app-stats-foot tr td:nth-child(2)')?.textContent || ''
    }));
    check('stubbed browser save raises work totals and restores day-action focus', saveFocus.cls.includes('day-action') && saveFocus.date === '2026-12-11' && saveFocus.app === 'act-managers' && saveFocus.work === expectedSavedWork && saveFocus.statsTotal === expectedSavedAllWork, JSON.stringify({ saveFocus, expectedSavedWork, expectedSavedAllWork }));
    await dayAction.click();
    await page.locator('#day-dialog').waitFor({ state: 'visible' });
    await page.evaluate(() => { window.confirm = () => true; });
    trackerResponse = restoredResponse;
    const expectedBaseWork = fmtCount(decMonthTotals.work);
    const expectedBaseAllWork = fmtCount(allTotals.work);
    await page.locator('#day-clear').click();
    await page.waitForFunction(expected => document.querySelector('.kpi-card[data-metric="work"] .kpi-value')?.textContent === expected.month && document.querySelector('#app-stats-foot tr td:nth-child(2)')?.textContent === expected.all && document.querySelector('#day-dialog')?.open === false && document.activeElement?.classList.contains('day-action'), { month: expectedBaseWork, all: expectedBaseAllWork }, { timeout: 6000 });
    const clearFocus = await page.evaluate(() => ({
      cls: document.activeElement?.className || '',
      date: document.activeElement?.dataset?.trackerDate || '',
      app: document.activeElement?.dataset?.trackerApp || '',
      work: document.querySelector('.kpi-card[data-metric="work"] .kpi-value')?.textContent || '',
      statsTotal: document.querySelector('#app-stats-foot tr td:nth-child(2)')?.textContent || ''
    }));
    check('stubbed browser clear restores base work totals and day-action focus', clearFocus.cls.includes('day-action') && clearFocus.date === '2026-12-11' && clearFocus.app === 'act-managers' && clearFocus.work === expectedBaseWork && clearFocus.statsTotal === expectedBaseAllWork, JSON.stringify({ clearFocus, expectedBaseWork, expectedBaseAllWork }));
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
    emptyFeedState.teamHub.notes = [];
    emptyFeedState.teamHub.noteCount = 0;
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

  // Table talk search and filters.
  {
    const { context, page, errors } = await openPage();
    const filterRequests = [];
    page.on('request', request => { if (request.url().includes('/api/team-hub/notes')) filterRequests.push(request.url()); });
    await waitReady(page);
    await page.addScriptTag({ content: readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8') });
    const filterState = (await getJson(`${base}/api/state`)).body;
    const fullHubNotes = await fetchAllHubNotes(base);
    const hubNotesCount = fullHubNotes.length;
    const archiveCount = fullHubNotes.filter(note => note.from === 'Archive chat').length;
    const workforceApp = filterState.apps.find(app => app.id === 'workforce');
    const workforceFeedCount = workforceApp.feed.length;
    const rawMessages = [
      ...filterState.apps.flatMap(app => app.feed || []),
      ...fullHubNotes.map(note => ({ id: `hub:${note.id}`, role: note.role, text: note.text, source: 'team-hub', kind: 'team-hub' }))
    ];
    const filterTotal = rawMessages.length;
    const loadedHubNotes = filterState.teamHub.notes.length;
    const initialLoadedTotal = filterState.apps.reduce((sum, app) => sum + (app.feed?.length || 0), 0) + loadedHubNotes;
    const FILTER_PAGE_SIZE = 20;
    const expectedFixCount = rawMessages.filter(message => /fix\s*request/i.test(message.role || '') || message.kind === 'fix-request' || message.source === 'fix-request' || /\bfix[\s-]?requests?\b/i.test(message.text || '')).length;
    const appFixCount = filterState.apps.flatMap(app => app.feed || []).filter(message => /fix\s*request/i.test(message.role || '') || message.kind === 'fix-request' || message.source === 'fix-request' || /\bfix[\s-]?requests?\b/i.test(message.text || '')).length;
    const hubFixCount = fullHubNotes.filter(note => /fix\s*request/i.test(note.role || '') || /\bfix[\s-]?requests?\b/i.test(note.text || '')).length;
    const fixHubFirstPage = Math.min(FILTER_PAGE_SIZE, hubFixCount);
    const fixDisplayedCount = appFixCount + fixHubFirstPage;
    const fixRemainingCount = Math.max(0, expectedFixCount - fixDisplayedCount);
    const fixFilterSummary = matchingSummary(fixDisplayedCount, expectedFixCount);
    const fixMoreCount = Math.min(FILTER_PAGE_SIZE, fixRemainingCount);
    const fixMoreLabel = fixMoreCount > 0 ? `Load ${fixMoreCount} more matching ${fixMoreCount === 1 ? 'note' : 'notes'}` : '';
    const fixArchiveNote = fixRemainingCount > 0 ? `${fixRemainingCount} more matching ${fixRemainingCount === 1 ? 'note' : 'notes'} not loaded yet` : 'End of matching notes';
    const expectedShotCount = rawMessages.filter(message => message.screenshots && (message.screenshots.before || message.screenshots.after)).length;
    const workforceShots = workforceApp.feed.filter(message => message.screenshots && (message.screenshots.before || message.screenshots.after)).length;
    const workforceTaggedHubCount = fullHubNotes.filter(note => {
      const tag = String(note.project || '').trim().toLowerCase();
      return Boolean(tag) && (tag === workforceApp.id.toLowerCase() || tag === workforceApp.name.toLowerCase());
    }).length;
    const workforceScopeTotal = workforceFeedCount + fullHubNotes.filter(note => {
      const tag = String(note.project || '').trim().toLowerCase();
      return !tag || tag === workforceApp.id.toLowerCase() || tag === workforceApp.name.toLowerCase();
    }).length;
    const knownProjectKeys = new Set(filterState.apps.flatMap(app => [String(app.id || '').toLowerCase(), String(app.name || '').toLowerCase()]));
    const expectedCustomTags = [...new Set((filterState.teamHub.projectCounts?.tags || [])
      .filter(item => Number(item.count) > 0)
      .map(item => String(item.tag || '').trim().toLowerCase())
      .filter(tag => tag && !knownProjectKeys.has(tag)))].sort().map(tag => `custom:${tag}`);

    const initial = await page.evaluate(() => ({
      total: window.RoundTable.state.messages.length,
      hubLoaded: Array.isArray(window.RoundTable.state.hubNotes) ? window.RoundTable.state.hubNotes.length : -1,
      hubTotal: window.RoundTable.state.hubNotesTotal,
      hubHasMore: window.RoundTable.state.hubNotesHasMore === true,
      items: document.querySelectorAll('.talk-item').length,
      filtersHidden: document.getElementById('talk-filters')?.hidden,
      projects: [...document.getElementById('talk-filter-project').options].map(option => option.value),
      senders: [...document.getElementById('talk-filter-sender').options].map(option => option.textContent),
      allPressed: document.querySelector('.talk-type[data-talk-type="all"]')?.getAttribute('aria-pressed'),
      fixPressed: document.querySelector('.talk-type[data-talk-type="fix"]')?.getAttribute('aria-pressed'),
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      clearHidden: document.getElementById('talk-filter-clear')?.hidden,
      searchLabel: document.querySelector('label[for="talk-search"]')?.textContent || '',
      more: document.getElementById('talk-more')?.textContent || ''
    }));
    check('Table talk shows search and filter controls with projects, senders and note types', initial.filtersHidden === false && initial.items === 4 && initial.total > 80 && initial.total === initialLoadedTotal && initial.hubLoaded === 60 && initial.hubTotal === hubNotesCount && initial.hubHasMore === true && initial.summary === `${filterTotal} notes` && initial.clearHidden === true && initial.allPressed === 'true' && initial.fixPressed === 'false' && initial.searchLabel === 'Search Table talk' && ['all', ...filterState.apps.map(app => app.id), 'team-hub', ...expectedCustomTags].every(id => initial.projects.includes(id)) && initial.projects.length === filterState.apps.length + 2 + expectedCustomTags.length && expectedCustomTags.includes('custom:special projects lab') && initial.projects.includes('custom:all') && initial.projects.includes('custom:team-hub') && initial.senders.includes('All senders') && initial.senders.includes('Buffy') && initial.senders.includes('Early Sender') && initial.more === 'Load 20 older updates' && filterRequests.length === 0, JSON.stringify({ initial, expectedCustomTags, loadedHubNotes, hubNotesCount, filterTotal, filterRequests }));

    const workforceScopeHubCount = fullHubNotes.filter(note => {
      const tag = String(note.project || '').trim().toLowerCase();
      return !tag || tag === workforceApp.id.toLowerCase() || tag === workforceApp.name.toLowerCase();
    }).length;
    const talkFilterParityCases = [
      { name: 'search text', category: 'search', api: `q=${encodeURIComponent('archived chat note 70')}`, browser: { query: 'archived chat note 70', project: 'all', sender: 'all', type: 'all' }, expectedIds: ['hub-archive-070'] },
      { name: 'search sender', category: 'search', api: `q=${encodeURIComponent('archive chat')}`, browser: { query: 'archive chat', project: 'all', sender: 'all', type: 'all' }, expectedCount: archiveCount },
      { name: 'search project label', category: 'search', api: `q=${encodeURIComponent('Workforce Project')}`, browser: { query: 'Workforce Project', project: 'all', sender: 'all', type: 'all' } },
      { name: 'project id', category: 'project', api: 'project=workforce', browser: { query: '', project: 'workforce', sender: 'all', type: 'all' }, expectedCount: workforceTaggedHubCount },
      { name: 'project team-hub', category: 'project', api: 'project=team-hub', browser: { query: '', project: 'team-hub', sender: 'all', type: 'all' }, expectedCount: fullHubNotes.length },
      { name: 'project custom tag', category: 'project', api: `tag=${encodeURIComponent('special projects lab')}`, browser: { query: '', project: 'custom:special projects lab', sender: 'all', type: 'all' }, expectedIds: ['hub-archive-012'] },
      { name: 'type fix', category: 'type', api: 'type=fix', browser: { query: '', project: 'all', sender: 'all', type: 'fix' } },
      { name: 'type chat', category: 'type', api: 'type=chat', browser: { query: '', project: 'all', sender: 'all', type: 'chat' }, expectedCount: fullHubNotes.length },
      { name: 'type screenshots', category: 'type', api: 'type=screenshots', browser: { query: '', project: 'all', sender: 'all', type: 'screenshots' }, expectedCount: 0 },
      { name: 'sender archive chat', category: 'sender', api: `sender=${encodeURIComponent('archive chat')}`, browser: { query: '', project: 'all', sender: 'archive chat', type: 'all' }, expectedCount: archiveCount },
      { name: 'scope workforce', category: 'scope', api: 'scope=workforce', browser: { query: '', project: 'all', sender: 'all', type: 'all' }, browserScope: { id: workforceApp.id, name: workforceApp.name }, expectedCount: workforceScopeHubCount },
      { name: 'search project and type', category: 'combined', api: `project=workforce&q=${encodeURIComponent('note')}&type=chat`, browser: { query: 'note', project: 'workforce', sender: 'all', type: 'chat' } }
    ];
    const talkFilterParityServer = await Promise.all(talkFilterParityCases.map(async item => ({
      ...item,
      serverIds: (await fetchAllHubNotes(base, item.api)).map(note => note.id).sort()
    })));
    const talkFilterParityBrowser = await page.evaluate(({ notes, cases }) => {
      const RT = window.RoundTable;
      return cases.map(item => ({
        ids: RT.hubTalkMessages(notes, item.browserScope || null)
          .filter(message => RT.messageMatchesTalkFilters(message, item.browser))
          .map(message => String(message.id || '').replace(/^hub:/, ''))
          .sort()
      }));
    }, { notes: fullHubNotes, cases: talkFilterParityServer.map(({ name, browser, browserScope }) => ({ name, browser, browserScope })) });
    const talkFilterParity = talkFilterParityServer.map((item, index) => {
      const browserIds = talkFilterParityBrowser[index]?.ids || [];
      return {
        name: item.name,
        category: item.category,
        agree: JSON.stringify(item.serverIds) === JSON.stringify(browserIds),
        expected: (item.expectedIds ? JSON.stringify(item.serverIds) === JSON.stringify(item.expectedIds) : true) && (item.expectedCount === undefined || item.serverIds.length === item.expectedCount),
        server: item.serverIds.length,
        browser: browserIds.length
      };
    });
    const talkFilterParityCategories = ['search', 'project', 'type', 'sender', 'scope'];
    check('Table talk server and browser filters agree on search, project, type, sender and scope filters', talkFilterParity.every(item => item.agree && item.expected) && talkFilterParityCategories.every(category => talkFilterParity.some(item => item.category === category && item.agree && item.server > 0)), JSON.stringify(talkFilterParity));

    await page.locator('#talk-filter-sender').selectOption('early sender');
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === 1 && document.querySelector('.talk-item')?.dataset.messageId === 'hub:hub-archive-000' && document.getElementById('talk-filter-summary')?.textContent === expected, matchingSummary(1, 1));
    const oldSenderFilter = await page.evaluate(() => ({
      id: document.querySelector('.talk-item')?.dataset.messageId || '',
      name: document.querySelector('.talk-item .talk-name')?.textContent || '',
      text: document.querySelector('.talk-item .talk-text')?.textContent || '',
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      sender: document.getElementById('talk-filter-sender').value
    }));
    check('Sender filter reaches an older sender beyond the newest 60 Team Hub notes', oldSenderFilter.id === 'hub:hub-archive-000' && oldSenderFilter.name === 'Early Sender' && oldSenderFilter.text.includes('Old-only sender note') && oldSenderFilter.sender === 'early sender' && oldSenderFilter.summary === matchingSummary(1, 1) && filterRequests.length > 0, JSON.stringify({ oldSenderFilter, filterRequests: filterRequests.length }));
    await page.locator('#talk-filter-clear').click();
    await page.waitForFunction(() => document.getElementById('talk-filter-clear')?.hidden === true && document.querySelectorAll('.talk-item').length === 4);

    await page.locator('#talk-search').fill('Round-table watch');
    await page.waitForFunction(() => document.querySelectorAll('.talk-item').length > 0 && [...document.querySelectorAll('.talk-item')].every(item => item.classList.contains('is-watcher')));
    const filteredWatchers = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.talk-item')];
      return {
        items: items.length,
        watchers: items.filter(item => item.classList.contains('is-watcher')).length,
        roles: [...new Set(items.map(item => (item.querySelector('.talk-role')?.textContent || '').toLowerCase()))],
        newestFirst: items.every((item, index) => index === 0 || Number(items[index - 1].dataset.index) < Number(item.dataset.index)),
        dividerHidden: !document.querySelector('.talk-routine-divider'),
        summary: document.getElementById('talk-filter-summary')?.textContent || ''
      };
    });
    check('filtered routine watcher notes keep compact watcher styling and newest-first order', filteredWatchers.items > 0 && filteredWatchers.watchers === filteredWatchers.items && filteredWatchers.roles.every(role => role.includes('watcher')) && filteredWatchers.newestFirst && filteredWatchers.dividerHidden && filteredWatchers.summary.includes('matching'), JSON.stringify(filteredWatchers));
    await page.locator('#talk-filter-clear').click();
    await page.waitForFunction(() => document.getElementById('talk-filter-clear')?.hidden === true && document.querySelectorAll('.talk-item').length === 4);

    await page.locator('#talk-search').fill('Archived chat note 70');
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === 1 && document.querySelector('.talk-item')?.dataset.messageId === 'hub:hub-archive-070' && document.getElementById('talk-filter-summary')?.textContent === expected, matchingSummary(1, 1));
    const searchOne = await page.evaluate(() => ({
      id: document.querySelector('.talk-item')?.dataset.messageId || '',
      text: document.querySelector('.talk-item .talk-text')?.textContent || '',
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      clearHidden: document.getElementById('talk-filter-clear')?.hidden,
      more: Boolean(document.getElementById('talk-more')),
      archiveNote: document.getElementById('talk-archive-note')?.textContent || '',
      focus: document.activeElement?.id || '',
      index: document.querySelector('.talk-item')?.dataset.index || '',
      expectedIndex: String(window.RoundTable.state.messages.findIndex(message => message.id === 'hub:hub-archive-070')),
      hubLoaded: window.RoundTable.state.hubNotes.length,
      hubHasMore: window.RoundTable.state.hubNotesHasMore === true,
      filteredHub: window.RoundTable.state.filterHubNotes.length,
      filterView: window.RoundTable.state.filterViewActive === true,
      hubMessages: window.RoundTable.state.messages.filter(message => message.agent === 'team-hub').length
    }));
    check('Table talk search finds one archived chat note with its full-list index', searchOne.id === 'hub:hub-archive-070' && searchOne.text.includes('Archived chat note 70 for full Table talk history.') && searchOne.summary === matchingSummary(1, 1) && searchOne.clearHidden === false && !searchOne.more && searchOne.archiveNote === 'End of matching notes' && searchOne.focus === 'talk-search' && searchOne.index === searchOne.expectedIndex && searchOne.hubLoaded === 60 && searchOne.hubHasMore && searchOne.filteredHub === 1 && searchOne.filterView && searchOne.hubMessages === 1, JSON.stringify(searchOne));
    const lastFilterRequest = filterRequests[filterRequests.length - 1] || '';
    check('Table talk filters ask the server for only matching Team Hub notes', filterRequests.length > 0 && lastFilterRequest.includes('q=archived+chat+note+70') && lastFilterRequest.includes('limit=20') && !lastFilterRequest.includes('before=') && filterRequests.every(url => /[?&](q|project|tag|sender|type|scope)=/.test(url)), JSON.stringify(filterRequests.slice(0, 4)));

    const archiveRequestStart = filterRequests.length;
    const archiveFirstSummary = matchingSummary(FILTER_PAGE_SIZE, archiveCount);
    await page.locator('#talk-search').fill('full Table talk history');
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: FILTER_PAGE_SIZE, summary: archiveFirstSummary }, { timeout: 8000 });
    const archiveFirstRequests = filterRequests.slice(archiveRequestStart);
    const archiveFirst = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.talk-item')];
      const last = items[items.length - 1];
      return {
        items: items.length,
        newest: items[0]?.dataset.messageId || '',
        oldestVisibleId: last?.dataset.messageId || '',
        oldestText: last?.querySelector('.talk-text')?.textContent || '',
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        archiveNote: document.getElementById('talk-archive-note')?.textContent || '',
        more: document.getElementById('talk-more')?.textContent || '',
        nextBefore: window.RoundTable.state.filterHubNextBefore,
        hubLoaded: window.RoundTable.state.hubNotes.length,
        filteredHub: window.RoundTable.state.filterHubNotes.length,
        matchCount: window.RoundTable.state.filterHubMatchCount
      };
    });
    check('Table talk shows the first page of a broad search with the full match total', archiveFirst.items === FILTER_PAGE_SIZE && archiveFirst.newest === 'hub:hub-archive-070' && archiveFirst.oldestVisibleId === 'hub:hub-archive-051' && archiveFirst.oldestText.includes('Archived chat note 51 for full Table talk history.') && archiveFirst.summary === archiveFirstSummary && archiveFirst.archiveNote === '50 more matching notes not loaded yet' && archiveFirst.more === 'Load 20 more matching notes' && archiveFirst.nextBefore === 'hub-archive-051' && archiveFirst.hubLoaded === 60 && archiveFirst.filteredHub === FILTER_PAGE_SIZE && archiveFirst.matchCount === archiveCount && archiveFirstRequests.length === 1 && archiveFirstRequests[0].includes('q=full+table+talk+history') && archiveFirstRequests[0].includes('limit=20') && !archiveFirstRequests[0].includes('before='), JSON.stringify({ archiveFirst, archiveFirstSummary, archiveFirstRequests }));

    const loadMoreRequestStart = filterRequests.length;
    const archivePageStates = [];
    for (let pageIndex = 0; pageIndex < 5; pageIndex += 1) {
      const hasMore = await page.evaluate(() => Boolean(document.getElementById('talk-more')));
      if (!hasMore) break;
      const beforeCount = await page.evaluate(() => document.querySelectorAll('.talk-item').length);
      await page.locator('#talk-more').click();
      await page.waitForFunction(prev => document.querySelectorAll('.talk-item').length > prev || (document.getElementById('talk-archive-note')?.textContent || '').includes('Could not load'), beforeCount, { timeout: 8000 });
      archivePageStates.push(await page.evaluate(() => ({
        items: document.querySelectorAll('.talk-item').length,
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        archiveNote: document.getElementById('talk-archive-note')?.textContent || '',
        more: document.getElementById('talk-more')?.textContent || '',
        filteredHub: window.RoundTable.state.filterHubNotes.length
      })));
    }
    const fullArchive = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      oldest: document.querySelector('.talk-item[data-message-id="hub:hub-archive-001"] .talk-text')?.textContent || '',
      newest: document.querySelector('.talk-item')?.dataset.messageId || '',
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      archiveNote: document.getElementById('talk-archive-note')?.textContent || '',
      hasMoreButton: Boolean(document.getElementById('talk-more')),
      hubLoaded: window.RoundTable.state.hubNotes.length,
      filteredHub: window.RoundTable.state.filterHubNotes.length,
      matchCount: window.RoundTable.state.filterHubMatchCount
    }));
    const loadMoreRequests = filterRequests.slice(loadMoreRequestStart);
    check('Table talk loads more matching notes in pages and keeps the match total shown', archivePageStates.length === 3 && archivePageStates[0].items === 40 && archivePageStates[0].summary === matchingSummary(40, archiveCount) && archivePageStates[0].archiveNote === '30 more matching notes not loaded yet' && archivePageStates[0].more === 'Load 20 more matching notes' && archivePageStates[0].filteredHub === 40 && archivePageStates[1].items === 60 && archivePageStates[1].summary === matchingSummary(60, archiveCount) && archivePageStates[1].archiveNote === '10 more matching notes not loaded yet' && archivePageStates[1].more === 'Load 10 more matching notes' && archivePageStates[1].filteredHub === 60 && archivePageStates[2].items === archiveCount && archivePageStates[2].summary === matchingSummary(archiveCount, archiveCount) && archivePageStates[2].archiveNote === 'End of matching notes' && archivePageStates[2].more === '' && archivePageStates[2].filteredHub === archiveCount && loadMoreRequests.length === 3 && loadMoreRequests.every(url => url.includes('q=full+table+talk+history') && url.includes('limit=20') && url.includes('before=')) && loadMoreRequests[0].includes('before=hub-archive-051') && fullArchive.items === archiveCount && fullArchive.oldest.includes('Archived chat note 1 for full Table talk history.') && fullArchive.newest === 'hub:hub-archive-070' && fullArchive.summary === matchingSummary(archiveCount, archiveCount) && fullArchive.archiveNote === 'End of matching notes' && !fullArchive.hasMoreButton && fullArchive.hubLoaded === 60 && fullArchive.filteredHub === archiveCount && fullArchive.matchCount === archiveCount, JSON.stringify({ archivePageStates, loadMoreRequests, fullArchive, archiveCount }));

    const searchSenderSummary = matchingSummary(FILTER_PAGE_SIZE, archiveCount);
    await page.locator('#talk-search').fill('Archive chat');
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: FILTER_PAGE_SIZE, summary: searchSenderSummary }, { timeout: 8000 });
    const searchSender = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      names: [...new Set([...document.querySelectorAll('.talk-item .talk-name')].map(node => node.textContent))],
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      more: document.getElementById('talk-more')?.textContent || '',
      archiveNote: document.getElementById('talk-archive-note')?.textContent || ''
    }));
    check('Table talk search matches sender names', archiveCount === 70 && searchSender.items === FILTER_PAGE_SIZE && searchSender.names.length === 1 && searchSender.names[0] === 'Archive chat' && searchSender.summary === searchSenderSummary && searchSender.more === 'Load 20 more matching notes' && searchSender.archiveNote === '50 more matching notes not loaded yet', JSON.stringify({ archiveCount, searchSender }));

    await page.locator('#talk-filter-clear').click();
    await page.waitForFunction(() => document.getElementById('talk-filter-clear')?.hidden === true && document.querySelectorAll('.talk-item').length === 4);
    const cleared = await page.evaluate(() => ({
      search: document.getElementById('talk-search').value,
      project: document.getElementById('talk-filter-project').value,
      sender: document.getElementById('talk-filter-sender').value,
      pressed: [...document.querySelectorAll('.talk-type')].filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.talkType),
      more: document.getElementById('talk-more')?.textContent || '',
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      focus: document.activeElement?.id || '',
      hubLoaded: window.RoundTable.state.hubNotes.length,
      hubHasMore: window.RoundTable.state.hubNotesHasMore === true,
      filterView: window.RoundTable.state.filterViewActive === true,
      messages: window.RoundTable.state.messages.length
    }));
    check('Clear filters restores the Table talk list and moves focus to search', cleared.search === '' && cleared.project === 'all' && cleared.sender === 'all' && cleared.pressed.length === 1 && cleared.pressed[0] === 'all' && cleared.more === 'Load 20 older updates' && cleared.summary === `${filterTotal} notes` && cleared.focus === 'talk-search' && cleared.hubLoaded === 60 && cleared.hubHasMore && !cleared.filterView && cleared.messages === initialLoadedTotal, JSON.stringify(cleared));

    const workforceProjectCount = workforceFeedCount + workforceTaggedHubCount;
    const workforceProjectSummary = matchingSummary(workforceProjectCount, workforceProjectCount);
    await page.locator('#talk-filter-project').selectOption('workforce');
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: workforceProjectCount, summary: workforceProjectSummary }, { timeout: 8000 });
    const projectFilter = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.talk-item')];
      const hubItems = items.filter(node => node.dataset.app === 'team-hub');
      return {
        items: items.length,
        apps: [...new Set(items.map(node => node.dataset.app || ''))].sort(),
        hubTagged: hubItems.filter(node => node.querySelector('.talk-project-tag')?.textContent === 'Workforce Project').length,
        hubUntagged: hubItems.filter(node => !node.querySelector('.talk-project-tag')).length,
        otherTags: hubItems.map(node => node.querySelector('.talk-project-tag')?.textContent || '').filter(tag => tag !== 'Workforce Project'),
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        more: Boolean(document.getElementById('talk-more')),
        active: document.querySelector('.talk-item.is-active')?.dataset.messageId || ''
      };
    });
    check('Project filter shows project notes and Team Hub notes tagged for that project', workforceFeedCount > 0 && workforceTaggedHubCount > 0 && projectFilter.items === workforceProjectCount && projectFilter.apps.length === 2 && projectFilter.apps[0] === 'team-hub' && projectFilter.apps[1] === 'workforce' && projectFilter.hubTagged === workforceTaggedHubCount && projectFilter.hubUntagged === 0 && projectFilter.otherTags.length === 0 && projectFilter.summary === workforceProjectSummary && !projectFilter.more && Boolean(projectFilter.active), JSON.stringify({ workforceFeedCount, workforceTaggedHubCount, workforceProjectCount, projectFilter }));

    await page.locator('.talk-type[data-talk-type="screenshots"]').click();
    await page.waitForFunction(count => document.querySelectorAll('.talk-item').length === count, workforceShots);
    const projectShots = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      apps: [...new Set([...document.querySelectorAll('.talk-item')].map(node => node.dataset.app || ''))],
      shots: document.querySelectorAll('.talk-item .talk-shots').length,
      pressed: document.querySelector('.talk-type[data-talk-type="screenshots"]')?.getAttribute('aria-pressed'),
      summary: document.getElementById('talk-filter-summary')?.textContent || ''
    }));
    check('Project and screenshot filters combine', workforceShots > 0 && projectShots.items === workforceShots && projectShots.apps.length === 1 && projectShots.apps[0] === 'workforce' && projectShots.shots === workforceShots && projectShots.pressed === 'true' && projectShots.summary === matchingSummary(workforceShots, workforceShots), JSON.stringify({ workforceShots, projectShots }));

    await page.locator('#talk-filter-clear').click();
    await page.waitForFunction(() => document.querySelectorAll('.talk-item').length === 4);
    const senderPageSummary = matchingSummary(FILTER_PAGE_SIZE, archiveCount);
    await page.locator('#talk-filter-sender').selectOption('archive chat');
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: FILTER_PAGE_SIZE, summary: senderPageSummary }, { timeout: 8000 });
    const senderFilter = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      names: [...new Set([...document.querySelectorAll('.talk-item .talk-name')].map(node => node.textContent))],
      oldest: Boolean(document.querySelector('.talk-item[data-message-id="hub:hub-archive-001"]')),
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      more: document.getElementById('talk-more')?.textContent || '',
      archiveNote: document.getElementById('talk-archive-note')?.textContent || ''
    }));
    check('Sender filter pages only notes from that sender across the archive', archiveCount === 70 && senderFilter.items === FILTER_PAGE_SIZE && senderFilter.names.length === 1 && senderFilter.names[0] === 'Archive chat' && !senderFilter.oldest && senderFilter.summary === senderPageSummary && senderFilter.more === 'Load 20 more matching notes' && senderFilter.archiveNote === '50 more matching notes not loaded yet', JSON.stringify({ archiveCount, senderFilter }));

    await page.locator('.talk-type[data-talk-type="chat"]').click();
    const chatSenderSummary = matchingSummary(FILTER_PAGE_SIZE, archiveCount);
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: FILTER_PAGE_SIZE, summary: chatSenderSummary }, { timeout: 8000 });
    const chatSenderFilter = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      names: [...new Set([...document.querySelectorAll('.talk-item .talk-name')].map(node => node.textContent))],
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      more: document.getElementById('talk-more')?.textContent || ''
    }));
    check('Chat notes filter combines with the sender filter', chatSenderFilter.items === FILTER_PAGE_SIZE && chatSenderFilter.names.length === 1 && chatSenderFilter.names[0] === 'Archive chat' && chatSenderFilter.summary === chatSenderSummary && chatSenderFilter.more === 'Load 20 more matching notes', JSON.stringify({ archiveCount, chatSenderFilter }));

    const retryRequestStart = filterRequests.length;
    const retryErrorStart = errors.length;
    let failNextFilterPage = true;
    const failFilterPageRoute = route => {
      if (failNextFilterPage) {
        failNextFilterPage = false;
        return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'mock page failure' }) });
      }
      return route.continue();
    };
    await page.route('**/api/team-hub/notes*', failFilterPageRoute);
    await page.locator('#talk-more').click();
    await page.waitForFunction(expected => (document.getElementById('talk-archive-note')?.textContent || '').includes('Could not load more matching notes') && document.getElementById('talk-filter-summary')?.textContent === expected.summary && document.querySelectorAll('.talk-item').length === expected.count, { count: FILTER_PAGE_SIZE, summary: chatSenderSummary }, { timeout: 8000 });
    const filterPageFailed = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      archiveNote: document.getElementById('talk-archive-note')?.textContent || '',
      more: document.getElementById('talk-more')?.textContent || '',
      filteredHub: window.RoundTable.state.filterHubNotes.length,
      nextBefore: window.RoundTable.state.filterHubNextBefore
    }));
    await page.locator('#talk-more').click();
    const retriedSummary = matchingSummary(FILTER_PAGE_SIZE * 2, archiveCount);
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary && !(document.getElementById('talk-archive-note')?.textContent || '').includes('Could not load'), { count: FILTER_PAGE_SIZE * 2, summary: retriedSummary }, { timeout: 8000 });
    const filterPageRetried = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      archiveNote: document.getElementById('talk-archive-note')?.textContent || '',
      more: document.getElementById('talk-more')?.textContent || '',
      filteredHub: window.RoundTable.state.filterHubNotes.length
    }));
    await page.unroute('**/api/team-hub/notes*', failFilterPageRoute);
    const retryRequests = filterRequests.slice(retryRequestStart);
    const retryWindowErrors = errors.slice(retryErrorStart);
    const expectedRetryConsoleError = retryWindowErrors.length === 1 && retryWindowErrors[0].includes('Failed to load resource: the server responded with a status of 500');
    if (expectedRetryConsoleError) errors.splice(retryErrorStart, 1);
    check('Failed filtered page load keeps the current matches and retries', filterPageFailed.items === FILTER_PAGE_SIZE && filterPageFailed.summary === chatSenderSummary && filterPageFailed.archiveNote === 'Could not load more matching notes. 50 matching notes remain.' && filterPageFailed.more === 'Load 20 more matching notes' && filterPageFailed.filteredHub === FILTER_PAGE_SIZE && filterPageFailed.nextBefore === 'hub-archive-051' && filterPageRetried.items === FILTER_PAGE_SIZE * 2 && filterPageRetried.summary === retriedSummary && filterPageRetried.archiveNote === '30 more matching notes not loaded yet' && filterPageRetried.more === 'Load 20 more matching notes' && filterPageRetried.filteredHub === FILTER_PAGE_SIZE * 2 && retryRequests.length === 2 && retryRequests.every(url => url.includes('type=chat') && url.includes('sender=archive+chat') && url.includes('limit=20') && url.includes('before=hub-archive-051')) && expectedRetryConsoleError, JSON.stringify({ filterPageFailed, filterPageRetried, retryRequests, retryWindowErrors }));

    await page.locator('#talk-filter-clear').click();
    await page.waitForFunction(() => document.querySelectorAll('.talk-item').length === 4);
    const hubFirstPage = Math.min(FILTER_PAGE_SIZE, hubNotesCount);
    const chatFilterSummary = matchingSummary(hubFirstPage, hubNotesCount);
    const chatFilterRemaining = hubNotesCount - hubFirstPage;
    await page.locator('.talk-type[data-talk-type="chat"]').click();
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: hubFirstPage, summary: chatFilterSummary }, { timeout: 8000 });
    const chatFilter = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      hubOnly: [...document.querySelectorAll('.talk-item')].every(node => node.dataset.agent === 'team-hub'),
      oldest: Boolean(document.querySelector('.talk-item[data-message-id="hub:hub-archive-001"]')),
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      pressed: document.querySelector('.talk-type[data-talk-type="chat"]')?.getAttribute('aria-pressed'),
      more: document.getElementById('talk-more')?.textContent || '',
      archiveNote: document.getElementById('talk-archive-note')?.textContent || '',
      nextBefore: window.RoundTable.state.filterHubNextBefore
    }));
    check('Chat notes filter pages Team Hub chat notes and shows the full match total', hubNotesCount > 60 && chatFilter.items === hubFirstPage && chatFilter.hubOnly && !chatFilter.oldest && chatFilter.pressed === 'true' && chatFilter.more === 'Load 20 more matching notes' && chatFilter.archiveNote === `${chatFilterRemaining} more matching notes not loaded yet` && chatFilter.summary === chatFilterSummary && chatFilter.nextBefore === fullHubNotes[hubFirstPage - 1]?.id, JSON.stringify({ hubNotesCount, chatFilter }));

    await page.locator('.talk-type[data-talk-type="fix"]').click();
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: fixDisplayedCount, summary: fixFilterSummary }, { timeout: 8000 });
    const fixFilter = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      wrong: [...document.querySelectorAll('.talk-item')].filter(node => !/fix\s*request/i.test(node.querySelector('.talk-role')?.textContent || '') && !/\bfix[\s-]?requests?\b/i.test(node.querySelector('.talk-text')?.textContent || '')).length,
      pressed: document.querySelector('.talk-type[data-talk-type="fix"]')?.getAttribute('aria-pressed'),
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      hasNewFix: [...document.querySelectorAll('.talk-item .talk-role')].some(node => node.textContent === 'Fix request'),
      more: document.getElementById('talk-more')?.textContent || '',
      archiveNote: document.getElementById('talk-archive-note')?.textContent || ''
    }));
    check('Fix requests filter pages request notes and their status notes with the full match total', expectedFixCount > 0 && hubFixCount > FILTER_PAGE_SIZE && appFixCount >= 0 && fixFilter.items === fixDisplayedCount && fixFilter.wrong === 0 && fixFilter.pressed === 'true' && fixFilter.hasNewFix && fixFilter.summary === fixFilterSummary && fixFilter.more === fixMoreLabel && fixFilter.archiveNote === fixArchiveNote, JSON.stringify({ expectedFixCount, appFixCount, hubFixCount, fixDisplayedCount, fixRemainingCount, fixFilter }));

    await page.locator('.talk-type[data-talk-type="screenshots"]').click();
    await page.waitForFunction(count => document.querySelectorAll('.talk-item').length === count, expectedShotCount);
    const shotFilter = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      badges: document.querySelectorAll('.talk-item .talk-shots').length,
      texts: [...new Set([...document.querySelectorAll('.talk-item .talk-shots')].map(node => node.textContent))],
      wrong: [...document.querySelectorAll('.talk-item')].filter(node => !node.querySelector('.talk-shots')).length,
      pressed: document.querySelector('.talk-type[data-talk-type="screenshots"]')?.getAttribute('aria-pressed'),
      summary: document.getElementById('talk-filter-summary')?.textContent || ''
    }));
    check('Screenshots filter shows only notes with before or after images', expectedShotCount > 0 && shotFilter.items === expectedShotCount && shotFilter.badges === expectedShotCount && shotFilter.wrong === 0 && shotFilter.pressed === 'true' && shotFilter.texts.every(text => ['Before + after', 'Before', 'After'].includes(text)) && shotFilter.summary === matchingSummary(expectedShotCount, expectedShotCount), JSON.stringify({ expectedShotCount, shotFilter }));

    await page.locator('#talk-filter-clear').click();
    await page.waitForFunction(() => document.querySelectorAll('.talk-item').length === 4);
    await page.locator('#talk-filter-project').selectOption('team-hub');
    await page.locator('.talk-type[data-talk-type="chat"]').click();
    await page.locator('#talk-filter-sender').selectOption('archive chat');
    await page.locator('#talk-search').fill('note 42');
    await page.waitForFunction(() => document.querySelectorAll('.talk-item').length === 1 && document.querySelector('.talk-item')?.dataset.messageId === 'hub:hub-archive-042');
    const combined = await page.evaluate(() => ({
      id: document.querySelector('.talk-item')?.dataset.messageId || '',
      text: document.querySelector('.talk-item .talk-text')?.textContent || '',
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      active: document.querySelector('.talk-item.is-active')?.dataset.messageId || '',
      project: document.getElementById('talk-filter-project').value,
      sender: document.getElementById('talk-filter-sender').value,
      search: document.getElementById('talk-search').value
    }));
    check('Search, project, sender and type filters combine', combined.id === 'hub:hub-archive-042' && combined.text.includes('Archived chat note 42 for full Table talk history.') && combined.summary === matchingSummary(1, 1) && combined.active === combined.id && combined.project === 'team-hub' && combined.sender === 'archive chat' && combined.search === 'note 42', JSON.stringify(combined));

    await page.locator('.talk-item').click();
    await page.waitForFunction(() => !document.getElementById('talk-board')?.hidden && document.getElementById('talk-board-text')?.textContent.includes('Archived chat note 42'));
    await page.locator('#talk-board-back').click();
    await page.waitForFunction(() => document.getElementById('talk-board')?.hidden && document.activeElement?.dataset?.messageId === 'hub:hub-archive-042');
    const backFiltered = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      id: document.querySelector('.talk-item')?.dataset.messageId || '',
      focus: document.activeElement?.dataset?.messageId || '',
      boardOpen: !document.getElementById('talk-board')?.hidden
    }));
    check('Storyboard back returns to the filtered Table talk note', backFiltered.items === 1 && backFiltered.id === 'hub:hub-archive-042' && backFiltered.focus === 'hub:hub-archive-042' && !backFiltered.boardOpen, JSON.stringify(backFiltered));

    await page.locator('#talk-search').fill('no-such-note-xyz');
    await page.waitForFunction(() => document.querySelectorAll('.talk-item').length === 0 && document.getElementById('talk-empty')?.hidden === false && (document.getElementById('talk-empty')?.textContent || '').includes('No notes match these filters'));
    const noMatch = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      empty: document.getElementById('talk-empty')?.textContent || '',
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      clearHidden: document.getElementById('talk-filter-clear')?.hidden,
      focus: document.activeElement?.id || '',
      boardOpen: !document.getElementById('talk-board')?.hidden,
      bubbleVisible: document.getElementById('speech-bubble')?.classList.contains('is-visible')
    }));
    check('Table talk shows a clear empty state when no notes match', noMatch.items === 0 && noMatch.empty.includes('No notes match these filters') && noMatch.summary === `No notes match these filters. ${filterTotal} notes total.` && noMatch.clearHidden === false && noMatch.focus === 'talk-search' && !noMatch.boardOpen && noMatch.bubbleVisible === false, JSON.stringify(noMatch));

    const axeFiltered = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(violation => violation.id));
    check('Table talk filters and empty state have 0 axe violations', axeFiltered.length === 0, JSON.stringify(axeFiltered));

    await page.locator('#talk-filter-clear').click();
    await page.waitForFunction(() => document.querySelectorAll('.talk-item').length === 4 && document.getElementById('talk-filter-clear')?.hidden === true);
    await page.locator('#talk-filter-project').selectOption('workforce');
    await page.locator('.talk-type[data-talk-type="screenshots"]').click();
    await page.locator('#talk-search').fill('Workforce');
    await page.locator('.app-switch[data-app="workforce"]').click();
    await page.waitForFunction(() => window.RoundTable.state.appId === 'workforce' && document.getElementById('talk-filter-clear')?.hidden === true);
    const scoped = await page.evaluate(() => ({
      app: window.RoundTable.state.appId,
      search: document.getElementById('talk-search').value,
      project: document.getElementById('talk-filter-project').value,
      sender: document.getElementById('talk-filter-sender').value,
      pressed: [...document.querySelectorAll('.talk-type')].filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.talkType),
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      total: window.RoundTable.state.messages.length,
      items: document.querySelectorAll('.talk-item').length,
      projects: [...document.getElementById('talk-filter-project').options].map(option => option.value)
    }));
    check('Changing the project scope resets Table talk filters', scoped.app === 'workforce' && scoped.search === '' && scoped.project === 'all' && scoped.sender === 'all' && scoped.pressed.length === 1 && scoped.pressed[0] === 'all' && scoped.items === 4 && scoped.summary === `${workforceScopeTotal} notes` && scoped.total < workforceScopeTotal && scoped.projects.includes('workforce') && scoped.projects.includes('team-hub') && !scoped.projects.includes('act-managers') && !scoped.projects.includes('custom:special projects lab') && !scoped.projects.includes('custom:case test tag') && !scoped.projects.includes('custom:all') && !scoped.projects.includes('custom:team-hub'), JSON.stringify({ scoped, workforceScopeTotal }));

    await page.locator('.app-switch[data-app="all"]').click();
    await page.waitForFunction(() => window.RoundTable.state.appId === 'all' && document.querySelectorAll('.talk-item').length === 4 && document.getElementById('talk-filter-clear')?.hidden === true);
    await page.locator('.talk-type[data-talk-type="chat"]').click();
    await page.waitForFunction(expected => document.querySelectorAll('.talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: hubFirstPage, summary: chatFilterSummary }, { timeout: 8000 });
    const livePayload = JSON.parse(JSON.stringify((await getJson(`${base}/api/state`)).body));
    livePayload.apps[0].feed.unshift({ id: 'filter-live-001', ts: new Date(Date.now() + 1000).toISOString(), agent: 'buffy', kind: 'talk', text: 'Filtered Table talk live update.', source: 'feed' });
    livePayload.apps[0].updatedAt = new Date().toISOString();
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(livePayload) }));
    await page.waitForFunction(() => document.getElementById('talk-new')?.hidden === false && document.getElementById('talk-new')?.textContent === 'Show 1 new update', null, { timeout: 8000 });
    const filteredLive = await page.evaluate(() => ({
      items: document.querySelectorAll('.talk-item').length,
      hubOnly: [...document.querySelectorAll('.talk-item')].every(node => node.dataset.agent === 'team-hub'),
      pressed: document.querySelector('.talk-type[data-talk-type="chat"]')?.getAttribute('aria-pressed'),
      newHidden: document.getElementById('talk-new')?.hidden,
      newText: document.getElementById('talk-new')?.textContent || '',
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      total: window.RoundTable.state.messages.length
    }));
    check('New updates stay hidden while a Table talk filter is active', filteredLive.items === hubFirstPage && filteredLive.hubOnly && filteredLive.pressed === 'true' && filteredLive.newHidden === false && filteredLive.newText === 'Show 1 new update' && filteredLive.total === initialLoadedTotal - loadedHubNotes + hubFirstPage + 1 && filteredLive.summary === chatFilterSummary, JSON.stringify({ hubNotesCount, hubFirstPage, initialLoadedTotal, loadedHubNotes, filteredLive }));

    await page.locator('#talk-new').click();
    await page.waitForFunction(() => document.querySelector('.talk-item')?.dataset.messageId.endsWith('filter-live-001') && document.getElementById('talk-filter-clear')?.hidden === true);
    const newestAfterFilter = await page.evaluate(() => ({
      id: document.querySelector('.talk-item')?.dataset.messageId || '',
      text: document.querySelector('.talk-item .talk-text')?.textContent || '',
      active: document.querySelector('.talk-item.is-active')?.dataset.messageId || '',
      focus: document.activeElement?.dataset?.messageId || '',
      search: document.getElementById('talk-search').value,
      project: document.getElementById('talk-filter-project').value,
      sender: document.getElementById('talk-filter-sender').value,
      pressed: [...document.querySelectorAll('.talk-type')].filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.talkType),
      newHidden: document.getElementById('talk-new')?.hidden,
      clearHidden: document.getElementById('talk-filter-clear')?.hidden,
      summary: document.getElementById('talk-filter-summary')?.textContent || ''
    }));
    check('Show new updates clears filters and opens the newest note', newestAfterFilter.id.endsWith('filter-live-001') && newestAfterFilter.text === 'Filtered Table talk live update.' && newestAfterFilter.active === newestAfterFilter.id && newestAfterFilter.focus === newestAfterFilter.id && newestAfterFilter.search === '' && newestAfterFilter.project === 'all' && newestAfterFilter.sender === 'all' && newestAfterFilter.pressed.length === 1 && newestAfterFilter.pressed[0] === 'all' && newestAfterFilter.newHidden === true && newestAfterFilter.clearHidden === true && newestAfterFilter.summary.endsWith('notes'), JSON.stringify(newestAfterFilter));
    await page.unroute('**/api/state*');
    const liveTagPayload = JSON.parse(JSON.stringify((await getJson(`${base}/api/state`)).body));
    const liveTagId = 'hub-live-tag-check';
    const liveTagEntry = {
      id: liveTagId,
      ts: new Date(Date.now() + 2000).toISOString(),
      from: 'Live Tag Chat',
      role: 'QA',
      session: 'live-tag',
      project: 'Live Poll Tag',
      text: 'Custom tag note from a live poll.',
      source: 'team-hub'
    };
    liveTagPayload.teamHub.notes = [liveTagEntry, ...(liveTagPayload.teamHub.notes || [])];
    liveTagPayload.teamHub.noteCount = (Number(liveTagPayload.teamHub.noteCount) || 0) + 1;
    liveTagPayload.teamHub.updatedAt = liveTagEntry.ts;
    liveTagPayload.teamHub.projectCounts = liveTagPayload.teamHub.projectCounts || { untagged: 0, tags: [] };
    liveTagPayload.teamHub.projectCounts.tags = [...(liveTagPayload.teamHub.projectCounts.tags || []), { tag: 'Live Poll Tag', count: 1 }];
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(liveTagPayload) }));
    await page.waitForFunction(() => [...document.getElementById('talk-filter-project').options].some(option => option.value === 'custom:live poll tag'), null, { timeout: 8000 });
    await page.locator('#talk-filter-project').selectOption('custom:live poll tag');
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === 1 && document.querySelector('#talk-list .talk-item')?.dataset.messageId === `hub:${expected.id}` && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { id: liveTagId, summary: matchingSummary(1, 1) }, { timeout: 8000 });
    const liveTagFilter = await page.evaluate(() => {
      const item = document.querySelector('#talk-list .talk-item');
      const select = document.getElementById('talk-filter-project');
      return {
        id: item?.dataset.messageId || '',
        tag: item?.querySelector('.talk-project-tag')?.textContent || '',
        project: select?.value || '',
        label: [...(select?.options || [])].find(option => option.value === select?.value)?.textContent || '',
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        filterView: window.RoundTable.state.filterViewActive === true
      };
    });
    check('Live poll adds a new custom Team Hub tag to the project filter', liveTagFilter.id === `hub:${liveTagId}` && liveTagFilter.tag === 'Live Poll Tag' && liveTagFilter.project === 'custom:live poll tag' && liveTagFilter.label === 'Live Poll Tag' && liveTagFilter.summary === matchingSummary(1, 1) && liveTagFilter.filterView && filterRequests.some(url => url.includes('tag=live+poll+tag')), JSON.stringify({ liveTagFilter, liveTagRequests: filterRequests.filter(url => url.includes('tag=live')) }));
    await page.unroute('**/api/state*');
    check('Table talk filter browser checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();

    const { context: freshContext, page: freshPage, errors: freshErrors } = await openPage();
    const freshRequests = [];
    freshPage.on('request', request => { if (request.url().includes('/api/team-hub/notes')) freshRequests.push(request.url()); });
    await waitReady(freshPage);
    const freshBefore = await freshPage.evaluate(() => {
      const options = [...document.getElementById('talk-filter-project').options];
      return {
        hubLoaded: window.RoundTable.state.hubNotes.length,
        hubHasMore: window.RoundTable.state.hubNotesHasMore === true,
        projects: options.map(option => option.value),
        customLabel: options.find(option => option.value === 'custom:special projects lab')?.textContent || '',
        caseLabel: options.find(option => option.value === 'custom:case test tag')?.textContent || ''
      };
    });
    await freshPage.locator('#talk-filter-project').selectOption('custom:special projects lab');
    await freshPage.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === 1 && document.querySelector('#talk-list .talk-item')?.dataset.messageId === 'hub:hub-archive-012' && document.getElementById('talk-filter-summary')?.textContent === expected, matchingSummary(1, 1), { timeout: 10000 });
    const freshCustom = await freshPage.evaluate(() => {
      const item = document.querySelector('#talk-list .talk-item');
      const select = document.getElementById('talk-filter-project');
      return {
        hubLoaded: window.RoundTable.state.hubNotes.length,
        hubHasMore: window.RoundTable.state.hubNotesHasMore === true,
        filteredHub: window.RoundTable.state.filterHubNotes.length,
        filterView: window.RoundTable.state.filterViewActive === true,
        id: item?.dataset.messageId || '',
        tag: item?.querySelector('.talk-project-tag')?.textContent || '',
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        project: select?.value || '',
        label: [...(select?.options || [])].find(option => option.value === select?.value)?.textContent || '',
        untaggedVisible: [...document.querySelectorAll('#talk-list .talk-item')].some(node => node.dataset.app === 'team-hub' && !node.querySelector('.talk-project-tag')),
        otherTagVisible: [...document.querySelectorAll('#talk-list .talk-item .talk-project-tag')].some(node => node.textContent !== 'Special Projects Lab')
      };
    });
    check('Project filter lists and loads an archived custom Team Hub tag with its label', freshBefore.hubLoaded === 60 && freshBefore.hubHasMore && freshBefore.projects.includes('custom:special projects lab') && freshBefore.customLabel === 'Special Projects Lab' && freshRequests.some(url => url.includes('tag=special+projects+lab')) && freshRequests.every(url => /[?&](tag|project|scope|q|sender|type)=/.test(url)) && freshCustom.hubLoaded === 60 && freshCustom.hubHasMore && freshCustom.filteredHub === 1 && freshCustom.filterView && freshCustom.id === 'hub:hub-archive-012' && freshCustom.tag === 'Special Projects Lab' && freshCustom.summary === matchingSummary(1, 1) && freshCustom.project === 'custom:special projects lab' && freshCustom.label === 'Special Projects Lab' && !freshCustom.untaggedVisible && !freshCustom.otherTagVisible && freshErrors.length === 0, JSON.stringify({ freshBefore, freshRequests, freshCustom, hubNotesCount, filterTotal, freshErrors }));

    await freshPage.locator('#talk-filter-project').selectOption('custom:case test tag');
    await freshPage.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === 2 && Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-011"]')) && Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-013"]')) && document.getElementById('talk-filter-summary')?.textContent === expected, matchingSummary(2, 2), { timeout: 10000 });
    const freshMixedCase = await freshPage.evaluate(() => {
      const select = document.getElementById('talk-filter-project');
      const options = [...(select?.options || [])];
      const tagFor = id => document.querySelector(`#talk-list .talk-item[data-message-id="${id}"] .talk-project-tag`)?.textContent || '';
      return {
        project: select?.value || '',
        label: options.find(option => option.value === select?.value)?.textContent || '',
        matchingOptions: options.filter(option => String(option.textContent || '').trim().toLowerCase() === 'case test tag').length,
        tag11: tagFor('hub:hub-archive-011'),
        tag13: tagFor('hub:hub-archive-013'),
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        untaggedVisible: [...document.querySelectorAll('#talk-list .talk-item')].some(node => !node.querySelector('.talk-project-tag'))
      };
    });
    check('Project filter groups mixed-case custom Team Hub tags under one option', freshBefore.caseLabel === 'Case Test Tag' && freshMixedCase.project === 'custom:case test tag' && freshMixedCase.label === 'Case Test Tag' && freshMixedCase.matchingOptions === 1 && freshMixedCase.tag11 === 'case test tag' && freshMixedCase.tag13 === 'Case Test Tag' && freshMixedCase.summary === matchingSummary(2, 2) && !freshMixedCase.untaggedVisible, JSON.stringify({ caseLabel: freshBefore.caseLabel, freshMixedCase }));

    await freshPage.locator('#talk-filter-project').selectOption('custom:all');
    await freshPage.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === 1 && document.querySelector('#talk-list .talk-item')?.dataset.messageId === 'hub:hub-archive-016' && document.getElementById('talk-filter-summary')?.textContent === expected, matchingSummary(1, 1), { timeout: 10000 });
    const freshReservedAll = await freshPage.evaluate(() => {
      const select = document.getElementById('talk-filter-project');
      return {
        project: select?.value || '',
        label: [...(select?.options || [])].find(option => option.value === select?.value)?.textContent || '',
        tag: document.querySelector('#talk-list .talk-item .talk-project-tag')?.textContent || '',
        summary: document.getElementById('talk-filter-summary')?.textContent || ''
      };
    });
    await freshPage.locator('#talk-filter-project').selectOption('custom:team-hub');
    await freshPage.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === 1 && document.querySelector('#talk-list .talk-item')?.dataset.messageId === 'hub:hub-archive-017' && document.getElementById('talk-filter-summary')?.textContent === expected, matchingSummary(1, 1), { timeout: 10000 });
    const freshReservedTeamHub = await freshPage.evaluate(() => {
      const select = document.getElementById('talk-filter-project');
      const options = [...(select?.options || [])];
      return {
        project: select?.value || '',
        label: options.find(option => option.value === select?.value)?.textContent || '',
        tag: document.querySelector('#talk-list .talk-item .talk-project-tag')?.textContent || '',
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        broadValues: ['all', 'team-hub'].every(value => options.some(option => option.value === value))
      };
    });
    check('Project filter gives custom tags named all and team-hub their own choices', freshBefore.projects.includes('custom:all') && freshBefore.projects.includes('custom:team-hub') && freshReservedAll.project === 'custom:all' && freshReservedAll.label === 'all' && freshReservedAll.tag === 'all' && freshReservedAll.summary === matchingSummary(1, 1) && freshReservedTeamHub.project === 'custom:team-hub' && freshReservedTeamHub.label === 'team-hub' && freshReservedTeamHub.tag === 'team-hub' && freshReservedTeamHub.summary === matchingSummary(1, 1) && freshReservedTeamHub.broadValues, JSON.stringify({ freshReservedAll, freshReservedTeamHub }));

    await freshPage.locator('#talk-filter-project').selectOption('workforce');
    const freshProjectCount = workforceFeedCount + workforceTaggedHubCount;
    const freshProjectSummary = matchingSummary(freshProjectCount, freshProjectCount);
    await freshPage.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: freshProjectCount, summary: freshProjectSummary }, { timeout: 10000 });
    const freshFilter = await freshPage.evaluate(() => ({
      hubLoaded: window.RoundTable.state.hubNotes.length,
      hubHasMore: window.RoundTable.state.hubNotesHasMore === true,
      filteredHub: window.RoundTable.state.filterHubNotes.length,
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      taggedOlder: Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-005"]')),
      displayNameOlder: Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-010"]')),
      untaggedOlder: Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-001"]')),
      otherTagOlder: Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-007"]')),
      tags: [...new Set([...document.querySelectorAll('#talk-list .talk-project-tag')].map(node => node.textContent))]
    }));
    check('Project filter shows archived Team Hub notes tagged by project id and display name', freshBefore.hubLoaded === 60 && freshBefore.hubHasMore && freshBefore.projects.includes('custom:special projects lab') && freshRequests.some(url => url.includes('project=workforce')) && freshFilter.hubLoaded === 60 && freshFilter.hubHasMore && freshFilter.filteredHub === workforceTaggedHubCount && freshFilter.taggedOlder && freshFilter.displayNameOlder && !freshFilter.untaggedOlder && !freshFilter.otherTagOlder && freshFilter.tags.length === 1 && freshFilter.tags[0] === 'Workforce Project' && freshFilter.summary === freshProjectSummary && freshErrors.length === 0, JSON.stringify({ freshBefore, freshRequests: freshRequests.length, freshFilter, freshProjectCount, freshErrors }));
    const freshLivePayload = await freshPage.evaluate(() => JSON.parse(JSON.stringify(window.RoundTable.state.lastPayload)));
    const freshLiveId = 'hub-fresh-live-other';
    const freshLiveEntry = {
      id: freshLiveId,
      ts: new Date(Date.now() + 3000).toISOString(),
      from: 'Live Other',
      role: 'QA',
      session: 'fresh-live',
      project: 'Other Live Project',
      text: 'Hidden live Team Hub note.',
      source: 'team-hub'
    };
    freshLivePayload.teamHub.notes = [freshLiveEntry, ...(freshLivePayload.teamHub.notes || [])];
    freshLivePayload.teamHub.noteCount = (Number(freshLivePayload.teamHub.noteCount) || 0) + 1;
    freshLivePayload.teamHub.updatedAt = freshLiveEntry.ts;
    freshLivePayload.teamHub.projectCounts = freshLivePayload.teamHub.projectCounts || { untagged: 0, tags: [] };
    freshLivePayload.teamHub.projectCounts.tags = [...(freshLivePayload.teamHub.projectCounts.tags || []), { tag: 'Other Live Project', count: 1 }];
    await freshPage.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(freshLivePayload) }));
    await freshPage.waitForFunction(() => document.getElementById('talk-new')?.hidden === false && document.getElementById('talk-new')?.textContent === 'Show 1 new update', null, { timeout: 8000 });
    const freshHiddenLive = await freshPage.evaluate(id => ({
      items: document.querySelectorAll('#talk-list .talk-item').length,
      hiddenNote: Boolean(document.querySelector(`#talk-list .talk-item[data-message-id="hub:${id}"]`)),
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      newHidden: document.getElementById('talk-new')?.hidden,
      newText: document.getElementById('talk-new')?.textContent || '',
      project: document.getElementById('talk-filter-project')?.value || ''
    }), freshLiveId);
    await freshPage.locator('#talk-new').click();
    await freshPage.waitForFunction(expected => document.querySelector('#talk-list .talk-item')?.dataset.messageId === `hub:${expected.id}` && document.getElementById('talk-filter-clear')?.hidden === true, { id: freshLiveId }, { timeout: 8000 });
    const freshHiddenOpened = await freshPage.evaluate(id => ({
      id: document.querySelector('#talk-list .talk-item')?.dataset.messageId || '',
      text: document.querySelector('#talk-list .talk-item .talk-text')?.textContent || '',
      active: document.querySelector('#talk-list .talk-item.is-active')?.dataset.messageId || '',
      focus: document.activeElement?.dataset?.messageId || '',
      project: document.getElementById('talk-filter-project')?.value || '',
      summary: document.getElementById('talk-filter-summary')?.textContent || ''
    }), freshLiveId);
    check('Live Team Hub notes that do not match a filter still raise new updates and open unfiltered', freshHiddenLive.items === freshProjectCount && !freshHiddenLive.hiddenNote && freshHiddenLive.summary === freshProjectSummary && freshHiddenLive.newHidden === false && freshHiddenLive.newText === 'Show 1 new update' && freshHiddenLive.project === 'workforce' && freshHiddenOpened.id === `hub:${freshLiveId}` && freshHiddenOpened.text === 'Hidden live Team Hub note.' && freshHiddenOpened.active === `hub:${freshLiveId}` && freshHiddenOpened.focus === `hub:${freshLiveId}` && freshHiddenOpened.project === 'all' && freshHiddenOpened.summary === `${filterTotal + 1} notes` && freshErrors.length === 0, JSON.stringify({ freshHiddenLive, freshHiddenOpened, freshProjectCount, filterTotal }));
    await freshPage.unroute('**/api/state*');
    await freshPage.waitForFunction(expected => !document.querySelector(`#talk-list .talk-item[data-message-id="hub:${expected.id}"]`) && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { id: freshLiveId, summary: `${filterTotal} notes` }, { timeout: 8000 });
    await freshPage.locator('#talk-filter-project').selectOption('workforce');
    await freshPage.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: freshProjectCount, summary: freshProjectSummary }, { timeout: 10000 });
    const freshShrinkPayload = await freshPage.evaluate(() => JSON.parse(JSON.stringify(window.RoundTable.state.lastPayload)));
    freshShrinkPayload.teamHub.noteCount = Math.max(0, (Number(freshShrinkPayload.teamHub.noteCount) || 0) - 1);
    if (freshShrinkPayload.teamHub.projectCounts) {
      if (Number(freshShrinkPayload.teamHub.projectCounts.untagged) > 0) freshShrinkPayload.teamHub.projectCounts.untagged -= 1;
      else {
        const tagItem = (freshShrinkPayload.teamHub.projectCounts.tags || []).find(item => Number(item.count) > 0);
        if (tagItem) tagItem.count -= 1;
      }
    }
    const freshShrinkNotes = fullHubNotes
      .filter(note => ['workforce', 'workforce project'].includes(String(note.project || '').trim().toLowerCase()))
      .filter(note => note.id !== 'hub-archive-005');
    const freshShrinkRequests = [];
    await freshPage.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(freshShrinkPayload) }));
    await freshPage.route('**/api/team-hub/notes*', route => {
      freshShrinkRequests.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ notes: freshShrinkNotes, noteCount: freshShrinkPayload.teamHub.noteCount, matchCount: freshShrinkNotes.length, notesHasMore: false, nextBefore: '' }) });
    });
    const freshShrinkSummary = matchingSummary(freshProjectCount - 1, freshProjectCount - 1);
    await freshPage.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && !document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-005"]') && Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-010"]')) && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: freshProjectCount - 1, summary: freshShrinkSummary }, { timeout: 8000 });
    const freshShrink = await freshPage.evaluate(() => ({
      items: document.querySelectorAll('#talk-list .talk-item').length,
      stale: Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-005"]')),
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      hubLoaded: window.RoundTable.state.hubNotes.length,
      hubHasMore: window.RoundTable.state.hubNotesHasMore === true,
      filteredHub: window.RoundTable.state.filterHubNotes.length,
      filterView: window.RoundTable.state.filterViewActive === true
    }));
    check('Filtered Table talk drops removed Team Hub notes and refreshes matches after history shrinks', freshShrinkNotes.length === workforceTaggedHubCount - 1 && freshShrink.items === freshProjectCount - 1 && !freshShrink.stale && freshShrink.summary === freshShrinkSummary && freshShrink.hubLoaded === 60 && freshShrink.hubHasMore && freshShrink.filteredHub === freshShrinkNotes.length && freshShrink.filterView && freshShrinkRequests.length > 0 && freshShrinkRequests.every(url => url.includes('project=workforce')) && freshErrors.length === 0, JSON.stringify({ freshShrink, freshShrinkRequests, freshShrinkNotes: freshShrinkNotes.length, workforceTaggedHubCount, freshProjectCount, filterTotal }));
    await freshPage.unroute('**/api/state*');
    await freshPage.unroute('**/api/team-hub/notes*');
    await freshContext.close();
  }

  // Filtered Table talk paging edge cases: live matches, stale cursors and filter changes.
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    const edgeHub = await fetchAllHubNotes(base);
    const edgeHubCount = edgeHub.length;
    const edgePageSize = 20;
    const edgeFirstCount = Math.min(edgePageSize, edgeHubCount);
    const edgeFirstSummary = matchingSummary(edgeFirstCount, edgeHubCount);
    const edgeStatePayload = (await getJson(`${base}/api/state`)).body;
    const newestEdgeTs = Math.max(0, ...edgeHub.map(note => Date.parse(note.ts) || 0));
    const liveMatchId = 'hub-live-page-match';
    const liveMatchPayload = JSON.parse(JSON.stringify(edgeStatePayload));
    liveMatchPayload.teamHub.notes = [
      { id: liveMatchId, ts: new Date(newestEdgeTs + 120000).toISOString(), from: 'Live Page Match', role: 'QA', session: 'live-page', text: 'Matching live note while paging.', source: 'team-hub' },
      ...(liveMatchPayload.teamHub.notes || [])
    ];
    liveMatchPayload.teamHub.noteCount = (Number(liveMatchPayload.teamHub.noteCount) || 0) + 1;
    liveMatchPayload.teamHub.updatedAt = liveMatchPayload.teamHub.notes[0].ts;
    await page.locator('.talk-type[data-talk-type="chat"]').click();
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: edgeFirstCount, summary: edgeFirstSummary }, { timeout: 8000 });
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(liveMatchPayload) }));
    const liveShownSummary = matchingSummary(edgeFirstCount + 1, edgeHubCount + 1);
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: edgeFirstCount + 1, summary: liveShownSummary }, { timeout: 8000 });
    const edgePageTwoNotes = edgeHub.slice(edgePageSize, edgePageSize * 2);
    const edgePageThreeNotes = edgeHub.slice(edgePageSize * 2, edgePageSize * 3);
    let edgePageCalls = 0;
    const edgeRequests = [];
    const edgeNotesRoute = route => {
      edgeRequests.push(route.request().url());
      edgePageCalls += 1;
      const notes = edgePageCalls === 1 ? edgePageTwoNotes : edgePageThreeNotes;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          notes,
          noteCount: edgeHubCount + 1,
          matchCount: edgeHubCount + 1,
          notesHasMore: true,
          nextBefore: notes[notes.length - 1]?.id || ''
        })
      });
    };
    await page.route('**/api/team-hub/notes*', edgeNotesRoute);
    const afterPageTwoSummary = matchingSummary(edgePageSize * 2 + 1, edgeHubCount + 1);
    await page.locator('#talk-more').click();
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: edgePageSize * 2 + 1, summary: afterPageTwoSummary }, { timeout: 8000 });
    const firstNewId = `hub:${edgeHub[edgePageSize].id}`;
    const livePage = await page.evaluate(({ expectedId, liveId }) => {
      const list = document.getElementById('talk-list');
      const item = document.querySelector(`#talk-list .talk-item[data-message-id="${expectedId}"]`);
      const listRect = list.getBoundingClientRect();
      const itemRect = item?.getBoundingClientRect();
      return {
        items: document.querySelectorAll('#talk-list .talk-item').length,
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        more: document.getElementById('talk-more')?.textContent || '',
        focus: document.activeElement?.dataset?.messageId || '',
        firstNewVisible: Boolean(itemRect && itemRect.top >= listRect.top - 1 && itemRect.bottom <= listRect.bottom + 1),
        filteredHub: window.RoundTable.state.filterHubNotes.length,
        matchCount: window.RoundTable.state.filterHubMatchCount,
        nextBefore: window.RoundTable.state.filterHubNextBefore,
        livePresent: Boolean(document.querySelector(`#talk-list .talk-item[data-message-id="hub:${liveId}"]`))
      };
    }, { expectedId: firstNewId, liveId: liveMatchId });
    const afterPageThreeSummary = matchingSummary(edgePageSize * 3 + 1, edgeHubCount + 1);
    await page.locator('#talk-more').click();
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: edgePageSize * 3 + 1, summary: afterPageThreeSummary }, { timeout: 8000 });
    const livePageThree = await page.evaluate(() => ({
      items: document.querySelectorAll('#talk-list .talk-item').length,
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      more: document.getElementById('talk-more')?.textContent || '',
      filteredHub: window.RoundTable.state.filterHubNotes.length,
      matchCount: window.RoundTable.state.filterHubMatchCount,
      nextBefore: window.RoundTable.state.filterHubNextBefore
    }));
    await page.unroute('**/api/state*');
    await page.unroute('**/api/team-hub/notes*', edgeNotesRoute);
    check('Live matching Team Hub notes join the loaded set without double-counting after Load more', edgeHubCount > edgePageSize * 3 && livePage.items === edgePageSize * 2 + 1 && livePage.summary === afterPageTwoSummary && livePage.more === 'Load 20 more matching notes' && livePage.focus === firstNewId && livePage.firstNewVisible && livePage.filteredHub === edgePageSize * 2 + 1 && livePage.matchCount === edgeHubCount + 1 && livePage.nextBefore === edgeHub[edgePageSize * 2 - 1]?.id && livePage.livePresent && livePageThree.items === edgePageSize * 3 + 1 && livePageThree.summary === afterPageThreeSummary && livePageThree.more === 'Load 20 more matching notes' && livePageThree.filteredHub === edgePageSize * 3 + 1 && livePageThree.matchCount === edgeHubCount + 1 && livePageThree.nextBefore === edgeHub[edgePageSize * 3 - 1]?.id && edgeRequests.length === 2 && edgeRequests[0].includes(`before=${edgeHub[edgePageSize - 1].id}`) && edgeRequests[1].includes(`before=${edgeHub[edgePageSize * 2 - 1].id}`) && errors.length === 0, JSON.stringify({ edgeHubCount, livePage, livePageThree, edgeRequests, errors }));
    await context.close();
  }
  {
    const { context, page, errors } = await openPage();
    await waitReady(page);
    const cursorHub = await fetchAllHubNotes(base);
    const cursorHubCount = cursorHub.length;
    const cursorFirst = Math.min(20, cursorHubCount);
    const cursorFirstSummary = matchingSummary(cursorFirst, cursorHubCount);
    await page.locator('.talk-type[data-talk-type="chat"]').click();
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: cursorFirst, summary: cursorFirstSummary }, { timeout: 8000 });
    const cursorRequests = [];
    let emptyCursorPage = true;
    const cursorRoute = route => {
      const url = route.request().url();
      cursorRequests.push(url);
      if (emptyCursorPage && url.includes('before=')) {
        emptyCursorPage = false;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ notes: [], noteCount: cursorHubCount, matchCount: cursorHubCount, notesHasMore: false, nextBefore: '' }) });
      }
      return route.continue();
    };
    await page.route('**/api/team-hub/notes*', cursorRoute);
    await page.locator('#talk-more').click();
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary && document.getElementById('talk-more')?.textContent === 'Load 20 more matching notes', { count: cursorFirst, summary: cursorFirstSummary }, { timeout: 8000 });
    const cursorRecovered = await page.evaluate(() => ({
      items: document.querySelectorAll('#talk-list .talk-item').length,
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      more: document.getElementById('talk-more')?.textContent || '',
      filteredHub: window.RoundTable.state.filterHubNotes.length,
      matchCount: window.RoundTable.state.filterHubMatchCount,
      nextBefore: window.RoundTable.state.filterHubNextBefore,
      filterView: window.RoundTable.state.filterViewActive === true
    }));
    await page.unroute('**/api/team-hub/notes*', cursorRoute);
    check('Filtered paging recovers when the cursor note disappeared before Load more', cursorRequests.length === 2 && cursorRequests[0].includes('before=') && !cursorRequests[1].includes('before=') && cursorRecovered.items === cursorFirst && cursorRecovered.summary === cursorFirstSummary && cursorRecovered.more === 'Load 20 more matching notes' && cursorRecovered.filteredHub === cursorFirst && cursorRecovered.matchCount === cursorHubCount && cursorRecovered.nextBefore === cursorHub[cursorFirst - 1]?.id && cursorRecovered.filterView && errors.length === 0, JSON.stringify({ cursorRequests, cursorRecovered, cursorHubCount, errors }));

    const shotState = (await getJson(`${base}/api/state`)).body;
    const expectedEdgeShots = shotState.apps.reduce((sum, app) => sum + (app.feed || []).filter(message => message.screenshots && (message.screenshots.before || message.screenshots.after)).length, 0);
    let abortedLoadStarted = false;
    const abortRoute = route => {
      const url = route.request().url();
      if (url.includes('before=')) {
        abortedLoadStarted = true;
        return new Promise(resolveRoute => {
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ notes: [{ id: 'hub-stale-page-note', ts: new Date().toISOString(), from: 'Stale', role: 'QA', text: 'Stale page note.', source: 'team-hub' }], noteCount: cursorHubCount, matchCount: 999, notesHasMore: true, nextBefore: 'hub-stale-page-note' })
            }).catch(() => {}).finally(resolveRoute);
          }, 300);
        });
      }
      return route.continue();
    };
    await page.route('**/api/team-hub/notes*', abortRoute);
    await page.locator('#talk-more').click();
    await page.locator('.talk-type[data-talk-type="screenshots"]').click();
    const edgeShotSummary = matchingSummary(expectedEdgeShots, expectedEdgeShots);
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === expected.count && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { count: expectedEdgeShots, summary: edgeShotSummary }, { timeout: 8000 });
    await page.waitForTimeout(450);
    const abortedPage = await page.evaluate(() => ({
      items: document.querySelectorAll('#talk-list .talk-item').length,
      summary: document.getElementById('talk-filter-summary')?.textContent || '',
      filteredHub: window.RoundTable.state.filterHubNotes.length,
      matchCount: window.RoundTable.state.filterHubMatchCount,
      filterView: window.RoundTable.state.filterViewActive === true,
      stale: Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-stale-page-note"]'))
    }));
    await page.unroute('**/api/team-hub/notes*', abortRoute);
    check('Changing the note type aborts an in-flight filtered page load', expectedEdgeShots > 0 && abortedLoadStarted && abortedPage.items === expectedEdgeShots && abortedPage.summary === edgeShotSummary && abortedPage.filteredHub === 0 && abortedPage.matchCount === 0 && !abortedPage.filterView && !abortedPage.stale && errors.length === 0, JSON.stringify({ expectedEdgeShots, edgeShotSummary, abortedLoadStarted, abortedPage, errors }));
    await context.close();
  }

  // Team Hub project tags: storage, API, Table talk labels and single-project scopes.
  {
    const tagWorkPost = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', from: 'Tag Team', role: 'QA', text: 'Workforce tagged hub note', project: '  workforce  ', session: 'tag-chat' }) });
    const tagPerfPost = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', from: 'Tag Team', role: 'QA', text: 'Performance tagged hub note', project: 'performance-review', session: 'tag-chat' }) });
    const tagPlainPost = await getJson(`${base}/api/team-hub`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'note', from: 'Tag Team', role: 'QA', text: 'Untagged hub note for every scope', session: 'tag-chat' }) });
    const taggedHub = (await getJson(`${base}/api/team-hub`)).body;
    const taggedCounts = taggedHub?.projectCounts || {};
    const countsTotal = (Number(taggedCounts.untagged) || 0) + (Array.isArray(taggedCounts.tags) ? taggedCounts.tags.reduce((sum, item) => sum + (Number(item.count) || 0), 0) : 0);
    const workTagCount = taggedHub.notes.filter(note => String(note.project || '').toLowerCase() === 'workforce').length;
    const perfTagCount = taggedHub.notes.filter(note => String(note.project || '').toLowerCase() === 'performance-review').length;
    check('Team Hub notes accept an optional project tag and count tags by project', tagWorkPost.status === 201 && tagWorkPost.body.entry?.project === 'workforce' && tagPerfPost.body.entry?.project === 'performance-review' && tagPlainPost.status === 201 && !Object.prototype.hasOwnProperty.call(tagPlainPost.body.entry || {}, 'project') && countsTotal === taggedHub.noteCount && taggedCounts.untagged === taggedHub.notes.filter(note => !note.project).length && taggedCounts.tags?.some(item => item.tag === 'workforce' && item.count === workTagCount) && taggedCounts.tags?.some(item => item.tag === 'performance-review' && item.count === perfTagCount) && taggedCounts.tags?.some(item => item.tag === 'Case Test Tag' && item.count === 2) && workTagCount >= 2 && perfTagCount >= 1, JSON.stringify({ entry: tagWorkPost.body.entry, counts: taggedCounts, noteCount: taggedHub.noteCount }));
    const taggedPage = await getJson(`${base}/api/team-hub/notes?limit=20`);
    check('Team Hub notes endpoint returns optional project tags', taggedPage.status === 200 && taggedPage.body.notes?.find(note => note.id === tagWorkPost.body.entry.id)?.project === 'workforce' && taggedPage.body.notes?.find(note => note.id === tagPerfPost.body.entry.id)?.project === 'performance-review' && taggedPage.body.notes?.some(note => note.id === tagPlainPost.body.entry.id && !note.project), JSON.stringify({ status: taggedPage.status, count: taggedPage.body?.notes?.length }));

    const stateBeforeScopes = (await getJson(`${base}/api/state`)).body;
    const fullHubAfterTags = (await getJson(`${base}/api/team-hub`)).body;
    const appFeedCount = appId => (stateBeforeScopes.apps.find(app => app.id === appId)?.feed?.length || 0);
    const matchingTagHubCount = app => fullHubAfterTags.notes.filter(note => !note.project || [app.id, app.name].some(value => String(value || '').toLowerCase() === String(note.project || '').toLowerCase())).length;
    const workforceExpectedTotal = appFeedCount('workforce') + matchingTagHubCount({ id: 'workforce', name: 'Workforce Project' });
    const perfExpectedTotal = appFeedCount('performance-review') + matchingTagHubCount({ id: 'performance-review', name: 'Performance Review Portal' });
    const allExpectedTotal = stateBeforeScopes.apps.reduce((sum, app) => sum + (app.feed?.length || 0), 0) + fullHubAfterTags.noteCount;
    const taggedFilterPage = await getJson(`${base}/api/team-hub/notes?tag=${encodeURIComponent('workforce')}&sender=${encodeURIComponent('tag team')}&type=chat&q=${encodeURIComponent('workforce tagged')}`);
    const taggedFilterNotes = taggedFilterPage.body?.notes || [];
    const scopedFilterPage = await getJson(`${base}/api/team-hub/notes?scope=performance-review&q=${encodeURIComponent('workforce tagged hub note')}`);
    const projectFilterPage = await getJson(`${base}/api/team-hub/notes?project=workforce&limit=60`);
    const projectFilterNotes = projectFilterPage.body?.notes || [];
    const projectExpected = fullHubAfterTags.notes.filter(note => ['workforce', 'workforce project'].includes(String(note.project || '').trim().toLowerCase()));
    check('Team Hub notes endpoint combines project, tag, sender, type, search and scope filters', taggedFilterPage.status === 200 && taggedFilterNotes.length === 1 && taggedFilterNotes[0]?.id === tagWorkPost.body.entry.id && taggedFilterPage.body.matchCount === 1 && taggedFilterPage.body.notesHasMore === false && scopedFilterPage.status === 200 && (scopedFilterPage.body?.notes || []).length === 0 && scopedFilterPage.body.matchCount === 0 && projectFilterPage.status === 200 && projectExpected.length <= 60 && projectFilterNotes.length === projectExpected.length && projectFilterPage.body.matchCount === projectExpected.length && projectFilterNotes.every(note => ['workforce', 'workforce project'].includes(String(note.project || '').trim().toLowerCase())) && projectFilterNotes.some(note => note.id === tagWorkPost.body.entry.id), JSON.stringify({ tagged: taggedFilterNotes.map(note => note.id), scoped: (scopedFilterPage.body?.notes || []).length, project: projectFilterNotes.length, projectExpected: projectExpected.length }));

    const { context, page, errors } = await openPage();
    await page.goto(`${base}/agent-roundtable.html?app=workforce`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.RoundTable?.state?.appId === 'workforce' && window.RoundTable.state.messages.length > 0 && document.querySelectorAll('#talk-list .talk-item').length >= 4, null, { timeout: 10000 });
    const workforceView = await page.evaluate(ids => {
      const state = window.RoundTable.state;
      const message = id => state.messages.find(item => item.id === `hub:${id}`);
      const items = [...document.querySelectorAll('#talk-list .talk-item')].map(node => ({
        id: node.dataset.messageId,
        tag: node.querySelector('.talk-project-tag')?.textContent || '',
        project: node.querySelector('.talk-project')?.textContent || ''
      }));
      return {
        appId: state.appId,
        hasWork: Boolean(message(ids.work)),
        hasPerf: Boolean(message(ids.perf)),
        hasPlain: Boolean(message(ids.plain)),
        workTag: message(ids.work)?.projectTag || '',
        plainTag: message(ids.plain)?.projectTag || '',
        items,
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        more: document.getElementById('talk-more')?.textContent || ''
      };
    }, { work: tagWorkPost.body.entry.id, perf: tagPerfPost.body.entry.id, plain: tagPlainPost.body.entry.id });
    const workItem = workforceView.items.find(item => item.id === `hub:${tagWorkPost.body.entry.id}`);
    const plainItem = workforceView.items.find(item => item.id === `hub:${tagPlainPost.body.entry.id}`);
    const perfHiddenInWorkforce = !workforceView.items.some(item => item.id === `hub:${tagPerfPost.body.entry.id}`);
    check('Single-project scope keeps untagged and matching Team Hub notes, hides other project tags, and shows the tag', workforceView.appId === 'workforce' && workforceView.hasWork && workforceView.hasPlain && !workforceView.hasPerf && workforceView.workTag === 'workforce' && workforceView.plainTag === '' && workItem?.tag === 'Workforce Project' && workItem?.project === 'Team Hub' && plainItem && plainItem.tag === '' && perfHiddenInWorkforce && workforceView.summary === `${workforceExpectedTotal} notes` && workforceView.more.startsWith('Load '), JSON.stringify({ workforceView, workforceExpectedTotal }));

    let scopedArchiveClicks = 0;
    while (scopedArchiveClicks < 30) {
      const hasMoreButton = await page.evaluate(() => Boolean(document.getElementById('talk-more')));
      if (!hasMoreButton) break;
      const beforeItems = await page.evaluate(() => {
        const count = document.querySelectorAll('#talk-list .talk-item').length;
        document.getElementById('talk-more')?.click();
        return count;
      });
      await page.waitForFunction(prev => {
        const button = document.getElementById('talk-more');
        return !button || document.querySelectorAll('#talk-list .talk-item').length > prev || (document.getElementById('talk-archive-note')?.textContent || '').includes('Could not load');
      }, beforeItems, { timeout: 8000 });
      scopedArchiveClicks += 1;
    }
    const scopedArchive = await page.evaluate(() => ({
      hubLoaded: window.RoundTable.state.hubNotes.length,
      hubHasMore: window.RoundTable.state.hubNotesHasMore,
      hasMoreButton: Boolean(document.getElementById('talk-more')),
      items: document.querySelectorAll('#talk-list .talk-item').length,
      messages: window.RoundTable.state.messages.length,
      archiveNote: document.getElementById('talk-archive-note')?.textContent || '',
      hiddenOtherTag: Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-028"]')),
      matchingTag: Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-025"]')),
      untagged: Boolean(document.querySelector('#talk-list .talk-item[data-message-id="hub:hub-archive-001"]'))
    }));
    check('Single-project archive loads matching and untagged pages and skips hidden project tags', scopedArchive.hubLoaded === fullHubAfterTags.noteCount && !scopedArchive.hubHasMore && !scopedArchive.hasMoreButton && scopedArchive.archiveNote === 'Start of conversation' && scopedArchive.items === scopedArchive.messages && scopedArchive.messages === workforceExpectedTotal && !scopedArchive.hiddenOtherTag && scopedArchive.matchingTag && scopedArchive.untagged, JSON.stringify({ scopedArchive, workforceExpectedTotal, fullHubCount: fullHubAfterTags.noteCount }));

    await page.locator('.app-switch[data-app="performance-review"]').click();
    await page.waitForFunction(() => window.RoundTable?.state?.appId === 'performance-review' && document.querySelector('.talk-item[data-message-id^="hub:"]'), null, { timeout: 8000 });
    const perfView = await page.evaluate(ids => {
      const state = window.RoundTable.state;
      const message = id => state.messages.find(item => item.id === `hub:${id}`);
      const item = [...document.querySelectorAll('#talk-list .talk-item')].find(node => node.dataset.messageId === `hub:${ids.perf}`);
      return {
        hasWork: Boolean(message(ids.work)),
        hasPerf: Boolean(message(ids.perf)),
        hasPlain: Boolean(message(ids.plain)),
        perfTag: message(ids.perf)?.projectTag || '',
        itemTag: item?.querySelector('.talk-project-tag')?.textContent || '',
        summary: document.getElementById('talk-filter-summary')?.textContent || ''
      };
    }, { work: tagWorkPost.body.entry.id, perf: tagPerfPost.body.entry.id, plain: tagPlainPost.body.entry.id });
    check('A second single-project scope keeps its tagged note and untagged notes only', perfView.hasPerf && perfView.hasPlain && !perfView.hasWork && perfView.perfTag === 'performance-review' && perfView.itemTag === 'Performance Review Portal' && perfView.summary === `${perfExpectedTotal} notes`, JSON.stringify({ perfView, perfExpectedTotal }));

    await page.locator('.app-switch[data-app="all"]').click();
    await page.waitForFunction(() => window.RoundTable?.state?.appId === 'all' && document.querySelector('.talk-item[data-message-id^="hub:"]'), null, { timeout: 8000 });
    const allView = await page.evaluate(ids => {
      const state = window.RoundTable.state;
      const message = id => state.messages.find(item => item.id === `hub:${id}`);
      const tagFor = id => [...document.querySelectorAll('#talk-list .talk-item')].find(node => node.dataset.messageId === `hub:${id}`)?.querySelector('.talk-project-tag')?.textContent || '';
      return {
        hasWork: Boolean(message(ids.work)),
        hasPerf: Boolean(message(ids.perf)),
        hasPlain: Boolean(message(ids.plain)),
        workTag: tagFor(ids.work),
        perfTag: tagFor(ids.perf),
        plainHasTag: Boolean([...document.querySelectorAll('#talk-list .talk-item')].find(node => node.dataset.messageId === `hub:${ids.plain}`)?.querySelector('.talk-project-tag')),
        summary: document.getElementById('talk-filter-summary')?.textContent || ''
      };
    }, { work: tagWorkPost.body.entry.id, perf: tagPerfPost.body.entry.id, plain: tagPlainPost.body.entry.id });
    check('All projects scope keeps every Team Hub project tag visible and labels tags', allView.hasWork && allView.hasPerf && allView.hasPlain && allView.workTag === 'Workforce Project' && allView.perfTag === 'Performance Review Portal' && allView.plainHasTag === false && allView.summary === `${allExpectedTotal} notes`, JSON.stringify({ allView, allExpectedTotal }));

    await page.locator('#talk-filter-project').selectOption('custom:special projects lab');
    await page.locator('#talk-filter-sender').selectOption('archive chat');
    await page.locator('.talk-type[data-talk-type="chat"]').click();
    await page.locator('#talk-search').fill('Archived chat note 12');
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === 1 && document.querySelector('#talk-list .talk-item')?.dataset.messageId === 'hub:hub-archive-012' && document.getElementById('talk-filter-summary')?.textContent === expected, matchingSummary(1, 1), { timeout: 8000 });
    const combinedCustomFilters = await page.evaluate(() => {
      const item = document.querySelector('#talk-list .talk-item');
      return {
        id: item?.dataset.messageId || '',
        text: item?.querySelector('.talk-text')?.textContent || '',
        tag: item?.querySelector('.talk-project-tag')?.textContent || '',
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        project: document.getElementById('talk-filter-project')?.value || '',
        sender: document.getElementById('talk-filter-sender')?.value || '',
        pressed: [...document.querySelectorAll('.talk-type')].filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.talkType),
        search: document.getElementById('talk-search')?.value || ''
      };
    });
    check('Custom Team Hub tag, sender, note type and search filters combine', combinedCustomFilters.id === 'hub:hub-archive-012' && combinedCustomFilters.text === 'Archived chat note 12 for full Table talk history.' && combinedCustomFilters.tag === 'Special Projects Lab' && combinedCustomFilters.summary === matchingSummary(1, 1) && combinedCustomFilters.project === 'custom:special projects lab' && combinedCustomFilters.sender === 'archive chat' && combinedCustomFilters.pressed.length === 1 && combinedCustomFilters.pressed[0] === 'chat' && combinedCustomFilters.search === 'Archived chat note 12', JSON.stringify(combinedCustomFilters));

    await page.locator('.app-switch[data-app="workforce"]').click();
    await page.waitForFunction(() => window.RoundTable?.state?.appId === 'workforce' && document.getElementById('talk-filter-clear')?.hidden === true && document.getElementById('talk-filter-project')?.value === 'all', null, { timeout: 8000 });
    await page.locator('#talk-filter-project').selectOption('workforce');
    await page.locator('#talk-filter-sender').selectOption('tag team');
    await page.locator('.talk-type[data-talk-type="chat"]').click();
    await page.locator('#talk-search').fill('Workforce tagged');
    await page.waitForFunction(expected => document.querySelectorAll('#talk-list .talk-item').length === 1 && document.querySelector('#talk-list .talk-item')?.dataset.messageId === `hub:${expected.id}` && document.getElementById('talk-filter-summary')?.textContent === expected.summary, { id: tagWorkPost.body.entry.id, summary: matchingSummary(1, 1) }, { timeout: 8000 });
    const combinedTagFilters = await page.evaluate(expected => {
      const item = document.querySelector('#talk-list .talk-item');
      return {
        id: item?.dataset.messageId || '',
        text: item?.querySelector('.talk-text')?.textContent || '',
        tag: item?.querySelector('.talk-project-tag')?.textContent || '',
        summary: document.getElementById('talk-filter-summary')?.textContent || '',
        search: document.getElementById('talk-search')?.value || '',
        project: document.getElementById('talk-filter-project')?.value || '',
        sender: document.getElementById('talk-filter-sender')?.value || '',
        pressed: [...document.querySelectorAll('.talk-type')].filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.talkType),
        clearHidden: document.getElementById('talk-filter-clear')?.hidden,
        appId: window.RoundTable?.state?.appId || '',
        expectedId: `hub:${expected}`
      };
    }, tagWorkPost.body.entry.id);
    check('Scope, project tag, sender, note type and search filters combine', combinedTagFilters.id === combinedTagFilters.expectedId && combinedTagFilters.text === 'Workforce tagged hub note' && combinedTagFilters.tag === 'Workforce Project' && combinedTagFilters.summary === matchingSummary(1, 1) && combinedTagFilters.search === 'Workforce tagged' && combinedTagFilters.project === 'workforce' && combinedTagFilters.sender === 'tag team' && combinedTagFilters.pressed.length === 1 && combinedTagFilters.pressed[0] === 'chat' && combinedTagFilters.clearHidden === false && combinedTagFilters.appId === 'workforce', JSON.stringify(combinedTagFilters));
    check('Team Hub project tag browser checks have no errors', errors.length === 0, JSON.stringify(errors));
    await context.close();
  }

  // Bot crew: declared project bots keep their own speaker id, expose responses in state, and render in the panel.
  {
    // Ignore live Team Hub bot notes so concurrent QA runs do not change bot response counts.
    const botFeedPath = join(tempRoot, 'test-results', 'team-hub', 'roundtable', 'feed.json');
    const botFeed = JSON.parse(readFileSync(botFeedPath, 'utf8'));
    botFeed.messages = (Array.isArray(botFeed.messages) ? botFeed.messages : [])
      .filter(note => String(note?.session || '') !== 'qa-bot' && !/^qa bot$/i.test(String(note?.from || '')));
    writeFileSync(botFeedPath, `${JSON.stringify(botFeed)}\n`);
    const botConfig = [{ id: 'qa-bot', name: 'QA Bot', role: 'Automation reviewer', color: '#1B6B73' }];
    writeFileSync(join(tempRoot, 'test-results', 'workforce', 'roundtable', 'bots.json'), JSON.stringify(botConfig, null, 2));
    const postLog = await fetch(`${base}/api/updates`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: 'workforce', agent: 'qa-bot', kind: 'progress', text: 'QA Bot checked the bot crew panel and found the latest response.' })
    });
    const logBody = await postLog.json();
    check('bot crew API accepts a declared bot speaker', postLog.status === 201 && logBody.entry?.agent === 'qa-bot', JSON.stringify({ status: postLog.status, entry: logBody.entry }));
    appendFileSync(join(tempRoot, 'test-results', 'workforce', 'roundtable', 'live-log.jsonl'), [
      { id: 'qa-repeat-1', ts: '2026-12-16T11:00:00.000Z', app: 'workforce', agent: 'qa-bot', kind: 'progress', text: 'QA Bot repeat check-in for counts.', source: 'live' },
      { id: 'qa-repeat-2', ts: '2026-12-16T11:05:00.000Z', app: 'workforce', agent: 'qa-bot', kind: 'progress', text: 'QA Bot repeat check-in for counts.', source: 'live' }
    ].map(entry => JSON.stringify(entry)).join('\n') + '\n');
    const botState = (await getJson(`${base}/api/state`)).body;
    const workforceApp = botState.apps.find(app => app.id === 'workforce');
    const qaBot = workforceApp?.bots?.find(bot => bot.id === 'qa-bot');
    check('state exposes declared bots and their latest response', qaBot?.name === 'QA Bot' && qaBot?.responseCount === 3 && qaBot?.latestResponse?.text?.includes('bot crew panel') && qaBot?.responses?.filter(item => item.text === 'QA Bot repeat check-in for counts.').length === 2, JSON.stringify(qaBot));
    const { context, page, errors } = await openPage();
    await page.goto(`${base}/agent-roundtable.html?app=workforce`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => (document.getElementById('bot-crew-count')?.textContent || '').includes('active project') && [...document.querySelectorAll('#bot-crew-groups .bot-group--project .bot-card')].some(card => card.dataset.botId === 'qa-bot'), null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelectorAll('#talk-list .talk-item').length >= 4 && document.querySelector('.talk-item[data-agent="team-hub"]'), null, { timeout: 8000 });
    const crewCollapsed = await page.evaluate(() => ({
      rootHidden: document.getElementById('bot-crew')?.hidden === true,
      bodyHidden: document.getElementById('bot-crew-body')?.hidden === true,
      expanded: document.getElementById('bot-crew-toggle')?.getAttribute('aria-expanded') || '',
      toggle: document.getElementById('bot-crew-toggle')?.textContent || '',
      projectGroups: [...document.querySelectorAll('#bot-crew-groups .bot-group--project')].map(node => node.dataset.botGroup || ''),
      projectCards: [...document.querySelectorAll('#bot-crew-groups .bot-group--project .bot-card')].map(card => card.dataset.botId || ''),
      idleCards: document.querySelectorAll('#bot-crew-groups .bot-group--project .bot-card[data-bot-status="idle"], #bot-crew-groups .bot-group--project .bot-card[data-bot-status="waiting"]').length,
      count: document.getElementById('bot-crew-count')?.textContent || ''
    }));
    check('bot crew starts collapsed and lists only active projects and bots', crewCollapsed.rootHidden === false && crewCollapsed.bodyHidden === true && crewCollapsed.expanded === 'false' && crewCollapsed.toggle === 'Show active bots' && crewCollapsed.projectGroups.join(',') === 'workforce' && crewCollapsed.projectCards.join(',') === 'qa-bot' && crewCollapsed.idleCards === 0 && crewCollapsed.count.includes('1 active project'), JSON.stringify(crewCollapsed));
    await page.locator('#bot-crew-toggle').click();
    await page.waitForSelector('.bot-card[data-bot-id="qa-bot"]', { timeout: 8000 });
    const crewExpanded = await page.evaluate(() => ({ bodyHidden: document.getElementById('bot-crew-body')?.hidden === true, expanded: document.getElementById('bot-crew-toggle')?.getAttribute('aria-expanded') || '', toggle: document.getElementById('bot-crew-toggle')?.textContent || '' }));
    check('bot crew toggle expands the active project list', crewExpanded.bodyHidden === false && crewExpanded.expanded === 'true' && crewExpanded.toggle === 'Hide active bots', JSON.stringify(crewExpanded));
    const scopedTalk = await page.evaluate(() => ({
      total: document.querySelectorAll('#talk-list .talk-item').length,
      hub: document.querySelectorAll('.talk-item[data-agent="team-hub"]').length,
      footnote: document.getElementById('talk-footnote')?.textContent || ''
    }));
    check('selected project Table talk also shows Team Hub chat notes', scopedTalk.total >= 4 && scopedTalk.hub >= 1 && scopedTalk.footnote.includes('test-results/team-hub/roundtable/feed.json'), JSON.stringify(scopedTalk));
    const card = page.locator('.bot-card[data-bot-id="qa-bot"]');
    check('bot crew panel shows the bot name, role and latest response', (await card.locator('.bot-name').textContent()) === 'QA Bot' && (await card.locator('.bot-role').textContent()) === 'Automation reviewer' && (await card.locator('.bot-latest').textContent()).includes('bot crew panel'));
    await card.locator('summary').click();
    check('clicking a bot opens its full response list', await card.evaluate(node => node.open) && (await card.locator('.bot-response').count()) >= 1);
    const botCounts = await page.evaluate(() => ({
      meta: document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-meta')?.textContent || '',
      responses: document.querySelectorAll('.bot-card[data-bot-id="qa-bot"] .bot-response').length,
      repeated: [...document.querySelectorAll('.bot-card[data-bot-id="qa-bot"] .bot-response-text')].filter(node => node.textContent === 'QA Bot repeat check-in for counts.').length
    }));
    check('bot crew panel counts repeated responses from different times', botCounts.meta.includes('3 responses') && botCounts.responses === 3 && botCounts.repeated === 2, JSON.stringify(botCounts));
    const crewPayload = (await getJson(`${base}/api/state`)).body;
    const wf = crewPayload.apps.find(app => app.id === 'workforce');
    const qa = wf.bots.find(bot => bot.id === 'qa-bot');
    const nowIso = new Date().toISOString();
    qa.responses.unshift({ id: 'qa-sim-new', ts: nowIso, kind: 'progress', text: 'QA Bot live response for animation check.', source: 'live' });
    qa.responseCount += 1;
    qa.latestResponse = qa.responses[0];
    qa.status = 'live';
    const debugAgent = wf.agents.find(agent => agent.id === 'debug');
    debugAgent.latestLive = { id: 'debug-live-check', ts: nowIso, kind: 'progress', text: 'Debug live update for animation check.' };
    wf.feed.unshift({ id: 'debug-live-check', ts: nowIso, agent: 'debug', kind: 'progress', text: 'Debug live update for animation check.', source: 'live' });
    await page.evaluate(() => {
      window.__keepNodes = {
        botCard: document.querySelector('.bot-card[data-bot-id="qa-bot"]'),
        botAvatar: document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-avatar'),
        horde: document.querySelector('.horde-member[data-agent="debug"]'),
        hordeAvatar: document.querySelector('.horde-member[data-agent="debug"] .horde-avatar')
      };
    });
    let crewLivePayload = crewPayload;
    await page.route('**/api/state*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(crewLivePayload) }));
    await page.waitForFunction(() => document.querySelector('.horde-member[data-agent="debug"]')?.title.includes('Debug live update') && document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-latest')?.textContent.includes('animation check'), null, { timeout: 8000 });
    const keptNodes = await page.evaluate(() => ({
      botCardSame: window.__keepNodes.botCard === document.querySelector('.bot-card[data-bot-id="qa-bot"]'),
      botAvatarSame: window.__keepNodes.botAvatar === document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-avatar'),
      botMeta: document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-meta')?.textContent || '',
      botResponses: document.querySelectorAll('.bot-card[data-bot-id="qa-bot"] .bot-response').length,
      botStatus: document.querySelector('.bot-card[data-bot-id="qa-bot"]')?.dataset.botStatus || '',
      botState: document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-state')?.textContent || '',
      botBorder: document.querySelector('.bot-card[data-bot-id="qa-bot"]') ? getComputedStyle(document.querySelector('.bot-card[data-bot-id="qa-bot"]')).borderLeftColor : '',
      hordeSame: window.__keepNodes.horde === document.querySelector('.horde-member[data-agent="debug"]'),
      hordeAvatarSame: window.__keepNodes.hordeAvatar === document.querySelector('.horde-member[data-agent="debug"] .horde-avatar'),
      hordeStatus: document.querySelector('.horde-member[data-agent="debug"] .horde-status')?.textContent || '',
      newTalk: document.querySelector('.talk-item .talk-text')?.textContent || ''
    }));
    check('bot crew and horde updates keep the same animated nodes and highlight a live bot', keptNodes.botCardSame && keptNodes.botAvatarSame && keptNodes.hordeSame && keptNodes.hordeAvatarSame && keptNodes.botMeta.includes('4 responses') && keptNodes.botResponses === 4 && keptNodes.hordeStatus === 'Reporting now' && keptNodes.newTalk.includes('Debug live update') && keptNodes.botStatus === 'live' && keptNodes.botState === 'Reporting now' && keptNodes.botBorder === 'rgb(46, 155, 103)', JSON.stringify(keptNodes));
    const scrollPayload = JSON.parse(JSON.stringify(crewPayload));
    const scrollBot = scrollPayload.apps.find(app => app.id === 'workforce').bots.find(bot => bot.id === 'qa-bot');
    for (let i = 0; i < 12; i += 1) {
      scrollBot.responses.push({ id: `qa-fill-${i}`, ts: new Date(Date.UTC(2026, 11, 15, 10, i)).toISOString(), kind: 'progress', text: `QA fill response ${i}`, source: 'live' });
    }
    scrollBot.responseCount = scrollBot.responses.length;
    crewLivePayload = scrollPayload;
    await page.waitForFunction(() => (document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-meta')?.textContent || '').includes('16 responses'), null, { timeout: 6000 });
    const scrollBefore = await page.evaluate(() => {
      const list = document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-responses');
      if (!list) return -1;
      list.scrollTop = 60;
      return list.scrollTop;
    });
    const scrollNext = JSON.parse(JSON.stringify(scrollPayload));
    const nextBot = scrollNext.apps.find(app => app.id === 'workforce').bots.find(bot => bot.id === 'qa-bot');
    nextBot.responses.unshift({ id: 'qa-fill-new', ts: new Date().toISOString(), kind: 'progress', text: 'QA fill new response', source: 'live' });
    nextBot.responseCount = nextBot.responses.length;
    nextBot.latestResponse = nextBot.responses[0];
    crewLivePayload = scrollNext;
    await page.waitForFunction(() => (document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-meta')?.textContent || '').includes('17 responses'), null, { timeout: 6000 });
    const scrollAfter = await page.evaluate(() => document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-responses')?.scrollTop || 0);
    check('bot response list keeps its scroll position when a new response arrives', scrollBefore > 0 && scrollAfter === scrollBefore, JSON.stringify({ scrollBefore, scrollAfter }));
    const listFocused = await page.evaluate(() => {
      const list = document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-responses');
      if (!list) return false;
      list.focus();
      window.__qaList = list;
      return document.activeElement === list;
    });
    const focusNext = JSON.parse(JSON.stringify(scrollNext));
    const focusBot = focusNext.apps.find(app => app.id === 'workforce').bots.find(bot => bot.id === 'qa-bot');
    focusBot.responses.unshift({ id: 'qa-fill-focus', ts: new Date().toISOString(), kind: 'progress', text: 'QA fill focus response', source: 'live' });
    focusBot.responseCount = focusBot.responses.length;
    focusBot.latestResponse = focusBot.responses[0];
    crewLivePayload = focusNext;
    await page.waitForFunction(() => (document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-meta')?.textContent || '').includes('18 responses'), null, { timeout: 6000 });
    const sameListFocus = await page.evaluate(() => {
      const list = document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-responses');
      const result = { focused: Boolean(list) && document.activeElement === list, replaced: Boolean(window.__qaList) && window.__qaList !== list, scrollTop: list ? list.scrollTop : -1 };
      window.__qaList = list;
      return result;
    });
    check('bot response list keeps focus when its own response arrives', listFocused && sameListFocus.focused && sameListFocus.replaced && scrollBefore > 0 && sameListFocus.scrollTop === scrollBefore, JSON.stringify(sameListFocus));
    const otherNext = JSON.parse(JSON.stringify(focusNext));
    otherNext.apps.find(app => app.id === 'workforce').name = 'Workforce Ops';
    crewLivePayload = otherNext;
    await page.waitForFunction(() => document.querySelector('.bot-group--project .bot-group-head h3')?.textContent === 'Workforce Ops', null, { timeout: 6000 });
    const otherListFocus = await page.evaluate(() => {
      const list = document.querySelector('.bot-card[data-bot-id="qa-bot"] .bot-responses');
      return { sameNode: Boolean(window.__qaList) && window.__qaList === list, focused: Boolean(list) && document.activeElement === list };
    });
    check('bot response list keeps focus when the bot crew updates elsewhere', otherListFocus.sameNode && otherListFocus.focused, JSON.stringify(otherListFocus));
    await page.unroute('**/api/state*');
    await page.addScriptTag({ content: readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8') });
    const axeBots = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => v.id));
    check('bot crew panel has 0 axe violations', axeBots.length === 0, JSON.stringify(axeBots));
    check('bot crew panel browser checks have no script errors', errors.length === 0, JSON.stringify(errors));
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

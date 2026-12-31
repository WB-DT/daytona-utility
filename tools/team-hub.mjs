#!/usr/bin/env node
// Shared Team Hub CLI for other bots and chats. No dependencies, local files only.
// Usage:
//   node tools/team-hub.mjs post --from "Horde" --role "QA" --text "Update" --session chat-a
//   node tools/team-hub.mjs presence --id chat-a --label "QA chat" --role "QA" --status active --summary "Testing"
//   node tools/team-hub.mjs leave --id chat-a
//   node tools/team-hub.mjs requests
//   node tools/team-hub.mjs request-add --severity high --title "Fix the save button"
//   node tools/team-hub.mjs request-claim --id <id> --by Buffy
//   node tools/team-hub.mjs request-done --id <id> --note "Fixed and checked"
//   node tools/team-hub.mjs inbox
//   node tools/team-hub.mjs status
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidDateKey } from './roundtable-tracker.mjs';
import {
  FIX_REQUESTS_FILE, FIX_REQUEST_INBOX_FILE, FIX_REQUEST_INBOX_READ_FILE,
  applyFixRequestAction, readFixRequestsFile, summarizeFixRequests, normalizeFixStatus,
  formatFixRequestEvent, readFixRequestInbox, requeueStaleFixRequests
} from './roundtable-fix-requests.mjs';
import { WORKFLOWS_FILE, applyWorkflowAction, workflowState } from './roundtable-workflows.mjs';
import {
  CONVERSATION_SAVINGS_FILE, isWorkingConversationStatus, localDateKey, recordConversationWork, summarizeConversationSavings
} from './team-hub-conversations.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RESULTS_DIR = join(ROOT, 'test-results');
const HUB_DIR = join(RESULTS_DIR, 'team-hub', 'roundtable');
const FEED_FILE = 'feed.json';
const SESSIONS_FILE = 'sessions.json';
const LOG_FILE = 'live-log.jsonl';
const MAX_NOTES = 500;
const STALE_MS = 5 * 60 * 1000;
const STATUSES = new Set(['active', 'reviewing', 'waiting', 'idle', 'blocked', 'left']);
const METRICS = ['work', 'bugFixes', 'aiIntegrations', 'checks', 'hoursSaved', 'costSavings'];

function usage(exitCode = 0) {
  const text = `Shared Team Hub CLI (test-results/team-hub/roundtable/)

Commands:
  post      Add a shared note visible in every session
      --from <name>      Speaker or bot (default: Buffy)
      --role <role>      Short role label (default: Teammate)
      --text <text>      Note text, or "-" to read stdin (required)
      --session <id>     Chat/session id (default: shared)
      --project <tag>    Optional project tag (for example workforce)
  presence  Register or refresh a chat/bot in the active list
      --id <id>          Session id (required; --session also works)
      --label <label>    Display label (default: existing label or id)
      --role <role>      Short role label
      --status <status>  active, reviewing, waiting, idle, blocked or left (default: active)
      --summary <text>   One-line summary of current work
  leave     Remove a session from the active list (alias for presence --status left)
      --id <id>
  status    Print shared notes, sessions and live totals as JSON (alias: show)
  requests  List active fix requests sorted by severity (High, Medium, Low; oldest first)
      --all              Include completed requests
      --status <status>  open, in_progress, done or all
  request-add     Add a fix request for the next agent pass
      --severity <level>  high, medium or low (default: medium)
      --title <text>      Short title (required; --text also works)
      --details <text>    Full detail (optional)
      --project <id>      Monitored project id; links the request and sets its app name (optional)
      --project-id <id>   Same as --project
      --app <name>        Free-text app name for internal or unassigned work (optional)
      --from <name>       Who asked for the fix (default: Teammate)
      --session <id>      Chat/session id (default: shared)
  request-claim   Mark the next fix request in progress
      --id <id>           Request id (required)
      --by <name>         Agent/person doing the work (default: Agent)
  request-done    Mark a fix request done and post the result
      --id <id>           Request id (required)
      --note <text>       What changed / how it was checked
      --by <name>         Agent/person who finished it
  request-reopen  Put a completed fix request back in the queue
      --id <id>
  request-next    Print the highest-priority active fix request
  workflows List every automated workflow and its stages as JSON
  workflow-note  Add a live note to the active workflow stage (the server posts it to Team Hub)
      --id <id>           Workflow id or request id (required)
      --text <text>       Note text (or --note)
      --by <name>         Who is reporting (default: Teammate)
  workflow-advance  Mark the active stage done and start the next stage
      --id <id>  --note <text>
  workflow-retry    Restart a failed workflow stage
      --id <id>
  inbox     Show new watcher events from the fix-request inbox
      --all              Show all events and do not mark them read
      --json             Print JSON; does not mark events read unless --mark-read is set
      --mark-read        Mark shown events read (text mode marks read by default)
      --file <path>      Inbox file (default: test-results/team-hub/roundtable/fix-request-inbox.jsonl)
      --read <path>      Read-state file (default: derived from --file, or fix-request-inbox-read.json)

  Agent workflow: at the start of every pass run 'requests', claim the first item
  with 'request-claim', finish it alongside the current task, then 'request-done'.
  Repeat until 'request-next' reports an empty queue. Every change also posts a
  shared Team Hub note so the chat shows the work as it happens.

Files (safe to read directly, write carefully from other tools):
  test-results/team-hub/roundtable/feed.json         newest-first messages array
  test-results/team-hub/roundtable/sessions.json     shared session presence
  test-results/team-hub/roundtable/fix-requests.json severity-sorted fix queue
  test-results/team-hub/roundtable/fix-request-inbox.jsonl new watcher events
  test-results/team-hub/roundtable/fix-request-inbox-read.json inbox read position
  test-results/team-hub/roundtable/live-log.jsonl    append-only hub events
  HTTP API: GET/POST /api/team-hub, GET /api/team-hub/notes?before=<id>&limit=<n>, GET/POST /api/fix-requests

Examples:
  node tools/team-hub.mjs post --from "Buffy" --role "Coordinator" --text "Reporting app build started." --session main --project reporting-suite
  node tools/team-hub.mjs presence --id qa-chat --label "QA chat" --role "QA" --status active --summary "Running the horde pass"
  node tools/team-hub.mjs request-add --severity high --title "Save drops the manager note" --details "Steps to reproduce..." --project act-managers --from "QA"
  node tools/team-hub.mjs request-add --severity low --title "Internal round-table fix" --app "Round table" --from "QA"
  node tools/team-hub.mjs request-claim --id <id> --by "Buffy"`;
  console.log(text);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const command = argv[0] && !argv[0].startsWith('--') ? argv[0].toLowerCase() : 'help';
  const rest = argv[0] && !argv[0].startsWith('--') ? argv.slice(1) : argv;
  const args = {};
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (token === '--help' || token === '-h') {
      args.help = true;
      continue;
    }
    if (token === '--all') {
      args.all = true;
      continue;
    }
    if (token === '--mark-read') {
      args.markRead = true;
      continue;
    }
    if (token === '--json') {
      const next = rest[index + 1];
      if (next && !next.startsWith('--') && ['compact', 'pretty'].includes(next)) {
        args.json = next;
        index += 1;
      } else {
        args.json = true;
      }
      continue;
    }
    if (!token.startsWith('--')) throw new Error(`Unexpected argument: ${token}`);
    const key = token.slice(2);
    const value = rest[index + 1];
    if (value === undefined || (value.startsWith('--') && value !== '-')) throw new Error(`Missing value for --${key}`);
    args[key] = value;
    index += 1;
  }
  return { command, args };
}

function cleanLine(value, max = 80) {
  return String(value ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function canonicalProjectTag(value) {
  const clean = cleanLine(value || '', 60);
  if (!clean) return '';
  const low = clean.toLowerCase();
  try {
    for (const entry of readdirSync(RESULTS_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'team-hub') continue;
      const meta = readJson(join(RESULTS_DIR, entry.name, 'roundtable', 'app.json'), {});
      if (meta && typeof meta === 'object' && meta.teamHub === true) continue;
      const name = cleanLine(meta && typeof meta === 'object' ? (meta.displayName || entry.name) : entry.name, 60);
      if (entry.name.toLowerCase() === low || (name && name.toLowerCase() === low)) return entry.name;
    }
  } catch {
    // Keep the cleaned tag when the results folder cannot be read.
  }
  return clean;
}

function cleanText(value, max = 2000) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim()
    .slice(0, max);
}

function makeId(prefix = 'hub') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function readJson(filePath, fallback) {
  try {
    if (!existsSync(filePath)) return fallback;
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, payload) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  renameSync(tempPath, filePath);
}

function appendLog(entry) {
  mkdirSync(HUB_DIR, { recursive: true });
  appendFileSync(join(HUB_DIR, LOG_FILE), `${JSON.stringify({ app: 'team-hub', ts: new Date().toISOString(), ...entry })}\n`, 'utf8');
}

function fixRequestsFile() {
  return join(HUB_DIR, FIX_REQUESTS_FILE);
}

function monitoredProjects() {
  const projects = [];
  try {
    for (const entry of readdirSync(RESULTS_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'team-hub') continue;
      const roundtableDir = join(RESULTS_DIR, entry.name, 'roundtable');
      if (!existsSync(roundtableDir)) continue;
      const meta = readJson(join(roundtableDir, 'app.json'), {});
      if (meta && typeof meta === 'object' && meta.teamHub === true) continue;
      const displayName = meta && typeof meta === 'object' ? cleanLine(meta.displayName || '', 100) : '';
      const fallback = entry.name.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
      projects.push({ id: entry.name, name: displayName || fallback || entry.name });
    }
  } catch {
    // Keep the projects found so far when the results folder cannot be read.
  }
  return projects.sort((a, b) => a.id.localeCompare(b.id));
}

function conversationSavingsFile() {
  return join(HUB_DIR, CONVERSATION_SAVINGS_FILE);
}

function postNoteEntry({ from, role, session, project, text, source = 'cli' }) {
  const now = new Date().toISOString();
  const cleanProject = canonicalProjectTag(project || '');
  const entry = {
    id: makeId('hub'),
    ts: now,
    from: cleanLine(from || 'Buffy', 60) || 'Buffy',
    role: cleanLine(role || 'Teammate', 60) || 'Teammate',
    session: cleanLine(session || 'shared', 60) || 'shared',
    ...(cleanProject ? { project: cleanProject } : {}),
    text: cleanText(text),
    source
  };
  const existing = readFeed();
  writeJsonAtomic(join(HUB_DIR, FEED_FILE), { schema: 1, updatedAt: now, messages: [entry, ...existing].slice(0, MAX_NOTES) });
  recordConversationWork(conversationSavingsFile(), {
    session: entry.session, from: entry.from, role: entry.role, at: now
  });
  appendLog({ id: entry.id, ts: now, kind: 'hub-note', from: entry.from, role: entry.role, ...(entry.project ? { project: entry.project } : {}), text: entry.text, session: entry.session, source });
  return entry;
}

function runFixRequestAction(command, args) {
  const actionMap = {
    'request-add': 'add', 'add-request': 'add', 'fix-request-add': 'add',
    'request-claim': 'claim', 'claim-request': 'claim', 'fix-request-claim': 'claim',
    'request-done': 'done', 'done-request': 'done', 'complete-request': 'done', 'fix-request-done': 'done',
    'request-reopen': 'reopen', 'reopen-request': 'reopen', 'fix-request-reopen': 'reopen'
  };
  const action = actionMap[command];
  const projectRef = cleanLine(args.project ?? args['project-id'] ?? args.projectId ?? args.project_id ?? '', 100);
  let linkedProject = null;
  if (action === 'add' && projectRef) {
    const projects = monitoredProjects();
    linkedProject = projects.find(project => project.id === projectRef) || null;
    if (!linkedProject) {
      const known = projects.map(project => project.id).join(', ') || 'none';
      throw new Error(`Unknown monitored project "${projectRef}". Use one of: ${known}.`);
    }
  }
  const actionArgs = { ...args };
  delete actionArgs.project;
  delete actionArgs['project-id'];
  delete actionArgs.projectId;
  delete actionArgs.project_id;
  const result = applyFixRequestAction(fixRequestsFile(), action, {
    ...actionArgs,
    title: args.title ?? args.text,
    details: args.details ?? args.description,
    resolution: args.note ?? args.resolution,
    by: args.by ?? args.from,
    from: action === 'add' ? (args.from ?? args.requestedBy) : args.from,
    ...(linkedProject ? { projectId: linkedProject.id, app: linkedProject.name } : {})
  });
  const entry = postNoteEntry({ ...result.feed, source: 'cli' });
  appendLog({
    id: makeId('fix'), ts: entry.ts, kind: 'fix-request', action: result.action,
    fixRequestId: result.request.id, from: entry.from, role: entry.role, text: entry.text,
    session: entry.session, source: 'cli'
  });
  console.log(JSON.stringify({ ok: true, action: result.action, request: result.request, counts: result.state.counts, entry }, null, 2));
}

function runWorkflowCommand(command, args) {
  const actionMap = {
    'workflow-note': 'note', 'workflow-advance': 'advance', 'workflow-retry': 'retry'
  };
  const action = actionMap[command];
  const filePath = join(HUB_DIR, WORKFLOWS_FILE);
  const { requests } = readFixRequestsFile(fixRequestsFile());
  const result = applyWorkflowAction(filePath, requests, action, {
    ...args,
    text: args.text ?? args.note,
    by: args.by ?? args.from
  });
  const entries = (result.notes || []).map(note => postNoteEntry({ ...note, source: 'cli' }));
  console.log(JSON.stringify({ ok: true, action: result.action, workflow: result.workflow, entries }, null, 2));
}

function listFixRequests(args) {
  requeueStaleFixRequests(fixRequestsFile());
  const { updatedAt, requests } = readFixRequestsFile(fixRequestsFile());
  const rawStatus = String(args.status ?? (args.all ? 'all' : 'active')).trim().toLowerCase();
  const status = rawStatus === 'active' || rawStatus === 'all' ? rawStatus : normalizeFixStatus(rawStatus, '');
  if (!status) throw new Error('Status must be open, in_progress, done, active or all.');
  const filtered = requests.filter(request => {
    if (status === 'all') return true;
    if (status === 'active') return request.status !== 'done';
    return request.status === status;
  });
  const counts = summarizeFixRequests(requests);
  if (args.json === 'compact') {
    console.log(JSON.stringify({ updatedAt, counts, requests: filtered }));
    return;
  }
  console.log(JSON.stringify({ id: 'fix-requests', updatedAt, counts, requests: filtered }, null, 2));
}

function showInbox(args) {
  const filePath = args.file ? resolve(args.file) : join(HUB_DIR, FIX_REQUEST_INBOX_FILE);
  const readPath = args.read
    ? resolve(args.read)
    : (args.file
        ? `${filePath.replace(/\.jsonl$/i, '')}-read.json`
        : join(HUB_DIR, FIX_REQUEST_INBOX_READ_FILE));
  const { entries, unreadEntries } = readFixRequestInbox(filePath, readPath);
  const selectedEntries = args.all ? entries : unreadEntries;
  const events = selectedEntries.map(item => item.entry);
  if (args.json) {
    console.log(JSON.stringify({
      id: 'fix-request-inbox',
      path: relative(ROOT, filePath) || filePath,
      total: entries.length,
      unread: unreadEntries.length,
      events
    }, null, 2));
  } else if (!events.length) {
    console.log(args.all ? 'No watcher events.' : 'No new watcher events.');
  } else {
    console.log(events.map(formatFixRequestEvent).join('\n\n'));
  }
  const shouldMarkRead = !args.all && (args.markRead || !args.json);
  if (shouldMarkRead && unreadEntries.length) {
    writeJsonAtomic(readPath, {
      schema: 2,
      lastKey: entries[entries.length - 1].key,
      updatedAt: new Date().toISOString()
    });
  }
}

function readFeed() {
  const parsed = readJson(join(HUB_DIR, FEED_FILE), { messages: [] });
  const raw = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.messages) ? parsed.messages : []);
  const notes = [];
  raw.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const text = cleanText(item.text);
    if (!text) return;
    const parsedTs = typeof item.ts === 'string' ? Date.parse(item.ts) : NaN;
    const project = cleanLine(item.project || '', 60);
    notes.push({
      id: cleanLine(item.id || `hub-${index + 1}`, 100) || `hub-${index + 1}`,
      ts: Number.isFinite(parsedTs) ? new Date(parsedTs).toISOString() : null,
      from: cleanLine(item.from || item.agent || 'Teammate', 60) || 'Teammate',
      role: cleanLine(item.role || '', 60),
      session: cleanLine(item.session || '', 60),
      ...(project ? { project } : {}),
      text,
      source: cleanLine(item.source || 'team-hub', 30) || 'team-hub',
      _order: index
    });
  });
  notes.sort((a, b) => {
    const ta = a.ts ? Date.parse(a.ts) : -Infinity;
    const tb = b.ts ? Date.parse(b.ts) : -Infinity;
    if (ta !== tb) return tb - ta;
    return b._order - a._order;
  });
  return notes.map(({ _order, ...note }) => note);
}

function readSessions() {
  const parsed = readJson(join(HUB_DIR, SESSIONS_FILE), { sessions: [] });
  const raw = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.sessions) ? parsed.sessions : []);
  const byId = new Map();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = cleanLine(item.id || item.session || '', 80);
    if (!id) continue;
    const statusRaw = String(item.status || 'active').trim().toLowerCase();
    const parsedTs = typeof item.updatedAt === 'string' || typeof item.updatedAt === 'number' ? Date.parse(item.updatedAt) : NaN;
    const session = {
      id,
      label: cleanLine(item.label || item.name || id, 80) || id,
      role: cleanLine(item.role || '', 60),
      status: STATUSES.has(statusRaw) ? statusRaw : 'active',
      summary: cleanText(item.summary || '', 240),
      updatedAt: Number.isFinite(parsedTs) ? new Date(parsedTs).toISOString() : null
    };
    const existing = byId.get(id);
    if (!existing || String(session.updatedAt || '') >= String(existing.updatedAt || '')) byId.set(id, session);
  }
  return [...byId.values()];
}

function writeSessions(sessions) {
  writeJsonAtomic(join(HUB_DIR, SESSIONS_FILE), {
    schema: 1,
    updatedAt: new Date().toISOString(),
    sessions: sessions.slice(0, 50)
  });
}

function readHubStatus() {
  requeueStaleFixRequests(fixRequestsFile());
  const notes = readFeed();
  const allSessions = readSessions();
  const now = Date.now();
  const dateKey = localDateKey();
  const conversationSavings = summarizeConversationSavings(conversationSavingsFile(), { todayKey: dateKey });
  const savingsById = new Map(conversationSavings.conversations.map(item => [item.id, item]));
  const sessions = allSessions
    .filter(session => session.status !== 'left')
    .map(session => {
      const age = now - (session.updatedAt ? Date.parse(session.updatedAt) : NaN);
      const fresh = Number.isFinite(age) && age >= -60000 && age <= STALE_MS;
      const working = fresh && isWorkingConversationStatus(session.status);
      const saved = savingsById.get(session.id);
      return {
        ...session,
        updatedAt: session.updatedAt || new Date(0).toISOString(),
        active: working,
        working,
        stale: !fresh,
        hoursSaved: saved?.hoursSaved || 0,
        costSavings: saved?.costSavings || 0,
        todayHoursSaved: saved?.todayHoursSaved || 0,
        todayCostSavings: saved?.todayCostSavings || 0
      };
    })
    .sort((a, b) => (Number(b.active) - Number(a.active)) || (Date.parse(b.updatedAt) - Date.parse(a.updatedAt)));
  const empty = () => Object.fromEntries(METRICS.map(key => [key, 0]));
  const totals = empty();
  const today = empty();
  const apps = [];
  if (existsSync(RESULTS_DIR)) {
    for (const entry of readdirSync(RESULTS_DIR, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'team-hub') continue;
      const appDir = join(RESULTS_DIR, entry.name);
      const meta = readJson(join(appDir, 'roundtable', 'app.json'), {});
      if (meta.teamHub === true) continue;
      const tracker = readJson(join(appDir, 'roundtable', 'tracker.json'), null);
      if (!tracker || typeof tracker !== 'object') continue;
      const appTotals = empty();
      let daysLogged = 0;
      let lastDay = null;
      for (const [date, day] of Object.entries(tracker.days || {})) {
        if (!isValidDateKey(date) || !day || typeof day !== 'object') continue;
        daysLogged += 1;
        if (!lastDay || date > lastDay) lastDay = date;
        for (const key of METRICS) {
          const value = Number(day[key]) || 0;
          appTotals[key] += value;
          totals[key] += value;
          if (date === dateKey) today[key] += value;
        }
      }
      apps.push({ id: entry.name, name: meta.displayName || entry.name, daysLogged, lastDay: lastDay || null, totals: appTotals });
    }
  }
  for (const key of METRICS) {
    totals[key] = Math.round(totals[key] * 100) / 100;
    today[key] = Math.round(today[key] * 100) / 100;
  }
  totals.hoursSaved = Math.round((totals.hoursSaved + conversationSavings.totals.hoursSaved) * 100) / 100;
  totals.costSavings = Math.round((totals.costSavings + conversationSavings.totals.costSavings) * 100) / 100;
  today.hoursSaved = Math.round((today.hoursSaved + conversationSavings.today.hoursSaved) * 100) / 100;
  today.costSavings = Math.round((today.costSavings + conversationSavings.today.costSavings) * 100) / 100;
  return {
    id: 'team-hub',
    feedPath: 'test-results/team-hub/roundtable/feed.json',
    sessionsPath: 'test-results/team-hub/roundtable/sessions.json',
    logPath: 'test-results/team-hub/roundtable/live-log.jsonl',
    updatedAt: notes.find(note => note.ts)?.ts || sessions.find(session => session.active)?.updatedAt || null,
    noteCount: notes.length,
    notes,
    sessions,
    stats: {
      currency: 'USD', todayKey: dateKey, today, totals, apps,
      conversationSavings: {
        totals: conversationSavings.totals,
        today: conversationSavings.today,
        count: conversationSavings.count,
        conversations: conversationSavings.conversations
      }
    }
  };
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    usage(1);
  }
  const { command, args } = parsed;
  if (args.help || command === 'help' || command === '--help' || command === '-h') usage(0);

  if (command === 'post') {
    let text = args.text;
    if (text === '-' || (text === undefined && !process.stdin.isTTY)) text = await readStdin();
    text = cleanText(text);
    if (!text) throw new Error('--text is required.');
    const entry = { ...postNoteEntry({ from: args.from || 'Buffy', role: args.role || 'Teammate', session: args.session || 'shared', project: args.project || '', text, source: 'cli' }) };
    if (args.id) entry.id = cleanLine(args.id, 100);
    console.log(JSON.stringify(entry));
    return;
  }

  if (['requests', 'fix-requests', 'list-requests', 'fix-request-list'].includes(command)) {
    listFixRequests(args);
    return;
  }

  if (command === 'inbox' || command === 'fix-request-inbox') {
    showInbox(args);
    return;
  }

  if (['request-add', 'add-request', 'fix-request-add', 'request-claim', 'claim-request', 'fix-request-claim', 'request-done', 'done-request', 'complete-request', 'fix-request-done', 'request-reopen', 'reopen-request', 'fix-request-reopen'].includes(command)) {
    runFixRequestAction(command, args);
    return;
  }

  if (['workflows', 'workflow-list'].includes(command)) {
    console.log(JSON.stringify(workflowState(join(HUB_DIR, WORKFLOWS_FILE)), null, 2));
    return;
  }

  if (['workflow-note', 'workflow-advance', 'workflow-retry'].includes(command)) {
    runWorkflowCommand(command, args);
    return;
  }

  if (['request-next', 'next-request', 'fix-request-next'].includes(command)) {
    requeueStaleFixRequests(fixRequestsFile());
    const { updatedAt, requests } = readFixRequestsFile(fixRequestsFile());
    const request = requests.find(item => item.status !== 'done') || null;
    console.log(JSON.stringify({ id: 'fix-requests', updatedAt, counts: summarizeFixRequests(requests), request }, null, 2));
    return;
  }

  if (command === 'presence' || command === 'leave') {
    const id = cleanLine(args.id || args.session || '', 80);
    if (!id) throw new Error('--id is required.');
    const status = command === 'leave' ? 'left' : String(args.status || 'active').trim().toLowerCase();
    if (!STATUSES.has(status)) throw new Error(`Status must be one of: ${[...STATUSES].join(', ')}.`);
    const current = readSessions();
    const existing = current.find(session => session.id === id) || null;
    const now = new Date().toISOString();
    if (status === 'left') {
      writeSessions(current.filter(session => session.id !== id));
      recordConversationWork(conversationSavingsFile(), { session: id, label: existing?.label || id, role: existing?.role || '', at: now, working: false });
      appendLog({ id: makeId('presence'), ts: now, kind: 'hub-presence', session: id, status: 'left', source: 'cli' });
      console.log(JSON.stringify({ ok: true, left: true, session: { id, status: 'left' } }));
      return;
    }
    const session = {
      id,
      label: cleanLine(args.label || existing?.label || id, 80) || id,
      role: cleanLine(args.role || existing?.role || '', 60),
      status,
      summary: cleanText(args.summary !== undefined ? args.summary : (existing?.summary || ''), 240),
      updatedAt: now
    };
    const next = [session, ...current.filter(item => item.id !== id)].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    writeSessions(next);
    const working = isWorkingConversationStatus(status);
    recordConversationWork(conversationSavingsFile(), {
      session: id, label: session.label, role: session.role, at: now, working
    });
    appendLog({ id: makeId('presence'), ts: now, kind: 'hub-presence', session: id, label: session.label, role: session.role, status: session.status, summary: session.summary, source: 'cli' });
    console.log(JSON.stringify({ ok: true, session: { ...session, active: working, working, stale: false } }));
    return;
  }

  if (command === 'status' || command === 'show') {
    console.log(JSON.stringify(readHubStatus(), null, 2));
    return;
  }

  console.error(`Unknown command: ${command}`);
  usage(1);
}

main().catch(error => {
  console.error(error?.message || String(error));
  process.exit(1);
});

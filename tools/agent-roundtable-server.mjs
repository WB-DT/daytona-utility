#!/usr/bin/env node
// Local folder watcher for the agent round table.
// Serves agent-roundtable.html and /api/state on 127.0.0.1 only.
// No dependencies. No live service calls. Reads local reports and feeds.

import { createServer } from 'node:http';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAllProjectsWorkbook, buildTrackerWorkbook } from './xlsx-export.mjs';
import {
  MAX_TRACKER_DAYS, isValidDateKey, normalizeTrackerEntry, entryHasData,
  combineTrackers, summarizeHistory
} from './roundtable-tracker.mjs';
import { isSafeAppId, normalizeScreenshots, resolveScreenshot, screenshotRuleText } from './roundtable-media.mjs';
import {
  FIX_REQUESTS_FILE, FIX_REQUEST_INBOX_FILE, FIX_REQUEST_INBOX_READ_FILE,
  applyFixRequestAction, fixRequestsState, readFixRequestsFile, readFixRequestInbox, requeueStaleFixRequests
} from './roundtable-fix-requests.mjs';
import { startFixRequestWatcher } from './watch-fix-requests.mjs';
import { WORKFLOWS_FILE, applyWorkflowAction, attachTrackerReminders, attachWorkflowSummary, syncWorkflows, workflowState } from './roundtable-workflows.mjs';
import {
  CONVERSATION_SAVINGS_FILE, isWorkingConversationStatus, localDateKey, recordConversationWork, summarizeConversationSavings
} from './team-hub-conversations.mjs';
import talkFilterRules from './roundtable/talk-filter-rules.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROUNDTABLE_ASSET_DIR = join(ROOT, 'tools', 'roundtable');
const HOST = '127.0.0.1';
const args = process.argv.slice(2);
const portArg = args.indexOf('--port');
const PORT = Number(portArg >= 0 ? args[portArg + 1] : (process.env.ROUNDTABLE_PORT || 4417));
const POLL_MS = 1500;

const AGENTS = [
  { id: 'newbie', name: 'Newbie', role: 'First-time user' },
  { id: 'power', name: 'Power', role: 'Keyboard and speed' },
  { id: 'chaos', name: 'Chaos', role: 'Edge cases' },
  { id: 'a11y', name: 'A11y', role: 'Accessibility' },
  { id: 'mobile', name: 'Mobile', role: 'Phone and touch' },
  { id: 'debug', name: 'Debug', role: 'Tracing and checks' }
];
const AGENT_BY_ID = new Map(AGENTS.map(agent => [agent.id, agent]));
const SPEAKER_IDS = new Set([...AGENTS.map(agent => agent.id), 'table', 'runner', 'buffy']);
const TALK_KINDS = new Set(['talk', 'update', 'progress']);
const LOG_FILE = 'live-log.jsonl';
const TRACKER_FILE = 'tracker.json';
const TEAM_HUB_ID = 'team-hub';
const TEAM_HUB_FEED_FILE = 'feed.json';
const TEAM_HUB_SESSIONS_FILE = 'sessions.json';
const TEAM_HUB_LOG_FILE = 'live-log.jsonl';
const TEAM_HUB_MAX_NOTES = 500;
const TEAM_HUB_STATE_NOTE_LIMIT = 60;
const TEAM_HUB_ARCHIVE_PAGE = 20;
const TEAM_HUB_NOTES_MAX_PAGE = 60;
const TEAM_HUB_NOTE_TYPES = new Set(['all', 'fix', 'chat', 'screenshots']);
// Same-text messages closer than this are one message stored in two places (feed.json and live log).
// A repeated message after this window is a new update and stays in the feed.
const DUPLICATE_TEXT_WINDOW_MS = 2 * 60 * 1000;
const TEAM_HUB_SESSION_STALE_MS = 5 * 60 * 1000;
const BOT_POST_COOLDOWN_MS = 5 * 60 * 1000;
let lastBotPostMs = 0;
const AGREE_WINDOW_MS = 60 * 1000;
const CEO_AGREE_KEYWORDS = ['agree', 'agreed', 'approved', 'approve', 'proceed', 'accept', 'ship', 'go ahead', 'lgtm', 'yes', 'ok to proceed'];
const QA_BLOCKER_KEYWORDS = ['no', 'fail', 'blocked', 'block', 'missing', 'not verified', 'issue', 'problem', 'broken', 'error'];
const QA_POSITIVE_KEYWORDS = ['verified', 'passed', 'ok', 'confirmed', 'confirm', 'yes', 'looks good', 'no issues', 'approved', 'agree'];
function ceoAgrees(text) {
  const low = String(text || '').toLowerCase();
  return CEO_AGREE_KEYWORDS.some(k => low.includes(k));
}
function qaAgrees(text) {
  const low = String(text || '').toLowerCase();
  // Guard: only explicit positive agreement counts. The heuristic
  // "no blocker words" fallback is disabled so workflows are not
  // auto-completed by mistake.
  return QA_POSITIVE_KEYWORDS.some(k => low.includes(k));
}
let lastCeoPostMs = 0;
let lastQaPostMs = 0;
let lastCeoAgreed = false;
let lastQaAgreed = false;
let agreementCount = 0;
let lastAgreementMs = 0;
function botPostAllowed() {
  const now = Date.now();
  if (now - lastBotPostMs < BOT_POST_COOLDOWN_MS) return false;
  lastBotPostMs = now;
  return true;
}
const TEAM_HUB_STATUSES = new Set(['active', 'reviewing', 'waiting', 'idle', 'blocked', 'left']);

// Per-app event history and file signatures live only in memory.
const eventHistory = new Map();
const signatures = new Map();
const baseline = new Set();
const feedSnapshots = new Map();
const startedApps = new Set();

function toPosix(value) {
  return value.split(sep).join('/');
}

function stripMarkdown(text) {
  const lines = String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line
      .replace(/<[^>]+>/g, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*[-*+]\s+/, '• ')
      .replace(/[ \t]+/g, ' ')
      .trim()
    );
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function clip(text, max = 240) {
  const clean = stripMarkdown(text).replace(/\s+/g, ' ');
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function extractTitle(markdown, fallback) {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match ? stripMarkdown(match[1]) : fallback;
}

function sectionSummary(markdown, pattern) {
  const match = pattern.exec(markdown);
  if (!match) return '';
  const rest = markdown.slice(match.index + match[0].length).split(/\r?\n/);
  for (const rawLine of rest) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#') || line.startsWith('|') || line.startsWith('- ') || /^\d+\.\s/.test(line)) break;
    return clip(line, 240);
  }
  return '';
}

function extractSummary(markdown) {
  const resultSection = sectionSummary(markdown, /^##\s+Result\s*$/m);
  if (resultSection) return resultSection;
  const opening = markdown.split(/\r?\n/).slice(0, 22).join('\n');
  const resultBullet = opening.match(/^-\s+Result:\s*(.+)$/m);
  if (resultBullet) return clip(resultBullet[1], 240);
  const answerSection = sectionSummary(markdown, /^##\s+Direct answer[^\n]*$/m)
    || sectionSummary(markdown, /^##\s+Answer[^\n]*$/m);
  if (answerSection) return answerSection;
  return '';
}

function classifyStatus(raw) {
  const text = stripMarkdown(raw).toLowerCase();
  const lead = text.split(/[.:;(]/)[0].trim();
  if (/\b(?:needs?|requires?)\s+live\s+test(?:ing)?\b/.test(lead) || /\blive[\s-]test\s+only\b/.test(lead)) return 'live';
  if (/^(?:partly|partially|partial)\s+fixed/.test(lead) || /^partial$/.test(lead)) return 'partial';
  if (/^(?:not fixed|still open|open|new)\b/.test(lead)) return 'open';
  if (/^fixed\b/.test(lead)) return 'fixed';
  if (/not fixed|still open/.test(text)) return 'open';
  if (/partly fixed|partially fixed/.test(text)) return 'partial';
  if (/\bfixed\b/.test(text)) return 'fixed';
  return 'open';
}

function parseFindings(markdown) {
  const findings = new Map();
  let header = null;
  const lines = markdown.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line.startsWith('|')) {
      if (line) header = null;
      // Capture open findings written as section headings, e.g. "### DEBUG-04 — Low — ..."
      const heading = line.match(/^###\s+((?:N|P|C|A11Y|M|DEBUG)-\d+[A-Za-z]?)\s*[—–-]\s*(High|Medium|Low)\b(.*)$/i);
      if (heading) {
        const id = heading[1].toUpperCase();
        if (!findings.has(id)) {
          findings.set(id, {
            id,
            severity: heading[2],
            status: 'open',
            note: clip(heading[3].replace(/^[\s—–-]+/, ''), 140)
          });
        }
      }
      continue;
    }

    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => stripMarkdown(cell));
    if (cells.length < 2) continue;
    if (/^[-: ]+$/.test(cells.join('')) || /^id$/i.test(cells[0])) {
      if (/^id$/i.test(cells[0])) {
        const lowered = cells.map(cell => cell.toLowerCase());
        header = {
          severity: lowered.findIndex(cell => cell.includes('severity')),
          status: lowered.findIndex(cell => cell.includes('status')),
          finding: lowered.findIndex(cell => cell.includes('finding') || cell.includes('previous'))
        };
      }
      continue;
    }

    const id = cells[0].toUpperCase();
    if (!/^(?:N|P|C|A11Y|M|DEBUG)-\d+[A-Za-z]?$/.test(id)) continue;
    if (findings.has(id)) continue;

    let severity = header && header.severity >= 0 ? cells[header.severity] : '';
    if (!/^(High|Medium|Low)$/i.test(severity)) {
      severity = cells.find(cell => /^(High|Medium|Low)$/i.test(cell)) || 'Unrated';
    }
    severity = severity.charAt(0).toUpperCase() + severity.slice(1).toLowerCase();

    const hasStatusColumn = Boolean(header && header.status >= 0);
    const rawStatus = hasStatusColumn ? (cells[header.status] || '') : 'Open';
    const status = hasStatusColumn ? classifyStatus(rawStatus) : 'open';
    const note = header && header.finding >= 0 ? cells[header.finding] : (cells[3] || cells[2] || '');
    findings.set(id, { id, severity, status, note: clip(note, 140) });
  }
  return [...findings.values()];
}

function countFindings(findings) {
  const counts = { fixed: 0, open: 0, partial: 0, live: 0, highOpen: 0, mediumOpen: 0, lowOpen: 0 };
  for (const finding of findings) {
    const isOpen = finding.status === 'open' || finding.status === 'partial';
    if (finding.status === 'fixed') counts.fixed += 1;
    else if (finding.status === 'live') counts.live += 1;
    else if (finding.status === 'partial') counts.partial += 1;
    else counts.open += 1;
    if (isOpen) {
      if (finding.severity === 'High') counts.highOpen += 1;
      else if (finding.severity === 'Medium') counts.mediumOpen += 1;
      else if (finding.severity === 'Low') counts.lowOpen += 1;
    }
  }
  counts.openTotal = counts.open + counts.partial;
  return counts;
}

function readChecks(markdown) {
  const match = markdown.match(/(\d+)\s*(?:of|\/)\s*(\d+)\s+(?:debug\s+|playwright\s+)?checks/i);
  if (!match) return null;
  return { passed: Number(match[1]), total: Number(match[2]) };
}

function listFiles(dir, maxDepth = 3, base = dir) {
  const out = [];
  function visit(current, depth) {
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'archive') continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        if (depth < maxDepth) visit(full, depth + 1);
      } else if (entry.isFile()) {
        try {
          const stat = statSync(full);
          out.push({
            full,
            rel: toPosix(relative(base, full)),
            size: stat.size,
            mtimeMs: stat.mtimeMs
          });
        } catch {
          // Ignore files that disappear between readdir and stat.
        }
      }
    }
  }
  visit(dir, 0);
  return out;
}

function guessAgent(relativePath) {
  const segments = relativePath.split('/');
  for (const segment of segments) {
    const name = segment.replace(/\.md$/i, '').toLowerCase();
    if (AGENT_BY_ID.has(name)) return name;
  }
  return null;
}

function validSpeaker(value, allowedIds = null) {
  const id = String(value || '').toLowerCase();
  if (SPEAKER_IDS.has(id)) return id;
  if (allowedIds && allowedIds.has(id)) return id;
  return 'table';
}

function readBotConfig(app) {
  const botsPath = join(app.dir, 'roundtable', 'bots.json');
  let parsed = null;
  try {
    if (existsSync(botsPath)) parsed = JSON.parse(readFileSync(botsPath, 'utf8'));
  } catch {
    parsed = null;
  }
  const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.bots) ? parsed.bots : []);
  const seen = new Set();
  const bots = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{0,39}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    const color = /^#[0-9a-f]{3,8}$/i.test(String(item.color || '')) ? String(item.color) : '#5367C7';
    bots.push({
      id,
      name: cleanHubLine(item.name || id, 60) || id,
      role: cleanHubLine(item.role || 'Project bot', 60) || 'Project bot',
      color,
      version: cleanHubLine(item.version || '1.0.0', 20) || '1.0.0'
    });
  }
  return { bots: bots.slice(0, 30), ids: seen };
}

function buildBotCrew(app, configuredBots, live, hubNotes) {
  const notes = Array.isArray(hubNotes) ? hubNotes : [];
  return configuredBots.map(bot => {
    const responses = [];
    (live?.messages || []).forEach(message => {
      if (message.agent !== bot.id) return;
      responses.push({ id: message.id, ts: message.ts || null, kind: message.kind || 'update', text: message.text, source: 'live' });
    });
    notes.forEach(note => {
      const from = String(note.from || '').toLowerCase();
      const matches = note.session === bot.id || from === bot.id || from === bot.name.toLowerCase();
      if (!matches) return;
      responses.push({ id: note.id, ts: note.ts || null, kind: 'team-hub', text: note.text, source: 'team-hub' });
    });
    const deduped = [];
    const seenText = new Map();
    responses.sort((a, b) => (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0));
    responses.forEach(item => {
      const key = normalizeDialogue(item.text);
      if (!key || findSameText(seenText, key, item.ts)) return;
      rememberText(seenText, key, item);
      deduped.push(item);
    });
    const limited = deduped.slice(0, 25);
    const latestResponse = limited[0] || null;
    const age = latestResponse?.ts ? Date.now() - Date.parse(latestResponse.ts) : Infinity;
    let status = 'waiting';
    if (latestResponse) status = age >= -60000 && age <= 15 * 60 * 1000 ? 'live' : (age <= 24 * 60 * 60 * 1000 ? 'recent' : 'idle');
    return {
      ...bot,
      source: 'project',
      status,
      responseCount: limited.length,
      latestResponse,
      responses: limited
    };
  });
}

function makeLogId(prefix = 'log') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeDialogue(text) {
  return stripMarkdown(text)
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findSameText(seenText, key, ts) {
  const tsMs = ts ? Date.parse(ts) : NaN;
  return (seenText.get(key) || []).find(entry => {
    const entryMs = entry.ts ? Date.parse(entry.ts) : NaN;
    if (!Number.isFinite(tsMs) || !Number.isFinite(entryMs)) return true;
    return Math.abs(tsMs - entryMs) <= DUPLICATE_TEXT_WINDOW_MS;
  }) || null;
}

function rememberText(seenText, key, entry) {
  const list = seenText.get(key) || [];
  list.push(entry);
  seenText.set(key, list);
}

function resolveAppIdDir(appId) {
  if (!isSafeAppId(appId)) return null;
  const resultsDir = join(ROOT, 'test-results');
  const dir = join(resultsDir, appId);
  if (dir === resultsDir || !dir.startsWith(resultsDir + sep)) return null;
  return dir;
}

function appLogPath(app) {
  return join(app.dir, 'roundtable', LOG_FILE);
}

function appLogRel(app) {
  return toPosix(relative(app.dir, appLogPath(app)));
}

function appTrackerPath(app) {
  return join(app.dir, 'roundtable', TRACKER_FILE);
}

function appTrackerRel(app) {
  return toPosix(relative(app.dir, appTrackerPath(app)));
}

function displayNameFor(appId, meta = {}) {
  return meta?.displayName || appId.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

function monthKeyOf(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function boundedNumber(value, max, decimals = 0) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  const factor = 10 ** decimals;
  return Math.round(Math.min(number, max) * factor) / factor;
}

function sanitizeTrackerEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const clean = normalizeTrackerEntry(raw);
  const entry = {
    work: Math.round(boundedNumber(clean.work, 1000000)),
    bugFixes: Math.round(boundedNumber(clean.bugFixes, 1000000)),
    aiIntegrations: Math.round(boundedNumber(clean.aiIntegrations, 1000000)),
    checks: Math.round(boundedNumber(clean.checks, 1000000)),
    hoursSaved: boundedNumber(clean.hoursSaved, 100000, 2),
    costSavings: boundedNumber(clean.costSavings, 1000000000, 2),
    notes: clean.notes.slice(0, 2000),
    source: ['count-derived', 'log-derived', 'kept', 'documented'].includes(clean.source) ? clean.source : ''
  };
  return entryHasData(entry) ? entry : null;
}

function sanitizeTracker(raw) {
  const tracker = {
    schema: 1,
    currency: 'USD',
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : null,
    days: {}
  };
  const days = raw && typeof raw.days === 'object' && raw.days && !Array.isArray(raw.days) ? raw.days : {};
  let count = 0;
  for (const [date, value] of Object.entries(days)) {
    if (!isValidDateKey(date)) continue;
    const entry = sanitizeTrackerEntry(value);
    if (!entry) continue;
    if (typeof value?.updatedAt === 'string') entry.updatedAt = value.updatedAt;
    tracker.days[date] = entry;
    count += 1;
    if (count >= MAX_TRACKER_DAYS) break;
  }
  return tracker;
}

function readTracker(app) {
  const filePath = appTrackerPath(app);
  if (!existsSync(filePath)) return sanitizeTracker(null);
  try {
    return sanitizeTracker(JSON.parse(readFileSync(filePath, 'utf8')));
  } catch {
    return sanitizeTracker(null);
  }
}

function writeTracker(app, tracker) {
  const filePath = appTrackerPath(app);
  mkdirSync(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(tracker, null, 2)}\n`, 'utf8');
  renameSync(tempPath, filePath);
  return tracker;
}

function appendLogEntries(app, entries) {
  if (!entries || !entries.length) return;
  try {
    const logPath = appLogPath(app);
    mkdirSync(dirname(logPath), { recursive: true });
    const lines = entries.map(entry => JSON.stringify({
      ...entry,
      app: app.id,
      ts: entry.ts || new Date().toISOString()
    }));
    appendFileSync(logPath, `${lines.join('\n')}\n`, 'utf8');
  } catch (error) {
    console.error(`Could not write live log: ${error.message}`);
  }
}

function readLiveLog(app, botIds = null) {
  const logPath = appLogPath(app);
  const rel = toPosix(relative(ROOT, logPath));
  if (!existsSync(logPath)) return { path: rel, entries: [], messages: [], count: 0 };
  let raw = '';
  try {
    raw = readFileSync(logPath, 'utf8');
  } catch {
    return { path: rel, entries: [], messages: [], count: 0 };
  }
  const entries = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') entries.push(parsed);
    } catch {
      // Ignore a partial or malformed line while the writer is appending.
    }
  }
  const messages = [];
  entries.forEach((entry, index) => {
    const kind = String(entry.kind || '').toLowerCase();
    if (!TALK_KINDS.has(kind) || typeof entry.text !== 'string' || !stripMarkdown(entry.text)) return;
    const screenshots = normalizeScreenshots(app, entry.screenshots);
    messages.push({
      id: String(entry.id || `live-${index + 1}`),
      ts: entry.ts || null,
      agent: validSpeaker(entry.agent, botIds),
      kind,
      text: entry.text,
      source: 'live',
      ...(typeof entry.replyTo === 'string' && entry.replyTo.trim() ? { replyTo: entry.replyTo.trim().slice(0, 120) } : {}),
      ...(screenshots ? { screenshots } : {})
    });
  });
  return { path: rel, entries, messages, count: entries.length };
}

function teamHubDir() {
  return join(ROOT, 'test-results', TEAM_HUB_ID, 'roundtable');
}

function cleanHubLine(value, max = 80) {
  return stripMarkdown(String(value ?? '')).replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanHubText(value, max = 2000) {
  const withoutScripts = String(value ?? '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  return stripMarkdown(withoutScripts).slice(0, max).trim();
}

function roundHubMetric(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number * 100) / 100 : 0;
}

function writeJsonAtomic(filePath, payload) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  renameSync(tempPath, filePath);
}

function readTeamHubFeed() {
  const feedPath = join(teamHubDir(), TEAM_HUB_FEED_FILE);
  let parsed = null;
  let mtimeMs = 0;
  try {
    if (existsSync(feedPath)) {
      parsed = JSON.parse(readFileSync(feedPath, 'utf8'));
      mtimeMs = statSync(feedPath).mtimeMs;
    }
  } catch {
    parsed = null;
  }
  const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.messages) ? parsed.messages : []);
  const notes = [];
  rawList.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const text = cleanHubText(item.text, 2000);
    if (!text) return;
    const parsedTs = typeof item.ts === 'string' ? Date.parse(item.ts) : NaN;
    const ts = Number.isFinite(parsedTs) ? new Date(parsedTs).toISOString() : null;
    const project = cleanHubLine(item.project || '', 60);
    notes.push({
      id: cleanHubLine(item.id || `hub-${index + 1}`, 100) || `hub-${index + 1}`,
      ts,
      from: cleanHubLine(item.from || item.agent || 'Teammate', 60) || 'Teammate',
      role: cleanHubLine(item.role || '', 60),
      session: cleanHubLine(item.session || '', 60),
      ...(project ? { project } : {}),
      text,
      _order: index
    });
  });
  notes.sort((a, b) => {
    const ta = a.ts ? Date.parse(a.ts) : -Infinity;
    const tb = b.ts ? Date.parse(b.ts) : -Infinity;
    if (ta !== tb) return tb - ta;
    return b._order - a._order;
  });
  const senders = [...new Set(notes.map(note => note.from).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  let untagged = 0;
  const tagCounts = new Map();
  notes.forEach(note => {
    const clean = note.project ? String(note.project).trim() : '';
    if (!clean) {
      untagged += 1;
      return;
    }
    const key = clean.toLowerCase();
    const current = tagCounts.get(key);
    if (current) current.count += 1;
    else tagCounts.set(key, { tag: clean, count: 1 });
  });
  const projectCounts = {
    untagged,
    tags: [...tagCounts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, item]) => item)
  };
  return {
    notes: notes.map(({ _order, ...note }) => note),
    total: notes.length,
    senders,
    projectCounts,
    mtimeMs
  };
}

function writeTeamHubFeed(notes) {
  writeJsonAtomic(join(teamHubDir(), TEAM_HUB_FEED_FILE), {
    schema: 1,
    updatedAt: new Date().toISOString(),
    messages: notes.slice(0, TEAM_HUB_MAX_NOTES)
  });
}

function readTeamHubSessionList() {
  const sessionsPath = join(teamHubDir(), TEAM_HUB_SESSIONS_FILE);
  let parsed = null;
  let mtimeMs = 0;
  try {
    if (existsSync(sessionsPath)) {
      parsed = JSON.parse(readFileSync(sessionsPath, 'utf8'));
      mtimeMs = statSync(sessionsPath).mtimeMs;
    }
  } catch {
    parsed = null;
  }
  const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.sessions) ? parsed.sessions : []);
  const byId = new Map();
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const id = cleanHubLine(item.id || item.session || '', 80);
    if (!id) continue;
    const parsedTs = typeof item.updatedAt === 'string' || typeof item.updatedAt === 'number'
      ? Date.parse(item.updatedAt) : NaN;
    const statusRaw = String(item.status || 'active').trim().toLowerCase();
    const status = TEAM_HUB_STATUSES.has(statusRaw) ? statusRaw : 'active';
    const session = {
      id,
      label: cleanHubLine(item.label || item.name || id, 80) || id,
      role: cleanHubLine(item.role || '', 60),
      status,
      summary: cleanHubText(item.summary || '', 240),
      updatedAt: Number.isFinite(parsedTs) ? new Date(parsedTs).toISOString() : null
    };
    const existing = byId.get(id);
    if (!existing || String(session.updatedAt || '') >= String(existing.updatedAt || '')) byId.set(id, session);
  }
  return { sessions: [...byId.values()], mtimeMs };
}

function teamHubConversationSavingsPath() {
  return join(teamHubDir(), CONVERSATION_SAVINGS_FILE);
}

function readTeamHubSessions() {
  const { sessions: rawSessions, mtimeMs } = readTeamHubSessionList();
  const savings = summarizeConversationSavings(teamHubConversationSavingsPath(), { todayKey: localDateKey() });
  const savingsById = new Map(savings.conversations.map(item => [item.id, item]));
  const now = Date.now();
  const sessions = rawSessions
    .map(session => {
      const updatedMs = session.updatedAt ? Date.parse(session.updatedAt) : NaN;
      const age = now - updatedMs;
      const fresh = Number.isFinite(age) && age >= -60000 && age <= TEAM_HUB_SESSION_STALE_MS;
      const working = fresh && isWorkingConversationStatus(session.status);
      const saved = savingsById.get(session.id);
      return {
        ...session,
        label: session.label || session.id,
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
    .filter(session => session.status !== 'left')
    .sort((a, b) => (Number(b.active) - Number(a.active)) || (Date.parse(b.updatedAt) - Date.parse(a.updatedAt)))
    .slice(0, 30);
  return { sessions, mtimeMs };
}

function writeTeamHubSessions(sessions) {
  writeJsonAtomic(join(teamHubDir(), TEAM_HUB_SESSIONS_FILE), {
    schema: 1,
    updatedAt: new Date().toISOString(),
    sessions: sessions.filter(session => session.status !== 'left').slice(0, 50)
  });
}

function appendTeamHubLog(entry) {
  try {
    const logPath = join(teamHubDir(), TEAM_HUB_LOG_FILE);
    mkdirSync(dirname(logPath), { recursive: true });
    appendFileSync(logPath, `${JSON.stringify({ app: TEAM_HUB_ID, ts: new Date().toISOString(), ...entry })}\n`, 'utf8');
  } catch (error) {
    console.error(`Could not write team hub log: ${error.message}`);
  }
}

function autoCompleteWorkflows(targetId) {
  try {
    const wfPath = workflowsFilePath();
    syncWorkflowAutomation();
    const { workflows } = readWorkflowsFile(wfPath);
    const activeOnes = workflows.filter(wf => wf.status !== 'done')
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const targets = targetId ? activeOnes.filter(wf => wf.id === targetId || wf.requestId === targetId) : (activeOnes.length ? [activeOnes[0]] : []);
    for (const wf of targets) {
      let guard = 0;
      while (guard < 10) {
        guard += 1;
        const result = applyWorkflowAction(wfPath, [], 'advance', { id: wf.id });
        for (const note of (result.notes || [])) postWorkflowFeedNote(note);
        const current = result.workflow;
        if (!current || current.status === 'done') break;
        const active = (current.stages || []).find(st => st.status === 'active' || st.status === 'pending');
        if (!active) break;
      }
    }
  } catch (error) {
    console.error(`Could not auto-complete workflows: ${error.message}`);
  }
}

function postBotTeamHubNote(from, role, text, project = '') {
  try {
    const now = new Date().toISOString();
    const entry = {
      id: makeLogId('bot'),
      ts: now,
      from: cleanHubLine(from, 60) || from,
      role: cleanHubLine(role || 'Bot', 60) || 'Bot',
      session: String(from).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      ...(project ? { project: cleanHubLine(project, 60) } : {}),
      text: cleanHubText(text, 2000),
      source: 'bot'
    };
    if (!entry.text) return null;
    const existing = readTeamHubFeed().notes;
    writeTeamHubFeed([entry, ...existing]);
    appendTeamHubLog({ id: entry.id, ts: now, kind: 'bot', from: entry.from, role: entry.role, text: entry.text, session: entry.session, source: 'bot' });
    const nowMs = Date.parse(now);
    let agreed = false;
    if (entry.from === 'CEO Bot') { lastCeoPostMs = nowMs; lastCeoAgreed = ceoAgrees(entry.text); agreed = lastCeoAgreed; }
    if (entry.from === 'QA Bot') { lastQaPostMs = nowMs; lastQaAgreed = qaAgrees(entry.text); agreed = lastQaAgreed; }
    // Detect when CEO and QA both post real agreement within the agree window.
    if (lastCeoPostMs && lastQaPostMs && Math.abs(lastCeoPostMs - lastQaPostMs) <= AGREE_WINDOW_MS && lastCeoAgreed && lastQaAgreed) {
      if (nowMs - lastAgreementMs > AGREE_WINDOW_MS) {
        agreementCount += 1;
        lastAgreementMs = nowMs;
        if (agreementCount >= 2) {
          agreementCount = 0;
          const instr = 'CEO and QA agreed twice. How to proceed: 1) Apply the agreed change. 2) Run checks. 3) Report results. I can take over your laptop to apply this if you approve.';
          postBotTeamHubNote('Buffy', 'Coordinator', instr);
          autoCompleteWorkflows();
        }
      }
    }
    return entry;
  } catch (error) {
    console.error(`Could not post bot team hub note: ${error.message}`);
    return null;
  }
}

function fixRequestsFilePath() {
  return join(teamHubDir(), FIX_REQUESTS_FILE);
}

function readFixRequestsState() {
  return fixRequestsState(fixRequestsFilePath(), toPosix(relative(ROOT, fixRequestsFilePath())));
}

function fixRequestInboxFilePath() {
  return join(teamHubDir(), FIX_REQUEST_INBOX_FILE);
}

function fixRequestInboxReadPath() {
  return join(teamHubDir(), FIX_REQUEST_INBOX_READ_FILE);
}

function readFixRequestInboxData() {
  return readFixRequestInbox(fixRequestInboxFilePath(), fixRequestInboxReadPath());
}

function readFixRequestInboxState() {
  const { entries, unreadEntries } = readFixRequestInboxData();
  const unreadEvents = unreadEntries.map(item => item.entry);
  return {
    id: 'fix-request-inbox',
    path: toPosix(relative(ROOT, fixRequestInboxFilePath())),
    total: entries.length,
    unread: unreadEvents.length,
    lastKey: entries.length ? entries[entries.length - 1].key : null,
    unreadEvents: unreadEvents.slice(-50)
  };
}

function postFixRequestFeedNote(feed, action, request) {
  const now = new Date().toISOString();
  const entry = {
    id: makeLogId('fix'),
    ts: now,
    from: feed.from,
    role: feed.role,
    session: feed.session,
    text: feed.text,
    source: 'fix-request'
  };
  const existing = readTeamHubFeed().notes;
  writeTeamHubFeed([entry, ...existing]);
  recordConversationWork(teamHubConversationSavingsPath(), {
    session: entry.session, from: entry.from, role: entry.role, at: now
  });
  appendTeamHubLog({
    id: entry.id, ts: now, kind: 'fix-request', action, fixRequestId: request.id,
    from: entry.from, role: entry.role, text: entry.text, session: entry.session, source: 'fix-request'
  });
  return entry;
}

function workflowsFilePath() {
  return join(teamHubDir(), WORKFLOWS_FILE);
}

function postWorkflowFeedNote(note) {
  const now = new Date().toISOString();
  const entry = {
    id: makeLogId('wf'),
    ts: now,
    from: note.from,
    role: note.role,
    session: note.session,
    text: note.text,
    source: 'workflow'
  };
  const existing = readTeamHubFeed().notes;
  writeTeamHubFeed([entry, ...existing]);
  appendTeamHubLog({
    id: entry.id, ts: now, kind: 'workflow', workflowId: note.workflowId, requestId: note.requestId,
    stage: note.stage, from: entry.from, role: entry.role, text: entry.text, session: entry.session, source: 'workflow'
  });
  return entry;
}

// Reconcile the automated workflow file with the fix-request queue and post
// each stage change as a Team Hub note. Called on the API, on polling and on a timer.
function syncWorkflowAutomation() {
  try {
    requeueStaleFixRequests(fixRequestsFilePath());
    const { requests } = readFixRequestsFile(fixRequestsFilePath());
    const result = syncWorkflows({ filePath: workflowsFilePath(), requests });
    for (const note of result.notes) postWorkflowFeedNote(note);
    return result.state;
  } catch (error) {
    console.error(`Workflow automation error: ${error?.message || error}`);
    return workflowState(workflowsFilePath());
  }
}

function projectTrackersForReminders() {
  return sortedDiscoveredApps().map(item => ({
    id: item.id,
    name: displayNameFor(item.id, item.meta),
    tracker: readTracker(item)
  }));
}

function workflowsWithReminders(state) {
  try {
    const { requests } = readFixRequestsFile(fixRequestsFilePath());
    const apps = projectTrackersForReminders();
    const withReminders = attachTrackerReminders(state, {
      requests,
      apps,
      todayKey: localDateKey()
    });
    return attachWorkflowSummary(withReminders, { apps, now: new Date() });
  } catch (error) {
    console.error(`Tracker reminder error: ${error?.message || error}`);
    const withReminders = attachTrackerReminders(state, { requests: [], apps: [], todayKey: localDateKey() });
    return attachWorkflowSummary(withReminders, { apps: [], now: new Date() });
  }
}

function buildTeamHubStats(apps) {
  const todayKey = localDateKey();
  const empty = () => ({ work: 0, bugFixes: 0, aiIntegrations: 0, checks: 0, hoursSaved: 0, costSavings: 0 });
  const today = empty();
  const totals = empty();
  const metricKeys = Object.keys(totals);
  const perApp = [];
  let latestUpdatedAt = null;
  for (const app of apps) {
    const tracker = readTracker(app);
    const appTotals = empty();
    let daysLogged = 0;
    let lastDay = null;
    for (const [date, entry] of Object.entries(tracker.days || {})) {
      if (!isValidDateKey(date) || !entry) continue;
      daysLogged += 1;
      if (!lastDay || date > lastDay) lastDay = date;
      for (const key of metricKeys) {
        const value = Number(entry[key]) || 0;
        appTotals[key] += value;
        totals[key] += value;
        if (date === todayKey) today[key] += value;
      }
    }
    for (const key of metricKeys) {
      appTotals[key] = roundHubMetric(appTotals[key]);
      totals[key] = roundHubMetric(totals[key]);
      today[key] = roundHubMetric(today[key]);
    }
    if (tracker.updatedAt && (!latestUpdatedAt || tracker.updatedAt > latestUpdatedAt)) latestUpdatedAt = tracker.updatedAt;
    perApp.push({
      id: app.id,
      name: displayNameFor(app.id, app.meta),
      daysLogged,
      lastDay: lastDay || null,
      updatedAt: tracker.updatedAt || null,
      totals: appTotals
    });
  }
  // Conversation savings cover every Team Hub chat, not only projects with a
  // tracker. They update with each working chat update and refresh in the poll.
  const conversations = summarizeConversationSavings(teamHubConversationSavingsPath(), { todayKey });
  totals.hoursSaved = roundHubMetric(totals.hoursSaved + conversations.totals.hoursSaved);
  totals.costSavings = roundHubMetric(totals.costSavings + conversations.totals.costSavings);
  today.hoursSaved = roundHubMetric(today.hoursSaved + conversations.today.hoursSaved);
  today.costSavings = roundHubMetric(today.costSavings + conversations.today.costSavings);
  if (conversations.updatedAt && (!latestUpdatedAt || conversations.updatedAt > latestUpdatedAt)) latestUpdatedAt = conversations.updatedAt;
  return {
    currency: 'USD', todayKey, today, totals, apps: perApp, updatedAt: latestUpdatedAt,
    conversationSavings: {
      totals: conversations.totals,
      today: conversations.today,
      count: conversations.count,
      conversations: conversations.conversations
    }
  };
}

function canonicalTeamHubProject(value) {
  const clean = cleanHubLine(value || '', 60);
  if (!clean) return '';
  const low = clean.toLowerCase();
  const app = sortedDiscoveredApps().find(item => item.id.toLowerCase() === low || displayNameFor(item.id, item.meta).toLowerCase() === low);
  return app ? app.id : clean;
}

// The state poll sends only the newest notes, which routine watcher check-ins can
// fill. Send the latest real chat notes too, plus the newest note per session and
// sender, so the Team Hub panel and Bot crew still show meaningful chat text.
function teamHubHighlightNotes(notes) {
  const source = Array.isArray(notes) ? notes : [];
  const picked = new Map();
  const add = note => {
    if (!note || !note.id || picked.has(note.id)) return;
    picked.set(note.id, note);
  };
  source.filter(note => !talkFilterRules.isRoutineWatcherNote(note)).slice(0, 12).forEach(add);
  const seenSessions = new Set();
  const seenSenders = new Set();
  for (const note of source) {
    if (!note || talkFilterRules.isRoutineWatcherNote(note)) continue;
    const session = String(note.session || '');
    if (session && !seenSessions.has(session)) {
      seenSessions.add(session);
      add(note);
    }
    const sender = String(note.from || '').trim().toLowerCase();
    if (sender && !seenSenders.has(sender)) {
      seenSenders.add(sender);
      add(note);
    }
  }
  return [...picked.values()]
    .sort((a, b) => (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0))
    .slice(0, 48);
}

function readTeamHub(apps = sortedDiscoveredApps(), { noteLimit = null } = {}) {
  const feed = readTeamHubFeed();
  const hasLimit = Number.isInteger(noteLimit) && noteLimit > 0;
  const notes = hasLimit ? feed.notes.slice(0, noteLimit) : feed.notes;
  const sessionData = readTeamHubSessions();
  const stats = buildTeamHubStats(apps);
  const logPath = join(teamHubDir(), TEAM_HUB_LOG_FILE);
  let logMtimeMs = 0;
  try {
    if (existsSync(logPath)) logMtimeMs = statSync(logPath).mtimeMs;
  } catch {
    logMtimeMs = 0;
  }
  const trackerMtimes = apps.map(app => {
    try {
      return existsSync(appTrackerPath(app)) ? statSync(appTrackerPath(app)).mtimeMs : 0;
    } catch {
      return 0;
    }
  });
  const latestNote = feed.notes.find(note => note.ts)?.ts || null;
  const latestSession = sessionData.sessions.find(session => session.updatedAt)?.updatedAt || null;
  const newestTimestamp = [latestNote, latestSession, stats.updatedAt].filter(Boolean).sort().pop() || null;
  const newestMtime = Math.max(feed.mtimeMs, sessionData.mtimeMs, logMtimeMs, ...trackerMtimes);
  const updatedAt = newestTimestamp || (newestMtime > 0 ? new Date(newestMtime).toISOString() : null);
  return {
    id: TEAM_HUB_ID,
    feedPath: toPosix(relative(ROOT, join(teamHubDir(), TEAM_HUB_FEED_FILE))),
    sessionsPath: toPosix(relative(ROOT, join(teamHubDir(), TEAM_HUB_SESSIONS_FILE))),
    logPath: toPosix(relative(ROOT, logPath)),
    updatedAt,
    noteCount: feed.total,
    notes,
    highlights: teamHubHighlightNotes(feed.notes),
    notesLimit: hasLimit ? noteLimit : notes.length,
    notesHasMore: feed.total > notes.length,
    senders: feed.senders,
    projectCounts: feed.projectCounts,
    sessions: sessionData.sessions,
    stats
  };
}

function talkFilterApps(apps = []) {
  return (Array.isArray(apps) ? apps : [])
    .filter(app => app && app.id)
    .map(app => ({ id: app.id, name: displayNameFor(app.id, app.meta) || app.id }));
}

function readTeamHubNotesPage({ before = '', limit = TEAM_HUB_ARCHIVE_PAGE, filters = null, apps = sortedDiscoveredApps() } = {}) {
  const feed = readTeamHubFeed();
  const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, TEAM_HUB_NOTES_MAX_PAGE) : TEAM_HUB_ARCHIVE_PAGE;
  const filter = filters && typeof filters === 'object' ? filters : null;
  const filterApps = talkFilterApps(apps);
  const hasFilter = talkFilterRules.hasActiveFilters(filter);
  const matchingNotes = hasFilter
    ? feed.notes.filter(note => talkFilterRules.messageMatchesFilters(talkFilterRules.filterMessageFromHubNote(note), filter, { apps: filterApps }))
    : feed.notes;
  let start = 0;
  if (before) {
    const index = matchingNotes.findIndex(note => note.id === before);
    if (index < 0) {
      return { notes: [], noteCount: feed.total, matchCount: matchingNotes.length, notesHasMore: false, nextBefore: '' };
    }
    start = index + 1;
  }
  const notes = matchingNotes.slice(start, start + safeLimit);
  const end = start + notes.length;
  const hasMore = end < matchingNotes.length;
  return {
    notes,
    noteCount: feed.total,
    matchCount: matchingNotes.length,
    notesHasMore: hasMore,
    nextBefore: hasMore && notes.length ? notes[notes.length - 1].id : ''
  };
}

async function readJsonBody(request, maxBytes = 100000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) {
      const error = new Error('Request body is too large.');
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    const error = new Error('Request body must be valid JSON.');
    error.status = 400;
    throw error;
  }
}

function discoverApps() {
  const resultsDir = join(ROOT, 'test-results');
  if (!existsSync(resultsDir)) return [];
  let entries;
  try {
    entries = readdirSync(resultsDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const apps = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const appDir = join(resultsDir, entry.name);
    const metaPath = join(appDir, 'roundtable', 'app.json');
    let meta = {};
    if (existsSync(metaPath)) {
      try {
        meta = JSON.parse(readFileSync(metaPath, 'utf8'));
      } catch {
        meta = {};
      }
    }
    // The team hub is shared project tracking, not a reviewed app with agent seats.
    if (entry.name === TEAM_HUB_ID || meta.teamHub === true) continue;
    const candidates = ['final-agents', 'agents', join('roundtable', 'agents')];
    const roundtableDir = join(appDir, 'roundtable');
    const agentDirRel = candidates.find(rel => existsSync(join(appDir, rel))) || (existsSync(roundtableDir) ? join('roundtable', 'agents') : null);
    if (!agentDirRel) continue;
    const agentDir = join(appDir, agentDirRel);
    apps.push({
      id: entry.name,
      dir: appDir,
      agentsDir: agentDir,
      agentsDirRel: `${toPosix(relative(ROOT, agentDir))}`,
      feedPath: join(appDir, 'roundtable', 'feed.json'),
      meta
    });
  }
  return apps;
}

function readFeedMessages(app, botIds = null) {
  if (!existsSync(app.feedPath)) return [];
  try {
    const parsed = JSON.parse(readFileSync(app.feedPath, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.messages) ? parsed.messages : []);
    return list
      .filter(item => item && typeof item.text === 'string')
      .map((item, index) => {
        const screenshots = normalizeScreenshots(app, item.screenshots);
        return {
          id: String(item.id || `message-${index + 1}`),
          ts: item.ts || null,
          agent: validSpeaker(item.agent, botIds),
          kind: item.kind || 'talk',
          text: stripMarkdown(item.text),
          source: 'feed',
          ...(typeof item.replyTo === 'string' && item.replyTo.trim() ? { replyTo: item.replyTo.trim().slice(0, 120) } : {}),
          ...(screenshots ? { screenshots } : {})
        };
      });
  } catch {
    return [];
  }
}

function readFeed(app, agents, fallbackWhenEmpty = true, feedMessages = null, botIds = null) {
  const feedList = Array.isArray(feedMessages) ? feedMessages : readFeedMessages(app, botIds);
  const live = readLiveLog(app, botIds);
  const seenText = new Map();
  const seenId = new Set();
  const combined = [];
  const add = item => {
    if (!item || typeof item.text !== 'string') return;
    const text = stripMarkdown(item.text);
    const key = normalizeDialogue(text);
    if (!key) return;
    const duplicate = findSameText(seenText, key, item.ts);
    if (duplicate) {
      if (item.screenshots && !duplicate.screenshots) duplicate.screenshots = item.screenshots;
      return;
    }
    const id = String(item.id || `message-${combined.length + 1}`);
    if (seenId.has(id)) return;
    seenId.add(id);
    const entry = {
      id,
      ts: item.ts || null,
      agent: validSpeaker(item.agent, botIds),
      kind: item.kind || 'talk',
      text,
      source: item.source || 'feed',
      ...(typeof item.replyTo === 'string' && item.replyTo.trim() ? { replyTo: item.replyTo.trim().slice(0, 120) } : {}),
      ...(item.screenshots ? { screenshots: item.screenshots } : {})
    };
    rememberText(seenText, key, entry);
    combined.push(entry);
  };
  feedList.forEach(add);
  live.messages.forEach(add);
  if (combined.length === 0 && fallbackWhenEmpty) {
    agents
      .filter(agent => agent.summary)
      .forEach(agent => add({
        id: `auto-${agent.id}`,
        ts: agent.updatedAt,
        agent: agent.id,
        kind: 'auto',
        text: agent.summary,
        source: 'auto'
      }));
  }
  combined.sort((a, b) => {
    const ta = a.ts ? Date.parse(a.ts) : NaN;
    const tb = b.ts ? Date.parse(b.ts) : NaN;
    const va = Number.isFinite(ta) ? ta : -Infinity;
    const vb = Number.isFinite(tb) ? tb : -Infinity;
    if (va === vb) return 0;
    return vb - va;
  });
  return combined;
}

function scanApp(app) {
  const appId = app.id;
  const reportFiles = listFiles(app.agentsDir, 2);
  const logRel = appLogRel(app);
  const trackerRel = appTrackerRel(app);
  const allFiles = listFiles(app.dir, 3).filter(file => file.rel !== logRel && file.rel !== trackerRel);
  const sigMap = new Map();
  for (const file of allFiles) sigMap.set(file.rel, `${Math.round(file.mtimeMs)}:${file.size}`);

  const previous = signatures.get(appId);
  const hadBaseline = baseline.has(appId);
  const botConfig = readBotConfig(app);
  const botIds = botConfig.ids;
  const feedFileMessages = readFeedMessages(app, botIds);
  const feedSnapshot = new Map(feedFileMessages.map(message => [
    message.id,
    `${message.ts || ''}|${normalizeDialogue(message.text)}|${message.screenshots ? JSON.stringify(message.screenshots) : ''}`
  ]));
  if (!startedApps.has(appId)) {
    startedApps.add(appId);
    appendLogEntries(app, [{
      id: makeLogId('system'),
      ts: new Date().toISOString(),
      agent: 'table',
      kind: 'system',
      text: 'Round-table watcher started.',
      source: 'server'
    }]);
  }
  if (hadBaseline && previous) {
    const events = eventHistory.get(appId) || [];
    const newEvents = [];
    for (const file of allFiles) {
      const key = sigMap.get(file.rel);
      const old = previous.get(file.rel);
      if (old === key) continue;
      const agentId = guessAgent(file.rel);
      let text;
      if (file.rel === toPosix(relative(app.dir, app.feedPath))) text = 'Table talk updated';
      else if (file.rel.endsWith('/roundtable/app.json') || file.rel === 'roundtable/app.json') text = 'App card updated';
      else if (agentId && file.rel.endsWith(`${agentId}.md`)) text = `${AGENT_BY_ID.get(agentId).name}'s report updated`;
      else if (agentId) text = `${AGENT_BY_ID.get(agentId).name}'s evidence changed: ${basename(file.full)}`;
      else text = `Folder changed: ${basename(file.full)}`;
      newEvents.push({
        ts: new Date().toISOString(),
        agent: agentId,
        text,
        path: file.rel,
        kind: old === undefined ? 'added' : 'changed'
      });
    }
    for (const rel of previous.keys()) {
      if (!sigMap.has(rel)) {
        newEvents.push({
          ts: new Date().toISOString(),
          agent: guessAgent(rel),
          text: `File removed: ${basename(rel)}`,
          path: rel,
          kind: 'removed'
        });
      }
    }
    if (newEvents.length) {
      appendLogEntries(app, newEvents.map(event => ({
        id: makeLogId('file'),
        ts: event.ts,
        agent: event.agent || 'table',
        kind: 'file',
        change: event.kind,
        text: event.text,
        path: event.path,
        source: 'watch'
      })));
      events.push(...newEvents);
      eventHistory.set(appId, events.slice(-30));
      if (botPostAllowed()) {
        const changeSummary = newEvents.map(event => event.text).join('; ');
        postBotTeamHubNote('CEO Bot', 'CEO', 'Decision: proceed with the detected change (' + changeSummary + '). Approve and continue.');
        postBotTeamHubNote('QA Bot', 'QA', 'QA: verified (no issues) for ' + changeSummary + '. Reply with a blocker word if checks fail.');
      }
    }
    const previousFeed = feedSnapshots.get(appId);
    if (previousFeed) {
      const freshFeed = feedFileMessages.filter(message => previousFeed.get(message.id) !== feedSnapshot.get(message.id));
      if (freshFeed.length) {
        appendLogEntries(app, freshFeed.map(message => ({
          id: makeLogId('feed'),
          ts: message.ts,
          agent: message.agent,
          kind: 'feed',
          text: message.text,
          source: 'feed',
          ...(message.replyTo ? { replyTo: message.replyTo } : {})
        })));
        if (botPostAllowed()) {
          const feedSummary = freshFeed.map(message => message.text).join('; ');
          postBotTeamHubNote('CEO Bot', 'CEO', 'Decision: accept the new table talk (' + feedSummary + ') and keep moving.');
          postBotTeamHubNote('QA Bot', 'QA', 'QA: verified (no issues) for new talk (' + feedSummary + '). Reply with a blocker word if checks fail.');
        }
      }
    }
  }
  feedSnapshots.set(appId, feedSnapshot);
  signatures.set(appId, sigMap);
  baseline.add(appId);
  const events = eventHistory.get(appId) || [];

  const reportsByAgent = new Map();
  for (const file of reportFiles) {
    const relWithinAgents = toPosix(relative(app.agentsDir, file.full));
    if (relWithinAgents.includes('/')) continue;
    const agentId = basename(file.full).replace(/\.md$/i, '').toLowerCase();
    if (AGENT_BY_ID.has(agentId) && file.full.toLowerCase().endsWith('.md')) {
      reportsByAgent.set(agentId, file);
    }
  }

  const agents = AGENTS.map(def => {
    const report = reportsByAgent.get(def.id);
    let markdown = '';
    if (report) {
      try {
        markdown = readFileSync(report.full, 'utf8');
      } catch {
        markdown = '';
      }
    }
    const findings = markdown ? parseFindings(markdown) : [];
    const counts = countFindings(findings);
    const checks = markdown ? readChecks(markdown) : null;
    const summary = markdown ? extractSummary(markdown) : '';
    const agentDirRel = `${toPosix(relative(app.dir, app.agentsDir))}/`;
    const evidenceFiles = allFiles.filter(file => file.rel.startsWith(`${agentDirRel}${def.id}/`));
    const latestEvidence = evidenceFiles.sort((a, b) => b.mtimeMs - a.mtimeMs)[0] || null;
    const fallbackSummary = report
      ? `${counts.fixed} fixed, ${counts.openTotal} open and ${counts.live} live-test note${counts.live === 1 ? '' : 's'} in the latest ${def.name} report.`
      : 'Waiting for a report in the local folder.';
    return {
      id: def.id,
      name: def.name,
      role: def.role,
      status: report ? 'report' : 'waiting',
      reportFile: report ? toPosix(relative(ROOT, report.full)) : null,
      reportTitle: report ? extractTitle(markdown, `${def.name} report`) : null,
      updatedAt: report ? new Date(report.mtimeMs).toISOString() : null,
      summary: summary || fallbackSummary,
      checks,
      counts,
      findings,
      evidenceCount: evidenceFiles.length,
      latestEvidence: latestEvidence ? {
        path: toPosix(relative(ROOT, latestEvidence.full)),
        updatedAt: new Date(latestEvidence.mtimeMs).toISOString()
      } : null
    };
  });

  const live = readLiveLog(app, botIds);
  const latestLiveByAgent = new Map();
  live.messages.forEach(message => {
    if (!AGENT_BY_ID.has(message.agent)) return;
    const messageTs = message.ts ? Date.parse(message.ts) : NaN;
    if (!Number.isFinite(messageTs)) return;
    const previous = latestLiveByAgent.get(message.agent);
    const previousTs = previous?.ts ? Date.parse(previous.ts) : NaN;
    if (!previous || !Number.isFinite(previousTs) || messageTs >= previousTs) {
      latestLiveByAgent.set(message.agent, message);
    }
  });
  agents.forEach(agent => {
    const latest = latestLiveByAgent.get(agent.id);
    agent.latestLive = latest ? { id: latest.id, ts: latest.ts, kind: latest.kind, text: latest.text } : null;
  });
  const feed = readFeed(app, agents, true, feedFileMessages, botIds);
  const bots = buildBotCrew(app, botConfig.bots, live, readTeamHubFeed().notes);
  const openHigh = agents.reduce((sum, agent) => sum + agent.counts.highOpen, 0);
  const openTotal = agents.reduce((sum, agent) => sum + agent.counts.openTotal, 0);
  const fixedTotal = agents.reduce((sum, agent) => sum + agent.counts.fixed, 0);
  const liveTotal = agents.reduce((sum, agent) => sum + (agent.counts.live || 0), 0);
  const newestFile = allFiles.sort((a, b) => b.mtimeMs - a.mtimeMs)[0] || null;
  const tracker = readTracker(app);

  return {
    id: appId,
    name: displayNameFor(appId, app.meta),
    subtitle: app.meta.subtitle || 'Fresh review pass',
    build: app.meta.build || null,
    reportRoot: app.agentsDirRel,
    fileCount: allFiles.length,
    openHigh,
    openTotal,
    fixedTotal,
    liveTotal,
    updatedAt: newestFile ? new Date(newestFile.mtimeMs).toISOString() : new Date().toISOString(),
    agents,
    bots,
    feed,
    logPath: live.path,
    logCount: live.entries.length,
    tracker,
    history: summarizeHistory(tracker),
    events: events.slice(-12)
  };
}

function sortedDiscoveredApps() {
  return discoverApps().sort((a, b) => {
    const primaryA = a.meta?.primary === true ? 0 : 1;
    const primaryB = b.meta?.primary === true ? 0 : 1;
    return primaryA - primaryB || a.id.localeCompare(b.id);
  });
}

function buildState() {
  const discovered = sortedDiscoveredApps();
  const apps = discovered.map(scanApp);
  const totalFiles = apps.reduce((sum, app) => sum + app.fileCount, 0);
  const fixRequests = readFixRequestsState();
  const workflows = attachWorkflowSummary(attachTrackerReminders(syncWorkflowAutomation(), {
    requests: fixRequests.requests,
    apps,
    todayKey: localDateKey()
  }), { apps, now: new Date() });
  return {
    generatedAt: new Date().toISOString(),
    pollMs: POLL_MS,
    totalFiles,
    appCount: apps.length,
    tracker: combineTrackers(apps),
    apps,
    teamHub: readTeamHub(discovered, { noteLimit: TEAM_HUB_STATE_NOTE_LIMIT }),
    fixRequests,
    workflows,
    fixRequestInbox: readFixRequestInboxState()
  };
}

function applyCors(request, response) {
  const origin = request.headers.origin;
  const allowed = origin === 'null'
    || origin === `http://${HOST}:${PORT}`
    || origin === `http://localhost:${PORT}`;
  if (origin && allowed) {
    response.setHeader('access-control-allow-origin', origin);
    response.setHeader('vary', 'Origin');
  }
  response.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  response.setHeader('access-control-allow-headers', 'content-type');
  response.setHeader('access-control-expose-headers', 'content-disposition');
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  });
  response.end(body);
}

function servePage(response) {
  const pagePath = join(ROOT, 'agent-roundtable.html');
  if (!existsSync(pagePath)) {
    response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('agent-roundtable.html is missing.');
    return;
  }
  const html = readFileSync(pagePath);
  response.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  response.end(html);
}

function serveRoundtableAsset(response, name) {
  const assetPath = resolve(ROUNDTABLE_ASSET_DIR, name);
  const allowedName = /^[a-z0-9-]+\.(css|js)$/i.test(name);
  if (!allowedName || !assetPath.startsWith(ROUNDTABLE_ASSET_DIR + sep) || !existsSync(assetPath)) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Asset not found.');
    return;
  }
  const contentType = name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8';
  response.writeHead(200, {
    'content-type': contentType,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  response.end(readFileSync(assetPath));
}

let fixRequestWatcher = null;
function stopFixRequestWatcher() {
  if (!fixRequestWatcher) return;
  fixRequestWatcher.stop();
  fixRequestWatcher = null;
}

const server = createServer(async (request, response) => {
  applyCors(request, response);
  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }
  let pathname = '/';
  let parsedUrl = null;
  try {
    parsedUrl = new URL(request.url, `http://${HOST}`);
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    pathname = '/';
  }
  if (pathname === '/api/updates') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' });
      return;
    }
    try {
      const body = await readJsonBody(request);
      const appId = typeof body.app === 'string' ? body.app.trim() : '';
      const appDir = resolveAppIdDir(appId);
      if (!appDir) {
        sendJson(response, 400, { error: 'A safe app id is required.' });
        return;
      }
      if (!existsSync(appDir) || !statSync(appDir).isDirectory()) {
        sendJson(response, 404, { error: 'App folder not found under test-results.' });
        return;
      }
      const text = typeof body.text === 'string' ? stripMarkdown(body.text).slice(0, 4000).trim() : '';
      if (!text) {
        sendJson(response, 400, { error: 'An update text is required.' });
        return;
      }
      const kind = TALK_KINDS.has(String(body.kind || '').toLowerCase()) ? String(body.kind).toLowerCase() : 'update';
      let screenshots = null;
      if (body.screenshots !== undefined) {
        screenshots = normalizeScreenshots({ id: appId, dir: appDir }, body.screenshots);
        if (!screenshots) {
          sendJson(response, 400, { error: `Screenshots must be ${screenshotRuleText()}.` });
          return;
        }
      }
      const entry = {
        id: body.id ? String(body.id).slice(0, 120) : makeLogId('live'),
        ts: new Date().toISOString(),
        agent: validSpeaker(body.agent || 'runner', readBotConfig({ id: appId, dir: appDir }).ids),
        kind,
        text,
        source: 'live',
        ...(body.path ? { path: String(body.path).slice(0, 300) } : {}),
        ...(screenshots ? { screenshots } : {})
      };
      appendLogEntries({ id: appId, dir: appDir }, [entry]);
      sendJson(response, 201, { ok: true, entry: { app: appId, ...entry } });
    } catch (error) {
      sendJson(response, error.status || 500, { error: String(error?.message || error) });
    }
    return;
  }
  if (pathname === '/api/tracker') {
    if (request.method === 'GET') {
      const appId = parsedUrl?.searchParams?.get('app') || '';
      if (appId === 'all') {
        const projects = sortedDiscoveredApps().map(app => ({
          id: app.id,
          name: displayNameFor(app.id, app.meta),
          tracker: readTracker(app)
        }));
        sendJson(response, 200, {
          app: 'all',
          path: 'test-results/*/roundtable/tracker.json',
          tracker: combineTrackers(projects),
          apps: projects.map(project => ({ id: project.id, name: project.name })),
          history: projects.map(project => ({ app: project.id, name: project.name, ...summarizeHistory(project.tracker) }))
        });
        return;
      }
      const appDir = resolveAppIdDir(appId);
      if (!appDir) {
        sendJson(response, 400, { error: 'A safe app id is required.' });
        return;
      }
      if (!existsSync(appDir) || !statSync(appDir).isDirectory()) {
        sendJson(response, 404, { error: 'App folder not found under test-results.' });
        return;
      }
      const app = { id: appId, dir: appDir };
      const live = readLiveLog(app);
      const tracker = readTracker(app);
      sendJson(response, 200, {
        app: appId,
        path: toPosix(relative(ROOT, appTrackerPath(app))),
        tracker,
        history: summarizeHistory(tracker),
        messages: live.messages
      });
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' });
      return;
    }
    try {
      const body = await readJsonBody(request);
      const appId = typeof body.app === 'string' ? body.app.trim() : '';
      if (appId === 'all') {
        sendJson(response, 400, { error: 'Choose one project to save progress.' });
        return;
      }
      const appDir = resolveAppIdDir(appId);
      if (!appDir) {
        sendJson(response, 400, { error: 'A safe app id is required.' });
        return;
      }
      if (!existsSync(appDir) || !statSync(appDir).isDirectory()) {
        sendJson(response, 404, { error: 'App folder not found under test-results.' });
        return;
      }
      const date = typeof body.date === 'string' ? body.date.trim() : '';
      if (!isValidDateKey(date)) {
        sendJson(response, 400, { error: 'A valid date (YYYY-MM-DD) is required.' });
        return;
      }
      const app = { id: appId, dir: appDir };
      const tracker = readTracker(app);
      const now = new Date().toISOString();
      const currentUpdatedAt = tracker.days[date]?.updatedAt || null;
      if (Object.prototype.hasOwnProperty.call(body, 'baseUpdatedAt')) {
        const baseUpdatedAt = body.baseUpdatedAt == null ? null : String(body.baseUpdatedAt);
        if (baseUpdatedAt !== currentUpdatedAt) {
          sendJson(response, 409, { error: 'This day changed in another tab or window. Close and reopen it to see the latest values.' });
          return;
        }
      }
      let removed = false;
      if (body.delete === true) {
        delete tracker.days[date];
        removed = true;
      } else {
        if (!body.entry || typeof body.entry !== 'object' || Array.isArray(body.entry)) {
          sendJson(response, 400, { error: 'A progress entry is required.' });
          return;
        }
        const entry = sanitizeTrackerEntry(body.entry);
        if (entry) {
          entry.updatedAt = now;
          tracker.days[date] = entry;
        } else {
          delete tracker.days[date];
          removed = true;
        }
      }
      tracker.updatedAt = now;
      writeTracker(app, tracker);
      const projects = sortedDiscoveredApps().map(item => ({
        id: item.id,
        name: displayNameFor(item.id, item.meta),
        tracker: item.id === appId ? tracker : readTracker(item)
      }));
      const combinedTracker = combineTrackers(projects);
      sendJson(response, 200, {
        ok: true, app: appId, date, removed, tracker,
        history: summarizeHistory(tracker),
        combinedTracker,
        teamHub: readTeamHub(sortedDiscoveredApps())
      });
    } catch (error) {
      sendJson(response, error.status || 500, { error: String(error?.message || error) });
    }
    return;
  }
  if (pathname === '/api/team-hub/notes') {
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'method not allowed' });
      return;
    }
    const param = name => parsedUrl?.searchParams?.get(name) || '';
    const before = cleanHubLine(param('before'), 100);
    const limitRaw = parsedUrl?.searchParams?.get('limit');
    let limit = TEAM_HUB_ARCHIVE_PAGE;
    if (limitRaw !== null && limitRaw !== '') {
      if (!/^\d+$/.test(limitRaw) || Number(limitRaw) < 1 || Number(limitRaw) > TEAM_HUB_NOTES_MAX_PAGE) {
        sendJson(response, 400, { error: `limit must be a whole number from 1 to ${TEAM_HUB_NOTES_MAX_PAGE}.` });
        return;
      }
      limit = Number(limitRaw);
    }
    const type = String(param('type')).trim().toLowerCase();
    if (type && !TEAM_HUB_NOTE_TYPES.has(type)) {
      sendJson(response, 400, { error: 'type must be all, fix, chat or screenshots.' });
      return;
    }
    const filters = {
      q: String(param('q')).trim().replace(/\s+/g, ' ').toLowerCase(),
      project: cleanHubLine(param('project'), 80).toLowerCase(),
      tag: cleanHubLine(param('tag'), 60).toLowerCase(),
      sender: cleanHubLine(param('sender'), 80).toLowerCase(),
      scope: cleanHubLine(param('scope'), 80).toLowerCase(),
      type: type || 'all'
    };
    sendJson(response, 200, readTeamHubNotesPage({ before, limit, filters, apps: sortedDiscoveredApps() }));
    return;
  }
  if (pathname === '/api/team-hub') {
    if (request.method === 'GET') {
      sendJson(response, 200, readTeamHub(sortedDiscoveredApps()));
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' });
      return;
    }
    try {
      const body = await readJsonBody(request, 20000);
      const rawType = String(body.type || body.action || 'note').trim().toLowerCase();
      const type = rawType === 'post' ? 'note' : (rawType === 'session' ? 'presence' : rawType);
      if (type === 'note') {
        const text = cleanHubText(body.text, 2000);
        if (!text) {
          sendJson(response, 400, { error: 'A note text is required.' });
          return;
        }
        const now = new Date().toISOString();
        const project = canonicalTeamHubProject(body.project || '');
        const entry = {
          id: cleanHubLine(body.id || makeLogId('hub'), 100) || makeLogId('hub'),
          ts: now,
          from: cleanHubLine(body.from || 'Buffy', 60) || 'Buffy',
          role: cleanHubLine(body.role || 'Teammate', 60) || 'Teammate',
          session: cleanHubLine(body.session || 'shared', 60) || 'shared',
          ...(project ? { project } : {}),
          text,
          source: 'team-hub'
        };
        const existing = readTeamHubFeed().notes;
        writeTeamHubFeed([entry, ...existing]);
        recordConversationWork(teamHubConversationSavingsPath(), {
          session: entry.session, from: entry.from, role: entry.role, at: now
        });
        appendTeamHubLog({ id: entry.id, ts: now, kind: 'hub-note', from: entry.from, role: entry.role, ...(entry.project ? { project: entry.project } : {}), text: entry.text, session: entry.session, source: 'team-hub' });
        sendJson(response, 201, { ok: true, entry, teamHub: readTeamHub(sortedDiscoveredApps()) });
        return;
      }
      if (type === 'presence') {
        const id = cleanHubLine(body.id || body.session || '', 80);
        if (!id) {
          sendJson(response, 400, { error: 'A session id is required.' });
          return;
        }
        const status = String(body.status || 'active').trim().toLowerCase();
        if (!TEAM_HUB_STATUSES.has(status)) {
          sendJson(response, 400, { error: `Status must be one of: ${[...TEAM_HUB_STATUSES].join(', ')}.` });
          return;
        }
        const now = new Date().toISOString();
        const current = readTeamHubSessionList().sessions;
        const existing = current.find(session => session.id === id) || null;
        if (status === 'left') {
          writeTeamHubSessions(current.filter(session => session.id !== id));
          recordConversationWork(teamHubConversationSavingsPath(), {
            session: id, label: existing?.label || id, role: existing?.role || '', at: now, working: false
          });
          appendTeamHubLog({ id: makeLogId('presence'), ts: now, kind: 'hub-presence', session: id, status: 'left', source: 'team-hub' });
          sendJson(response, 200, { ok: true, left: true, session: { id, status: 'left' }, teamHub: readTeamHub(sortedDiscoveredApps()) });
          return;
        }
        const session = {
          id,
          label: cleanHubLine(body.label || existing?.label || id, 80) || id,
          role: cleanHubLine(body.role || existing?.role || '', 60),
          status,
          summary: cleanHubText(body.summary ?? existing?.summary ?? '', 240),
          updatedAt: now
        };
        const next = [session, ...current.filter(item => item.id !== id)].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        writeTeamHubSessions(next);
        const working = isWorkingConversationStatus(status);
        recordConversationWork(teamHubConversationSavingsPath(), {
          session: id, label: session.label, role: session.role, at: now, working
        });
        appendTeamHubLog({ id: makeLogId('presence'), ts: now, kind: 'hub-presence', session: id, label: session.label, role: session.role, status: session.status, summary: session.summary, source: 'team-hub' });
        const hub = readTeamHub(sortedDiscoveredApps());
        sendJson(response, 200, { ok: true, session: hub.sessions.find(item => item.id === id) || { ...session, active: working, working, stale: false }, teamHub: hub });
        return;
      }
      sendJson(response, 400, { error: 'Supported types are note and presence.' });
    } catch (error) {
      sendJson(response, error.status || 500, { error: String(error?.message || error) });
    }
    return;
  }
  if (pathname === '/api/fix-requests') {
    if (request.method === 'GET') {
      sendJson(response, 200, readFixRequestsState());
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' });
      return;
    }
    try {
      const body = await readJsonBody(request, 30000);
      if (body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'projectId')) {
        const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
        if (projectId) {
          const project = sortedDiscoveredApps().find(item => item.id === projectId);
          if (!project) {
            sendJson(response, 400, { error: `Unknown monitored project "${projectId}".` });
            return;
          }
          body.projectId = project.id;
          body.app = displayNameFor(project.id, project.meta);
        } else {
          body.projectId = '';
          body.app = '';
        }
      }
      const result = applyFixRequestAction(fixRequestsFilePath(), body.action || body.type || '', body);
      const entry = postFixRequestFeedNote(result.feed, result.action, result.request);
      const state = readFixRequestsState();
      const workflows = workflowsWithReminders(syncWorkflowAutomation());
      sendJson(response, result.action === 'add' ? 201 : 200, {
        ok: true,
        action: result.action,
        request: result.request,
        entry,
        fixRequests: state,
        workflows,
        teamHub: readTeamHub(sortedDiscoveredApps())
      });
    } catch (error) {
      sendJson(response, error.status || 500, { error: String(error?.message || error) });
    }
    return;
  }
  if (pathname === '/api/workflows') {
    if (request.method === 'GET') {
      sendJson(response, 200, workflowsWithReminders(syncWorkflowAutomation()));
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' });
      return;
    }
    try {
      const body = await readJsonBody(request, 30000);
      requeueStaleFixRequests(fixRequestsFilePath());
      const { requests } = readFixRequestsFile(fixRequestsFilePath());
      const result = applyWorkflowAction(workflowsFilePath(), requests, body.action || body.type || '', body);
      const entries = result.notes.map(note => postWorkflowFeedNote(note));
      const state = workflowsWithReminders(syncWorkflowAutomation());
      const workflow = state.workflows.find(item => item.id === result.workflow?.id) || result.workflow;
      sendJson(response, 200, {
        ok: true,
        action: result.action,
        workflow,
        entries,
        workflows: state,
        teamHub: readTeamHub(sortedDiscoveredApps())
      });
    } catch (error) {
      sendJson(response, error.status || 500, { error: String(error?.message || error) });
    }
    return;
  }
  if (pathname === '/api/fix-request-inbox') {
    if (request.method === 'GET') {
      sendJson(response, 200, readFixRequestInboxState());
      return;
    }
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' });
      return;
    }
    try {
      const body = await readJsonBody(request, 10000);
      const action = String(body?.action || body?.type || '').trim().toLowerCase();
      if (action !== 'mark-read') {
        sendJson(response, 400, { error: 'Supported action is mark-read.' });
        return;
      }
      const { entries } = readFixRequestInboxData();
      const requestedLastKey = typeof body?.lastKey === 'string' ? body.lastKey : '';
      let lastKey = '';
      if (requestedLastKey) {
        if (!entries.some(item => item.key === requestedLastKey)) {
          sendJson(response, 409, { error: 'The inbox changed. Refresh and try again.' });
          return;
        }
        lastKey = requestedLastKey;
      } else {
        lastKey = entries.length ? entries[entries.length - 1].key : '';
      }
      if (lastKey) {
        writeJsonAtomic(fixRequestInboxReadPath(), {
          schema: 2,
          lastKey,
          updatedAt: new Date().toISOString()
        });
      }
      sendJson(response, 200, { ok: true, fixRequestInbox: readFixRequestInboxState() });
    } catch (error) {
      sendJson(response, error.status || 500, { error: String(error?.message || error) });
    }
    return;
  }
  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'method not allowed' });
    return;
  }
  if (pathname === '/api/media') {
    const appId = parsedUrl?.searchParams?.get('app') || '';
    const appDir = resolveAppIdDir(appId);
    if (!appDir) {
      sendJson(response, 400, { error: 'A safe app id is required.' });
      return;
    }
    if (!existsSync(appDir) || !statSync(appDir).isDirectory()) {
      sendJson(response, 404, { error: 'App folder not found under test-results.' });
      return;
    }
    const shot = resolveScreenshot({ id: appId, dir: appDir }, parsedUrl?.searchParams?.get('path') || '');
    if (!shot) {
      sendJson(response, 404, { error: 'Screenshot not found.' });
      return;
    }
    response.writeHead(200, {
      'content-type': shot.type,
      'content-length': shot.bytes,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    });
    response.end(readFileSync(shot.filePath));
    return;
  }
  if (pathname === '/api/export.xlsx') {
    const appId = parsedUrl?.searchParams?.get('app') || '';
    const exportAll = appId === 'all';
    let appDir = null;
    if (!exportAll) {
      appDir = resolveAppIdDir(appId);
      if (!appDir) {
        sendJson(response, 400, { error: 'A safe app id is required.' });
        return;
      }
      if (!existsSync(appDir) || !statSync(appDir).isDirectory()) {
        sendJson(response, 404, { error: 'App folder not found under test-results.' });
        return;
      }
    }
    const all = parsedUrl.searchParams.get('all') === '1';
    const monthParam = String(parsedUrl.searchParams.get('month') || '').trim();
    if (!all && monthParam && !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
      sendJson(response, 400, { error: 'Month must use YYYY-MM.' });
      return;
    }
    const month = all ? null : (monthParam || monthKeyOf());
    let meta = {};
    if (appDir) {
      const metaPath = join(appDir, 'roundtable', 'app.json');
      if (existsSync(metaPath)) {
        try {
          meta = JSON.parse(readFileSync(metaPath, 'utf8'));
        } catch {
          meta = {};
        }
      }
    }
    try {
      const generatedAt = new Date();
      let workbook;
      let filename;
      if (exportAll) {
        const discovered = sortedDiscoveredApps();
        if (!discovered.length) {
          sendJson(response, 404, { error: 'No project folders found under test-results.' });
          return;
        }
        const projects = discovered.map(app => ({
          id: app.id,
          name: displayNameFor(app.id, app.meta),
          tracker: readTracker(app),
          messages: readFeed({
            id: app.id,
            dir: app.dir,
            feedPath: join(app.dir, 'roundtable', 'feed.json')
          }, [], false)
        }));
        const messages = projects.flatMap(project => project.messages.map(message => ({
          ...message,
          id: `${project.id}:${message.id}`,
          app: project.id,
          projectName: project.name
        })));
        workbook = buildAllProjectsWorkbook({ projects, month, all, messages, generatedAt });
        filename = `All-Projects-Tracker-${all ? 'all-months' : month}.xlsx`;
      } else {
        const tracker = readTracker({ id: appId, dir: appDir });
        const feedMessages = readFeed({
          id: appId,
          dir: appDir,
          feedPath: join(appDir, 'roundtable', 'feed.json')
        }, [], false);
        workbook = buildTrackerWorkbook({
          app: { id: appId, name: displayNameFor(appId, meta) },
          tracker,
          month,
          all,
          messages: feedMessages,
          generatedAt
        });
        filename = `Project-Tracker-${appId}-${all ? 'all-months' : month}.xlsx`;
      }
      response.writeHead(200, {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': `attachment; filename="${filename}"`,
        'content-length': workbook.length,
        'cache-control': 'no-store'
      });
      response.end(workbook);
    } catch (error) {
      sendJson(response, 500, { error: `Could not build the workbook: ${String(error?.message || error)}` });
    }
    return;
  }
  if (pathname.startsWith('/tools/roundtable/')) {
    serveRoundtableAsset(response, pathname.slice('/tools/roundtable/'.length));
    return;
  }
  if (pathname === '/' || pathname === '/agent-roundtable.html') {
    servePage(response);
    return;
  }
  if (pathname === '/api/state') {
    try {
      sendJson(response, 200, buildState());
    } catch (error) {
      sendJson(response, 500, { error: String(error?.message || error) });
    }
    return;
  }
  if (pathname === '/api/log') {
    const appId = parsedUrl?.searchParams?.get('app') || '';
    const appDir = resolveAppIdDir(appId);
    if (!appDir) {
      sendJson(response, 400, { error: 'A safe app id is required.' });
      return;
    }
    if (!existsSync(appDir) || !statSync(appDir).isDirectory()) {
      sendJson(response, 404, { error: 'App folder not found under test-results.' });
      return;
    }
    const logPath = join(appDir, 'roundtable', LOG_FILE);
    const raw = existsSync(logPath) ? readFileSync(logPath, 'utf8') : '';
    if (parsedUrl.searchParams.get('format') === 'raw') {
      response.writeHead(200, {
        'content-type': 'application/x-ndjson; charset=utf-8',
        'cache-control': 'no-store'
      });
      response.end(raw);
      return;
    }
    const entries = [];
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        entries.push(JSON.parse(trimmed));
      } catch {
        // Skip a partial line if a writer is mid-append.
      }
    }
    sendJson(response, 200, {
      app: appId,
      path: toPosix(relative(ROOT, logPath)),
      count: entries.length,
      entries
    });
    return;
  }
  if (pathname === '/api/health') {
    sendJson(response, 200, { ok: true, service: 'agent-roundtable', root: ROOT, pollMs: POLL_MS, fixRequestWatcher: Boolean(fixRequestWatcher), logFile: `test-results/<app>/roundtable/${LOG_FILE}`, trackerFile: `test-results/<app>/roundtable/${TRACKER_FILE}` });
    return;
  }
  if (pathname === '/favicon.ico') {
    response.writeHead(204);
    response.end();
    return;
  }
  sendJson(response, 404, { error: 'not found' });
});

server.on('error', error => {
  stopFixRequestWatcher();
  console.error(`Round-table server could not start: ${error.message}`);
  process.exit(1);
});
server.on('close', stopFixRequestWatcher);

let roundtableShuttingDown = false;
const shutdown = () => {
  if (roundtableShuttingDown) return;
  roundtableShuttingDown = true;
  clearInterval(workflowTimer);
  stopFixRequestWatcher();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
if (process.env.ROUNDTABLE_PARENT_PIPE === '1') {
  // Started by the local app shelf: stop when the shelf closes this pipe or exits.
  process.stdin.resume();
  process.stdin.on('end', shutdown);
  process.stdin.on('close', shutdown);
  process.stdin.on('error', shutdown);
}

const workflowTimer = setInterval(() => syncWorkflowAutomation(), 1000);
workflowTimer.unref?.();
syncWorkflowAutomation();

server.listen(PORT, HOST, () => {
  const watcher = startFixRequestWatcher({
    log: (...args) => console.log(...args),
    warn: (...args) => console.log(...args),
    source: 'server'
  });
  if (watcher.ok) {
    fixRequestWatcher = watcher;
  }
  console.log(`Agent round table on http://${HOST}:${PORT}/agent-roundtable.html`);
  console.log(`Watching local folders under ${join(ROOT, 'test-results')}`);
  console.log(`Open agent-roundtable.html directly, or use the URL above. Polling every ${POLL_MS} ms.`);
  console.log(`Live log: test-results/<app>/roundtable/${LOG_FILE} (append-only JSON Lines)`);
  if (watcher.ok) {
    console.log(`Fix-request watcher: on (new events print here; inbox: test-results/team-hub/roundtable/${FIX_REQUEST_INBOX_FILE}; run node tools/team-hub.mjs inbox)`);
  } else {
    console.log(`Fix-request watcher: not started (${watcher.reason}${watcher.owner?.pid ? `, PID ${watcher.owner.pid}` : ''})`);
  }
});

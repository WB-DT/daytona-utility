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
  const counts = { fixed: 0, open: 0, partial: 0, highOpen: 0, mediumOpen: 0, lowOpen: 0 };
  for (const finding of findings) {
    const isOpen = finding.status === 'open' || finding.status === 'partial';
    if (finding.status === 'fixed') counts.fixed += 1;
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

function validSpeaker(value) {
  const id = String(value || '').toLowerCase();
  return SPEAKER_IDS.has(id) ? id : 'table';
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
    notes: clean.notes.slice(0, 2000)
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

function readLiveLog(app) {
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
      agent: validSpeaker(entry.agent),
      kind,
      text: entry.text,
      source: 'live',
      ...(typeof entry.replyTo === 'string' && entry.replyTo.trim() ? { replyTo: entry.replyTo.trim().slice(0, 120) } : {}),
      ...(screenshots ? { screenshots } : {})
    });
  });
  return { path: rel, entries, messages, count: entries.length };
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
    const candidates = ['final-agents', 'agents', join('roundtable', 'agents')];
    const roundtableDir = join(appDir, 'roundtable');
    const agentDirRel = candidates.find(rel => existsSync(join(appDir, rel))) || (existsSync(roundtableDir) ? join('roundtable', 'agents') : null);
    if (!agentDirRel) continue;
    const agentDir = join(appDir, agentDirRel);
    const metaPath = join(appDir, 'roundtable', 'app.json');
    let meta = {};
    if (existsSync(metaPath)) {
      try {
        meta = JSON.parse(readFileSync(metaPath, 'utf8'));
      } catch {
        meta = {};
      }
    }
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

function readFeedMessages(app) {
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
          agent: validSpeaker(item.agent),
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

function readFeed(app, agents, fallbackWhenEmpty = true, feedMessages = null) {
  const feedList = Array.isArray(feedMessages) ? feedMessages : readFeedMessages(app);
  const live = readLiveLog(app);
  const seenText = new Map();
  const seenId = new Set();
  const combined = [];
  const add = item => {
    if (!item || typeof item.text !== 'string') return;
    const text = stripMarkdown(item.text);
    const key = normalizeDialogue(text);
    if (!key) return;
    const duplicate = seenText.get(key);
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
      agent: validSpeaker(item.agent),
      kind: item.kind || 'talk',
      text,
      source: item.source || 'feed',
      ...(typeof item.replyTo === 'string' && item.replyTo.trim() ? { replyTo: item.replyTo.trim().slice(0, 120) } : {}),
      ...(item.screenshots ? { screenshots: item.screenshots } : {})
    };
    seenText.set(key, entry);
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
  const feedFileMessages = readFeedMessages(app);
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
      ? `${counts.fixed} fixed and ${counts.openTotal} open findings in the latest ${def.name} report.`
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

  const live = readLiveLog(app);
  const feed = readFeed(app, agents, true, feedFileMessages);
  const openHigh = agents.reduce((sum, agent) => sum + agent.counts.highOpen, 0);
  const openTotal = agents.reduce((sum, agent) => sum + agent.counts.openTotal, 0);
  const fixedTotal = agents.reduce((sum, agent) => sum + agent.counts.fixed, 0);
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
    updatedAt: newestFile ? new Date(newestFile.mtimeMs).toISOString() : new Date().toISOString(),
    agents,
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
  return {
    generatedAt: new Date().toISOString(),
    pollMs: POLL_MS,
    totalFiles,
    appCount: apps.length,
    tracker: combineTrackers(apps),
    apps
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
        agent: validSpeaker(body.agent || 'runner'),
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
        combinedTracker
      });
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
    sendJson(response, 200, { ok: true, service: 'agent-roundtable', root: ROOT, pollMs: POLL_MS, logFile: `test-results/<app>/roundtable/${LOG_FILE}`, trackerFile: `test-results/<app>/roundtable/${TRACKER_FILE}` });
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
  console.error(`Round-table server could not start: ${error.message}`);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Agent round table on http://${HOST}:${PORT}/agent-roundtable.html`);
  console.log(`Watching local folders under ${join(ROOT, 'test-results')}`);
  console.log(`Open agent-roundtable.html directly, or use the URL above. Polling every ${POLL_MS} ms.`);
  console.log(`Live log: test-results/<app>/roundtable/${LOG_FILE} (append-only JSON Lines)`);
});

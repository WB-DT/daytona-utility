// Shared fix-request queue for the round table and Team Hub.
// Stores requests in one local JSON file, sorted by severity (High, Medium, Low)
// then oldest first. Active work stays above completed requests.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const FIX_REQUESTS_FILE = 'fix-requests.json';
export const FIX_REQUEST_WATCH_FILE = 'fix-request-watch.json';
export const FIX_REQUEST_INBOX_FILE = 'fix-request-inbox.jsonl';
export const FIX_REQUEST_INBOX_READ_FILE = 'fix-request-inbox-read.json';
export const FIX_REQUEST_SEVERITIES = ['high', 'medium', 'low'];
export const FIX_REQUEST_STATUSES = ['open', 'in_progress', 'done'];
// A claim older than this returns to the open queue automatically.
export const FIX_REQUEST_STALE_MS = 30 * 60 * 1000;
const MAX_REQUESTS = 200;

const SEVERITY_ALIASES = new Map([
  ['high', 'high'], ['urgent', 'high'], ['critical', 'high'], ['p1', 'high'], ['1', 'high'],
  ['medium', 'medium'], ['med', 'medium'], ['normal', 'medium'], ['p2', 'medium'], ['2', 'medium'],
  ['low', 'low'], ['minor', 'low'], ['p3', 'low'], ['3', 'low']
]);

const STATUS_ALIASES = new Map([
  ['open', 'open'], ['new', 'open'], ['todo', 'open'], ['pending', 'open'], ['queued', 'open'], ['queue', 'open'],
  ['waiting', 'open'], ['stale', 'open'], ['hold', 'open'], ['on-hold', 'open'], ['on_hold', 'open'], ['deferred', 'open'],
  ['in_progress', 'in_progress'], ['in-progress', 'in_progress'], ['inprogress', 'in_progress'],
  ['claimed', 'in_progress'], ['started', 'in_progress'], ['working', 'in_progress'], ['doing', 'in_progress'],
  ['done', 'done'], ['complete', 'done'], ['completed', 'done'], ['fixed', 'done'], ['resolved', 'done'], ['closed', 'done']
]);

const ACTION_ALIASES = new Map([
  ['add', 'add'], ['create', 'add'], ['new', 'add'],
  ['claim', 'claim'], ['start', 'claim'], ['pickup', 'claim'], ['pick-up', 'claim'],
  ['done', 'done'], ['complete', 'done'], ['resolve', 'done'], ['close', 'done'], ['finish', 'done'],
  ['reopen', 'reopen'], ['open', 'reopen'],
  ['edit', 'edit'], ['update', 'edit']
]);

export class FixRequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'FixRequestError';
    this.status = status;
  }
}

export function cleanFixLine(value, max = 80) {
  return String(value ?? '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function cleanFixText(value, max = 2000) {
  return String(value ?? '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, max);
}

export function normalizeFixSeverity(value, fallback = '') {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) {
    if (fallback) return fallback;
    throw new FixRequestError('Severity must be high, medium or low.');
  }
  const mapped = SEVERITY_ALIASES.get(raw);
  if (!mapped) throw new FixRequestError('Severity must be high, medium or low.');
  return mapped;
}

export function normalizeFixStatus(value, fallback = 'open') {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return fallback;
  return STATUS_ALIASES.get(raw) || '';
}

export function fixSeverityRank(value) {
  const index = FIX_REQUEST_SEVERITIES.indexOf(value);
  return index === -1 ? FIX_REQUEST_SEVERITIES.length : index;
}

function timestampValue(value) {
  const parsed = typeof value === 'string' || typeof value === 'number' ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

function isoOrNull(value) {
  const parsed = typeof value === 'string' || typeof value === 'number' ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function compareFixRequests(a, b) {
  const doneDiff = Number(a.status === 'done') - Number(b.status === 'done');
  if (doneDiff) return doneDiff;
  const severityDiff = fixSeverityRank(a.severity) - fixSeverityRank(b.severity);
  if (severityDiff) return severityDiff;
  if (a.status === 'done' && b.status === 'done') {
    const doneDiffTime = timestampValue(b.completedAt || b.updatedAt || b.ts) - timestampValue(a.completedAt || a.updatedAt || a.ts);
    if (doneDiffTime) return doneDiffTime;
  } else {
    const ageDiff = timestampValue(a.ts) - timestampValue(b.ts);
    if (ageDiff) return ageDiff;
  }
  return String(a.id).localeCompare(String(b.id));
}

export function sortFixRequests(requests) {
  return [...(Array.isArray(requests) ? requests : [])].sort(compareFixRequests);
}

function normalizeRequest(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const title = cleanFixLine(raw.title || raw.summary || raw.text || '', 160);
  if (!title) return null;
  const id = cleanFixLine(raw.id || `fix-${index + 1}`, 100) || `fix-${index + 1}`;
  let severity = 'medium';
  try { severity = normalizeFixSeverity(raw.severity ?? raw.priority ?? 'medium'); } catch { severity = 'medium'; }
  const status = normalizeFixStatus(raw.status || 'open', 'open') || 'open';
  const ts = isoOrNull(raw.ts) || isoOrNull(raw.createdAt) || new Date().toISOString();
  return {
    id,
    ts,
    updatedAt: isoOrNull(raw.updatedAt) || ts,
    severity,
    title,
    details: cleanFixText(raw.details || raw.description || '', 2000),
    app: cleanFixLine(raw.app || raw.project || '', 60),
    projectId: cleanFixLine(raw.projectId || raw.project_id || '', 100),
    from: cleanFixLine(raw.from || raw.requestedBy || 'Teammate', 60) || 'Teammate',
    session: cleanFixLine(raw.session || 'shared', 60) || 'shared',
    status,
    claimedBy: status === 'open' ? '' : cleanFixLine(raw.claimedBy || '', 60),
    claimedAt: status === 'open' ? null : isoOrNull(raw.claimedAt),
    resolution: cleanFixText(raw.resolution || raw.note || '', 2000),
    completedAt: status === 'done' ? (isoOrNull(raw.completedAt) || isoOrNull(raw.updatedAt)) : null,
    ...(isoOrNull(raw.requeuedAt) ? { requeuedAt: isoOrNull(raw.requeuedAt) } : {}),
    ...(cleanFixLine(raw.requeueReason || '', 80) ? { requeueReason: cleanFixLine(raw.requeueReason || '', 80) } : {})
  };
}

export function parseFixRequestsPayload(parsed) {
  const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.requests) ? parsed.requests : []);
  const seen = new Set();
  const requests = [];
  rawList.forEach((item, index) => {
    const request = normalizeRequest(item, index);
    if (!request) return;
    if (seen.has(request.id)) request.id = `${request.id}-${index + 1}`;
    seen.add(request.id);
    requests.push(request);
  });
  return {
    updatedAt: isoOrNull(parsed?.updatedAt) || null,
    requests: sortFixRequests(requests)
  };
}

export function readFixRequestsFile(filePath) {
  let parsed = null;
  try {
    if (existsSync(filePath)) parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    parsed = null;
  }
  return parseFixRequestsPayload(parsed);
}

export function writeFixRequestsFile(filePath, requests) {
  mkdirSync(dirname(filePath), { recursive: true });
  const sorted = sortFixRequests(requests).slice(0, MAX_REQUESTS);
  const payload = { schema: 1, updatedAt: new Date().toISOString(), requests: sorted };
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  renameSync(tempPath, filePath);
  return payload;
}

export function summarizeFixRequests(requests) {
  const list = Array.isArray(requests) ? requests : [];
  const counts = {
    total: list.length,
    active: 0,
    open: 0,
    inProgress: 0,
    done: 0,
    highOpen: 0,
    mediumOpen: 0,
    lowOpen: 0,
    bySeverity: { high: 0, medium: 0, low: 0 },
    nextId: null
  };
  for (const request of list) {
    if (request.status === 'done') { counts.done += 1; continue; }
    counts.active += 1;
    if (request.status === 'in_progress') counts.inProgress += 1;
    else counts.open += 1;
    counts.bySeverity[request.severity] = (counts.bySeverity[request.severity] || 0) + 1;
    const key = request.severity === 'high' ? 'highOpen' : request.severity === 'medium' ? 'mediumOpen' : 'lowOpen';
    counts[key] += 1;
  }
  counts.nextId = list.find(request => request.status !== 'done')?.id || null;
  return counts;
}

// Move waiting/queued entries to the open queue on read (status aliases above)
// and release stale in-progress claims so abandoned work returns to the queue.
export function requeueStaleFixRequests(filePath, now = Date.now()) {
  const { requests } = readFixRequestsFile(filePath);
  const nowIso = new Date(now).toISOString();
  let changed = false;
  const next = requests.map(request => {
    if (request.status !== 'in_progress') return request;
    const claimedMs = Date.parse(request.claimedAt || request.updatedAt || request.ts || '');
    const age = now - claimedMs;
    if (Number.isFinite(claimedMs) && age <= FIX_REQUEST_STALE_MS) return request;
    changed = true;
    return {
      ...request,
      status: 'open',
      claimedBy: '',
      claimedAt: null,
      updatedAt: nowIso,
      requeuedAt: nowIso,
      requeueReason: 'stale claim returned to queue'
    };
  });
  if (!changed) return { changed: false, requests };
  const saved = writeFixRequestsFile(filePath, next);
  return { changed: true, requests: saved.requests };
}

export function fixRequestsState(filePath, displayPath = '', now = Date.now()) {
  requeueStaleFixRequests(filePath, now);
  const { updatedAt, requests } = readFixRequestsFile(filePath);
  return {
    id: 'fix-requests',
    ...(displayPath ? { path: displayPath } : {}),
    updatedAt,
    counts: summarizeFixRequests(requests),
    requests
  };
}

export function fixRequestInboxEventKey(entry) {
  const request = entry?.request && typeof entry.request === 'object' ? entry.request : {};
  return [entry?.detectedAt || '', entry?.event || '', request.id || '', request.status || '', request.updatedAt || request.ts || ''].join('|');
}

export function readFixRequestInbox(inboxPath, readPath) {
  const rawLines = existsSync(inboxPath)
    ? readFileSync(inboxPath, 'utf8').split(/\r?\n/).filter(line => line.trim())
    : [];
  const entries = [];
  for (const line of rawLines) {
    try {
      const entry = JSON.parse(line);
      if (entry && typeof entry === 'object' && entry.request && typeof entry.request === 'object') {
        entries.push({ entry, key: fixRequestInboxEventKey(entry) });
      }
    } catch {
      // Skip a partial or invalid line.
    }
  }
  let readState = {};
  try {
    if (existsSync(readPath)) readState = JSON.parse(readFileSync(readPath, 'utf8'));
  } catch {
    readState = {};
  }
  const storedKey = typeof readState?.lastKey === 'string' ? readState.lastKey : '';
  let unreadEntries = entries;
  if (storedKey) {
    let found = -1;
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      if (entries[index].key === storedKey) { found = index; break; }
    }
    unreadEntries = found >= 0 ? entries.slice(found + 1) : entries;
  }
  return { entries, unreadEntries, storedKey };
}

export function formatFixRequestEvent(entry) {
  const request = entry?.request && typeof entry.request === 'object' ? entry.request : {};
  const event = String(entry?.event || 'new').toLowerCase();
  const label = event === 'reopened' ? 'REOPENED' : event === 'updated' ? 'UPDATED' : 'NEW';
  const severity = String(request.severity || 'medium').toUpperCase();
  const title = cleanFixLine(request.title || '', 160);
  const app = request.app ? ` (${cleanFixLine(request.app, 60)})` : '';
  const lines = [
    `[${label}] ${severity} ${cleanFixLine(request.id || '', 100)} — ${title}${app}`,
    `  from: ${cleanFixLine(request.from || 'Teammate', 60) || 'Teammate'} · session: ${cleanFixLine(request.session || 'shared', 60) || 'shared'} · status: ${cleanFixLine(request.status || 'open', 30) || 'open'}`
  ];
  if (entry?.detectedAt) lines[1] += ` · detected: ${cleanFixLine(entry.detectedAt, 40)}`;
  const details = cleanFixText(request.details || '', 2000);
  if (details) lines.push(`  details: ${details.replace(/\s+/g, ' ')}`);
  return lines.join('\n');
}

function makeFeedNote(action, request, input = {}) {
  const label = request.severity.toUpperCase();
  const tag = `[${request.id}]`;
  const app = request.app ? ` (${request.app})` : '';
  const actor = cleanFixLine(input.by || input.claimedBy || input.from || '', 60) || 'Agent';
  let from = actor;
  let role = 'Fix request';
  let text;
  if (action === 'add') {
    from = request.from;
    text = `New fix request [${label}] ${request.title}${app}${request.details ? ` — ${request.details}` : ''} ${tag}`;
  } else if (action === 'claim') {
    role = 'Agent';
    text = `Picked up fix request [${label}] ${request.title}${app} ${tag}`;
  } else if (action === 'done') {
    role = 'Agent';
    text = `Fixed fix request [${label}] ${request.title}${app}${request.resolution ? ` — ${request.resolution}` : ''} ${tag}`;
  } else if (action === 'reopen') {
    text = `Reopened fix request [${label}] ${request.title}${app} ${tag}`;
  } else {
    text = `Updated fix request [${label}] ${request.title}${app} ${tag}`;
  }
  return {
    from: from || 'Teammate',
    role,
    session: request.session || 'fix-requests',
    text: cleanFixText(text, 2000)
  };
}

function requireRequestId(input) {
  const id = cleanFixLine(input.id || input.requestId || input.fixId || '', 100);
  if (!id) throw new FixRequestError('A fix request id is required.');
  return id;
}

export function applyFixRequestAction(filePath, rawAction, input = {}) {
  const action = ACTION_ALIASES.get(String(rawAction ?? '').trim().toLowerCase());
  if (!action) throw new FixRequestError('Supported actions are add, claim, done, reopen and edit.');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new FixRequestError('A fix request payload is required.');
  requeueStaleFixRequests(filePath);
  const { requests } = readFixRequestsFile(filePath);
  const now = new Date().toISOString();
  let request;
  let targetIndex = -1;

  if (action === 'add') {
    const title = cleanFixLine(input.title || input.summary || '', 160);
    if (!title) throw new FixRequestError('A short fix request title is required.');
    const severity = normalizeFixSeverity(input.severity ?? input.priority ?? 'medium');
    let id = cleanFixLine(input.id || '', 100) || `fix-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    if (requests.some(item => item.id === id)) id = `${id}-${Date.now().toString(36)}`;
    request = normalizeRequest({
      id,
      ts: now,
      updatedAt: now,
      severity,
      title,
      details: input.details ?? input.description ?? '',
      app: input.app ?? input.project ?? '',
      projectId: input.projectId ?? input.project_id ?? '',
      from: input.from ?? input.requestedBy ?? 'Teammate',
      session: input.session ?? 'shared',
      status: 'open'
    });
    requests.push(request);
  } else {
    const id = requireRequestId(input);
    targetIndex = requests.findIndex(item => item.id.toLowerCase() === id.toLowerCase());
    if (targetIndex === -1) throw new FixRequestError(`No fix request with id "${id}".`, 404);
    const existing = requests[targetIndex];

    if (action === 'claim') {
      if (existing.status === 'done') throw new FixRequestError('This fix request is already done. Reopen it first.', 409);
      request = {
        ...existing,
        status: 'in_progress',
        claimedBy: cleanFixLine(input.by || input.claimedBy || 'Agent', 60) || 'Agent',
        claimedAt: now,
        updatedAt: now
      };
    } else if (action === 'done') {
      request = {
        ...existing,
        status: 'done',
        claimedBy: existing.claimedBy || cleanFixLine(input.by || input.from || 'Agent', 60) || 'Agent',
        resolution: cleanFixText(input.resolution ?? input.note ?? existing.resolution ?? '', 2000),
        completedAt: now,
        updatedAt: now
      };
    } else if (action === 'reopen') {
      request = {
        ...existing,
        status: 'open',
        claimedBy: '',
        claimedAt: null,
        resolution: '',
        completedAt: null,
        updatedAt: now
      };
    } else {
      const next = { ...existing, updatedAt: now };
      let changed = false;
      if (input.title !== undefined) {
        const title = cleanFixLine(input.title, 160);
        if (!title) throw new FixRequestError('A short fix request title is required.');
        next.title = title;
        changed = true;
      }
      if (input.details !== undefined) { next.details = cleanFixText(input.details, 2000); changed = true; }
      if (input.app !== undefined) { next.app = cleanFixLine(input.app, 60); changed = true; }
      if (input.projectId !== undefined || input.project_id !== undefined) {
        next.projectId = cleanFixLine(input.projectId ?? input.project_id ?? '', 100);
        changed = true;
      }
      if (input.severity !== undefined || input.priority !== undefined) {
        next.severity = normalizeFixSeverity(input.severity ?? input.priority);
        changed = true;
      }
      if (!changed) throw new FixRequestError('Add a title, details, project, app or severity to edit.');
      request = next;
    }
    requests[targetIndex] = request;
  }

  const saved = writeFixRequestsFile(filePath, requests);
  const state = {
    id: 'fix-requests',
    updatedAt: saved.updatedAt,
    counts: summarizeFixRequests(saved.requests),
    requests: saved.requests
  };
  return {
    ok: true,
    action,
    request: saved.requests.find(item => item.id === request.id) || request,
    state,
    feed: makeFeedNote(action, request, input)
  };
}

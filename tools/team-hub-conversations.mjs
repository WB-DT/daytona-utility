// Per-conversation live savings estimates for the shared Team Hub.
// Active work time between a conversation's updates counts as saved time,
// capped at five minutes per gap and valued at the tracker rate of $50/hour.
// Watcher sessions are excluded so routine check-ins do not inflate savings.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const CONVERSATION_SAVINGS_FILE = 'conversation-savings.json';
export const CONVERSATION_RATE = 50;
export const CONVERSATION_WINDOW_MS = 5 * 60 * 1000;
const MAX_CONVERSATIONS = 200;
const WORKING_STATUSES = new Set(['active', 'reviewing']);

function round2(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) / 100 : 0;
}

function cleanLine(value, max = 80) {
  return String(value ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function localDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function isWorkingConversationStatus(status) {
  return WORKING_STATUSES.has(String(status ?? '').trim().toLowerCase());
}

export function isWatcherConversation(event = {}) {
  const id = String(event.id || event.session || '').trim().toLowerCase();
  const label = String(event.label || '').trim().toLowerCase();
  const role = String(event.role || '').trim().toLowerCase();
  const from = String(event.from || '').trim().toLowerCase();
  if (id === 'buffy-watch' || label === 'round-table watch') return true;
  return [label, role, from].some(value => /\bwatcher\b/.test(value));
}

export function conversationMetrics(activeMs) {
  const hoursSaved = round2((Number(activeMs) || 0) / 3600000);
  return { hoursSaved, costSavings: round2(hoursSaved * CONVERSATION_RATE) };
}

function normalizeEntry(raw, id) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const days = {};
  for (const [date, value] of Object.entries(source.days && typeof source.days === 'object' ? source.days : {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const ms = Number(value);
    if (Number.isFinite(ms) && ms > 0) days[date] = Math.min(Math.round(ms), 24 * 60 * 60 * 1000);
  }
  const lastMs = source.lastAt ? Date.parse(source.lastAt) : NaN;
  return {
    id,
    label: cleanLine(source.label || id, 80) || id,
    role: cleanLine(source.role || '', 60),
    activeMs: Number.isFinite(Number(source.activeMs)) && Number(source.activeMs) > 0 ? Math.round(Number(source.activeMs)) : 0,
    lastAt: Number.isFinite(lastMs) ? new Date(lastMs).toISOString() : null,
    lastWorking: Boolean(source.lastWorking),
    days,
    updatedAt: source.updatedAt && Number.isFinite(Date.parse(source.updatedAt))
      ? new Date(Date.parse(source.updatedAt)).toISOString()
      : null
  };
}

export function readConversationSavings(filePath) {
  let parsed = null;
  try {
    if (existsSync(filePath)) parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    parsed = null;
  }
  const raw = parsed && typeof parsed === 'object' && parsed.conversations && typeof parsed.conversations === 'object'
    ? parsed.conversations : {};
  const conversations = {};
  for (const [rawId, value] of Object.entries(raw)) {
    const id = cleanLine(rawId, 80);
    if (!id) continue;
    conversations[id] = normalizeEntry(value, id);
  }
  return {
    schema: 1,
    updatedAt: parsed && typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    conversations
  };
}

export function writeConversationSavings(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true });
  const entries = Object.values(data.conversations || {})
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .slice(0, MAX_CONVERSATIONS);
  const conversations = {};
  for (const entry of entries) conversations[entry.id] = entry;
  const payload = { schema: 1, updatedAt: new Date().toISOString(), conversations };
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  renameSync(tempPath, filePath);
  return payload;
}

function decorateConversation(entry, todayKey) {
  const total = conversationMetrics(entry.activeMs);
  const todayMs = Number(entry.days?.[todayKey]) || 0;
  const today = conversationMetrics(todayMs);
  return {
    ...entry,
    hoursSaved: total.hoursSaved,
    costSavings: total.costSavings,
    todayHoursSaved: today.hoursSaved,
    todayCostSavings: today.costSavings
  };
}

// Record a work update from one conversation. The first update only starts its
// clock. Later working updates credit the elapsed time since the previous
// working update, up to CONVERSATION_WINDOW_MS. A waiting, idle or blocked
// update pauses the clock so waiting time is never counted as saved time.
export function recordConversationWork(filePath, event = {}) {
  const id = cleanLine(event.session || event.id || '', 80);
  if (!id || isWatcherConversation({ id, label: event.label, role: event.role, from: event.from })) return null;
  const rawAt = event.at;
  const atMs = rawAt instanceof Date ? rawAt.getTime() : (typeof rawAt === 'number' ? rawAt : Date.parse(rawAt || ''));
  const nowMs = Number.isFinite(atMs) ? atMs : Date.now();
  const atIso = new Date(nowMs).toISOString();
  const dateKey = localDateKey(new Date(nowMs));
  const working = event.working !== false;
  const data = readConversationSavings(filePath);
  const current = data.conversations[id] || normalizeEntry({ label: event.label || id, role: event.role || '' }, id);
  const nextLabel = cleanLine(event.label, 80);
  if (nextLabel && nextLabel !== id) current.label = nextLabel;
  if (event.role) current.role = cleanLine(event.role, 60) || current.role;
  const previousMs = current.lastAt ? Date.parse(current.lastAt) : NaN;
  if (working && current.lastWorking && Number.isFinite(previousMs) && nowMs > previousMs) {
    const addedMs = Math.min(nowMs - previousMs, CONVERSATION_WINDOW_MS);
    current.activeMs += addedMs;
    if (dateKey) current.days[dateKey] = (Number(current.days[dateKey]) || 0) + addedMs;
  }
  if (!Number.isFinite(previousMs) || nowMs >= previousMs) {
    current.lastAt = atIso;
    current.lastWorking = working;
  }
  current.updatedAt = atIso;
  data.conversations[id] = current;
  data.updatedAt = atIso;
  writeConversationSavings(filePath, data);
  return decorateConversation(current, dateKey);
}

export function summarizeConversationSavings(filePath, { todayKey = localDateKey() } = {}) {
  const data = readConversationSavings(filePath);
  let totalMs = 0;
  let todayMs = 0;
  const conversations = Object.values(data.conversations).map(entry => {
    totalMs += entry.activeMs;
    todayMs += Number(entry.days?.[todayKey]) || 0;
    return decorateConversation(entry, todayKey);
  }).sort((a, b) => (b.costSavings - a.costSavings) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return {
    updatedAt: data.updatedAt,
    totals: conversationMetrics(totalMs),
    today: conversationMetrics(todayMs),
    conversations,
    count: conversations.length
  };
}

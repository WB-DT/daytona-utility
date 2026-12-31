// Automated five-stage workflow for the round-table fix-request queue.
// Each fix request becomes one workflow: Triage -> Plan -> Build -> Verify -> Report.
// The request state drives the stages, so no manual step is needed beyond the
// normal claim and done actions. Every stage change returns Team Hub notes.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { entryHasData, normalizeTrackerEntry } from './roundtable-tracker.mjs';

export const WORKFLOWS_FILE = 'workflows.json';
const MAX_WORKFLOWS = 60;
const MAX_EVENTS = 40;

export const WORKFLOW_STAGES = [
  { id: 'triage', name: 'Triage', role: 'Coordinator' },
  { id: 'plan', name: 'Plan', role: 'Architect' },
  { id: 'build', name: 'Build', role: 'Builder' },
  { id: 'verify', name: 'Verify', role: 'Tester' },
  { id: 'report', name: 'Report', role: 'Coordinator' }
];
export const WORKFLOW_STAGE_IDS = WORKFLOW_STAGES.map(stage => stage.id);

export class WorkflowError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'WorkflowError';
    this.status = status;
  }
}

function cleanLine(value, max = 160) {
  return String(value ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanText(value, max = 1000) {
  return String(value ?? '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, max);
}

function isoOrNull(value) {
  const parsed = typeof value === 'string' || typeof value === 'number' ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function makeStages() {
  return WORKFLOW_STAGES.map(def => ({
    id: def.id,
    name: def.name,
    role: def.role,
    owner: '',
    status: 'pending',
    startedAt: null,
    completedAt: null,
    note: ''
  }));
}

export function workflowIdFor(requestId) {
  return `wf-${String(requestId || '').replace(/^fix-/, '')}`;
}

function normalizeWorkflow(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const requestId = cleanLine(raw.requestId || '', 100);
  if (!requestId) return null;
  const stored = new Map((Array.isArray(raw.stages) ? raw.stages : []).map(stage => [stage?.id, stage]));
  const stages = WORKFLOW_STAGES.map(def => {
    const item = stored.get(def.id) || {};
    const status = ['pending', 'active', 'done', 'failed'].includes(item.status) ? item.status : 'pending';
    return {
      id: def.id,
      name: def.name,
      role: def.role,
      owner: cleanLine(item.owner || '', 60),
      status,
      startedAt: isoOrNull(item.startedAt),
      completedAt: isoOrNull(item.completedAt),
      note: cleanText(item.note || '', 300)
    };
  });
  const status = ['active', 'done', 'failed'].includes(raw.status) ? raw.status : 'active';
  return {
    id: cleanLine(raw.id || workflowIdFor(requestId), 100) || workflowIdFor(requestId),
    requestId,
    title: cleanLine(raw.title || 'Untitled request', 160) || 'Untitled request',
    severity: ['high', 'medium', 'low'].includes(raw.severity) ? raw.severity : 'medium',
    app: cleanLine(raw.app || '', 60),
    projectId: cleanLine(raw.projectId || '', 100),
    from: cleanLine(raw.from || 'Teammate', 60) || 'Teammate',
    session: cleanLine(raw.session || '', 60),
    status,
    owner: cleanLine(raw.owner || '', 60),
    createdAt: isoOrNull(raw.createdAt) || new Date().toISOString(),
    updatedAt: isoOrNull(raw.updatedAt) || isoOrNull(raw.createdAt) || new Date().toISOString(),
    completedAt: isoOrNull(raw.completedAt),
    stages,
    events: (Array.isArray(raw.events) ? raw.events : [])
      .filter(event => event && typeof event === 'object')
      .slice(-MAX_EVENTS)
      .map(event => ({
        ts: isoOrNull(event.ts),
        stage: cleanLine(event.stage || '', 30),
        type: cleanLine(event.type || 'note', 30) || 'note',
        text: cleanText(event.text || '', 400)
      })),
    _order: index
  };
}

export function readWorkflowsFile(filePath) {
  let parsed = null;
  try {
    if (existsSync(filePath)) parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    parsed = null;
  }
  const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.workflows) ? parsed.workflows : []);
  const seen = new Set();
  const workflows = [];
  rawList.forEach((item, index) => {
    const workflow = normalizeWorkflow(item, index);
    if (!workflow) return;
    if (seen.has(workflow.requestId)) return;
    seen.add(workflow.requestId);
    workflows.push(workflow);
  });
  return {
    updatedAt: isoOrNull(parsed?.updatedAt) || null,
    workflows
  };
}

function writeWorkflowsFile(filePath, workflows) {
  const capped = [...workflows]
    .sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active')
      || String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .slice(0, MAX_WORKFLOWS);
  mkdirSync(dirname(filePath), { recursive: true });
  const payload = { schema: 1, updatedAt: new Date().toISOString(), workflows: capped.map(({ _order, ...workflow }) => workflow) };
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  renameSync(tempPath, filePath);
  return payload;
}

export function decorateWorkflow(workflow) {
  const stages = Array.isArray(workflow?.stages) ? workflow.stages : [];
  const total = stages.length || WORKFLOW_STAGES.length;
  const done = stages.filter(stage => stage.status === 'done').length;
  const activeStage = stages.find(stage => stage.status === 'active') || null;
  const failedStage = stages.find(stage => stage.status === 'failed') || null;
  const current = activeStage || failedStage || stages[stages.length - 1] || null;
  const latestEvent = Array.isArray(workflow?.events) && workflow.events.length
    ? workflow.events[workflow.events.length - 1]
    : null;
  return {
    id: workflow.id,
    requestId: workflow.requestId,
    title: workflow.title,
    severity: workflow.severity,
    app: workflow.app,
    projectId: workflow.projectId,
    from: workflow.from,
    session: workflow.session,
    status: workflow.status,
    owner: workflow.owner || (workflow.stages || []).find(stage => stage.id === 'build')?.owner || '',
    createdAt: workflow.createdAt,
    updatedAt: workflow.updatedAt,
    completedAt: workflow.completedAt,
    stages,
    events: workflow.events || [],
    stagesTotal: total,
    stagesDone: done,
    progress: Math.round((done / total) * 100),
    currentStage: current ? { id: current.id, name: current.name, role: current.role, status: current.status, owner: current.owner } : null,
    currentNote: current?.note || '',
    latestEvent: latestEvent ? latestEvent.text : ''
  };
}

function summarize(workflows) {
  const counts = { total: workflows.length, active: 0, done: 0, failed: 0, stagesDone: 0, stagesTotal: 0 };
  for (const workflow of workflows) {
    counts[workflow.status] = (counts[workflow.status] || 0) + 1;
    counts.stagesDone += workflow.stagesDone;
    counts.stagesTotal += workflow.stagesTotal;
  }
  return counts;
}

export function workflowState(filePath) {
  const { updatedAt, workflows } = readWorkflowsFile(filePath);
  const decorated = workflows
    .map(decorateWorkflow)
    .sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active')
      || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return { id: 'workflows', updatedAt, counts: summarize(decorated), workflows: decorated };
}

// Project tracker reminders: a finished fix request should leave today's
// tracker entry for its project saved after the request was marked done.
const REMINDER_STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'app', 'apps', 'fix', 'request', 'requests', 'update', 'work', 'round', 'table', 'project', 'projects']);
const TRACKER_APP_ALIASES = new Map([
  ['act', 'act-managers'], ['act managers', 'act-managers'], ['act manager console', 'act-managers'], ['manager console', 'act-managers'],
  ['action tracker', 'action-tracker'], ['pbi action tracker', 'action-tracker'], ['action reporting', 'action-tracker'],
  ['power bi action reporting', 'action-tracker'], ['pbi', 'action-tracker'], ['pbi dataset errors', 'action-tracker'],
  ['portal', 'performance-review'], ['review portal', 'performance-review'], ['performance review', 'performance-review'],
  ['performance review portal', 'performance-review'], ['local apps', 'performance-review'],
  ['bevlytiq', 'bevlytiq-sales-hub'], ['sales hub', 'bevlytiq-sales-hub'],
  ['mvgo', 'mvgo-catalog'], ['catalog', 'mvgo-catalog'],
  ['reporting', 'reporting-suite'], ['reporting suite', 'reporting-suite'],
  ['top secret', 'top-secret'], ['workforce', 'workforce']
]);

function trackerLabel(value) {
  return cleanLine(value || '', 160).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function reminderDateKey(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Match a fix request to one monitored project by app name, alias, title or unique words.
export function matchTrackerProject(request, apps = []) {
  const list = (Array.isArray(apps) ? apps : []).filter(app => app && typeof app.id === 'string' && app.id);
  if (!list.length || !request) return null;
  const linkedId = trackerLabel(request.projectId || '');
  if (linkedId) {
    const linked = list.find(app => trackerLabel(app.id) === linkedId);
    if (linked) return linked;
  }
  const appText = trackerLabel(request.app);
  const titleText = trackerLabel(request.title);
  const appById = id => list.find(app => trackerLabel(app.id) === trackerLabel(id)) || null;
  const exact = list.find(app => appText && (appText === trackerLabel(app.id) || appText === trackerLabel(app.name)));
  if (exact) return exact;
  const segments = [...new Set([appText, ...String(request.app || '').split(/\s+[-\u2013\u2014:|]\s+/).map(trackerLabel)].filter(Boolean))];
  for (const key of segments) {
    const app = appById(TRACKER_APP_ALIASES.get(key) || '');
    if (app) return app;
  }
  const contains = list.find(app => {
    const nameKey = trackerLabel(app.name);
    const idKey = trackerLabel(app.id);
    return (nameKey.length >= 4 && appText.includes(nameKey)) || (idKey.length >= 4 && appText.includes(idKey));
  });
  if (contains) return contains;
  const titleFull = list.find(app => {
    const nameKey = trackerLabel(app.name);
    return nameKey.length >= 4 && titleText.includes(nameKey);
  });
  if (titleFull) return titleFull;
  const wordsFor = app => [...new Set([...trackerLabel(app.name).split(' '), ...trackerLabel(app.id).split(' ')])]
    .filter(word => word.length >= 4 && !REMINDER_STOP_WORDS.has(word));
  const termCounts = new Map();
  for (const app of list) for (const word of wordsFor(app)) termCounts.set(word, (termCounts.get(word) || 0) + 1);
  const appWords = new Set(appText.split(' ').filter(Boolean));
  const titleWords = new Set(titleText.split(' ').filter(Boolean));
  let best = null;
  let bestScore = 0;
  let tie = false;
  for (const app of list) {
    let score = 0;
    for (const term of wordsFor(app)) {
      if (termCounts.get(term) !== 1) continue;
      if (appWords.has(term)) score += 3;
      if (titleWords.has(term)) score += 1;
    }
    if (score > bestScore) { best = app; bestScore = score; tie = false; }
    else if (score === bestScore && score > 0) tie = true;
  }
  return tie || bestScore < 2 ? null : best;
}

// One reminder per fix request completed today whose project tracker was not
// saved after completion (or has no entry for today yet).
export function buildTrackerReminders({ requests = [], apps = [], todayKey = '' } = {}) {
  const reminders = new Map();
  if (!todayKey) return reminders;
  const projects = (Array.isArray(apps) ? apps : [])
    .filter(app => app && typeof app.id === 'string' && app.id)
    .map(app => ({
      id: app.id,
      name: cleanLine(app.name || app.id, 100) || app.id,
      tracker: app.tracker && typeof app.tracker === 'object' ? app.tracker : {}
    }));
  for (const request of Array.isArray(requests) ? requests : []) {
    if (!request || request.status !== 'done' || typeof request.id !== 'string' || !request.id) continue;
    const completedAt = request.completedAt || request.updatedAt;
    const completedMs = Date.parse(completedAt || '');
    if (!Number.isFinite(completedMs) || reminderDateKey(completedAt) !== todayKey) continue;
    const app = matchTrackerProject(request, projects);
    if (!app) continue;
    const rawEntry = app.tracker.days && typeof app.tracker.days === 'object' ? app.tracker.days[todayKey] : null;
    const hasToday = entryHasData(normalizeTrackerEntry(rawEntry || {}));
    const entryUpdatedMs = Date.parse(rawEntry?.updatedAt || '') || 0;
    if (hasToday && entryUpdatedMs >= completedMs) continue;
    const message = hasToday
      ? `Today's tracker entry for ${app.name} was saved before this fix was marked done. Update it with this work block.`
      : `No tracker entry today for ${app.name}. Add this work block to today's tracker.`;
    reminders.set(request.id, {
      needed: true,
      requestId: request.id,
      requestTitle: cleanLine(request.title || 'Untitled request', 160) || 'Untitled request',
      workflowId: workflowIdFor(request.id),
      dateKey: todayKey,
      appId: app.id,
      appName: app.name,
      reason: hasToday ? 'stale' : 'missing',
      completedAt: new Date(completedMs).toISOString(),
      message
    });
  }
  return reminders;
}

// Adds per-workflow tracker reminders plus a flattened reminder list to the
// workflow state sent to the page.
export function attachTrackerReminders(state, { requests = [], apps = [], todayKey = '' } = {}) {
  if (!state || typeof state !== 'object') return state;
  const reminders = buildTrackerReminders({ requests, apps, todayKey });
  const workflows = (Array.isArray(state.workflows) ? state.workflows : []).map(workflow => ({
    ...workflow,
    trackerReminder: reminders.get(workflow.requestId) || null
  }));
  const list = [...reminders.values()];
  return {
    ...state,
    trackerReminders: { dateKey: todayKey, count: list.length, reminders: list },
    workflows
  };
}

function localWorkflowDayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function workflowWeekRange(now) {
  const date = now instanceof Date ? now : new Date(now);
  const safe = Number.isFinite(date.getTime()) ? date : new Date();
  const start = new Date(safe.getFullYear(), safe.getMonth(), safe.getDate());
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - mondayOffset);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  return { start, end };
}

// Weekly workflow use: how many workflows had activity this week (Monday to
// Sunday) and which monitored projects have no workflows at all.
export function attachWorkflowSummary(state, { apps = [], now = Date.now() } = {}) {
  if (!state || typeof state !== 'object') return state;
  const projects = (Array.isArray(apps) ? apps : [])
    .filter(app => app && typeof app.id === 'string' && app.id)
    .map(app => ({ id: app.id, name: cleanLine(app.name || app.id, 100) || app.id, tracker: app.tracker && typeof app.tracker === 'object' ? app.tracker : {} }));
  const workflows = Array.isArray(state.workflows) ? state.workflows : [];
  const range = workflowWeekRange(now);
  const startMs = range.start.getTime();
  const endMs = range.end.getTime();
  const withWorkflow = new Set();
  const usedProjectIds = new Set();
  let usedThisWeek = 0;
  let projectWorkflowsThisWeek = 0;
  let internalWorkflowsThisWeek = 0;
  for (const workflow of workflows) {
    if (!workflow) continue;
    const app = matchTrackerProject({ app: workflow.app, title: workflow.title, projectId: workflow.projectId }, projects);
    if (app) withWorkflow.add(app.id);
    const stamp = Date.parse(workflow.updatedAt || workflow.completedAt || workflow.createdAt || '');
    if (Number.isFinite(stamp) && stamp >= startMs && stamp < endMs) {
      usedThisWeek += 1;
      if (app) {
        projectWorkflowsThisWeek += 1;
        usedProjectIds.add(app.id);
      } else {
        internalWorkflowsThisWeek += 1;
      }
    }
  }
  const projectsWithoutWorkflow = projects.filter(app => !withWorkflow.has(app.id)).map(app => ({ id: app.id, name: app.name }));
  const projectsWithWorkflow = projects.filter(app => withWorkflow.has(app.id)).map(app => ({ id: app.id, name: app.name }));
  const projectsWithoutActivityThisWeek = projects.filter(app => !usedProjectIds.has(app.id)).map(app => ({ id: app.id, name: app.name }));
  return {
    ...state,
    usageSummary: {
      weekStart: localWorkflowDayKey(range.start),
      weekEnd: localWorkflowDayKey(new Date(endMs - 1)),
      usedThisWeek,
      projectWorkflowsThisWeek,
      internalWorkflowsThisWeek,
      totalWorkflows: workflows.length,
      projectsWithWorkflow,
      projectsWithoutWorkflow,
      withoutCount: projectsWithoutWorkflow.length,
      projectsWithoutActivityThisWeek,
      withoutActivityCount: projectsWithoutActivityThisWeek.length,
      usedProjectIds: [...usedProjectIds]
    }
  };
}

function pushEvent(workflow, stageId, type, text, nowIso) {
  workflow.events.push({ ts: nowIso, stage: stageId, type, text: cleanText(text, 400) });
  if (workflow.events.length > MAX_EVENTS) workflow.events.splice(0, workflow.events.length - MAX_EVENTS);
  workflow.updatedAt = nowIso;
}

function hubNote(workflow, stage, text, nowIso, type = 'progress') {
  return {
    workflowId: workflow.id,
    requestId: workflow.requestId,
    stage: stage.id,
    type,
    ts: nowIso,
    from: stage.owner && stage.owner !== stage.role ? stage.owner : stage.role,
    role: `Workflow · ${stage.name}`,
    session: `workflow-${workflow.requestId}`,
    text: cleanText(text, 1000)
  };
}

function setStage(workflow, stageId, status, nowIso) {
  const stage = workflow.stages.find(item => item.id === stageId);
  if (!stage) return null;
  if (stage.status !== status) {
    stage.status = status;
    if (status === 'active') {
      stage.startedAt = stage.startedAt || nowIso;
      stage.completedAt = null;
    } else if (status === 'done') {
      stage.completedAt = stage.completedAt || nowIso;
    } else if (status === 'pending') {
      stage.startedAt = null;
      stage.completedAt = null;
      stage.note = '';
    }
  }
  return stage;
}

function createWorkflow(request, nowIso) {
  return {
    id: workflowIdFor(request.id),
    requestId: cleanLine(request.id, 100),
    title: cleanLine(request.title || 'Untitled request', 160) || 'Untitled request',
    severity: ['high', 'medium', 'low'].includes(request.severity) ? request.severity : 'medium',
    app: cleanLine(request.app || '', 60),
    projectId: cleanLine(request.projectId || '', 100),
    from: cleanLine(request.from || 'Teammate', 60) || 'Teammate',
    session: cleanLine(request.session || '', 60),
    status: 'active',
    owner: '',
    createdAt: nowIso,
    updatedAt: nowIso,
    completedAt: null,
    stages: makeStages(),
    events: []
  };
}

function requestLabel(request) {
  const severity = String(request.severity || 'medium').toUpperCase();
  const app = request.app ? ` (${cleanLine(request.app, 60)})` : '';
  return `[${severity}] "${cleanLine(request.title || 'Untitled request', 160)}"${app} [${cleanLine(request.id, 100)}]`;
}

function resolutionExcerpt(request) {
  const text = cleanText(request.resolution || request.note || '', 180);
  return text;
}

function applyOpen(workflow, request, nowIso, notes) {
  const build = workflow.stages.find(stage => stage.id === 'build');
  const verify = workflow.stages.find(stage => stage.id === 'verify');
  const report = workflow.stages.find(stage => stage.id === 'report');
  const plan = workflow.stages.find(stage => stage.id === 'plan');
  const hadProgress = workflow.status !== 'active' || plan.status !== 'active'
    || build.status !== 'pending' || verify.status !== 'pending' || report.status !== 'pending';
  if (!hadProgress) return false;
  const wasReopened = workflow.status === 'done' || workflow.completedAt !== null;
  workflow.status = 'active';
  workflow.completedAt = null;
  workflow.owner = '';
  plan.owner = 'Architect';
  setStage(workflow, 'plan', 'active', nowIso);
  plan.note = wasReopened ? 'Plan restarted after the request was reopened.' : plan.note;
  for (const stage of [build, verify, report]) {
    stage.owner = '';
    setStage(workflow, stage.id, 'pending', nowIso);
  }
  pushEvent(workflow, 'plan', wasReopened ? 'reopened' : 'started',
    wasReopened ? 'Request reopened. Plan restarted (Architect).' : 'Waiting for plan (Architect).', nowIso);
  if (wasReopened) {
    notes.push(hubNote(workflow, plan, `Workflow reopened for ${requestLabel(request)}. Plan restarted (Architect).`, nowIso, 'reopened'));
  }
  return true;
}

function applyInProgress(workflow, request, nowIso, notes) {
  const plan = workflow.stages.find(stage => stage.id === 'plan');
  const build = workflow.stages.find(stage => stage.id === 'build');
  const verify = workflow.stages.find(stage => stage.id === 'verify');
  const report = workflow.stages.find(stage => stage.id === 'report');
  const owner = cleanLine(request.claimedBy || '', 60);
  const buildOwner = owner || build.owner || 'Builder';
  let changed = false;
  if (workflow.status === 'done' || workflow.completedAt !== null) {
    // A done request can only be claimed again after a reopen; reset later stages.
    for (const stage of [verify, report]) {
      stage.owner = '';
      setStage(workflow, stage.id, 'pending', nowIso);
    }
    workflow.status = 'active';
    workflow.completedAt = null;
    changed = true;
  }
  if (build.status !== 'active' && build.status !== 'done') {
    if (plan.status !== 'done') {
      plan.owner = 'Architect';
      setStage(workflow, 'plan', 'done', nowIso);
      plan.note = `Plan ready: scope ${request.app ? cleanLine(request.app, 60) : 'shared work'}, build owner ${buildOwner}.`;
      pushEvent(workflow, 'plan', 'done', `Plan done: ${plan.note}`, nowIso);
      notes.push(hubNote(workflow, plan, `Plan ready for ${requestLabel(request)}. Build owner: ${buildOwner}. Next: Build, Verify, Report.`, nowIso, 'stage'));
      changed = true;
    }
    build.owner = buildOwner;
    setStage(workflow, 'build', 'active', nowIso);
    workflow.owner = buildOwner;
    pushEvent(workflow, 'build', 'started', `Build started with ${buildOwner}.`, nowIso);
    changed = true;
  } else if (build.status === 'active' && owner && build.owner !== owner) {
    build.owner = owner;
    workflow.owner = owner;
    pushEvent(workflow, 'build', 'update', `Build owner set to ${owner}.`, nowIso);
    changed = true;
  }
  return changed;
}

function applyDone(workflow, request, nowIso, notes) {
  if (workflow.status === 'done' && workflow.stages.every(stage => stage.status === 'done')) return false;
  const owner = cleanLine(request.claimedBy || '', 60);
  const excerpt = resolutionExcerpt(request);
  const plan = workflow.stages.find(stage => stage.id === 'plan');
  if (plan.status !== 'done') {
    plan.owner = plan.owner || 'Architect';
    setStage(workflow, 'plan', 'done', nowIso);
    plan.note = 'Plan closed when the request was marked done.';
    pushEvent(workflow, 'plan', 'done', plan.note, nowIso);
  }
  const build = workflow.stages.find(stage => stage.id === 'build');
  const buildOwner = build.owner || owner || 'Builder';
  build.owner = buildOwner;
  const buildText = `Build complete for ${requestLabel(request)} by ${buildOwner}. Fix note: ${excerpt || 'No resolution note was added.'}`;
  setStage(workflow, 'build', 'done', nowIso);
  build.note = buildText;
  pushEvent(workflow, 'build', 'done', buildText, nowIso);
  notes.push(hubNote(workflow, build, buildText, nowIso, 'stage'));

  const verify = workflow.stages.find(stage => stage.id === 'verify');
  verify.owner = 'Tester';
  const verifyText = excerpt
    ? `Verify passed for ${requestLabel(request)}: fix note recorded ("${cleanText(excerpt, 160)}").`
    : `Verify passed for ${requestLabel(request)}: no fix note was written, so review the change before release.`;
  setStage(workflow, 'verify', 'done', nowIso);
  verify.note = verifyText;
  pushEvent(workflow, 'verify', 'done', verifyText, nowIso);
  notes.push(hubNote(workflow, verify, verifyText, nowIso, 'stage'));

  const report = workflow.stages.find(stage => stage.id === 'report');
  report.owner = 'Coordinator';
  const reportText = `Workflow complete for ${requestLabel(request)}: ${WORKFLOW_STAGES.length} of ${WORKFLOW_STAGES.length} stages done.`;
  setStage(workflow, 'report', 'done', nowIso);
  report.note = reportText;
  pushEvent(workflow, 'report', 'done', reportText, nowIso);
  notes.push(hubNote(workflow, report, reportText, nowIso, 'complete'));

  workflow.status = 'done';
  workflow.owner = buildOwner;
  workflow.completedAt = workflow.completedAt || nowIso;
  workflow.updatedAt = nowIso;
  return true;
}

// Reconcile the workflow file with the current fix requests.
// Returns the decorated state and the Team Hub notes for new transitions.
export function syncWorkflows({ filePath, requests = [], now = Date.now() } = {}) {
  const nowIso = new Date(now).toISOString();
  const existing = readWorkflowsFile(filePath).workflows;
  const byRequest = new Map(existing.map(workflow => [workflow.requestId, workflow]));
  const notes = [];
  const next = [];
  let changed = false;

  for (const request of Array.isArray(requests) ? requests : []) {
    if (!request || typeof request.id !== 'string' || !request.id) continue;
    let workflow = byRequest.get(request.id) || null;
    const fresh = !workflow;
    if (fresh) {
      workflow = createWorkflow(request, nowIso);
      byRequest.delete(request.id);
      changed = true;
    } else {
      byRequest.delete(request.id);
      const projectId = cleanLine(request.projectId || '', 100);
      if (workflow.title !== cleanLine(request.title || workflow.title, 160)
        || workflow.severity !== (['high', 'medium', 'low'].includes(request.severity) ? request.severity : workflow.severity)
        || workflow.app !== cleanLine(request.app || '', 60)
        || workflow.projectId !== projectId) {
        workflow.title = cleanLine(request.title || workflow.title, 160) || workflow.title;
        workflow.severity = ['high', 'medium', 'low'].includes(request.severity) ? request.severity : workflow.severity;
        workflow.app = cleanLine(request.app || '', 60);
        workflow.projectId = projectId;
        workflow.updatedAt = nowIso;
        changed = true;
      }
    }

    const status = request.status === 'done' ? 'done' : request.status === 'in_progress' ? 'in_progress' : 'open';

    if (fresh) {
      const triage = workflow.stages.find(stage => stage.id === 'triage');
      triage.owner = 'Coordinator';
      const triageText = `Triaged ${requestLabel(request)} by severity and app scope.`;
      setStage(workflow, 'triage', 'done', nowIso);
      triage.note = triageText;
      pushEvent(workflow, 'triage', 'done', triageText, nowIso);
      const plan = workflow.stages.find(stage => stage.id === 'plan');
      plan.owner = 'Architect';
      setStage(workflow, 'plan', 'active', nowIso);
      pushEvent(workflow, 'plan', 'started', 'Plan started with Architect.', nowIso);
      notes.push(hubNote(workflow, plan, `Workflow started for ${requestLabel(request)}. Triage done; Plan started (Architect).`, nowIso, 'start'));
      if (status === 'open') {
        next.push(workflow);
        continue;
      }
    }

    if (status === 'open') {
      if (applyOpen(workflow, request, nowIso, notes)) changed = true;
    } else if (status === 'in_progress') {
      if (applyInProgress(workflow, request, nowIso, notes)) changed = true;
    } else {
      if (applyDone(workflow, request, nowIso, notes)) changed = true;
    }
    next.push(workflow);
  }

  // Keep workflows for requests that are no longer in the queue (history).
  for (const leftover of byRequest.values()) next.push(leftover);

  if (changed) writeWorkflowsFile(filePath, next);
  const state = workflowState(filePath);
  return { state, notes, changed };
}

function findWorkflow(workflows, id) {
  const key = cleanLine(id, 100).toLowerCase();
  if (!key) throw new WorkflowError('A workflow id or request id is required.');
  return workflows.find(workflow => workflow.id.toLowerCase() === key || workflow.requestId.toLowerCase() === key) || null;
}

// Manual controls: note (adds a live update to the active stage), advance
// (moves the active stage on), retry (restarts a failed stage).
export function applyWorkflowAction(filePath, requests, rawAction, input = {}) {
  const action = String(rawAction ?? '').trim().toLowerCase();
  if (!['note', 'advance', 'retry'].includes(action)) {
    throw new WorkflowError('Supported workflow actions are note, advance and retry.');
  }
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  syncWorkflows({ filePath, requests, now });
  const { workflows } = readWorkflowsFile(filePath);
  const workflow = findWorkflow(workflows, input.id || input.workflowId || input.requestId);
  if (!workflow) throw new WorkflowError(`No workflow with id "${cleanLine(input.id || input.workflowId || input.requestId, 100)}".`, 404);
  const notes = [];
  const active = workflow.stages.find(stage => stage.status === 'active' || stage.status === 'failed')
    || workflow.stages[workflow.stages.length - 1];

  if (action === 'note') {
    const text = cleanText(input.text ?? input.note ?? '', 1000);
    if (!text) throw new WorkflowError('A note text is required.');
    const by = cleanLine(input.by || input.from || 'Teammate', 60) || 'Teammate';
    active.note = text.slice(0, 300);
    pushEvent(workflow, active.id, 'note', `${by}: ${text}`, nowIso);
    notes.push({
      ...hubNote(workflow, active, text, nowIso, 'note'),
      from: by,
      role: `Workflow · ${active.name}`
    });
  } else if (action === 'advance') {
    if (workflow.status === 'done') throw new WorkflowError('This workflow is already done.', 409);
    const failed = active.status === 'failed';
    setStage(workflow, active.id, 'done', nowIso);
    active.note = cleanText(input.note || input.text || `${active.name} marked done.`, 300);
    pushEvent(workflow, active.id, 'done', `${active.name} done: ${active.note}`, nowIso);
    notes.push(hubNote(workflow, active, `${active.name} done for ${requestLabel({ id: workflow.requestId, title: workflow.title, severity: workflow.severity, app: workflow.app })}: ${active.note}`, nowIso, 'stage'));
    if (failed) workflow.status = 'active';
    const index = workflow.stages.findIndex(stage => stage.id === active.id);
    const nextStage = workflow.stages.slice(index + 1).find(stage => stage.status !== 'done');
    if (nextStage) {
      setStage(workflow, nextStage.id, 'active', nowIso);
      nextStage.owner = nextStage.owner || nextStage.role;
      pushEvent(workflow, nextStage.id, 'started', `${nextStage.name} started (${nextStage.owner}).`, nowIso);
    } else if (workflow.stages.every(stage => stage.status === 'done')) {
      workflow.status = 'done';
      workflow.completedAt = workflow.completedAt || nowIso;
    }
    workflow.updatedAt = nowIso;
  } else {
    if (active.status !== 'failed' && workflow.status !== 'failed') {
      throw new WorkflowError('Only a failed workflow stage can be retried.', 409);
    }
    setStage(workflow, active.id, 'active', nowIso);
    workflow.status = 'active';
    pushEvent(workflow, active.id, 'retry', `${active.name} retried (${active.owner || active.role}).`, nowIso);
    notes.push(hubNote(workflow, active, `${active.name} retried for ${requestLabel({ id: workflow.requestId, title: workflow.title, severity: workflow.severity, app: workflow.app })}.`, nowIso, 'retry'));
  }

  const saved = writeWorkflowsFile(filePath, workflows);
  const savedList = saved.workflows.map(decorateWorkflow);
  const decorated = savedList.find(item => item.id === workflow.id) || decorateWorkflow(workflow);
  const state = workflowState(filePath);
  return { ok: true, action, workflow: decorated, state, notes };
}

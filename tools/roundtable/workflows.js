// Automated workflow board: shows each fix request moving through Triage, Plan, Build, Verify and Report.
(function (RT) {
  'use strict';

  const { relativeTime, clockTime, setText } = RT;
  const STAGES = [
    { id: 'triage', name: 'Triage', role: 'Coordinator' },
    { id: 'plan', name: 'Plan', role: 'Architect' },
    { id: 'build', name: 'Build', role: 'Builder' },
    { id: 'verify', name: 'Verify', role: 'Tester' },
    { id: 'report', name: 'Report', role: 'Coordinator' }
  ];
  let initialized = false;
  let renderSignature = '';
  let els = {};

  function makeNode(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function statusText(workflow) {
    if (workflow.status === 'done') {
      const when = relativeTime(workflow.completedAt || workflow.updatedAt) || clockTime(workflow.completedAt || workflow.updatedAt);
      return when ? `Complete ${when}` : 'Complete';
    }
    if (workflow.status === 'failed') return 'Needs retry';
    const stage = workflow.currentStage?.name || 'Triage';
    const owner = workflow.currentStage?.owner || '';
    return owner ? `In progress · ${stage} · ${owner}` : `In progress · ${stage}`;
  }

  function renderWorkflow(workflow) {
    const item = makeNode('li', `workflow-item is-${workflow.status}`);
    item.dataset.workflowId = workflow.id;
    item.dataset.requestId = workflow.requestId || '';
    item.dataset.status = workflow.status;

    const head = makeNode('div', 'workflow-item-head');
    head.append(makeNode('span', `fix-request-severity is-${workflow.severity}`, String(workflow.severity || 'medium').toUpperCase()));
    head.append(makeNode('strong', 'workflow-title', workflow.title || 'Untitled request'));
    head.append(makeNode('span', `workflow-status is-${workflow.status}`, statusText(workflow)));
    item.append(head);

    const metaParts = [];
    if (workflow.app) metaParts.push(workflow.app);
    if (workflow.owner) metaParts.push(`owner ${workflow.owner}`);
    metaParts.push(`${workflow.stagesDone || 0}/${workflow.stagesTotal || STAGES.length} stages`);
    const updated = relativeTime(workflow.updatedAt) || clockTime(workflow.updatedAt);
    if (updated) metaParts.push(`updated ${updated}`);
    metaParts.push(`#${workflow.requestId}`);
    item.append(makeNode('p', 'workflow-meta', metaParts.join(' · ')));

    const bar = makeNode('div', 'workflow-progress');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', `Workflow progress for ${workflow.title || 'request'}`);
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-valuenow', String(workflow.progress || 0));
    const fill = makeNode('span', 'workflow-progress-fill');
    fill.style.width = `${Math.max(0, Math.min(100, Number(workflow.progress) || 0))}%`;
    bar.append(fill);
    item.append(bar);

    const stages = makeNode('ol', 'workflow-stages');
    stages.setAttribute('aria-label', 'Workflow stages');
    const stored = new Map((Array.isArray(workflow.stages) ? workflow.stages : []).map(stage => [stage.id, stage]));
    STAGES.forEach(def => {
      const stage = stored.get(def.id) || { id: def.id, name: def.name, role: def.role, status: 'pending', owner: '', note: '', completedAt: null };
      const status = stage.status || 'pending';
      const chip = makeNode('li', `workflow-stage is-${status}`);
      chip.dataset.stage = def.id;
      chip.dataset.status = status;
      const mark = status === 'done' ? '✓' : status === 'active' ? '●' : status === 'failed' ? '!' : '○';
      chip.append(makeNode('span', 'workflow-stage-mark', mark));
      const copy = makeNode('span', 'workflow-stage-copy');
      copy.append(makeNode('strong', 'workflow-stage-name', def.name));
      copy.append(makeNode('span', 'workflow-stage-role', stage.owner || def.role));
      chip.append(copy);
      const tipParts = [`${def.name} · ${status}`, stage.owner ? `owner ${stage.owner}` : def.role];
      if (stage.completedAt) tipParts.push(`done ${new Date(stage.completedAt).toLocaleString()}`);
      if (stage.note) tipParts.push(stage.note);
      chip.title = tipParts.join(' · ');
      stages.append(chip);
    });
    item.append(stages);

    const latest = workflow.latestEvent || workflow.currentNote || '';
    if (latest) item.append(makeNode('p', 'workflow-latest', latest));

    const reminder = workflow.trackerReminder;
    if (workflow.status === 'done' && reminder) {
      const box = makeNode('div', 'workflow-reminder');
      box.dataset.trackerReminderRequest = workflow.requestId || '';
      box.append(makeNode('span', 'workflow-reminder-text', reminder.message || 'Add today\'s progress to the tracker.'));
      box.append(reminderButton(reminder));
      item.append(box);
    }
    return item;
  }

  function reminderButton(reminder) {
    const button = makeNode('button', 'workflow-reminder-btn', 'Log progress');
    button.type = 'button';
    button.dataset.trackerReminderAction = 'open';
    button.dataset.trackerReminderApp = reminder.appId || '';
    button.dataset.trackerReminderDate = reminder.dateKey || '';
    button.dataset.trackerReminderRequest = reminder.requestId || '';
    const label = reminder.appName || 'this project';
    button.setAttribute('aria-label', `Log progress for ${label} today`);
    button.title = `Log progress for ${label} today`;
    return button;
  }

  function renderReminders(state) {
    if (!els.reminders) return;
    const reminders = Array.isArray(state?.trackerReminders?.reminders) ? state.trackerReminders.reminders : [];
    els.reminders.replaceChildren();
    els.reminders.hidden = reminders.length === 0;
    if (!reminders.length) return;
    els.reminders.append(makeNode('p', 'workflow-reminders-title',
      reminders.length === 1 ? 'Tracker update needed' : `Tracker updates needed (${reminders.length})`));
    const list = makeNode('ul', 'workflow-reminders-list');
    reminders.forEach(reminder => {
      const item = makeNode('li', 'workflow-reminder-banner-item');
      item.dataset.trackerReminderRequest = reminder.requestId || '';
      const copy = makeNode('div', 'workflow-reminder-copy');
      copy.append(makeNode('strong', '', reminder.appName || 'Project'));
      copy.append(makeNode('span', '', reminder.message || 'Add today\'s progress to the tracker.'));
      item.append(copy, reminderButton(reminder));
      list.append(item);
    });
    els.reminders.append(list);
  }

  function renderUsageSummary(state) {
    if (!els.usage) return;
    const summary = state?.usageSummary;
    els.usage.replaceChildren();
    if (!summary || typeof summary !== 'object') {
      els.usage.hidden = true;
      return;
    }
    els.usage.hidden = false;
    const projectUsed = Number(summary.projectWorkflowsThisWeek) || 0;
    const internalUsed = Number(summary.internalWorkflowsThisWeek) || 0;
    const projectStat = makeNode('span', `workflow-usage-stat workflow-usage-project${projectUsed > 0 ? ' has-usage' : ' is-empty'}`,
      `Project workflows used this week: ${projectUsed}`);
    const internalStat = makeNode('span', 'workflow-usage-stat workflow-usage-internal is-internal',
      `Internal or unassigned workflows used this week: ${internalUsed}`);
    const missing = Array.isArray(summary.projectsWithoutWorkflow) ? summary.projectsWithoutWorkflow : [];
    const missingWrap = makeNode('span', 'workflow-usage-missing');
    missingWrap.append(makeNode('strong', '', 'Projects with no workflow: '));
    missingWrap.append(document.createTextNode(missing.length
      ? missing.map(project => project.name || project.id || '').filter(Boolean).join(', ')
      : 'none'));
    const inactive = Array.isArray(summary.projectsWithoutActivityThisWeek) ? summary.projectsWithoutActivityThisWeek : [];
    const inactiveWrap = makeNode('span', 'workflow-usage-missing workflow-usage-inactive');
    inactiveWrap.append(makeNode('strong', '', 'Projects with no workflow activity this week: '));
    inactiveWrap.append(document.createTextNode(inactive.length
      ? inactive.map(project => project.name || project.id || '').filter(Boolean).join(', ')
      : 'none'));
    els.usage.append(projectStat, internalStat, missingWrap, inactiveWrap);
  }

  function summaryText(counts, workflows) {
    const total = Number(counts?.total) || 0;
    if (!total) return 'No workflows yet';
    const parts = [];
    if (counts.active) {
      const next = workflows.find(workflow => workflow.status === 'active');
      const stage = next?.currentStage?.name ? ` (${next.currentStage.name})` : '';
      parts.push(`${counts.active} active${stage}`);
    }
    if (counts.done) parts.push(`${counts.done} done`);
    if (counts.failed) parts.push(`${counts.failed} failed`);
    if (counts.stagesTotal) parts.push(`${counts.stagesDone}/${counts.stagesTotal} stages`);
    return parts.join(' · ');
  }

  function updateWorkflows(payload) {
    const state = payload && payload.workflows;
    if (!state || typeof state !== 'object') return;
    const workflows = Array.isArray(state.workflows) ? state.workflows : [];
    const reminderList = Array.isArray(state.trackerReminders?.reminders) ? state.trackerReminders.reminders : [];
    const usage = state.usageSummary && typeof state.usageSummary === 'object' ? state.usageSummary : null;
    const signature = JSON.stringify({
      counts: state.counts || null,
      usage: usage ? [
        usage.weekStart, usage.usedThisWeek, usage.projectWorkflowsThisWeek, usage.internalWorkflowsThisWeek, usage.withoutCount,
        (usage.projectsWithoutWorkflow || []).map(project => project.id || project.name || project),
        usage.withoutActivityCount,
        (usage.projectsWithoutActivityThisWeek || []).map(project => project.id || project.name || project)
      ] : null,
      reminders: reminderList.map(item => [item.requestId, item.appId, item.dateKey, item.reason, item.message]),
      workflows: workflows.map(item => [
        item.id, item.requestId, item.title, item.severity, item.app, item.status, item.owner,
        item.updatedAt, item.completedAt, item.progress, item.latestEvent,
        item.trackerReminder ? [item.trackerReminder.appId, item.trackerReminder.reason, item.trackerReminder.message] : null,
        (item.stages || []).map(stage => [stage.id, stage.status, stage.owner, stage.note, stage.completedAt])
      ])
    });
    if (signature === renderSignature) return;
    renderSignature = signature;
    setText(els.summary, summaryText(state.counts, workflows));
    setText(els.count, `${workflows.length} workflow${workflows.length === 1 ? '' : 's'}`);
    renderUsageSummary(state);
    renderReminders(state);
    if (!els.list) return;
    els.list.replaceChildren();
    const hasWorkflows = workflows.length > 0;
    if (els.wrap) els.wrap.hidden = !hasWorkflows;
    if (els.empty) els.empty.hidden = hasWorkflows;
    workflows.forEach(workflow => els.list.append(renderWorkflow(workflow)));
  }

  function handleReminderClick(event) {
    const button = event.target?.closest?.('button[data-tracker-reminder-action]');
    if (!button) return;
    const dateKey = button.dataset.trackerReminderDate || (typeof RT.dateKeyLocal === 'function' ? RT.dateKeyLocal() : '');
    const appId = button.dataset.trackerReminderApp || null;
    if (typeof RT.openTrackerReminder === 'function') RT.openTrackerReminder(dateKey, appId);
    else if (typeof RT.openDayDialog === 'function') RT.openDayDialog(dateKey, appId);
  }

  function initWorkflows() {
    if (initialized) return;
    initialized = true;
    els = {
      root: document.getElementById('workflows'),
      summary: document.getElementById('workflows-summary'),
      count: document.getElementById('workflows-count'),
      wrap: document.getElementById('workflows-wrap'),
      list: document.getElementById('workflows-list'),
      empty: document.getElementById('workflows-empty'),
      usage: document.getElementById('workflow-usage-summary'),
      reminders: document.getElementById('workflow-tracker-reminders')
    };
    els.reminders?.addEventListener('click', handleReminderClick);
    els.list?.addEventListener('click', handleReminderClick);
  }

  Object.assign(RT, { initWorkflows, updateWorkflows });
})(window.RoundTable);

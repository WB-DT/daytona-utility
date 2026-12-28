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
    return item;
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
    const signature = JSON.stringify({
      counts: state.counts || null,
      workflows: workflows.map(item => [
        item.id, item.requestId, item.title, item.severity, item.app, item.status, item.owner,
        item.updatedAt, item.completedAt, item.progress, item.latestEvent,
        (item.stages || []).map(stage => [stage.id, stage.status, stage.owner, stage.note, stage.completedAt])
      ])
    });
    if (signature === renderSignature) return;
    renderSignature = signature;
    setText(els.summary, summaryText(state.counts, workflows));
    setText(els.count, `${workflows.length} workflow${workflows.length === 1 ? '' : 's'}`);
    if (!els.list) return;
    els.list.replaceChildren();
    const hasWorkflows = workflows.length > 0;
    if (els.wrap) els.wrap.hidden = !hasWorkflows;
    if (els.empty) els.empty.hidden = hasWorkflows;
    workflows.forEach(workflow => els.list.append(renderWorkflow(workflow)));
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
      empty: document.getElementById('workflows-empty')
    };
  }

  Object.assign(RT, { initWorkflows, updateWorkflows });
})(window.RoundTable);

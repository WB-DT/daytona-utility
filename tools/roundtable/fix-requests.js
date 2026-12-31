// Fix-request queue: add requests for the next agent pass, sorted by severity.
(function (RT) {
  'use strict';

  const { API_BASE, clockTime, relativeTime, setText } = RT;
  const isGitHubPages = /github\.io$/i.test(location.hostname || '');
  const SEVERITY_LABELS = { high: 'High', medium: 'Medium', low: 'Low' };
  const SEVERITY_RANK = { high: 0, medium: 1, low: 2 };
  let initialized = false;
  let renderSignature = '';
  let submitting = false;
  let actingId = '';
  let dialogOpener = null;
  let els = {};

  function makeNode(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function showError(message) {
    if (!els.error) return;
    setText(els.error, message || '');
    els.error.hidden = !message;
  }

  function requestSignature(state) {
    const list = Array.isArray(state?.requests) ? state.requests : [];
    return JSON.stringify({
      updatedAt: state?.updatedAt || '',
      counts: state?.counts || null,
      requests: list.map(item => [
        item.id, item.updatedAt, item.status, item.severity, item.title, item.details,
        item.app, item.projectId, item.from, item.claimedBy, item.resolution, item.completedAt
      ])
    });
  }

  function severityRank(value) {
    return Object.prototype.hasOwnProperty.call(SEVERITY_RANK, value) ? SEVERITY_RANK[value] : 3;
  }

  function sortRequests(requests) {
    return [...(Array.isArray(requests) ? requests : [])].sort((a, b) => {
      const activeDiff = Number(a.status === 'done') - Number(b.status === 'done');
      if (activeDiff) return activeDiff;
      const severityDiff = severityRank(a.severity) - severityRank(b.severity);
      if (severityDiff) return severityDiff;
      if (a.status === 'done' && b.status === 'done') {
        return (Date.parse(b.completedAt || b.updatedAt || b.ts) || 0) - (Date.parse(a.completedAt || a.updatedAt || a.ts) || 0);
      }
      return (Date.parse(a.ts) || 0) - (Date.parse(b.ts) || 0);
    });
  }

  function statusText(request) {
    if (request.status === 'done') {
      const when = relativeTime(request.completedAt || request.updatedAt) || clockTime(request.completedAt || request.updatedAt);
      return when ? `Done ${when}` : 'Done';
    }
    if (request.status === 'in_progress') return request.claimedBy ? `In progress · ${request.claimedBy}` : 'In progress';
    return 'Open';
  }

  function renderSummary(counts) {
    if (!els.summary) return;
    const total = Number(counts?.total) || 0;
    const active = Number(counts?.active) || 0;
    const done = Number(counts?.done) || 0;
    if (!total) {
      setText(els.summary, 'Queue empty');
      return;
    }
    const parts = [`${active} active`];
    if (counts?.highOpen) parts.push(`${counts.highOpen} high`);
    if (counts?.inProgress) parts.push(`${counts.inProgress} in progress`);
    if (done) parts.push(`${done} done`);
    setText(els.summary, parts.join(' · '));
  }

  function actionButton(label, action, requestId, extraClass = '') {
    const button = makeNode('button', `fix-request-action${extraClass ? ` ${extraClass}` : ''}`, label);
    button.type = 'button';
    button.dataset.fixAction = action;
    button.dataset.requestId = requestId;
    if (actingId === requestId) button.disabled = true;
    return button;
  }

  function renderRequest(request) {
    const item = makeNode('li', `fix-request${request.status === 'done' ? ' is-done' : ''}${request.status === 'in_progress' ? ' is-progress' : ''}`);
    item.dataset.requestId = request.id;
    item.dataset.severity = request.severity;
    item.dataset.status = request.status;
    if (request.projectId) item.dataset.projectId = request.projectId;

    const head = makeNode('div', 'fix-request-head');
    const severity = makeNode('span', `fix-request-severity is-${request.severity}`, SEVERITY_LABELS[request.severity] || 'Medium');
    head.append(severity);
    head.append(makeNode('strong', 'fix-request-title', request.title || 'Untitled request'));
    const status = makeNode('span', `fix-request-status is-${request.status}`, statusText(request));
    head.append(status);
    item.append(head);

    const metaParts = [];
    const linkedApp = Array.isArray(RT.state?.apps)
      ? RT.state.apps.find(app => app && app.id === request.projectId)
      : null;
    const projectLabel = request.app || linkedApp?.name || '';
    if (projectLabel) metaParts.push(projectLabel);
    if (request.from) metaParts.push(`from ${request.from}`);
    const created = relativeTime(request.ts) || clockTime(request.ts);
    if (created) metaParts.push(created);
    metaParts.push(`#${request.id}`);
    item.append(makeNode('p', 'fix-request-meta', metaParts.join(' · ')));

    if (request.details) {
      const detailText = String(request.details);
      if (detailText.length > 280) {
        const more = makeNode('details', 'fix-request-more');
        more.append(makeNode('summary', '', 'Show full error details'));
        more.append(makeNode('p', 'fix-request-details', detailText));
        item.append(more);
      } else {
        item.append(makeNode('p', 'fix-request-details', detailText));
      }
    }
    if (request.status === 'done' && request.resolution) {
      const resolutionText = `Fix: ${request.resolution}`;
      if (resolutionText.length > 320) {
        const more = makeNode('details', 'fix-request-more fix-request-more--resolution');
        more.append(makeNode('summary', '', 'Show fix details'));
        more.append(makeNode('p', 'fix-request-resolution', resolutionText));
        item.append(more);
      } else {
        item.append(makeNode('p', 'fix-request-resolution', resolutionText));
      }
    }

    const footer = makeNode('div', 'fix-request-foot');
    if (request.status === 'done') footer.append(actionButton('Reopen', 'reopen', request.id));
    else footer.append(actionButton('Mark done', 'done', request.id, 'is-done-action'));
    item.append(footer);
    return item;
  }

  function renderList(state) {
    if (!els.list) return;
    const requests = sortRequests(state?.requests);
    els.list.replaceChildren();
    const hasRequests = requests.length > 0;
    if (els.wrap) els.wrap.hidden = !hasRequests;
    if (els.empty) els.empty.hidden = hasRequests;
    setText(els.count, `${requests.length} request${requests.length === 1 ? '' : 's'}`);
    for (const request of requests) els.list.append(renderRequest(request));
  }

  function updateFixRequests(payload) {
    const state = payload && payload.fixRequests;
    if (!state || typeof state !== 'object') return;
    const nextSignature = requestSignature(state);
    if (nextSignature === renderSignature) return;
    renderSignature = nextSignature;
    renderSummary(state.counts);
    renderList(state);
  }

  async function refreshFixRequests() {
    if (isGitHubPages) return;
    try {
      const response = await fetch(`${API_BASE}/api/fix-requests?t=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) return;
      updateFixRequests({ fixRequests: await response.json() });
    } catch {
      // The room polling shows the offline banner; keep the last queue.
    }
  }

  async function postRequest(body) {
    if (isGitHubPages) throw new Error('Server unavailable on GitHub Pages.');
    const response = await fetch(`${API_BASE}/api/fix-requests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
    let payload = null;
    try { payload = await response.json(); } catch { payload = null; }
    if (!response.ok) throw new Error(payload?.error || `Server returned ${response.status}`);
    if (payload?.fixRequests) updateFixRequests({ fixRequests: payload.fixRequests });
    if (payload?.teamHub && typeof RT.updateTeamHub === 'function') RT.updateTeamHub({ teamHub: payload.teamHub });
    else if (typeof RT.refreshTeamHub === 'function') await RT.refreshTeamHub();
    return payload;
  }

  async function submitRequest(event) {
    event.preventDefault();
    if (submitting) return;
    const title = String(els.title?.value || '').trim();
    const severity = String(els.severity?.value || 'medium').toLowerCase();
    const details = String(els.details?.value || '').trim();
    const apps = Array.isArray(RT.state?.apps) ? RT.state.apps : [];
    const selectedProjectId = String(els.project?.value || '');
    const project = apps.find(app => app && app.id === selectedProjectId) || null;
    const projectId = project ? project.id : '';
    const app = project ? String(project.name || project.id).trim() : '';
    const from = String(els.from?.value || '').trim();
    if (!title) {
      showError('Add a short title so the agent knows what to fix.');
      els.title?.focus();
      return;
    }
    if (!['high', 'medium', 'low'].includes(severity)) {
      showError('Pick High, Medium or Low severity.');
      els.severity?.focus();
      return;
    }
    showError('');
    submitting = true;
    if (els.add) {
      els.add.disabled = true;
      els.add.textContent = 'Adding…';
    }
    try {
      const session = typeof RT.getTeamHubSessionId === 'function' ? RT.getTeamHubSessionId() : 'shared';
      await postRequest({ action: 'add', severity, title, details, app, projectId, from: from || 'Teammate', session });
      if (els.title) els.title.value = '';
      if (els.details) els.details.value = '';
      if (els.project) els.project.value = '';
      showError('');
      closeDialog();
    } catch (error) {
      showError(`Could not add the fix request: ${error?.message || 'server unavailable'}. Try again when the local server is running.`);
    } finally {
      submitting = false;
      if (els.add) {
        els.add.disabled = false;
        els.add.textContent = 'Add fix request';
      }
    }
  }

  async function handleListClick(event) {
    const button = event.target?.closest?.('button[data-fix-action]');
    if (!button || actingId) return;
    const action = button.dataset.fixAction;
    const id = button.dataset.requestId;
    if (!id || !['done', 'reopen'].includes(action)) return;
    showError('');
    actingId = id;
    if (els.list) els.list.querySelectorAll('button[data-fix-action]').forEach(node => { node.disabled = true; });
    try {
      const from = String(els.from?.value || '').trim() || 'Teammate';
      await postRequest({
        action,
        id,
        by: from,
        ...(action === 'done' ? { note: 'Marked done in the round-table app.' } : {})
      });
    } catch (error) {
      showError(`Could not update the fix request: ${error?.message || 'server unavailable'}.`);
    } finally {
      actingId = '';
      renderSignature = '';
      await refreshFixRequests();
    }
  }

  function populateProjectOptions() {
    if (!els.project) return;
    const apps = Array.isArray(RT.state?.apps) ? RT.state.apps : [];
    const current = els.project.value;
    els.project.replaceChildren();
    const internal = document.createElement('option');
    internal.value = '';
    internal.textContent = 'Internal or unassigned';
    els.project.appendChild(internal);
    apps.forEach(app => {
      if (!app || !app.id || app.id === 'all') return;
      const name = String(app.name || app.id).trim();
      if (!name) return;
      const option = document.createElement('option');
      option.value = app.id;
      option.textContent = name;
      els.project.appendChild(option);
    });
    els.project.value = [...els.project.options].some(option => option.value === current) ? current : '';
  }

  function openDialog(opener) {
    if (!els.dialog) return;
    dialogOpener = opener || document.activeElement;
    populateProjectOptions();
    showError('');
    if (typeof els.dialog.showModal === 'function') {
      if (!els.dialog.open) els.dialog.showModal();
    } else {
      els.dialog.setAttribute('open', '');
    }
    if (els.title) els.title.focus();
  }

  function closeDialog() {
    if (!els.dialog) return;
    if (typeof els.dialog.close === 'function' && els.dialog.open) els.dialog.close();
    else els.dialog.removeAttribute('open');
  }

  function initFixRequests() {
    if (initialized) return;
    initialized = true;
    els = {
      root: document.getElementById('fix-requests'),
      summary: document.getElementById('fix-requests-summary'),
      count: document.getElementById('fix-requests-count'),
      wrap: document.getElementById('fix-requests-wrap'),
      list: document.getElementById('fix-requests-list'),
      empty: document.getElementById('fix-requests-empty'),
      dialog: document.getElementById('fix-request-dialog'),
      form: document.getElementById('fix-request-form'),
      severity: document.getElementById('fix-request-severity'),
      project: document.getElementById('fix-request-project'),
      title: document.getElementById('fix-request-title'),
      details: document.getElementById('fix-request-details'),
      from: document.getElementById('fix-request-from'),
      add: document.getElementById('fix-request-add'),
      cancel: document.getElementById('fix-request-cancel'),
      error: document.getElementById('fix-requests-error')
    };
    if (!els.root) return;
    els.form?.addEventListener('submit', submitRequest);
    els.list?.addEventListener('click', handleListClick);
    els.cancel?.addEventListener('click', closeDialog);
    els.dialog?.addEventListener('close', () => {
      showError('');
      if (dialogOpener && dialogOpener.isConnected) dialogOpener.focus({ preventScroll: true });
      dialogOpener = null;
    });
    els.dialog?.addEventListener('click', event => {
      if (event.target === els.dialog) closeDialog();
    });
    document.querySelectorAll('[data-fix-open]').forEach(button => {
      button.addEventListener('click', () => openDialog(button));
    });
  }

  Object.assign(RT, { initFixRequests, updateFixRequests, refreshFixRequests });
})(window.RoundTable);

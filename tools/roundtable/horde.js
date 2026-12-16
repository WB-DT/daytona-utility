// Full horde roster and the combined All projects app shape.
(function (RT) {
  'use strict';

  const { AGENTS, avatarSvg, el, emptyTracker, reducedMotion, setText, state } = RT;

  function hordeStatus(agent) {
    if (!agent || agent.status === 'waiting') return { text: 'Waiting for report', cls: '' };
    const counts = agent.counts || {};
    const checks = agent.checks && agent.checks.total ? `${agent.checks.passed}/${agent.checks.total} checks` : '';
    const fixed = counts.fixed ? `${counts.fixed} fixed` : '';
    if ((counts.openTotal || 0) > 0) {
      return { text: [`${counts.openTotal} open`, checks].filter(Boolean).join(' · '), cls: 'is-open' };
    }
    const parts = [checks, fixed].filter(Boolean);
    return { text: parts.length ? `All clear · ${parts.join(' · ')}` : 'All clear', cls: 'is-clear' };
  }

  function hordeMemberButton(app, def, agent, selected) {
    const status = hordeStatus(agent);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `horde-member ${status.cls}`.trim();
    button.dataset.app = app.id;
    button.dataset.agent = def.id;
    button.dataset.hordeKey = `${app.id}:${def.id}`;
    if (selected) button.classList.add('is-active');
    button.title = `${def.name} · ${def.role} · ${status.text}`;
    const avatar = document.createElement('span');
    avatar.className = 'horde-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.innerHTML = avatarSvg(def.id);
    const copy = document.createElement('span');
    copy.className = 'horde-copy';
    const name = document.createElement('span');
    name.className = 'horde-name';
    name.textContent = def.name;
    const stat = document.createElement('span');
    stat.className = 'horde-status';
    stat.textContent = status.text;
    copy.append(name, stat);
    const hint = document.createElement('span');
    hint.className = 'sr-only';
    hint.textContent = `Open report for ${app.name}`;
    button.append(avatar, copy, hint);
    button.addEventListener('click', () => openHordeMember(app.id, def.id));
    return button;
  }

  function renderHordeRoster() {
    if (!el.hordeRoster) return;
    const apps = Array.isArray(state.apps) ? state.apps : [];
    if (!apps.length) {
      state.hordeSignature = '';
      el.hordeRoster.hidden = true;
      el.hordeGroups.replaceChildren();
      return;
    }
    const allScope = state.appId === 'all' || !state.appId;
    const shown = allScope ? apps : (apps.filter(app => app.id === state.appId).length ? apps.filter(app => app.id === state.appId) : apps);
    const selectedAgent = state.override && state.override.mode === 'report' ? state.override.agent : '';
    const selectedApp = state.override && state.override.mode === 'report' ? (state.override.appId || state.appId) : '';
    const signature = JSON.stringify([
      state.appId,
      shown.map(app => [app.id, app.name, app.fixedTotal, app.openTotal, app.agents.map(agent => [agent.id, agent.status, agent.summary, agent.checks, agent.counts])]),
      selectedApp,
      selectedAgent
    ]);
    if (signature === state.hordeSignature) return;
    state.hordeSignature = signature;
    const active = document.activeElement;
    const focusedKey = active && active.dataset ? active.dataset.hordeKey : '';
    const memberCount = shown.reduce((sum, app) => sum + AGENTS.length, 0);
    el.hordeRoster.hidden = false;
    setText(el.hordeTitle, allScope ? `The full horde — ${memberCount} reviewers` : `${shown[0].name} — ${AGENTS.length} reviewers`);
    setText(el.hordeCount, `${memberCount} reviewers · ${shown.length} project${shown.length === 1 ? '' : 's'}`);
    setText(el.hordeSub, allScope
      ? 'Every seat from every monitored project is in the room. Pick any reviewer to open that project\'s report.'
      : `All six reviewer seats for ${shown[0].name}. Pick any reviewer to open their report.`);
    const fragment = document.createDocumentFragment();
    shown.forEach(app => {
      const group = document.createElement('section');
      group.className = 'horde-group';
      group.dataset.app = app.id;
      const head = document.createElement('div');
      head.className = 'horde-group-head';
      const title = document.createElement('h3');
      title.textContent = app.name;
      const meta = document.createElement('span');
      meta.className = 'horde-group-meta';
      const reports = (app.agents || []).filter(agent => agent.status === 'report').length;
      meta.textContent = `${reports}/${AGENTS.length} reports · ${app.fixedTotal || 0} fixed · ${app.openTotal || 0} open`;
      head.append(title, meta);
      const members = document.createElement('div');
      members.className = 'horde-members';
      const byId = new Map((app.agents || []).map(agent => [agent.id, agent]));
      AGENTS.forEach(def => {
        const agent = byId.get(def.id) || { status: 'waiting', counts: {}, checks: null, summary: '' };
        members.appendChild(hordeMemberButton(app, def, agent, selectedApp === app.id && selectedAgent === def.id));
      });
      group.append(head, members);
      fragment.appendChild(group);
    });
    el.hordeGroups.replaceChildren(fragment);
    if (focusedKey) {
      const members = [...el.hordeGroups.querySelectorAll('.horde-member')];
      const nextFocus = members.find(button => button.dataset.hordeKey === focusedKey) || members[0];
      if (nextFocus) nextFocus.focus({ preventScroll: true });
    }
  }

  function openHordeMember(appId, agentId) {
    if (!state.apps.some(app => app.id === appId)) return;
    if (state.appId !== appId) RT.selectAppScope(appId);
    RT.onSeatClick(agentId);
    renderHordeRoster();
    if (el.scene && typeof el.scene.scrollIntoView === 'function') {
      el.scene.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    }
  }

  function buildAllProjectsApp(apps, combinedTracker = null) {
    const agents = AGENTS.map(def => {
      const rows = apps.map(app => (app.agents || []).find(agent => agent.id === def.id)).filter(Boolean);
      const counts = { fixed: 0, open: 0, partial: 0, highOpen: 0, mediumOpen: 0, lowOpen: 0, openTotal: 0 };
      let checks = null;
      let evidenceCount = 0;
      rows.forEach(agent => {
        const source = agent.counts || {};
        ['fixed', 'open', 'partial', 'highOpen', 'mediumOpen', 'lowOpen', 'openTotal'].forEach(key => { counts[key] += source[key] || 0; });
        if (agent.checks && agent.checks.total) {
          checks = checks || { passed: 0, total: 0 };
          checks.passed += agent.checks.passed || 0;
          checks.total += agent.checks.total || 0;
        }
        evidenceCount += agent.evidenceCount || 0;
      });
      const hasReport = rows.some(agent => agent.status === 'report');
      return {
        ...def,
        status: hasReport ? 'report' : 'waiting',
        summary: hasReport
          ? `Across ${apps.length} project${apps.length === 1 ? '' : 's'}: ${counts.fixed} fixed and ${counts.openTotal} open finding${counts.openTotal === 1 ? '' : 's'}.`
          : 'Waiting for reports from the projects.',
        checks,
        counts,
        findings: [],
        evidenceCount
      };
    });
    let openHigh = 0, openTotal = 0, fixedTotal = 0, fileCount = 0, logCount = 0, reportCount = 0;
    const feed = [];
    const events = [];
    apps.forEach(app => {
      openHigh += app.openHigh || 0;
      openTotal += app.openTotal || 0;
      fixedTotal += app.fixedTotal || 0;
      fileCount += app.fileCount || 0;
      logCount += app.logCount || 0;
      reportCount += (app.agents || []).filter(agent => agent.status === 'report').length;
      (Array.isArray(app.feed) ? app.feed : []).forEach(message => {
        feed.push({ ...message, id: `${app.id}:${message.id}`, projectId: app.id, projectName: app.name });
      });
      (app.events || []).forEach(event => events.push({ ...event, text: `${app.name}: ${event.text}` }));
    });
    events.sort((a, b) => (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0));
    const updatedAt = apps.map(app => app.updatedAt).filter(Boolean).sort().pop() || new Date().toISOString();
    return {
      id: 'all',
      scope: 'all',
      name: 'All projects',
      subtitle: `${apps.length} project${apps.length === 1 ? '' : 's'} monitored · ${apps.map(app => app.name).join(', ')}`,
      build: null,
      projectCount: apps.length,
      reportCount,
      fileCount,
      openHigh,
      openTotal,
      fixedTotal,
      updatedAt,
      agents,
      feed,
      logPath: 'test-results/*/roundtable/live-log.jsonl',
      logCount,
      tracker: combinedTracker && typeof combinedTracker === 'object' ? combinedTracker : emptyTracker(),
      events: events.slice(12)
    };
  }


  Object.assign(RT, { renderHordeRoster, buildAllProjectsApp });
})(window.RoundTable);

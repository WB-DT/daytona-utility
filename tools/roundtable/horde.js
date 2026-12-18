// Full horde roster and the combined All projects app shape.
(function (RT) {
  'use strict';

  const { AGENTS, avatarSvg, el, emptyTracker, hubNoteInScope, reducedMotion, setText, state, talkFilterRules } = RT;

  function hordeStatus(agent) {
    const latestLive = agent?.latestLive || null;
    const liveFresh = typeof RT.liveUpdateFresh === 'function' && RT.liveUpdateFresh(latestLive);
    if (!agent || (agent.status === 'waiting' && !latestLive)) return { text: 'Waiting for report', cls: '' };
    if (agent.status === 'waiting') return { text: liveFresh ? 'Reporting now' : 'Update reported', cls: liveFresh ? 'is-live' : '' };
    const counts = agent.counts || {};
    const checks = agent.checks && agent.checks.total ? `${agent.checks.passed}/${agent.checks.total} checks` : '';
    const fixed = counts.fixed ? `${counts.fixed} fixed` : '';
    const live = counts.live ? `${counts.live} live-test note${counts.live === 1 ? '' : 's'}` : '';
    const liveUpdate = liveFresh ? 'live update' : '';
    if ((counts.openTotal || 0) > 0) {
      return { text: [`${counts.openTotal} open`, liveUpdate, live, checks].filter(Boolean).join(' · '), cls: liveFresh ? 'is-open is-live' : 'is-open' };
    }
    const parts = [liveUpdate, live, checks, fixed].filter(Boolean);
    return { text: parts.length ? `All clear · ${parts.join(' · ')}` : 'All clear', cls: liveFresh ? 'is-clear is-live' : 'is-clear' };
  }

  function hordeAgentFor(app, id) {
    return (app.agents || []).find(agent => agent.id === id) || { status: 'waiting', counts: {}, checks: null, summary: '' };
  }

  function hordeGroupMeta(app) {
    const reports = (app.agents || []).filter(agent => agent.status === 'report').length;
    const live = app.liveTotal ? ` · ${app.liveTotal} live-test note${app.liveTotal === 1 ? '' : 's'}` : '';
    return `${reports}/${AGENTS.length} reports · ${app.fixedTotal || 0} fixed · ${app.openTotal || 0} open${live}`;
  }

  function syncHordeMember(button, app, def, agent, selected) {
    const status = hordeStatus(agent);
    const nextClass = `horde-member ${status.cls}${selected ? ' is-active' : ''}`.trim().replace(/\s+/g, ' ');
    if (button.className !== nextClass) button.className = nextClass;
    const liveTitle = agent?.latestLive ? ` · ${String(agent.latestLive.text || '').replace(/\s+/g, ' ').slice(0, 140)}` : '';
    const nextTitle = `${def.name} · ${def.role} · ${status.text}${liveTitle}`;
    if (button.title !== nextTitle) button.title = nextTitle;
    const stat = button.querySelector('.horde-status');
    if (stat && stat.textContent !== status.text) stat.textContent = status.text;
    const hint = button.querySelector('.sr-only');
    const nextHint = `Open report for ${app.name}`;
    if (hint && hint.textContent !== nextHint) hint.textContent = nextHint;
  }

  function hordeMemberButton(app, def, agent, selected) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.app = app.id;
    button.dataset.agent = def.id;
    button.dataset.hordeKey = `${app.id}:${def.id}`;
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
    copy.append(name, stat);
    const hint = document.createElement('span');
    hint.className = 'sr-only';
    button.append(avatar, copy, hint);
    button.addEventListener('click', () => openHordeMember(app.id, def.id));
    syncHordeMember(button, app, def, agent, selected);
    return button;
  }

  function renderHordeRoster() {
    if (!el.hordeRoster) return;
    const apps = Array.isArray(state.apps) ? state.apps : [];
    if (!apps.length) {
      state.hordeSignature = '';
      el.hordeRoster.hidden = true;
      el.hordeGroups.replaceChildren();
      delete el.hordeGroups.dataset.hordeStructure;
      return;
    }
    const allScope = state.appId === 'all' || !state.appId;
    const selected = allScope ? null : apps.find(app => app.id === state.appId);
    const shown = selected ? [selected] : apps;
    const selectedAgent = state.override && state.override.mode === 'report' ? state.override.agent : '';
    const selectedApp = state.override && state.override.mode === 'report' ? (state.override.appId || state.appId) : '';
    const signature = JSON.stringify([
      state.appId,
      shown.map(app => [app.id, app.name, app.fixedTotal, app.openTotal, app.liveTotal || 0, app.agents.map(agent => [
        agent.id, agent.status, agent.summary, agent.checks, agent.counts,
        agent.latestLive
          ? [agent.latestLive.id, agent.latestLive.ts, agent.latestLive.text, typeof RT.liveUpdateFresh === 'function' && RT.liveUpdateFresh(agent.latestLive) ? 1 : 0]
          : null
      ])]),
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
    const structureKey = JSON.stringify(shown.map(app => app.id));
    if (el.hordeGroups.dataset.hordeStructure !== structureKey) {
      el.hordeGroups.dataset.hordeStructure = structureKey;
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
        meta.textContent = hordeGroupMeta(app);
        head.append(title, meta);
        const members = document.createElement('div');
        members.className = 'horde-members';
        AGENTS.forEach(def => {
          members.appendChild(hordeMemberButton(app, def, hordeAgentFor(app, def.id), selectedApp === app.id && selectedAgent === def.id));
        });
        group.append(head, members);
        fragment.appendChild(group);
      });
      el.hordeGroups.replaceChildren(fragment);
    } else {
      // Keep the existing member buttons and avatars so their animations do not
      // restart when a reviewer posts a live update. Update text and classes only.
      const groups = [...el.hordeGroups.children];
      shown.forEach((app, appIndex) => {
        const group = groups[appIndex];
        if (!group) return;
        const title = group.querySelector('.horde-group-head h3');
        if (title && title.textContent !== app.name) title.textContent = app.name;
        const meta = group.querySelector('.horde-group-meta');
        const metaText = hordeGroupMeta(app);
        if (meta && meta.textContent !== metaText) meta.textContent = metaText;
        const buttons = [...group.querySelectorAll('.horde-member')];
        AGENTS.forEach((def, defIndex) => {
          const button = buttons[defIndex];
          if (!button) return;
          syncHordeMember(button, app, def, hordeAgentFor(app, def.id), selectedApp === app.id && selectedAgent === def.id);
        });
      });
    }
    if (focusedKey && active && !active.isConnected) {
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

  const TEAM_HUB_FEED = 'test-results/team-hub/roundtable/feed.json';

  function latestTs(values) {
    return values.filter(Boolean).sort().pop() || '';
  }

  function hubTalkMessages(hubNotes, scope = null) {
    const clean = value => (typeof value === 'string' ? value.trim() : '');
    return (Array.isArray(hubNotes) ? hubNotes : [])
      .filter(note => note && note.id && note.text && hubNoteInScope(note, scope))
      .map(note => {
        const filterMessage = talkFilterRules.filterMessageFromHubNote(note);
        return {
          id: filterMessage.id,
          ts: note.ts || null,
          agent: 'team-hub',
          author: filterMessage.sender,
          role: filterMessage.role,
          session: clean(note.session),
          text: filterMessage.text,
          ...(filterMessage.projectTag ? { projectTag: filterMessage.projectTag } : {}),
          projectId: filterMessage.projectId,
          projectName: filterMessage.projectName
        };
      });
  }

  function withHubTalk(app, hubNotes) {
    const hubMessages = hubTalkMessages(hubNotes, { id: app.id, name: app.name });
    return {
      ...app,
      feed: [...(Array.isArray(app.feed) ? app.feed : []), ...hubMessages],
      updatedAt: latestTs([app.updatedAt, ...hubMessages.map(message => message.ts)]) || app.updatedAt,
      logPath: `${app.logPath || 'roundtable/live-log.jsonl'} and ${TEAM_HUB_FEED}`
    };
  }

  function buildAllProjectsApp(apps, combinedTracker = null, hubNotes = []) {
    const agents = AGENTS.map(def => {
      const rows = apps.map(app => (app.agents || []).find(agent => agent.id === def.id)).filter(Boolean);
      const counts = { fixed: 0, open: 0, partial: 0, live: 0, highOpen: 0, mediumOpen: 0, lowOpen: 0, openTotal: 0 };
      let checks = null;
      let evidenceCount = 0;
      let latestLive = null;
      rows.forEach(agent => {
        const source = agent.counts || {};
        ['fixed', 'open', 'partial', 'live', 'highOpen', 'mediumOpen', 'lowOpen', 'openTotal'].forEach(key => { counts[key] += source[key] || 0; });
        if (agent.checks && agent.checks.total) {
          checks = checks || { passed: 0, total: 0 };
          checks.passed += agent.checks.passed || 0;
          checks.total += agent.checks.total || 0;
        }
        evidenceCount += agent.evidenceCount || 0;
        if (agent.latestLive && (!latestLive || (Date.parse(agent.latestLive.ts) || 0) >= (Date.parse(latestLive.ts) || 0))) latestLive = agent.latestLive;
      });
      const hasReport = rows.some(agent => agent.status === 'report');
      const liveNote = counts.live ? ` (${counts.live} live-test note${counts.live === 1 ? '' : 's'} not counted as open)` : '';
      return {
        ...def,
        status: hasReport ? 'report' : 'waiting',
        summary: hasReport
          ? `Across ${apps.length} project${apps.length === 1 ? '' : 's'}: ${counts.fixed} fixed and ${counts.openTotal} open finding${counts.openTotal === 1 ? '' : 's'}${liveNote}.`
          : 'Waiting for reports from the projects.',
        checks,
        counts,
        findings: [],
        evidenceCount,
        latestLive
      };
    });
    let openHigh = 0, openTotal = 0, fixedTotal = 0, liveTotal = 0, fileCount = 0, logCount = 0, reportCount = 0;
    const feed = [];
    const events = [];
    apps.forEach(app => {
      openHigh += app.openHigh || 0;
      openTotal += app.openTotal || 0;
      fixedTotal += app.fixedTotal || 0;
      liveTotal += app.liveTotal || 0;
      fileCount += app.fileCount || 0;
      logCount += app.logCount || 0;
      reportCount += (app.agents || []).filter(agent => agent.status === 'report').length;
      (Array.isArray(app.feed) ? app.feed : []).forEach(message => {
        feed.push({ ...message, id: `${app.id}:${message.id}`, projectId: app.id, projectName: app.name });
      });
      (app.events || []).forEach(event => events.push({ ...event, text: `${app.name}: ${event.text}` }));
    });
    // Shared Team Hub notes are chat progress, so show them in Table talk in every scope.
    const hubMessages = hubTalkMessages(hubNotes);
    feed.push(...hubMessages);
    // Keep the newest events in time order, the same way single-project events arrive.
    events.sort((a, b) => (Date.parse(a.ts) || 0) - (Date.parse(b.ts) || 0));
    const updatedAt = latestTs([...apps.map(app => app.updatedAt), ...hubMessages.map(message => message.ts)]) || new Date().toISOString();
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
      liveTotal,
      updatedAt,
      agents,
      feed,
      logPath: `test-results/*/roundtable/live-log.jsonl and ${TEAM_HUB_FEED}`,
      logCount,
      tracker: combinedTracker && typeof combinedTracker === 'object' ? combinedTracker : emptyTracker(),
      events: events.slice(-12)
    };
  }


  Object.assign(RT, { renderHordeRoster, buildAllProjectsApp, withHubTalk, hubTalkMessages });
})(window.RoundTable);

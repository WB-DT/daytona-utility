// Shared Team Hub section: cross-chat notes, presence and live totals.
(function (RT) {
  'use strict';

  const { API_BASE, clockTime, formatCount, formatHours, formatMoney, hubProjectLabel, relativeTime, setAttr, setClass, setText, state, talkFilterRules } = RT;
  const isGitHubPages = /github\.io$/i.test(location.hostname || '');
  const sessionKey = 'roundtable.teamHub.sessionId';
  let initialized = false;
  let renderSignature = '';
  let posting = false;
  let memorySessionId = '';
  let els = {};

  function getTeamHubSessionId() {
    try {
      let id = localStorage.getItem(sessionKey);
      if (!id) {
        id = `chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        localStorage.setItem(sessionKey, id);
      }
      return id;
    } catch {
      if (!memorySessionId) memorySessionId = `chat-${Math.random().toString(36).slice(2, 10)}`;
      return memorySessionId;
    }
  }

  function makeNode(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderStats(stats) {
    if (!els.stats) return;
    const totals = stats?.totals || {};
    const today = stats?.today || {};
    const metrics = [
      ['work', 'Work items', value => formatCount(value)],
      ['bugFixes', 'Bug fixes', value => formatCount(value)],
      ['aiIntegrations', 'AI integrations', value => formatCount(value)],
      ['checks', 'Checks passed', value => formatCount(value)],
      ['hoursSaved', 'Hours saved', value => formatHours(value)],
      ['costSavings', 'Cost saved', value => formatMoney(value)]
    ];
    els.stats.replaceChildren();
    for (const [key, label, format] of metrics) {
      const card = makeNode('div', 'team-hub-stat');
      card.dataset.metric = key;
      card.append(
        makeNode('span', 'team-hub-stat-label', label),
        makeNode('strong', 'team-hub-stat-value', format(totals[key] || 0)),
        makeNode('span', 'team-hub-stat-sub', `Today: ${format(today[key] || 0)}`)
      );
      els.stats.append(card);
    }
  }

  function renderApps(stats) {
    if (!els.apps) return;
    const apps = Array.isArray(stats?.apps) ? stats.apps : [];
    if (!apps.length) {
      setText(els.appsNote, 'No project trackers logged yet. Daily tracker entries show here across every chat.');
      els.apps.hidden = true;
      els.apps.replaceChildren();
      return;
    }
    const chatCount = Number(stats?.conversationSavings?.count) || 0;
    setText(els.appsNote, `Live from ${apps.length} project tracker${apps.length === 1 ? '' : 's'}${chatCount ? ` plus ${chatCount} chat conversation${chatCount === 1 ? '' : 's'}` : ''} (today is ${stats.todayKey || 'today'}):`);
    els.apps.hidden = false;
    els.apps.replaceChildren();
    for (const app of apps) {
      const pill = makeNode('span', 'team-hub-app');
      pill.dataset.app = app.id || '';
      pill.append(
        makeNode('strong', '', app.name || app.id || 'Project'),
        document.createTextNode(` ${formatCount(app.totals?.work || 0)} work · ${formatCount(app.totals?.checks || 0)} checks`)
      );
      els.apps.append(pill);
    }
  }

  function sessionState(session) {
    const status = String(session.status || '').toLowerCase();
    if (session.active) return { itemClass: ' is-active', stateClass: ' is-active', label: 'Active' };
    if (status === 'waiting' || status === 'blocked') {
      return { itemClass: ' is-waiting', stateClass: ' is-waiting', label: status === 'blocked' ? 'Blocked' : 'Waiting' };
    }
    if (status === 'idle') return { itemClass: '', stateClass: '', label: 'Idle' };
    return { itemClass: '', stateClass: '', label: 'Recent' };
  }

  function syncSessionItem(item, session) {
    const state = sessionState(session);
    const nextClass = `team-hub-session${state.itemClass}`;
    if (item.className !== nextClass) item.className = nextClass;
    if (session.id) item.dataset.sessionId = session.id;
    const dot = item.querySelector('.team-hub-session-dot');
    if (dot) {
      const dotClass = `team-hub-session-dot${session.active ? ' is-active' : ''}`;
      if (dot.className !== dotClass) dot.className = dotClass;
    }
    setText(item.querySelector('.team-hub-session-label'), session.label || session.id || 'Session');
    const role = item.querySelector('.team-hub-role');
    if (role) {
      setText(role, session.role || '');
      role.hidden = !session.role;
    }
    const stateEl = item.querySelector('.team-hub-session-state');
    if (stateEl) {
      const nextState = `team-hub-session-state${state.stateClass}`;
      if (stateEl.className !== nextState) stateEl.className = nextState;
      setText(stateEl, state.label);
    }
    const hours = Number(session.hoursSaved) || 0;
    const savingsEl = item.querySelector('.team-hub-session-savings');
    if (savingsEl) {
      const hasSavings = hours > 0;
      setText(savingsEl, hasSavings ? `Saved ${formatHours(hours)} · ${formatMoney(Number(session.costSavings) || 0)}` : '');
      savingsEl.hidden = !hasSavings;
    }
    const idEl = item.querySelector('.team-hub-session-id');
    if (idEl) {
      setText(idEl, session.id ? `#${session.id}` : '');
      idEl.hidden = !session.id;
    }
    const updatedEl = item.querySelector('.team-hub-session-updated');
    if (updatedEl) {
      setText(updatedEl, session.updatedAt ? `updated ${relativeTime(session.updatedAt) || clockTime(session.updatedAt) || 'recently'}` : '');
      updatedEl.hidden = !session.updatedAt;
    }
    const meta = item.querySelector('.team-hub-session-meta');
    if (meta) meta.hidden = !session.id && !session.updatedAt && !(hours > 0);
    const summary = item.querySelector('.team-hub-session-summary');
    if (summary) {
      setText(summary, session.summary || '');
      summary.hidden = !session.summary;
    }
  }

  function sessionItem(session) {
    const state = sessionState(session);
    const item = makeNode('li', `team-hub-session${state.itemClass}`);
    if (session.id) item.dataset.sessionId = session.id;
    const top = makeNode('div', 'team-hub-session-top');
    top.append(
      makeNode('span', `team-hub-session-dot${session.active ? ' is-active' : ''}`),
      makeNode('strong', 'team-hub-session-label'),
      makeNode('span', 'team-hub-role'),
      makeNode('span', `team-hub-session-state${state.stateClass}`)
    );
    const meta = makeNode('div', 'team-hub-session-meta');
    meta.append(
      makeNode('span', 'team-hub-session-id'),
      makeNode('span', 'team-hub-session-updated'),
      makeNode('span', 'team-hub-session-savings')
    );
    const summary = makeNode('p', 'team-hub-session-summary');
    item.append(top, meta, summary);
    syncSessionItem(item, session);
    return item;
  }

  function renderSessions(sessions) {
    if (!els.sessions) return;
    const items = Array.isArray(sessions) ? sessions : [];
    setText(els.sessionCount, `${items.length} session${items.length === 1 ? '' : 's'}`);
    if (els.sessionsWrap) els.sessionsWrap.hidden = items.length === 0;
    if (els.sessionsEmpty) els.sessionsEmpty.hidden = items.length > 0;
    const structureKey = JSON.stringify(items.map(session => session.id || session.label || ''));
    if (els.sessions.dataset.structure !== structureKey) {
      els.sessions.dataset.structure = structureKey;
      const fragment = document.createDocumentFragment();
      items.forEach(session => fragment.appendChild(sessionItem(session)));
      els.sessions.replaceChildren(fragment);
      return;
    }
    // Keep the existing session items and their pulsing dots so the animation
    // does not restart when a note or tracker total changes.
    const existing = [...els.sessions.children];
    items.forEach((session, index) => {
      const item = existing[index];
      if (item) syncSessionItem(item, session);
    });
  }

  function syncProjectOptions(apps) {
    const select = els.project;
    if (!select) return;
    const options = (Array.isArray(apps) ? apps : [])
      .map(app => ({ id: String(app?.id || '').trim(), name: String(app?.name || app?.id || '').trim() }))
      .filter(item => item.id);
    const key = options.map(item => `${item.id}\u0001${item.name}`).join('\u0002');
    if (select.dataset.optionsKey === key) return;
    select.dataset.optionsKey = key;
    const current = select.value;
    const fragment = document.createDocumentFragment();
    const none = document.createElement('option');
    none.value = '';
    none.textContent = 'No project tag';
    fragment.appendChild(none);
    options.forEach(item => {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.name;
      fragment.appendChild(option);
    });
    select.replaceChildren(fragment);
    select.value = options.some(item => item.id === current) ? current : '';
  }

  function isWatcherNote(note) {
    return talkFilterRules.isRoutineWatcherNote(note);
  }

  function notePreview(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= 150) return clean;
    return `${clean.slice(0, 148).replace(/\s+\S*$/, '')}…`;
  }

  const NOTE_URL_RE = /https?:\/\/[^\s<>"']+/g;
  const HAS_NOTE_URL = /https?:\/\//;

  function trimUrl(raw) {
    let url = raw;
    let trail = '';
    const pop = () => { trail = url.slice(-1) + trail; url = url.slice(0, -1); };
    while (url && /[.,;:!?]$/.test(url)) pop();
    if (url.endsWith('…')) pop();
    while (url.endsWith(')') && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length) pop();
    return [url, trail];
  }

  function appendLinkedText(parent, text) {
    const value = String(text || '');
    let last = 0;
    value.replace(NOTE_URL_RE, (match, offset) => {
      if (offset > last) parent.append(document.createTextNode(value.slice(last, offset)));
      const [url, trail] = trimUrl(match);
      if (url) {
        const link = document.createElement('a');
        link.href = url;
        link.textContent = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = 'team-hub-note-link';
        parent.append(link);
      }
      if (trail) parent.append(document.createTextNode(trail));
      last = offset + match.length;
      return match;
    });
    if (last < value.length) parent.append(document.createTextNode(value.slice(last)));
  }

  function renderNotes(notes, total, apps = null) {
    if (!els.notes) return;
    const items = Array.isArray(notes) ? notes : [];
    const count = Number.isFinite(total) ? total : items.length;
    const limit = 12;
    // Prefer human updates over routine watcher check-ins so the newest real chat
    // text stays visible. Routine watcher logs remain in the full history and totals.
    const meaningful = items.filter(note => !isWatcherNote(note));
    const routine = items.filter(isWatcherNote);
    const visible = [...meaningful.slice(0, limit)];
    if (visible.length < limit) visible.push(...routine.slice(0, limit - visible.length));
    visible.sort((a, b) => (Date.parse(b?.ts) || 0) - (Date.parse(a?.ts) || 0));
    setText(els.noteCount, `${count} note${count === 1 ? '' : 's'}${count > visible.length ? ` · latest ${visible.length}` : ''}`);
    if (els.notesWrap) els.notesWrap.hidden = visible.length === 0;
    if (els.notesEmpty) els.notesEmpty.hidden = visible.length > 0;
    const sig = JSON.stringify(visible.map(note => [note.id, note.ts, note.from, note.role, note.session, note.project || '', note.project ? hubProjectLabel(note.project, apps || state.apps) : '', note.text]));
    if (els.notes.dataset.sig === sig) return;
    const scrollTop = els.notesWrap ? els.notesWrap.scrollTop : 0;
    els.notes.dataset.sig = sig;
    els.notes.replaceChildren();
    for (const note of visible) {
      const item = makeNode('li', `team-hub-note${isWatcherNote(note) ? ' is-watcher' : ''}`);
      if (note.id) item.dataset.noteId = note.id;
      const head = makeNode('div', 'team-hub-note-head');
      head.append(makeNode('strong', 'team-hub-note-from', note.from || 'Teammate'));
      if (note.role) head.append(makeNode('span', 'team-hub-role', note.role));
      if (note.project) head.append(makeNode('span', 'team-hub-project-tag', hubProjectLabel(note.project, apps || state.apps)));
      if (note.session) head.append(makeNode('span', 'team-hub-session-tag', `#${note.session}`));
      const time = makeNode('time', 'team-hub-note-time', relativeTime(note.ts) || clockTime(note.ts) || 'just now');
      if (note.ts) setAttr(time, 'datetime', note.ts);
      head.append(time);
      item.append(head);
      const noteText = String(note.text || '');
      if (noteText.length > 320 && !HAS_NOTE_URL.test(noteText)) {
        const more = makeNode('details', 'team-hub-note-more');
        const summary = makeNode('summary', '');
        summary.append(document.createTextNode(notePreview(noteText)), makeNode('span', 'team-hub-note-more-label', ' Show full update'));
        const full = makeNode('p', 'team-hub-note-text');
        appendLinkedText(full, noteText);
        more.append(summary, full);
        item.append(more);
      } else {
        const full = makeNode('p', 'team-hub-note-text');
        appendLinkedText(full, noteText);
        item.append(full);
      }
      els.notes.append(item);
    }
    if (scrollTop && els.notesWrap) els.notesWrap.scrollTop = scrollTop;
  }

  function updateTeamHub(payload) {
    const hub = payload && payload.teamHub;
    if (!hub || typeof hub !== 'object') return;
    const apps = Array.isArray(payload.apps) ? payload.apps : (Array.isArray(state.apps) && state.apps.length ? state.apps : (hub.stats?.apps || []));
    syncProjectOptions(apps);
    const allNotes = Array.isArray(hub.notes) ? hub.notes : [];
    const notes = Array.isArray(hub.highlights) && hub.highlights.length ? hub.highlights : allNotes;
    const nextSignature = JSON.stringify([
      hub.updatedAt || '',
      hub.noteCount || 0,
      hub.sessions || [],
      hub.stats || null,
      notes.slice(0, 12).map(note => [note.id, note.ts, note.from, note.role, note.session, note.project || '', hubProjectLabel(note.project, apps), note.text])
    ]);
    if (nextSignature === renderSignature) return;
    renderSignature = nextSignature;
    const noteCount = Number.isFinite(Number(hub.noteCount)) ? Number(hub.noteCount) : notes.length;
    const sessions = Array.isArray(hub.sessions) ? hub.sessions : [];
    const activeCount = sessions.filter(session => session.active).length;
    if (els.status) {
      setText(els.status, hub.updatedAt ? `Live · updated ${relativeTime(hub.updatedAt) || clockTime(hub.updatedAt) || 'just now'}` : 'Live');
      setClass(els.status, 'team-hub-status is-live');
    }
    if (els.sub) {
      setText(els.sub, `Shared by every chat working in this repo. ${noteCount} note${noteCount === 1 ? '' : 's'} · ${activeCount} active now · ${sessions.length} session${sessions.length === 1 ? '' : 's'} visible.`);
    }
    renderStats(hub.stats);
    renderApps(hub.stats);
    renderSessions(sessions);
    renderNotes(notes, noteCount, apps);
  }

  function showError(message) {
    if (!els.error) return;
    setText(els.error, message || '');
    els.error.hidden = !message;
  }

  async function refreshTeamHub() {
    if (isGitHubPages) return;
    try {
      const response = await fetch(`${API_BASE}/api/team-hub?t=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) return;
      updateTeamHub({ teamHub: await response.json() });
    } catch {
      // The room polling shows the offline banner; the hub keeps its last state.
    }
  }

  async function submitNote(event) {
    event.preventDefault();
    if (isGitHubPages) { showError('Posting is only available with the local server running.'); return; }
    if (posting) return;
    const from = String(els.from?.value || '').trim();
    const role = String(els.role?.value || '').trim();
    const project = String(els.project?.value || '').trim();
    const text = String(els.text?.value || '').trim();
    if (!from) {
      showError('Add a name in From so other chats know who posted.');
      els.from?.focus();
      return;
    }
    if (!text) {
      showError('Write a short update before posting.');
      els.text?.focus();
      return;
    }
    showError('');
    posting = true;
    if (els.post) {
      els.post.disabled = true;
      els.post.textContent = 'Posting…';
    }
    try {
      const response = await fetch(`${API_BASE}/api/team-hub`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'note', from, role: role || 'Teammate', ...(project ? { project } : {}), text, session: getTeamHubSessionId() })
      });
      let payload = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok) throw new Error(payload?.error || `Server returned ${response.status}`);
      if (els.text) els.text.value = '';
      if (els.project) els.project.value = '';
      if (payload?.teamHub) updateTeamHub({ teamHub: payload.teamHub });
      else await refreshTeamHub();
    } catch (error) {
      showError(`Could not post the update: ${error?.message || 'server unavailable'}. Try again when the local server is running.`);
    } finally {
      posting = false;
      if (els.post) {
        els.post.disabled = false;
        els.post.textContent = 'Post update';
      }
    }
  }

  function initTeamHub() {
    if (initialized) return;
    initialized = true;
    els = {
      root: document.getElementById('team-hub'),
      sub: document.getElementById('team-hub-sub'),
      status: document.getElementById('team-hub-status'),
      stats: document.getElementById('team-hub-stats'),
      apps: document.getElementById('team-hub-apps'),
      appsNote: document.getElementById('team-hub-apps-note'),
      sessions: document.getElementById('team-hub-sessions'),
      sessionsWrap: document.getElementById('team-hub-sessions-wrap'),
      sessionsEmpty: document.getElementById('team-hub-sessions-empty'),
      sessionCount: document.getElementById('team-hub-session-count'),
      notes: document.getElementById('team-hub-notes'),
      notesWrap: document.getElementById('team-hub-notes-wrap'),
      notesEmpty: document.getElementById('team-hub-notes-empty'),
      noteCount: document.getElementById('team-hub-note-count'),
      form: document.getElementById('team-hub-form'),
      from: document.getElementById('team-hub-from'),
      role: document.getElementById('team-hub-role'),
      project: document.getElementById('team-hub-project'),
      text: document.getElementById('team-hub-text'),
      post: document.getElementById('team-hub-post'),
      error: document.getElementById('team-hub-error')
    };
    if (!els.root) return;
    if (els.form) els.form.addEventListener('submit', submitNote);
  }

  Object.assign(RT, { initTeamHub, updateTeamHub, refreshTeamHub, getTeamHubSessionId });
})(window.RoundTable);

// Review room: seats, speech bubble, scope switching, polling, and offline handling.
(function (RT) {
  'use strict';

  const {
    AGENTS, API_BASE, ARCHIVE_PAGE, INITIAL_WINDOW, agentName, avatarSvg, buildAllProjectsApp, clamp, clockTime, publishedUrl, snapshotStatus,
    currentHubScope, emptyTracker, formatCount, hubNotesInScope, hubScopeHasMore, hubScopeTotalCount, messageAuthor, monthKeyLocal,
    reducedMotion, relativeTime, renderHordeRoster, withHubTalk, setAttr, setClass, setText, state, el, trackerFor, talkFilterRules
  } = RT;
  const isGitHubPages = /github\.io$/i.test(location.hostname || '');
  const isLocalServer = location.protocol === 'file:' || /^(127\.0\.0\.1|localhost)$/i.test(location.hostname || '');

  function buildSeats() {
    el.seats.replaceChildren();
    for (const agent of AGENTS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `seat seat--${agent.id}`;
      button.dataset.agent = agent.id;
      button.innerHTML = `
        <span class="seat-avatar" aria-hidden="true">${avatarSvg(agent.id)}</span>
        <span class="seat-label">
          <span class="seat-name"></span>
          <span class="seat-role"></span>
          <span class="seat-stat">…</span>
        </span>`;
      button.querySelector('.seat-name').textContent = agent.name;
      button.querySelector('.seat-role').textContent = agent.role;
      button.addEventListener('click', () => onSeatClick(agent.id));
      el.seats.appendChild(button);
    }
  }

  function updateSeats(app) {
    const byId = new Map((app?.agents || []).map(agent => [agent.id, agent]));
    for (const def of AGENTS) {
      const seat = el.seats.querySelector(`.seat[data-agent="${def.id}"]`);
      if (!seat) continue;
      const agent = byId.get(def.id);
      const stat = seat.querySelector('.seat-stat');
      const latestLive = agent?.latestLive || null;
      const liveFresh = typeof RT.liveUpdateFresh === 'function' && RT.liveUpdateFresh(latestLive);
      seat.classList.toggle('is-live', liveFresh);
      const liveTitle = latestLive
        ? ` Latest update (${relativeTime(latestLive.ts) || clockTime(latestLive.ts) || 'live'}): ${String(latestLive.text || '').replace(/\s+/g, ' ').slice(0, 180)}`
        : '';
      if (!agent || (agent.status === 'waiting' && !latestLive)) {
        setText(stat, 'waiting');
        setAttr(seat, 'title', `${def.name} · waiting for a local report`);
        continue;
      }
      if (agent.status === 'waiting') {
        setText(stat, liveFresh ? 'reporting' : 'reported');
        setAttr(seat, 'title', `${def.name} · live update, no local report yet.${liveTitle}`);
        continue;
      }
      const open = agent.counts?.openTotal || 0, high = agent.counts?.highOpen || 0, live = agent.counts?.live || 0;
      const statText = `${open === 0 ? 'all clear' : `${open} open`}${liveFresh ? ' · live' : ''}`;
      setText(stat, statText);
      const liveNote = live ? ` ${live} live-test note${live === 1 ? '' : 's'} (not counted as open).` : '';
      const liveStatus = liveFresh ? ' Reporting a live update.' : '';
      const countBase = open === 0 ? 'No open findings.' : `${open} open finding${open === 1 ? '' : 's'}${high ? `, ${high} high.` : '.'}`;
      const countText = `${countBase}${liveNote}${liveStatus}`;
      setAttr(seat, 'title', `${def.name} · ${countText} ${agent.summary || ''}${liveTitle}`.trim());
    }
  }

  function positionBubble() {
    if (!el.bubble.classList.contains('is-visible')) return;
    if (window.matchMedia('(max-width: 640px)').matches) return;
    const sceneRect = el.scene.getBoundingClientRect();
    const bubbleRect = el.bubble.getBoundingClientRect();
    const bw = bubbleRect.width || 240;
    const bh = bubbleRect.height || 80;
    const seat = state.bubbleAgent ? el.seats.querySelector(`.seat[data-agent="${state.bubbleAgent}"]`) : null;
    let left;
    let top;
    if (seat && seat.getClientRects().length) {
      const sr = seat.getBoundingClientRect();
      const sx = sr.left - sceneRect.left;
      const sy = sr.top - sceneRect.top;
      const cx = sx + sr.width / 2;
      const cy = sy + sr.height / 2;
      const maxLeft = Math.max(8, sceneRect.width - bw - 8);
      if (sy > sceneRect.height * 0.58) {
        // Bottom row: sit above the seat, aligned toward the outside edge.
        top = sy - bh - 10;
        if (cx > sceneRect.width * 0.6) left = sx + sr.width - bw;
        else if (cx < sceneRect.width * 0.4) left = sx;
        else left = cx - bw / 2;
      } else if (sy < sceneRect.height * 0.27) {
        // Top row: sit below the seat, aligned toward the outside edge.
        top = sy + sr.height + 10;
        if (cx > sceneRect.width * 0.6) left = sx + sr.width - bw;
        else if (cx < sceneRect.width * 0.4) left = sx;
        else left = cx - bw / 2;
      } else if (cx < sceneRect.width * 0.5) {
        // Left side seat: speak inward over the table.
        left = sx + sr.width + 10;
        top = cy - bh / 2;
      } else {
        // Right side seat: speak inward over the table.
        left = sx - bw - 10;
        top = cy - bh / 2;
      }
      left = clamp(left, 8, maxLeft);
      top = clamp(top, 8, Math.max(8, sceneRect.height - bh - 8));
    } else {
      left = Math.max(8, (sceneRect.width - bw) / 2);
      top = Math.max(8, sceneRect.height * 0.18);
    }
    const leftPx = `${Math.round(left)}px`;
    const topPx = `${Math.round(top)}px`;
    if (el.bubble.style.left !== leftPx) el.bubble.style.left = leftPx;
    if (el.bubble.style.top !== topPx) el.bubble.style.top = topPx;
  }

  function shortBubbleText(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    const watch = clean.match(/^Round-table watch\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s+UTC:\s*(.+)$/);
    if (watch) {
      const body = watch[1].replace(/\((\d+) files:[^)]*\)/g, '($1 files)');
      return body.length <= 88 ? body : `${body.slice(0, 82).replace(/\s+\S*$/, '')}…`;
    }
    if (clean.length <= 88) return clean;
    const firstSentence = clean.match(/^(.{24,86}?[.!?])(?:\s|$)/);
    if (firstSentence) return firstSentence[1];
    return `${clean.slice(0, 84).replace(/\s+\S*$/, '')}…`;
  }

  function showBubble(agentId, text, meta = '', { full = false, name = '' } = {}) {
    const display = full ? String(text || '').replace(/\s+/g, ' ').trim() : shortBubbleText(text);
    const metaText = String(meta || '').trim();
    const shownName = String(name || '').trim() || agentName(agentId);
    const changed = state.bubbleAgent !== agentId || el.bubbleName.textContent !== shownName || el.bubbleText.textContent !== display || el.bubbleMeta.textContent !== metaText;
    state.bubbleAgent = agentId;
    const agentKey = agentId || 'table';
    if (el.bubble.dataset.agent !== agentKey) el.bubble.dataset.agent = agentKey;
    setText(el.bubbleName, shownName);
    setText(el.bubbleText, display);
    setText(el.bubbleMeta, metaText);
    if (el.bubbleMeta.hidden !== !metaText) el.bubbleMeta.hidden = !metaText;
    if (!el.bubble.classList.contains('is-visible')) el.bubble.classList.add('is-visible');
    if (changed && !reducedMotion.matches) {
      el.bubble.classList.remove('is-popping');
      void el.bubble.offsetWidth;
      el.bubble.classList.add('is-popping');
    }
    positionBubble();
  }

  function sentenceSummary(agent) {
    const summary = String(agent.summary || '').replace(/\s+/g, ' ').trim();
    if (summary) return summary;
    const counts = agent.counts || {};
    const liveNote = counts.live ? ` ${counts.live} live-test note${counts.live === 1 ? '' : 's'} (not counted as open).` : '';
    if (agent.checks && agent.checks.total) {
      return `${agent.checks.passed} of ${agent.checks.total} checks passed. ${counts.openTotal || 0} open finding${(counts.openTotal || 0) === 1 ? '' : 's'}.${liveNote}`;
    }
    return `${counts.fixed || 0} fixed and ${counts.openTotal || 0} open finding${(counts.openTotal || 0) === 1 ? '' : 's'}.${liveNote}`;
  }

  function reportMeta(agent) {
    const counts = agent.counts || {};
    const checks = agent.checks;
    const parts = [];
    if (checks && checks.total) parts.push(`${checks.passed} of ${checks.total} checks`);
    parts.push(`${counts.fixed || 0} fixed`);
    parts.push(`${counts.openTotal || 0} open`);
    if (counts.live) parts.push(`${counts.live} live-test note${counts.live === 1 ? '' : 's'}`);
    if (agent.evidenceCount) parts.push(`${agent.evidenceCount} evidence item${agent.evidenceCount === 1 ? '' : 's'}`);
    return parts.join(' · ');
  }

  function updateActive(scrollActive = true) {
    el.seats.querySelectorAll('.seat').forEach(seat => seat.classList.remove('is-speaking'));
    renderHordeRoster();
    if (state.override) {
      const agentId = state.override.agent;
      const seat = el.seats.querySelector(`.seat[data-agent="${agentId}"]`);
      if (seat) seat.classList.add('is-speaking');
      const agent = state.app?.agents?.find(item => item.id === agentId);
      if (state.override.mode === 'report' && agent) {
        showBubble(agentId, sentenceSummary(agent), reportMeta(agent), { full: true });
      } else if (state.override.mode === 'report') {
        showBubble(agentId, 'Waiting for a local report from this reviewer.');
      } else {
        showBubble(agentId, state.override.text || '');
      }
      RT.updateActiveTalkItem(false);
      return;
    }
    const message = state.messages[state.activeIndex];
    if (!message) {
      el.bubble.classList.remove('is-visible');
      RT.updateActiveTalkItem(false);
      return;
    }
    const seat = el.seats.querySelector(`.seat[data-agent="${message.agent}"]`);
    if (seat) seat.classList.add('is-speaking');
    showBubble(message.agent, message.text, [message.projectName, message.role].filter(Boolean).join(' · '), { name: message.author || '' });
    RT.updateActiveTalkItem(scrollActive);
  }

  function newUpdatesLabel(count) {
    return count === 1 ? 'Show 1 new update' : `Show ${count} new updates`;
  }

  function syncNewUpdates() {
    const count = state.newIds.size;
    const hide = count === 0;
    [el.talkNew, el.talkNewBoard].forEach(button => {
      if (!button) return;
      if (!hide) setText(button, newUpdatesLabel(count));
      if (button.hidden !== hide) button.hidden = hide;
    });
  }

  function unmarkNewItem(id) {
    const item = [...el.talkList.querySelectorAll('.talk-item.is-new')].find(node => node.dataset.messageId === id);
    if (item) item.classList.remove('is-new');
  }

  function acknowledgeUpdate(id) {
    if (!state.newIds.has(id)) return;
    const next = new Set(state.newIds);
    next.delete(id);
    state.newIds = next;
    syncNewUpdates();
    unmarkNewItem(id);
  }

  function clearNewUpdates() {
    state.newIds = new Set();
    syncNewUpdates();
    el.talkList.querySelectorAll('.talk-item.is-new').forEach(item => item.classList.remove('is-new'));
  }

  function showNewestUpdate() {
    clearNewUpdates();
    state.override = null;
    if (typeof RT.resetTalkFilters === 'function') RT.resetTalkFilters(false);
    restoreUnfilteredTalkView('keep', false);
    state.activeIndex = typeof RT.firstDisplayedTalkIndex === 'function' ? RT.firstDisplayedTalkIndex(state.messages) : 0;
    if (!el.talkBoard.hidden) RT.closeStoryboard(false);
    RT.renderFeed('top');
    RT.selectMessage(state.activeIndex);
    const first = el.talkList.querySelector('.talk-item');
    if (first) first.focus({ preventScroll: true });
  }

  function selectMessage(index) {
    if (index < 0 || index >= state.messages.length) return;
    const message = state.messages[index];
    state.override = null;
    state.activeIndex = index;
    acknowledgeUpdate(message.id);
    el.liveRegion.textContent = `${messageAuthor(message)} note: ${shortBubbleText(message.text)}`;
    updateActive();
  }

  function onSeatClick(agentId) {
    const agent = state.app?.agents?.find(item => item.id === agentId);
    state.override = { agent: agentId, mode: 'report', appId: state.appId };
    if (agent) {
      el.liveRegion.textContent = `${agentName(agentId)} report: ${sentenceSummary(agent)} ${reportMeta(agent)}.`;
    } else {
      el.liveRegion.textContent = `${agentName(agentId)}: waiting for a local report from this reviewer.`;
    }
    updateActive();
  }

  function preferredAppId(apps) {
    const valid = id => id === 'all' || apps.some(app => app.id === id);
    let wanted = '';
    try { wanted = new URLSearchParams(location.search).get('app') || ''; } catch (error) { wanted = ''; }
    if (valid(wanted)) return wanted;
    try {
      const saved = localStorage.getItem('roundtable:app');
      if (valid(saved)) return saved;
    } catch (error) {}
    return 'all';
  }

  function selectAppScope(appId) {
    if (!appId || state.appId === appId) return;
    if (appId !== 'all' && !state.apps.some(app => app.id === appId)) return;
    state.appId = appId;
    state.trackerMonth = monthKeyLocal();
    state.trackerDay = '';
    try { localStorage.setItem('roundtable:app', appId); } catch (error) {}
    state.override = null;
    state.newIds = new Set();
    state.visibleCount = INITIAL_WINDOW;
    state.activeIndex = 0;
    if (typeof RT.resetTalkFilters === 'function') RT.resetTalkFilters(false);
    applyState(state.lastPayload || { apps: state.apps, tracker: state.tracker });
    updateLiveLabel();
    startPolling();
  }

  function renderAppSwitcher(apps) {
    const choices = apps.length ? [{ id: 'all', name: 'All projects' }, ...apps] : [];
    const nextKey = `${choices.map(app => `${app.id}:${app.name}`).join('|')}::${state.appId || ''}`;
    if (state.switcherKey === nextKey) return;
    state.switcherKey = nextKey;
    const active = document.activeElement;
    const focusedApp = active && active.classList && active.classList.contains('app-switch') ? active.dataset.app : '';
    el.appSwitcher.replaceChildren();
    el.appSwitcher.classList.toggle('is-multiple', choices.length > 0);
    for (const app of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'app-switch';
      button.dataset.app = app.id;
      button.textContent = app.name;
      button.setAttribute('aria-pressed', String(app.id === state.appId));
      button.addEventListener('click', () => selectAppScope(app.id));
      el.appSwitcher.appendChild(button);
    }
    if (focusedApp) {
      const buttons = [...el.appSwitcher.querySelectorAll('.app-switch')];
      const nextFocus = buttons.find(button => button.dataset.app === focusedApp)
        || buttons.find(button => button.dataset.app === state.appId)
        || buttons[0];
      if (nextFocus) nextFocus.focus({ preventScroll: true });
    }
  }

  function feedSignature(messages) {
    return (Array.isArray(messages) ? messages : []).map(message => [
      message.id, message.agent, message.author || '', message.role || '', message.session || '', message.ts || '', message.projectName || '', message.projectTag || '', message.replyTo || '', message.text, message.screenshots ? JSON.stringify(message.screenshots) : ''
    ].join(':')).join('|');
  }

  function mergeIncomingHubState(hub) {
    const incoming = (Array.isArray(hub?.notes) ? hub.notes : []).filter(note => note && note.id);
    const reportedTotal = Number(hub?.noteCount);
    const total = Number.isFinite(reportedTotal) && reportedTotal >= 0 ? reportedTotal : incoming.length;
    const previous = Array.isArray(state.hubNotes) ? state.hubNotes : [];
    const previousTotal = state.hubNotesTotal || 0;
    const previousIncoming = Array.isArray(state.hubIncomingIds) ? state.hubIncomingIds : [];
    const incomingIds = new Set(incoming.map(note => note.id));
    const removedIds = new Set();
    if (total <= previousTotal && incoming.length < previousIncoming.length) {
      previousIncoming.forEach(id => { if (!incomingIds.has(id)) removedIds.add(id); });
    }
    const historyShrank = total < previousTotal;
    const seen = new Set();
    const merged = [];
    const add = note => {
      if (!note || !note.id || seen.has(note.id) || removedIds.has(note.id)) return;
      seen.add(note.id);
      merged.push(note);
    };
    incoming.forEach(add);
    if (!historyShrank) previous.forEach(add);
    if (merged.length > total) merged.length = total;
    state.hubNotes = merged;
    if (Array.isArray(hub?.senders)) state.hubSenders = hub.senders.map(name => String(name || '').trim()).filter(Boolean);
    if (hub?.projectCounts && typeof hub.projectCounts === 'object') {
      const untagged = Math.max(0, Number(hub.projectCounts.untagged) || 0);
      const tags = (Array.isArray(hub.projectCounts.tags) ? hub.projectCounts.tags : [])
        .map(item => ({ tag: String(item?.tag || '').trim(), count: Math.max(0, Number(item?.count) || 0) }))
        .filter(item => item.tag && item.count);
      state.hubProjectCounts = { untagged, tags };
    }
    state.hubIncomingIds = [...incomingIds];
    state.hubNotesTotal = total;
    state.hubNotesHasMore = merged.length < total;
    const cursorValid = state.hubNotesCursor && merged.some(note => note.id === state.hubNotesCursor);
    if (historyShrank || !cursorValid) {
      state.hubNotesCursor = state.hubNotesHasMore ? (merged[merged.length - 1]?.id || '') : '';
    }
    if (!state.hubNotesHasMore) state.hubNotesCursor = '';
  }

  function mergeHubPage(page) {
    const pageNotes = Array.isArray(page?.notes) ? page.notes : [];
    const reportedTotal = Number(page?.noteCount);
    if (Number.isFinite(reportedTotal) && reportedTotal >= 0) state.hubNotesTotal = reportedTotal;
    if (!Array.isArray(state.hubNotes)) state.hubNotes = [];
    const seen = new Set(state.hubNotes.map(note => note.id));
    let added = 0;
    pageNotes.forEach(note => {
      if (!note || !note.id || seen.has(note.id)) return;
      seen.add(note.id);
      state.hubNotes.push(note);
      added += 1;
    });
    const hasMore = Boolean(page?.notesHasMore) && pageNotes.length > 0 && state.hubNotes.length < state.hubNotesTotal;
    state.hubNotesHasMore = hasMore;
    state.hubNotesCursor = hasMore
      ? (String(page?.nextBefore || '') || pageNotes[pageNotes.length - 1]?.id || '')
      : '';
    return added;
  }

  function fetchNextHubPage(limit) {
    if (isGitHubPages) return Promise.resolve({ loaded: 0, hasMore: false, noteCount: state.hubNotesTotal });
    if (state.hubNotesLoadPromise) return state.hubNotesLoadPromise;
    if (!state.hubNotesHasMore) return Promise.resolve({ loaded: 0, hasMore: false, noteCount: state.hubNotesTotal });
    const cursor = state.hubNotesCursor || state.hubNotes[state.hubNotes.length - 1]?.id || '';
    if (!cursor) {
      state.hubNotesHasMore = false;
      state.hubNotesCursor = '';
      return Promise.resolve({ loaded: 0, hasMore: false, noteCount: state.hubNotesTotal });
    }
    state.hubNotesLoading = true;
    state.hubNotesError = '';
    const request = (async () => {
      try {
        const response = await fetch(`${API_BASE}/api/team-hub/notes?before=${encodeURIComponent(cursor)}&limit=${encodeURIComponent(limit)}&t=${Date.now()}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Server returned ${response.status}`);
        const page = await response.json();
        const added = mergeHubPage(page);
        return { loaded: added, hasMore: state.hubNotesHasMore, noteCount: state.hubNotesTotal };
      } catch (error) {
        state.hubNotesError = String(error?.message || error || 'Could not load older notes.');
        return { loaded: 0, hasMore: state.hubNotesHasMore, noteCount: state.hubNotesTotal, error: state.hubNotesError };
      } finally {
        state.hubNotesLoading = false;
        state.hubNotesLoadPromise = null;
      }
    })();
    state.hubNotesLoadPromise = request;
    return request;
  }

  async function loadOlderHubNotes(limit = ARCHIVE_PAGE) {
    const scopeNoteCount = () => hubScopeTotalCount() ?? state.hubNotesTotal;
    if (!hubScopeHasMore()) return { loaded: 0, hasMore: false, noteCount: scopeNoteCount() };
    if (!state.appId || state.appId === 'all') return fetchNextHubPage(limit);
    const scope = currentHubScope();
    const visibleCount = () => hubNotesInScope(state.hubNotes, scope).length;
    const initialVisible = visibleCount();
    let error = '';
    for (let guard = 0; guard < 30; guard += 1) {
      const visibleAdded = visibleCount() - initialVisible;
      if (visibleAdded >= limit || !hubScopeHasMore()) break;
      const beforeCount = state.hubNotes.length;
      const result = await fetchNextHubPage(limit);
      if (result.error) {
        error = result.error;
        break;
      }
      if (!result.loaded && state.hubNotes.length === beforeCount) break;
      if (!result.hasMore) break;
    }
    return {
      loaded: visibleCount() - initialVisible,
      hasMore: hubScopeHasMore(),
      noteCount: scopeNoteCount(),
      ...(error ? { error } : {})
    };
  }

  function loadAllHubNotes() {
    if (state.hubNotesFullLoadPromise) return state.hubNotesFullLoadPromise;
    if (!state.hubNotesHasMore) return Promise.resolve({ loaded: 0, hasMore: false, noteCount: state.hubNotesTotal });
    const promise = (async () => {
      let loaded = 0;
      while (state.hubNotesHasMore) {
        const beforeCount = state.hubNotes.length;
        const result = await fetchNextHubPage(60);
        loaded += result.loaded || 0;
        if (result.error || state.hubNotes.length === beforeCount) break;
      }
      if (loaded > 0) rebuildTalkFromHubCache('keep');
      return { loaded, hasMore: state.hubNotesHasMore, noteCount: state.hubNotesTotal, error: state.hubNotesError };
    })();
    state.hubNotesFullLoadPromise = promise;
    promise.then(() => {
      if (state.hubNotesFullLoadPromise === promise) state.hubNotesFullLoadPromise = null;
    });
    return promise;
  }

  async function loadFilteredHubNotes(params = '', { before = '', limit = ARCHIVE_PAGE, signal } = {}) {
    if (isGitHubPages) return { notes: [], matchCount: 0, hasMore: false, nextBefore: '' };
    const base = typeof params === 'string' ? params.trim() : new URLSearchParams(params || {}).toString();
    const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 60) : ARCHIVE_PAGE;
    const parts = [];
    if (base) parts.push(base);
    if (before) parts.push(`before=${encodeURIComponent(before)}`);
    parts.push(`limit=${safeLimit}`);
    parts.push(`t=${Date.now()}`);
    const response = await fetch(`${API_BASE}/api/team-hub/notes?${parts.join('&')}`, {
      cache: 'no-store',
      ...(signal ? { signal } : {})
    });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    const page = await response.json();
    const rawNotes = Array.isArray(page?.notes) ? page.notes : [];
    const notes = [];
    const seen = new Set();
    rawNotes.forEach(note => {
      if (!note || !note.id || seen.has(note.id)) return;
      seen.add(note.id);
      notes.push(note);
    });
    const reportedMatchCount = Number(page?.matchCount);
    const matchCount = Number.isFinite(reportedMatchCount) && reportedMatchCount >= 0 ? reportedMatchCount : notes.length;
    const nextBefore = String(page?.nextBefore || '').trim();
    const hasMore = Boolean(page?.notesHasMore) && notes.length > 0 && Boolean(nextBefore) && nextBefore !== before;
    return {
      notes,
      matchCount,
      hasMore,
      nextBefore: hasMore ? nextBefore : ''
    };
  }

  function reconcileFilterHubCache(filters) {
    if (!state.filterViewActive || !filters) return 0;
    if (typeof RT.hubTalkMessages !== 'function' || typeof RT.messageMatchesTalkFilters !== 'function') return 0;
    const loaded = Array.isArray(state.filterHubNotes) ? state.filterHubNotes : [];
    const extraIds = new Set(Array.isArray(state.filterHubExtraIds) ? state.filterHubExtraIds : []);
    const loadedIds = new Set(loaded.map(note => note?.id).filter(Boolean));
    let newestServer = -Infinity;
    let hasServerLoaded = false;
    loaded.forEach(note => {
      if (!note?.id || extraIds.has(note.id)) return;
      hasServerLoaded = true;
      const ts = Date.parse(note.ts);
      if (Number.isFinite(ts) && ts > newestServer) newestServer = ts;
    });
    const candidates = [];
    const seen = new Set();
    (Array.isArray(state.hubNotes) ? state.hubNotes : []).forEach(note => {
      if (!note || !note.id || loadedIds.has(note.id) || seen.has(note.id)) return;
      if (hasServerLoaded) {
        const ts = Date.parse(note.ts);
        if (!Number.isFinite(ts) || ts <= newestServer) return;
      }
      seen.add(note.id);
      candidates.push(note);
    });
    if (!candidates.length) return 0;
    const messages = RT.hubTalkMessages(candidates, currentHubScope());
    const matchedIds = new Set(messages.filter(message => RT.messageMatchesTalkFilters(message, filters)).map(message => message.id));
    const additions = candidates.filter(note => matchedIds.has(`hub:${note.id}`));
    if (!additions.length) return 0;
    additions.forEach(note => {
      loadedIds.add(note.id);
      extraIds.add(note.id);
      state.filterHubNotes.push(note);
    });
    state.filterHubExtraIds = [...extraIds];
    state.filterHubMatchCount = Math.max(0, Number(state.filterHubMatchCount) || 0) + additions.length;
    return additions.length;
  }

  function filterViewHubNotes(filters) {
    if (!filters) return [];
    reconcileFilterHubCache(filters);
    const loaded = Array.isArray(state.filterHubNotes) ? state.filterHubNotes : [];
    if (!loaded.length) return [];
    if (typeof RT.messageMatchesTalkFilters !== 'function' || typeof RT.hubTalkMessages !== 'function') return loaded;
    const messages = RT.hubTalkMessages(loaded, currentHubScope());
    const matchedIds = new Set(messages.filter(message => RT.messageMatchesTalkFilters(message, filters)).map(message => message.id));
    return loaded.filter(note => matchedIds.has(`hub:${note.id}`));
  }

  function buildTalkApp(hubNotes, payload = state.lastPayload) {
    if (!state.apps.length) return null;
    if (state.appId !== 'all' && !state.apps.some(app => app.id === state.appId)) return null;
    const allScope = state.appId === 'all';
    const base = state.apps.find(item => item.id === state.appId) || state.apps[0];
    return allScope
      ? buildAllProjectsApp(state.apps, payload?.tracker ?? state.tracker, hubNotes)
      : withHubTalk(base, hubNotes);
  }

  function setTalkMessages(app) {
    const messages = RT.sortNewestFirst(Array.isArray(app.feed) ? app.feed : []);
    const previousActiveId = state.messages[state.activeIndex]?.id || '';
    const nextActiveIndex = previousActiveId ? messages.findIndex(message => message.id === previousActiveId) : -1;
    state.app = app;
    state.tracker = trackerFor(app);
    state.messages = messages;
    state.feedSignature = feedSignature(messages);
    if (nextActiveIndex >= 0) state.activeIndex = nextActiveIndex;
    else if (state.activeIndex >= messages.length) state.activeIndex = messages.length - 1;
  }

  function applyFilteredTalkPage(page, append = false) {
    const pageNotes = Array.isArray(page?.notes) ? page.notes : [];
    const existing = append && Array.isArray(state.filterHubNotes) ? state.filterHubNotes.slice() : [];
    const extraIds = new Set(!append && Array.isArray(state.filterHubExtraIds) ? state.filterHubExtraIds : []);
    const seen = new Set(existing.map(note => note?.id).filter(Boolean));
    const merged = existing.slice();
    pageNotes.forEach(note => {
      if (!note || !note.id) return;
      extraIds.delete(note.id);
      if (seen.has(note.id)) return;
      seen.add(note.id);
      merged.push(note);
    });
    state.filterHubNotes = merged;
    state.filterHubExtraIds = [...extraIds];
    // The server matchCount counts every match in the whole feed, not just the
    // pages in view. Add back the notes kept aside so the total never falls.
    let totalMatches = Math.max(0, Number(page?.matchCount) || 0);
    if (append && Array.isArray(state.filterHubExtraIds)) {
      const asideIds = new Set(state.filterHubExtraIds.map(id => String(id)));
      const inScope = hubNotesInScope(state.hubNotes, currentHubScope());
      const aside = inScope.filter(note => note && asideIds.has(`hub:${note.id}`));
      const asideMessages = typeof RT.hubTalkMessages === 'function' ? RT.hubTalkMessages(aside, currentHubScope()) : [];
      const filters = typeof RT.talkFilterState === 'function' ? RT.talkFilterState() : state.talkFilters;
      const counted = asideMessages.filter(message =>
        typeof RT.messageMatchesTalkFilters === 'function'
          ? RT.messageMatchesTalkFilters(message, filters)
          : true
      ).length;
      totalMatches += counted;
    }
    const previousCount = Number(state.filterHubMatchCount) || 0;
    state.filterHubMatchCount = append ? Math.max(previousCount, totalMatches) : totalMatches;
    state.filterHubHasMore = Boolean(page?.hasMore);
    state.filterHubNextBefore = state.filterHubHasMore ? String(page?.nextBefore || '') : '';
    state.filterViewActive = true;
    state.filterHubError = '';
    const filters = typeof RT.talkFilterState === 'function' ? RT.talkFilterState() : state.talkFilters;
    const app = buildTalkApp(filterViewHubNotes(filters));
    if (!app) return false;
    setTalkMessages(app);
    return true;
  }

  function restoreUnfilteredTalkView(mode = 'keep', render = true) {
    return rebuildTalkFromHubCache(mode, render);
  }

  function rebuildTalkFromHubCache(mode = 'keep', render = true) {
    state.filterHubNotes = [];
    state.filterHubExtraIds = [];
    state.filterHubMatchCount = 0;
    state.filterHubHasMore = false;
    state.filterHubNextBefore = '';
    state.filterViewActive = false;
    state.filterHubError = '';
    const app = buildTalkApp(state.hubNotes);
    if (!app) return false;
    setTalkMessages(app);
    if (render) {
      RT.renderFeed(mode);
      updateActive(false);
    }
    return true;
  }

  function applyState(payload, forceApp = false) {
    state.lastPayload = payload;
    const previousHubNotes = Array.isArray(state.hubNotes) ? state.hubNotes.slice() : [];
    const previousHubTotal = Number(state.hubNotesTotal) || 0;
    if (payload?.teamHub && typeof payload.teamHub === 'object') mergeIncomingHubState(payload.teamHub);
    if (typeof RT.updateTeamHub === 'function') RT.updateTeamHub(payload);
    if (typeof RT.updateFixRequests === 'function') RT.updateFixRequests(payload);
    if (typeof RT.updateWorkflows === 'function') RT.updateWorkflows(payload);
    if (typeof RT.updateWatcherInbox === 'function') RT.updateWatcherInbox(payload);
    if (!isGitHubPages && typeof payload.pollMs === 'number' && payload.pollMs > 0) state.pollMs = payload.pollMs;
    state.apps = Array.isArray(payload.apps) ? payload.apps : [];

    const activeOnEmpty = document.activeElement;
    const focusNeedsHome = Boolean(activeOnEmpty && activeOnEmpty.closest
      && activeOnEmpty.closest('#project-tracker, #horde-roster, #app-stats-card, #talk-list, #app-switcher'));
    if (!state.apps.length) {
      state.appId = null;
      renderAppSwitcher(state.apps);
      state.app = null;
      state.messages = [];
      state.feedSignature = '';
      state.override = null;
      state.newIds = new Set();
      state.visibleCount = INITIAL_WINDOW;
      state.activeIndex = -1;
      if (typeof RT.resetTalkFilters === 'function') RT.resetTalkFilters(false);
      state.tracker = emptyTracker();
      state.trackerDay = '';
      if (state.logPathShown !== '') {
        state.logPathShown = '';
        el.talkFootnote.replaceChildren('Click a note to open its before/after storyboard. Every update is appended to ');
        const code = document.createElement('code');
        code.textContent = 'roundtable/live-log.jsonl';
        el.talkFootnote.append(code, '.');
      }
      setText(el.appName, 'No review folder found');
      setText(el.appSub, 'Add reports under test-results/<app>/final-agents/');
      setText(el.roomBadge, 'No reports');
      setClass(el.roomBadge, 'room-badge is-empty');
      setText(el.roomSubtitle, 'No app folders with agent reports were found under test-results yet.');
      setText(el.tableCount, 'Waiting');
      setText(el.tableSub, 'no app folders yet');
      setText(el.watchDetail, 'no app reports found under test-results');
      setText(el.eventNote, 'No folder changes yet');
      setClass(el.eventNote, 'event-note is-idle');
      if (el.eventNote.hasAttribute('title')) el.eventNote.removeAttribute('title');
      setText(el.roomTitle, 'Six reviewers, one table');
      setText(el.pollMeta, `checked ${clockTime(payload.generatedAt) || 'now'}`);
      if (el.bubble.classList.contains('is-visible')) el.bubble.classList.remove('is-visible');
      renderHordeRoster();
      RT.renderFeed('top');
      syncNewUpdates();
      RT.renderTracker();
      RT.renderAppStats();
      if (typeof RT.updateBotCrew === 'function') RT.updateBotCrew(payload);
      if (focusNeedsHome && el.liveToggle) el.liveToggle.focus({ preventScroll: true });
      return;
    }

    if (forceApp || !state.appId || (state.appId !== 'all' && !state.apps.some(app => app.id === state.appId))) {
      state.appId = preferredAppId(state.apps);
    }
    const currentScope = currentHubScope();
    const previousScopedHubIds = new Set(hubNotesInScope(previousHubNotes, currentScope).map(note => `hub:${note.id}`));
    const currentScopedHubNotes = hubNotesInScope(state.hubNotes, currentScope);
    const currentScopedHubIds = new Set(currentScopedHubNotes.map(note => `hub:${note.id}`));
    const newHubMessageIds = [...currentScopedHubIds].filter(id => !previousScopedHubIds.has(id));
    const removedScopedHub = [...previousScopedHubIds].some(id => !currentScopedHubIds.has(id));
    const hubHistoryShrank = (Number(state.hubNotesTotal) || 0) < previousHubTotal;
    const hubFeedChanged = (Number(state.hubNotesTotal) || 0) !== previousHubTotal || newHubMessageIds.length > 0 || removedScopedHub;
    const allScope = state.appId === 'all';
    const filterActive = typeof RT.talkFiltersActive === 'function' && RT.talkFiltersActive();
    const refreshFilter = hubHistoryShrank && filterActive;
    if (refreshFilter) {
      state.filterHubNotes = [];
      state.filterHubExtraIds = [];
      state.filterHubMatchCount = 0;
      state.filterHubHasMore = false;
      state.filterHubNextBefore = '';
    }
    const filterFilters = filterActive && state.filterViewActive && typeof RT.talkFilterState === 'function' ? RT.talkFilterState() : null;
    // Keep the pages already loaded for the current filters. A new matching note
    // joins the top of the loaded pages instead of restarting the list.
    if (filterFilters) reconcileFilterHubCache(filterFilters);
    const loadedFilterNotes = filterFilters && Array.isArray(state.filterHubNotes) ? state.filterHubNotes.slice() : null;
    const app = buildTalkApp(filterFilters ? (loadedFilterNotes || filterViewHubNotes(filterFilters)) : state.hubNotes, payload);
    const appChanged = state.app !== null && state.app.id !== app.id;
    state.app = app;
    state.tracker = trackerFor(app);
    setText(el.roomTitle, allScope ? `${state.apps.length * AGENTS.length} reviewers, one table` : `${AGENTS.length} reviewers, one table`);
    renderAppSwitcher(state.apps);

    if (state.logPathShown !== (app.logPath || '')) {
      state.logPathShown = app.logPath || '';
      el.talkFootnote.replaceChildren('Click a note to open its before/after storyboard. Every update is appended to ');
      const code = document.createElement('code');
      code.textContent = app.logPath || 'roundtable/live-log.jsonl';
      el.talkFootnote.append(code, '.');
    }

    setText(el.appName, app.name);
    setText(el.appSub, allScope
      ? `${app.projectCount} projects monitored · ${formatCount(app.fileCount)} files`
      : [app.subtitle, app.build].filter(Boolean).join(' · '));
    setText(el.roomSubtitle, allScope
      ? `Combined review room and tracker for ${app.projectCount} monitored projects: ${state.apps.map(item => item.name).join(', ')}.`
      : `${app.subtitle}${app.build ? ` · build ${app.build}` : ''}`);
    if (app.openHigh > 0) {
      setText(el.roomBadge, `${app.openHigh} high open`);
      setClass(el.roomBadge, 'room-badge');
    } else if (app.openTotal > 0) {
      setText(el.roomBadge, `${app.openTotal} open`);
      setClass(el.roomBadge, 'room-badge');
    } else {
      setText(el.roomBadge, 'All clear');
      setClass(el.roomBadge, 'room-badge is-clear');
    }
    setText(el.tableCount, app.openTotal > 0 ? `${app.openTotal} open item${app.openTotal === 1 ? '' : 's'}` : 'All clear');
    const reportsIn = app.agents.filter(agent => agent.status === 'report').length;
    const liveTotal = app.liveTotal || app.agents.reduce((sum, agent) => sum + (agent.counts?.live || 0), 0);
    const liveSuffix = liveTotal ? ` · ${liveTotal} live-test note${liveTotal === 1 ? '' : 's'}` : '';
    setText(el.tableSub, (allScope
      ? `${app.projectCount} projects · ${app.reportCount} of ${app.projectCount * AGENTS.length} reports in · ${app.fixedTotal} fixed`
      : `${reportsIn} of ${AGENTS.length} reports in · ${app.fixedTotal} fixed`) + liveSuffix);

    setText(el.watchDetail, allScope
      ? `${app.projectCount} projects · ${app.fileCount} files under test-results`
      : `${app.fileCount} files in test-results/${app.id}`);
    const lastEvent = (Array.isArray(app.events) ? app.events : [])
      .reduce((newest, event) => (!newest || (Date.parse(event.ts) || 0) >= (Date.parse(newest.ts) || 0) ? event : newest), null);
    if (lastEvent) {
      setText(el.eventNote, `${lastEvent.text}${lastEvent.ts ? ` · ${relativeTime(lastEvent.ts)}` : ''}`);
      setClass(el.eventNote, 'event-note');
      setAttr(el.eventNote, 'title', lastEvent.path || lastEvent.text);
    } else {
      setText(el.eventNote, 'No folder changes since this page started watching');
      setClass(el.eventNote, 'event-note is-idle');
      if (el.eventNote.hasAttribute('title')) el.eventNote.removeAttribute('title');
    }

    updateSeats(app);
    renderHordeRoster();
    RT.renderTracker();
    RT.renderAppStats();
    if (typeof RT.updateBotCrew === 'function') RT.updateBotCrew(payload);

    const messages = RT.sortNewestFirst(Array.isArray(app.feed) ? app.feed : []);
    const nextSignature = feedSignature(messages);
    const previousMessages = state.messages;
    const previousIds = new Set(previousMessages.map(message => message.id));
    const previousActiveId = previousMessages[state.activeIndex]?.id || '';
    const changedFeed = nextSignature !== state.feedSignature || appChanged || hubFeedChanged;
    const newMessages = changedFeed && state.feedSignature && !appChanged
      ? messages.filter(message => !previousIds.has(message.id) && !talkFilterRules.isRoutineWatcherNote(message))
      : [];
    const newHubMessages = changedFeed && state.feedSignature && !appChanged
      ? newHubMessageIds.filter(id => {
          const note = currentScopedHubNotes.find(item => `hub:${item.id}` === id);
          return !talkFilterRules.isRoutineWatcherNote(note);
        })
      : [];
    if (appChanged) {
      state.newIds = new Set();
    } else if (changedFeed) {
      const knownIds = new Set([
        ...messages.map(message => message.id),
        ...currentScopedHubNotes.map(note => `hub:${note.id}`)
      ]);
      // With a filtered view on screen, the list keeps its loaded pages. The
      // badge still shows how many new updates arrived. New Team Hub matches
      // were already added to the loaded pages by reconcileFilterHubCache.
      state.newIds = new Set([...state.newIds, ...newMessages.map(message => message.id), ...newHubMessages].filter(id => knownIds.has(id)));
    }
    state.messages = messages;
    state.feedSignature = nextSignature;
    if (changedFeed) {
      if (appChanged) {
        state.override = null;
        state.visibleCount = INITIAL_WINDOW;
        state.activeIndex = messages.length
          ? (typeof RT.firstDisplayedTalkIndex === 'function' ? RT.firstDisplayedTalkIndex(messages) : 0)
          : -1;
      } else {
        const activeIndexById = previousActiveId ? messages.findIndex(message => message.id === previousActiveId) : -1;
        if (activeIndexById >= 0) state.activeIndex = activeIndexById;
        else if (state.activeIndex >= messages.length) state.activeIndex = messages.length - 1;
        if (state.activeIndex >= 0 && !filterActive) state.visibleCount = Math.min(messages.length, Math.max(state.visibleCount + newMessages.length, state.activeIndex + 1));
        if (newMessages.length || newHubMessages.length) {
          const latest = newMessages.length ? (messages[0] || newMessages[newMessages.length - 1]) : null;
          const hubNote = !latest ? currentScopedHubNotes.find(note => `hub:${note.id}` === newHubMessages[newHubMessages.length - 1]) : null;
          const author = latest ? messageAuthor(latest) : (String(hubNote?.from || '').trim() || 'Chat');
          const count = state.newIds.size;
          el.liveRegion.textContent = `${author} shared a new update. Use the ${newUpdatesLabel(count)} button to open ${count === 1 ? 'it' : 'them'}.`;
        }
      }
      const mode = appChanged || !previousMessages.length ? 'top' : 'anchor';
      RT.renderFeed(mode);
      if (!messages.length) state.activeIndex = -1;
      else if (state.activeIndex < 0) state.activeIndex = typeof RT.firstDisplayedTalkIndex === 'function' ? RT.firstDisplayedTalkIndex(messages) : 0;
      updateActive(appChanged);
    }

    if (!changedFeed) {
      if (state.override) updateActive(false);
      else RT.updateActiveTalkItem(false);
    }
    syncNewUpdates();
    setText(el.pollMeta, `updated ${relativeTime(app.updatedAt) || 'just now'}`);
    if (el.bubble.classList.contains('is-visible')) requestAnimationFrame(positionBubble);
    if (refreshFilter && typeof RT.refreshTalkFilter === 'function') RT.refreshTalkFilter();
  }

  function hideBanner() {
    if (el.banner.classList.contains('is-visible')) el.banner.classList.remove('is-visible');
    if (!el.banner.hidden) el.banner.hidden = true;
  }

  function showOfflineBanner() {
    if (!el.banner.childElementCount && !el.banner.textContent.trim()) {
      const code = document.createElement('code');
      code.textContent = 'node tools/agent-roundtable-server.mjs';
      el.banner.append('The local folder server is not answering. Run ', code, ' in the project folder. This page keeps trying.');
    }
    if (el.banner.hidden) el.banner.hidden = false;
    if (!el.banner.classList.contains('is-visible')) el.banner.classList.add('is-visible');
  }

  function setOffline(isOffline) {
    state.offline = isOffline;
    if (document.body.classList.contains('is-offline') !== isOffline) document.body.classList.toggle('is-offline', isOffline);
    if (isOffline) showOfflineBanner();
    else hideBanner();
  }

  function schedulePoll() {
    if (state.pollTimer) clearTimeout(state.pollTimer);
    if (state.paused) return;
    state.pollTimer = setTimeout(poll, state.pollMs);
  }

  function fetchPublishedState() {
    // Keep the snapshot URL stable so the browser can use raw GitHub's
    // 5-minute cache instead of fetching a fresh copy on every poll.
    return fetch(publishedUrl('state.json'), { cache: 'default' });
  }

  function fetchPublishedMeta() {
    return fetch(publishedUrl('meta.json'), { cache: 'default' });
  }

  function updateSnapshotStatus(meta) {
    if (!isGitHubPages) return;
    const status = snapshotStatus(meta);
    state.snapshotPublishedAt = status.publishedAt;
    setText(el.snapshotMeta, status.label);
    setAttr(el.snapshotMeta, 'title', status.title || '');
    setClass(el.snapshotMeta, status.stale ? 'snapshot-meta is-stale' : 'snapshot-meta');
    if (el.snapshotMeta.hidden) el.snapshotMeta.hidden = false;
    const warning = !status.publishedAt
      ? 'The snapshot publish time is unavailable. The publisher may have stopped.'
      : status.stale
        ? `The snapshot is old. ${status.label}. The publisher may have stopped.`
        : '';
    setText(el.snapshotBanner, warning);
    if (el.snapshotBanner.hidden !== !warning) el.snapshotBanner.hidden = !warning;
  }

  async function poll() {
    if (state.paused) return;
    const pollToken = ++state.pollSeq;
    try {
      let payload;
      let publishedMeta = null;
      if (isGitHubPages) {
        // Published (GitHub Pages) copy: read the snapshot from the roundtable-updates branch.
        const [pub, metaResponse] = await Promise.all([
          fetchPublishedState(),
          fetchPublishedMeta().catch(() => null),
        ]);
        if (!pub.ok) throw new Error(`Server returned ${pub.status}`);
        payload = await pub.json();
        if (metaResponse && metaResponse.ok) {
          try { publishedMeta = await metaResponse.json(); } catch {}
        }
      } else {
        const response = await fetch(`${API_BASE}/api/state?t=${Date.now()}`, { cache: 'no-store' });
        if (response.ok) {
          payload = await response.json();
        } else if (isLocalServer) {
          throw new Error(`Server returned ${response.status}`);
        } else {
          const pub = await fetchPublishedState();
          if (!pub.ok) throw new Error(`Server returned ${response.status}`);
          payload = await pub.json();
        }
      }
      if (pollToken !== state.pollSeq) return;
      setOffline(false);
      applyState(payload);
      if (isGitHubPages) updateSnapshotStatus(publishedMeta);
    } catch (error) {
      if (isLocalServer) {
        if (pollToken === state.pollSeq) setOffline(true);
      } else {
        // Last resort: try the published snapshot directly.
        try {
          const pub = await fetchPublishedState();
          if (pub.ok) {
            const payload = await pub.json();
            if (pollToken === state.pollSeq) { setOffline(false); applyState(payload); }
          } else if (pollToken === state.pollSeq) setOffline(true);
        } catch { if (pollToken === state.pollSeq) setOffline(true); }
      }
    } finally {
      schedulePoll();
    }
  }

  function startPolling() {
    if (state.pollTimer) clearTimeout(state.pollTimer);
    if (state.paused) return;
    poll();
  }

  function updateLiveLabel() {
    setAttr(el.liveToggle, 'aria-pressed', String(!state.paused));
    if (state.paused) {
      setText(el.liveLabel, 'Paused');
      setText(el.pollMeta, 'paused');
    } else {
      const seconds = state.pollMs / 1000;
      setText(el.liveLabel, `Live · every ${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)} s`);
    }
    setAttr(el.liveToggle, 'title', state.paused ? 'Resume polling local folders' : 'Pause polling local folders');
  }


  function initRoom() {
    el.liveToggle.addEventListener('click', () => {
      state.paused = !state.paused;
      updateLiveLabel();
      if (state.paused) {
        if (state.pollTimer) clearTimeout(state.pollTimer);
      } else {
        startPolling();
      }
    });
    [el.talkNew, el.talkNewBoard].forEach(button => {
      if (button) button.addEventListener('click', showNewestUpdate);
    });
    el.talkList.addEventListener('scroll', () => {
      if (typeof RT.talkFiltersActive === 'function' && RT.talkFiltersActive()) return;
      if (state.hubNotesLoading) return;
      if (state.visibleCount >= state.messages.length && !hubScopeHasMore()) return;
      const remaining = el.talkList.scrollHeight - (el.talkList.scrollTop + el.talkList.clientHeight);
      if (remaining <= 48) RT.revealOlder();
    }, { passive: true });
    window.addEventListener('resize', positionBubble);
  }

  Object.assign(RT, {
    initRoom, buildSeats, updateSeats, updateActive, selectMessage, onSeatClick,
    selectAppScope, updateLiveLabel, startPolling,
    loadOlderHubNotes, loadAllHubNotes, rebuildTalkFromHubCache,
    loadFilteredHubNotes, applyFilteredTalkPage, restoreUnfilteredTalkView
  });
})(window.RoundTable);

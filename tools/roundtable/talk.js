// Table talk: newest-first feed rendering, day dividers, reply labels, and the archive.
(function (RT) {
  'use strict';

  const {
    API_BASE, AGENT_BY_ID, ARCHIVE_PAGE, SPEAKER_NAMES, agentName, clockTime,
    dateKeyLocal, el, hubNotesInScope, hubProjectForTag, hubProjectKey, hubProjectLabel, hubProjectTagMatches, hubScopeHasMore, hubScopeTotalCount,
    messageAuthor, messageInitial, reducedMotion, setAttr, setText, state, talkFilterRules
  } = RT;
  let storyId = '';
  let storyScope = '';
  let storyOpenSeq = 0;
  let shotTrigger = null;
  const FILTER_DEFAULTS = { query: '', project: 'all', sender: 'all', type: 'all' };
  const TALK_TYPES = new Set(['all', 'fix', 'chat', 'screenshots']);
  let filtersInitialized = false;
  let projectOptionsKey = '';
  let senderOptionsKey = '';
  let lastFilterActive = false;
  let filterHistoryLoading = false;
  let filterMoreLoading = false;
  let filterMoreError = '';
  let filterRequestSeq = 0;
  let filterAbort = null;
  let customTagKeys = new Map();

  function sortNewestFirst(list) {
    const seen = new Set();
    const unique = [];
    (Array.isArray(list) ? list : []).forEach((message, order) => {
      if (!message || typeof message.text !== 'string') return;
      // The server merges same-text copies of one message. Keep every distinct
      // message id so repeated check-ins at later times stay in the feed.
      const key = message.id ? `${message.projectId || ''}|${message.id}` : '';
      if (key) {
        if (seen.has(key)) return;
        seen.add(key);
      }
      unique.push({ message, order });
    });
    const timeOf = message => {
      const value = message.ts ? Date.parse(message.ts) : NaN;
      return Number.isFinite(value) ? value : -Infinity;
    };
    unique.sort((a, b) => {
      const ta = timeOf(a.message);
      const tb = timeOf(b.message);
      if (ta === tb) return a.order - b.order;
      if (ta === -Infinity) return 1;
      if (tb === -Infinity) return -1;
      return tb - ta;
    });
    return unique.map(item => item.message);
  }

  function talkDayLabel(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const key = dateKeyLocal(date);
    const today = new Date();
    if (key === dateKeyLocal(today)) return 'Today';
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (key === dateKeyLocal(yesterday)) return 'Yesterday';
    return date.toLocaleDateString([], {
      weekday: 'long', month: 'long', day: 'numeric',
      ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {})
    });
  }

  function replyTargetName(message, messages) {
    if (!message || !message.replyTo) return '';
    const targetId = String(message.replyTo);
    const knownAgent = AGENT_BY_ID.has(targetId) || SPEAKER_NAMES[targetId];
    const targetMessage = messages.find(item => item.id === targetId || item.id.endsWith(`:${targetId}`));
    const targetAgent = targetMessage?.agent || (knownAgent ? targetId : '');
    if (!targetAgent || targetAgent === message.agent) return '';
    return agentName(targetAgent);
  }

  const isGitHubPages = /github\.io$/i.test(location.hostname || '');
  function screenshotUrl(message, src) {
    const appId = message.projectId || state.appId;
    if (!appId || appId === 'all' || !src) return '';
    const file = String(src).split('/').pop();
    if (isGitHubPages) {
      // Static copy committed under roundtable-published/media so images load online.
      return `./roundtable-published/media/${encodeURIComponent(appId)}/${encodeURIComponent(file)}?v=${storyOpenSeq}`;
    }
    return `${API_BASE}/api/media?app=${encodeURIComponent(appId)}&path=${encodeURIComponent(src)}&v=${storyOpenSeq}`;
  }

  function showStoryFrame(slot, message, shots) {
    const frame = el.talkBoard.querySelector(`.talk-frame[data-shot="${slot}"]`);
    if (!frame) return;
    const shot = shots && shots[slot];
    const img = frame.querySelector('[data-shot-img]');
    const caption = frame.querySelector('[data-shot-caption]');
    const error = frame.querySelector('[data-shot-error]');
    const openButton = frame.querySelector('[data-shot-open]');
    const zoom = frame.querySelector('.talk-frame-zoom');
    const label = slot === 'before' ? 'Before' : 'After';
    const text = shot && shot.alt ? shot.alt : `${label} the update`;
    setText(caption, text);
    const url = shot ? screenshotUrl(message, shot.src) : '';
    if (url) {
      const current = img.getAttribute('src') || '';
      if (current !== url) {
        frame.classList.remove('is-missing');
        error.hidden = true;
        error.textContent = '';
        img.setAttribute('src', url);
      } else if (frame.classList.contains('is-missing')) {
        img.hidden = true;
        openButton.disabled = true;
        zoom.hidden = true;
        return;
      }
      img.alt = text;
      img.hidden = false;
      openButton.disabled = false;
      openButton.setAttribute('aria-label', `Open full size: ${text}`);
      zoom.hidden = false;
      return;
    }
    frame.classList.remove('is-missing');
    img.removeAttribute('src');
    img.alt = '';
    img.hidden = true;
    openButton.disabled = true;
    openButton.removeAttribute('aria-label');
    zoom.hidden = true;
    error.hidden = false;
    error.textContent = shot ? `${label} screenshot is not available.` : `No ${slot} screenshot is attached.`;
  }

  function closeShotDialog() {
    if (el.shotDialog && el.shotDialog.open) el.shotDialog.close();
  }

  function openShotDialog(trigger) {
    const frame = trigger && trigger.closest ? trigger.closest('.talk-frame') : null;
    if (!frame || !el.shotDialog || frame.classList.contains('is-missing')) return;
    const img = frame.querySelector('[data-shot-img]');
    const src = img.getAttribute('src');
    if (!src || img.hidden || !img.naturalWidth) return;
    const label = frame.dataset.shot === 'before' ? 'Before' : 'After';
    shotTrigger = trigger;
    setText(el.shotDialogTitle, `${label} screenshot`);
    el.shotDialogImg.setAttribute('src', src);
    el.shotDialogImg.alt = img.alt || `${label} screenshot`;
    const caption = frame.querySelector('[data-shot-caption]').textContent || '';
    setText(el.shotDialogCaption, caption);
    el.shotDialogCaption.hidden = !caption;
    el.shotDialog.showModal();
  }

  function renderStoryboard(message, resetScroll = false) {
    if (!message) return;
    const shots = message.screenshots || {};
    setText(el.talkBoardAvatar, messageInitial(message));
    if (el.talkBoardAvatar.dataset.agent !== message.agent) el.talkBoardAvatar.dataset.agent = message.agent;
    setText(el.talkBoardBy, messageAuthor(message));
    if (el.talkBoardBy) el.talkBoardBy.title = message.session ? `Session ${message.session}` : '';
    const projectLabel = [message.projectTag ? hubProjectLabel(message.projectTag) : '', message.projectName, message.role].filter(Boolean).join(' · ');
    setText(el.talkBoardProject, projectLabel);
    el.talkBoardProject.hidden = !projectLabel;
    setText(el.talkBoardTime, message.ts ? clockTime(message.ts) : '');
    if (message.ts) el.talkBoardTime.title = new Date(message.ts).toLocaleString();
    setText(el.talkBoardText, message.text);
    showStoryFrame('before', message, shots);
    showStoryFrame('after', message, shots);
    el.talkBoardEmpty.hidden = Boolean(shots.before || shots.after);
    if (resetScroll) el.talkBoard.scrollTop = 0;
  }

  function openStoryboard(messageId) {
    const message = state.messages.find(item => item.id === messageId);
    if (!message) return;
    storyId = message.id;
    storyScope = state.appId || '';
    storyOpenSeq += 1;
    el.talkBoard.querySelectorAll('.talk-frame').forEach(frame => {
      frame.classList.remove('is-missing');
      const img = frame.querySelector('[data-shot-img]');
      if (img) img.removeAttribute('src');
    });
    renderStoryboard(message, true);
    el.talkPanel.hidden = true;
    el.talkBoard.hidden = false;
    el.talkCard.classList.add('is-storyboard');
    el.talkCard.setAttribute('aria-labelledby', 'talk-board-title');
    el.liveRegion.textContent = `Storyboard for ${messageAuthor(message)}. ${message.text}`;
    if (el.talkBoardBack) el.talkBoardBack.focus({ preventScroll: true });
  }

  function closeStoryboard(returnFocus = true) {
    if (!el.talkBoard || el.talkBoard.hidden) {
      storyId = '';
      storyScope = '';
      return;
    }
    const hadFocus = el.talkBoard.contains(document.activeElement) || Boolean(el.shotDialog && el.shotDialog.open);
    const targetId = storyId;
    storyId = '';
    storyScope = '';
    if (el.shotDialog && el.shotDialog.open) {
      shotTrigger = null;
      el.shotDialog.close();
    }
    el.talkBoard.hidden = true;
    el.talkPanel.hidden = false;
    el.talkCard.classList.remove('is-storyboard');
    el.talkCard.setAttribute('aria-labelledby', 'talk-title');
    if (!returnFocus && !hadFocus) return;
    const items = [...el.talkList.querySelectorAll('.talk-item')];
    const target = items.find(item => item.dataset.messageId === targetId) || items[0] || el.liveToggle;
    if (target) target.focus({ preventScroll: false });
  }

  function syncStoryboard() {
    if (!storyId) return;
    const message = state.messages.find(item => item.id === storyId);
    const scopeChanged = (state.appId || '') !== storyScope;
    if (!message || scopeChanged || el.talkBoard.hidden) {
      closeStoryboard(false);
      return;
    }
    renderStoryboard(message, false);
  }

  function initTalkBoard() {
    if (!el.talkBoard || !el.talkBoardBack) return;
    el.talkBoardBack.addEventListener('click', () => closeStoryboard(true));
    el.talkBoard.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || el.talkBoard.hidden) return;
      event.preventDefault();
      closeStoryboard(true);
    });
    el.talkBoard.querySelectorAll('[data-shot-open]').forEach(button => {
      button.addEventListener('click', () => openShotDialog(button));
    });
    if (el.shotDialog) {
      el.shotDialogClose.addEventListener('click', closeShotDialog);
      el.shotDialog.addEventListener('click', event => { if (event.target === el.shotDialog) closeShotDialog(); });
      el.shotDialog.addEventListener('close', () => {
        const trigger = shotTrigger;
        shotTrigger = null;
        if (trigger && !trigger.disabled && trigger.isConnected) trigger.focus({ preventScroll: false });
        else if (!el.talkBoard.hidden && el.talkBoardBack) el.talkBoardBack.focus({ preventScroll: true });
      });
    }
    el.talkBoard.querySelectorAll('.talk-frame').forEach(frame => {
      const img = frame.querySelector('[data-shot-img]');
      img.addEventListener('error', () => {
        if (!img.getAttribute('src')) return;
        img.hidden = true;
        frame.classList.add('is-missing');
        const openButton = frame.querySelector('[data-shot-open]');
        if (openButton) openButton.disabled = true;
        const zoom = frame.querySelector('.talk-frame-zoom');
        if (zoom) zoom.hidden = true;
        const error = frame.querySelector('[data-shot-error]');
        if (error) {
          error.hidden = false;
          error.textContent = `${frame.dataset.shot === 'before' ? 'Before' : 'After'} screenshot could not load. Close and reopen to try again.`;
        }
      });
    });
  }

  function talkFilterState() {
    if (!state.talkFilters || typeof state.talkFilters !== 'object') state.talkFilters = { ...FILTER_DEFAULTS };
    return state.talkFilters;
  }

  function messageProject(message) {
    const projectId = String(message?.projectId || '').trim();
    const projectName = String(message?.projectName || '').trim();
    if (projectId) return { id: projectId, name: projectName || projectId };
    if (state.app && state.app.id && state.app.id !== 'all') {
      return { id: state.app.id, name: String(state.app.name || state.app.id) };
    }
    return { id: '', name: projectName };
  }

  function senderLabel(message) {
    return String(messageAuthor(message) || '').trim() || 'Team';
  }

  function senderKey(message) {
    return talkFilterRules.normalizeKey(senderLabel(message));
  }

  function talkFiltersActive(filters = talkFilterState()) {
    return talkFilterRules.hasActiveFilters(filters);
  }

  function isRoutineWatcher(message) {
    return talkFilterRules.isRoutineWatcherNote(message);
  }

  function orderedTalkEntries(messages = state.messages) {
    const list = Array.isArray(messages) ? messages : [];
    const meaningful = [];
    const routine = [];
    list.forEach((message, index) => {
      if (!message) return;
      const entry = { message, index, routine: isRoutineWatcher(message) };
      (entry.routine ? routine : meaningful).push(entry);
    });
    return [...meaningful, ...routine];
  }

  function firstDisplayedTalkIndex(messages = state.messages) {
    const list = Array.isArray(messages) ? messages : [];
    let firstAny = -1;
    for (let index = 0; index < list.length; index += 1) {
      const message = list[index];
      if (!message) continue;
      if (firstAny < 0) firstAny = index;
      if (!isRoutineWatcher(message)) return index;
    }
    return firstAny;
  }

  function hubNotesUnloaded() {
    const scopeTotal = hubScopeTotalCount();
    if (scopeTotal !== null) return Math.max(0, scopeTotal - hubNotesInScope(state.hubNotes).length);
    const loaded = Array.isArray(state.hubNotes) ? state.hubNotes.length : 0;
    const total = Number.isFinite(Number(state.hubNotesTotal)) ? Number(state.hubNotesTotal) : loaded;
    return Math.max(0, total - loaded);
  }

  function baseAppFeedCount() {
    const apps = Array.isArray(state.apps) ? state.apps : [];
    if (state.appId && state.appId !== 'all') {
      const app = apps.find(item => item.id === state.appId);
      return app && Array.isArray(app.feed) ? app.feed.length : 0;
    }
    return apps.reduce((sum, app) => sum + (Array.isArray(app.feed) ? app.feed.length : 0), 0);
  }

  function totalTalkCount(messages = state.messages) {
    if (state.filterViewActive) {
      const scopeTotal = hubScopeTotalCount();
      const hubTotal = scopeTotal === null || scopeTotal === undefined ? (Number(state.hubNotesTotal) || 0) : scopeTotal;
      return baseAppFeedCount() + hubTotal;
    }
    const list = Array.isArray(messages) ? messages : [];
    return list.length + hubNotesUnloaded();
  }

  function archiveNeedsOlderHubNotes() {
    if (!hubScopeHasMore()) return false;
    const ordered = orderedTalkEntries(state.messages);
    return state.visibleCount + ARCHIVE_PAGE > ordered.length;
  }

  function filterNeedsOlderHubNotes(filters = talkFilterState()) {
    return filters.type !== 'screenshots';
  }

  function talkFilterMessage(message) {
    const project = messageProject(message);
    return {
      id: String(message?.id || ''),
      text: String(message?.text || ''),
      sender: senderLabel(message),
      role: String(message?.role || ''),
      kind: String(message?.kind || ''),
      source: String(message?.source || ''),
      agent: String(message?.agent || ''),
      projectId: project.id,
      projectName: project.name,
      projectTag: message?.projectTag || '',
      screenshots: message?.screenshots
    };
  }

  function messageMatchesTalkFilters(message, filters) {
    return talkFilterRules.messageMatchesFilters(talkFilterMessage(message), filters || {}, { apps: state.apps, customTagKeys });
  }

  function filteredTalkIndexes(messages = state.messages, filters = talkFilterState()) {
    const indexes = [];
    (Array.isArray(messages) ? messages : []).forEach((message, index) => {
      if (message && messageMatchesTalkFilters(message, filters)) indexes.push(index);
    });
    return indexes;
  }


  function buildProjectOptions(messages) {
    const projects = new Map();
    const customTagIds = new Map();
    customTagKeys = new Map();
    messages.forEach(message => {
      const project = messageProject(message);
      if (project.id && !projects.has(project.id)) projects.set(project.id, project.name || project.id);
    });
    if (!projects.has('team-hub') && (state.hubNotesTotal > 0 || (Array.isArray(state.hubNotes) && state.hubNotes.length > 0) || state.filterViewActive)) {
      projects.set('team-hub', 'Team Hub');
    }
    const addCustomTag = tag => {
      const clean = String(tag || '').trim();
      const key = hubProjectKey(clean);
      // Monitored project tags already use that project's filter option.
      if (!key || customTagIds.has(key) || hubProjectForTag(key)) return;
      let id = `custom:${key}`;
      let suffix = 1;
      while (projects.has(id)) {
        suffix += 1;
        id = `custom:${key}:${suffix}`;
      }
      projects.set(id, clean);
      customTagIds.set(key, id);
      customTagKeys.set(id, key);
    };
    if (!state.appId || state.appId === 'all') {
      const tagCounts = Array.isArray(state.hubProjectCounts?.tags) ? state.hubProjectCounts.tags : [];
      tagCounts.forEach(item => { if (Number(item?.count) > 0) addCustomTag(item?.tag); });
    }
    const order = new Map((state.apps || []).map((app, index) => [app.id, index]));
    order.set('team-hub', (state.apps || []).length + 1000);
    return [...projects.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => {
        const orderA = order.has(a.id) ? order.get(a.id) : 5000;
        const orderB = order.has(b.id) ? order.get(b.id) : 5000;
        return orderA - orderB || a.name.localeCompare(b.name);
      });
  }

  function buildSenderOptions(messages) {
    const senders = new Map();
    const addSender = name => {
      const label = String(name || '').trim();
      const key = label.toLowerCase();
      if (key && !senders.has(key)) senders.set(key, label);
    };
    (Array.isArray(state.hubSenders) ? state.hubSenders : []).forEach(addSender);
    messages.forEach(message => {
      const key = senderKey(message);
      if (key && !senders.has(key)) senders.set(key, senderLabel(message));
    });
    return [...senders.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  function syncFilterSelect(select, options, allLabel, selected) {
    if (!select) return;
    const fragment = document.createDocumentFragment();
    const allOption = document.createElement('option');
    allOption.value = 'all';
    allOption.textContent = allLabel;
    fragment.appendChild(allOption);
    options.forEach(item => {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.name;
      fragment.appendChild(option);
    });
    select.replaceChildren(fragment);
    select.value = selected;
  }

  function syncTalkFilters(messages) {
    if (el.talkFilters) el.talkFilters.hidden = messages.length === 0 && !talkFiltersActive();
    const filters = talkFilterState();
    const projects = buildProjectOptions(messages);
    const senders = buildSenderOptions(messages);
    if (filters.project !== 'all' && !projects.some(item => item.id === filters.project)) filters.project = 'all';
    if (filters.sender !== 'all' && !senders.some(item => item.id === filters.sender)) filters.sender = 'all';
    if (!TALK_TYPES.has(filters.type)) filters.type = 'all';
    const nextProjectKey = projects.map(item => `${item.id}\u0001${item.name}`).join('\u0002');
    if (nextProjectKey !== projectOptionsKey && el.talkFilterProject) {
      projectOptionsKey = nextProjectKey;
      syncFilterSelect(el.talkFilterProject, projects, 'All projects', filters.project);
    } else if (el.talkFilterProject && el.talkFilterProject.value !== filters.project) {
      el.talkFilterProject.value = filters.project;
    }
    const nextSenderKey = senders.map(item => `${item.id}\u0001${item.name}`).join('\u0002');
    if (nextSenderKey !== senderOptionsKey && el.talkFilterSender) {
      senderOptionsKey = nextSenderKey;
      syncFilterSelect(el.talkFilterSender, senders, 'All senders', filters.sender);
    } else if (el.talkFilterSender && el.talkFilterSender.value !== filters.sender) {
      el.talkFilterSender.value = filters.sender;
    }
    if (el.talkSearch && el.talkSearch.value !== String(filters.query || '')) el.talkSearch.value = filters.query || '';
    if (el.talkFilters) {
      el.talkFilters.querySelectorAll('[data-talk-type]').forEach(button => {
        const pressed = String(button.dataset.talkType === filters.type);
        if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
      });
    }
    return filters;
  }

  function cancelFilterRequest() {
    filterRequestSeq += 1;
    if (filterAbort) {
      try { filterAbort.abort(); } catch (error) {}
      filterAbort = null;
    }
  }

  function clearFilterViewState() {
    state.filterHubNotes = [];
    state.filterHubExtraIds = [];
    state.filterHubMatchCount = 0;
    state.filterHubHasMore = false;
    state.filterHubNextBefore = '';
    state.filterViewActive = false;
    state.filterHubError = '';
    filterMoreLoading = false;
    filterMoreError = '';
  }

  function restoreFilterView() {
    filterMoreLoading = false;
    filterMoreError = '';
    if (state.filterViewActive && typeof RT.restoreUnfilteredTalkView === 'function') {
      RT.restoreUnfilteredTalkView('keep', false);
    } else {
      clearFilterViewState();
    }
  }

  function talkServerFilterParams(filters = talkFilterState()) {
    const params = new URLSearchParams();
    const query = talkFilterRules.normalizeQuery(filters.query);
    if (query) params.set('q', query);
    if (filters.project && filters.project !== 'all') {
      const filterId = hubProjectKey(filters.project);
      const customKey = customTagKeys.get(filterId);
      if (customKey) params.set('tag', customKey);
      else params.set('project', filterId);
    }
    if (filters.sender && filters.sender !== 'all') params.set('sender', filters.sender);
    if (filters.type && filters.type !== 'all') params.set('type', filters.type);
    if (state.appId && state.appId !== 'all') params.set('scope', state.appId);
    return params.toString();
  }

  function startFilterRequest(filters) {
    cancelFilterRequest();
    filterHistoryLoading = true;
    filterMoreLoading = false;
    filterMoreError = '';
    restoreFilterView();
    const seq = filterRequestSeq;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    filterAbort = controller;
    const request = typeof RT.loadFilteredHubNotes === 'function'
      ? RT.loadFilteredHubNotes(talkServerFilterParams(filters), { ...(controller ? { signal: controller.signal } : {}), limit: ARCHIVE_PAGE })
      : Promise.resolve({ notes: [], matchCount: null, hasMore: false, nextBefore: '' });
    Promise.resolve(request).then(page => {
      if (seq !== filterRequestSeq) return;
      filterAbort = null;
      filterHistoryLoading = false;
      if (!talkFiltersActive()) {
        restoreFilterView();
        renderFeed('top');
        if (!state.override && typeof RT.updateActive === 'function') RT.updateActive(false);
        return;
      }
      if (typeof RT.applyFilteredTalkPage === 'function') RT.applyFilteredTalkPage(page, false);
      applyTalkFilterChange(true);
    }).catch(error => {
      if (seq !== filterRequestSeq) return;
      filterAbort = null;
      filterHistoryLoading = false;
      if (error && error.name === 'AbortError') return;
      restoreFilterView();
      state.filterHubError = String(error?.message || error || 'Could not load matching notes.');
      if (!talkFiltersActive()) {
        renderFeed('top');
        if (!state.override && typeof RT.updateActive === 'function') RT.updateActive(false);
        return;
      }
      applyTalkFilterChange(true);
    });
  }

  async function loadMoreFilteredNotes() {
    if (!state.filterViewActive || !state.filterHubHasMore || filterHistoryLoading || filterMoreLoading) return;
    if (typeof RT.loadFilteredHubNotes !== 'function' || typeof RT.applyFilteredTalkPage !== 'function') return;
    const filters = talkFilterState();
    if (!talkFiltersActive(filters)) return;
    const before = state.filterHubNextBefore;
    if (!before) return;
    filterMoreLoading = true;
    filterMoreError = '';
    const button = document.getElementById('talk-more');
    if (button) {
      button.setAttribute('aria-busy', 'true');
      button.textContent = 'Loading more matching notes…';
    }
    const seq = ++filterRequestSeq;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    filterAbort = controller;
    try {
      const page = await RT.loadFilteredHubNotes(talkServerFilterParams(filters), {
        ...(controller ? { signal: controller.signal } : {}),
        before,
        limit: ARCHIVE_PAGE
      });
      if (seq !== filterRequestSeq) return;
      filterAbort = null;
      filterMoreLoading = false;
      if (!talkFiltersActive()) {
        restoreFilterView();
        renderFeed('top');
        if (!state.override && typeof RT.updateActive === 'function') RT.updateActive(false);
        return;
      }
      const pageNotes = Array.isArray(page?.notes) ? page.notes : [];
      const loadedHubCount = Array.isArray(state.filterHubNotes) ? state.filterHubNotes.length : 0;
      if (!pageNotes.length && Math.max(0, Number(page?.matchCount) || 0) > loadedHubCount) {
        startFilterRequest(filters);
        renderFeed('keep');
        if (!state.override && typeof RT.updateActive === 'function') RT.updateActive(false);
        return;
      }
      const previousRendered = el.talkList.querySelectorAll('.talk-item').length;
      RT.applyFilteredTalkPage(page, true);
      const nextFilters = talkFilterState();
      const indexes = filteredTalkIndexes(state.messages, nextFilters);
      if (!state.override) {
        if (!indexes.length) state.activeIndex = -1;
        else if (!indexes.includes(state.activeIndex)) state.activeIndex = indexes[0];
      }
      renderFeed('keep');
      const itemsAfter = [...el.talkList.querySelectorAll('.talk-item')];
      const firstNew = itemsAfter[previousRendered] || null;
      if (firstNew) {
        const listRect = el.talkList.getBoundingClientRect();
        const itemRect = firstNew.getBoundingClientRect();
        if (itemRect.top < listRect.top + 6 || itemRect.bottom > listRect.bottom) {
          el.talkList.scrollTop = Math.max(0, el.talkList.scrollTop + (itemRect.top - listRect.top) - 8);
        }
        firstNew.focus({ preventScroll: true });
      }
      if (!state.override && typeof RT.updateActive === 'function') RT.updateActive(false);
    } catch (error) {
      if (seq !== filterRequestSeq) return;
      filterAbort = null;
      filterMoreLoading = false;
      if (error && error.name === 'AbortError') return;
      filterMoreError = String(error?.message || error || 'Could not load more matching notes.');
      renderFeed('keep');
      if (el.liveRegion) el.liveRegion.textContent = 'Could not load more matching notes. Check the local server and try again.';
    }
  }

  function refreshTalkFilter() {
    const filters = talkFilterState();
    if (!talkFiltersActive(filters) || !filterNeedsOlderHubNotes(filters)) return false;
    startFilterRequest(filters);
    renderFeed('keep');
    if (!state.override && typeof RT.updateActive === 'function') RT.updateActive(false);
    return true;
  }

  function applyTalkFilterChange(skipHistoryLoad = false) {
    const filters = talkFilterState();
    const active = talkFiltersActive(filters);
    if (!active) {
      cancelFilterRequest();
      filterHistoryLoading = false;
      restoreFilterView();
    } else if (!skipHistoryLoad) {
      if (filterNeedsOlderHubNotes(filters)) {
        startFilterRequest(filters);
      } else {
        cancelFilterRequest();
        filterHistoryLoading = false;
        restoreFilterView();
      }
    }
    const indexes = filteredTalkIndexes(state.messages, filters);
    if (!state.override) {
      if (!active) {
        if (lastFilterActive || state.activeIndex < 0) state.activeIndex = firstDisplayedTalkIndex(state.messages);
      } else if (!indexes.length) {
        state.activeIndex = -1;
      } else if (!indexes.includes(state.activeIndex)) {
        state.activeIndex = indexes[0];
      }
    }
    renderFeed('top');
    if (!state.override && typeof RT.updateActive === 'function') RT.updateActive(false);
  }

  function resetTalkFilters(render = false) {
    cancelFilterRequest();
    filterHistoryLoading = false;
    clearFilterViewState();
    const filters = talkFilterState();
    filters.query = FILTER_DEFAULTS.query;
    filters.project = FILTER_DEFAULTS.project;
    filters.sender = FILTER_DEFAULTS.sender;
    filters.type = FILTER_DEFAULTS.type;
    if (el.talkSearch) el.talkSearch.value = '';
    if (el.talkFilterProject) el.talkFilterProject.value = 'all';
    if (el.talkFilterSender) el.talkFilterSender.value = 'all';
    if (el.talkFilters) {
      el.talkFilters.querySelectorAll('[data-talk-type]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.talkType === 'all'));
      });
    }
    if (!render) return;
    if (typeof RT.restoreUnfilteredTalkView === 'function') RT.restoreUnfilteredTalkView('keep', false);
    if (!state.override) state.activeIndex = firstDisplayedTalkIndex(state.messages);
    renderFeed('top');
    if (!state.override && typeof RT.updateActive === 'function') RT.updateActive(false);
  }

  function clearTalkFilters() {
    resetTalkFilters(false);
    if (typeof RT.restoreUnfilteredTalkView === 'function') RT.restoreUnfilteredTalkView('keep', false);
    if (!state.override) state.activeIndex = firstDisplayedTalkIndex(state.messages);
    renderFeed('top');
    if (!state.override && typeof RT.updateActive === 'function') RT.updateActive(false);
    const target = el.talkSearch || el.liveToggle;
    if (target) target.focus({ preventScroll: true });
  }

  function initTalkFilters() {
    if (filtersInitialized) return;
    if (!el.talkSearch || !el.talkFilterProject || !el.talkFilterSender) return;
    filtersInitialized = true;
    el.talkSearch.value = talkFilterState().query || '';
    el.talkSearch.addEventListener('input', () => {
      talkFilterState().query = el.talkSearch.value;
      applyTalkFilterChange();
    });
    el.talkFilterProject.addEventListener('change', () => {
      talkFilterState().project = el.talkFilterProject.value || 'all';
      applyTalkFilterChange();
    });
    el.talkFilterSender.addEventListener('change', () => {
      talkFilterState().sender = el.talkFilterSender.value || 'all';
      applyTalkFilterChange();
    });
    if (el.talkFilters) {
      el.talkFilters.querySelectorAll('[data-talk-type]').forEach(button => {
        button.addEventListener('click', () => {
          const next = button.dataset.talkType || 'all';
          talkFilterState().type = TALK_TYPES.has(next) ? next : 'all';
          applyTalkFilterChange();
        });
      });
    }
    if (el.talkFilterClear) el.talkFilterClear.addEventListener('click', clearTalkFilters);
  }

  function renderFeed(mode = 'top') {
    let allMessages = Array.isArray(state.messages) ? state.messages : [];
    const active = document.activeElement;
    const focusedItem = active && active.closest ? active.closest('.talk-item') : null;
    const focusedMessageId = focusedItem ? focusedItem.dataset.messageId : '';
    const focusedMore = Boolean(active && active.id === 'talk-more');
    const visibleBefore = el.talkList.querySelectorAll('.talk-item').length;
    const oldTop = el.talkList.scrollTop;
    const oldHeight = el.talkList.scrollHeight;
    let anchor = null;
    if (mode === 'anchor') {
      const listRect = el.talkList.getBoundingClientRect();
      const existing = [...el.talkList.querySelectorAll('.talk-item')].find(item => item.getBoundingClientRect().bottom > listRect.top + 6);
      if (existing?.dataset.messageId) {
        anchor = {
          id: existing.dataset.messageId,
          offset: existing.getBoundingClientRect().top - listRect.top
        };
      }
    }

    let filters = syncTalkFilters(allMessages);
    let filterActive = talkFiltersActive(filters);
    if (!filterActive && state.filterViewActive && typeof RT.restoreUnfilteredTalkView === 'function') {
      RT.restoreUnfilteredTalkView('keep', false);
      allMessages = Array.isArray(state.messages) ? state.messages : [];
      filters = syncTalkFilters(allMessages);
      filterActive = talkFiltersActive(filters);
    }
    lastFilterActive = filterActive;
    const filteredIndexes = filterActive ? filteredTalkIndexes(allMessages, filters) : [];
    const orderedEntries = orderedTalkEntries(allMessages);
    const totalNotes = totalTalkCount(allMessages);
    let visibleCount = 0;
    if (!filterActive && orderedEntries.length) {
      visibleCount = Math.min(Math.max(1, state.visibleCount), orderedEntries.length);
      state.visibleCount = visibleCount;
    }
    const entries = filterActive
      ? filteredIndexes.map(index => ({ message: allMessages[index], index, routine: false }))
      : orderedEntries.slice(0, visibleCount);
    const matches = entries.length;
    let matchTotal = matches;
    if (filterActive) {
      if (state.filterViewActive) {
        const appMatches = allMessages.reduce((count, message) => (
          message && message.agent !== 'team-hub' && messageMatchesTalkFilters(message, filters) ? count + 1 : count
        ), 0);
        const hubMatches = Math.max(0, Number(state.filterHubMatchCount) || 0);
        matchTotal = Math.max(matches, appMatches + hubMatches);
      } else {
        matchTotal = matches;
      }
    }
    const noteWord = count => count === 1 ? 'note' : 'notes';
    const historyUnavailable = filterActive && !state.filterViewActive && !filterHistoryLoading && filterNeedsOlderHubNotes(filters) && (Boolean(state.filterHubError) || (hubNotesUnloaded() > 0 && Boolean(state.hubNotesError)));
    let summary = `${totalNotes} ${noteWord(totalNotes)}`;
    if (filterActive) {
      if (filterHistoryLoading) summary = `Loading matching notes… ${totalNotes} ${noteWord(totalNotes)} total.`;
      else if (historyUnavailable) summary = `Could not load matching notes. Showing ${matches} of ${allMessages.length} loaded ${noteWord(allMessages.length)}.`;
      else if (!matches) summary = `No notes match these filters. ${totalNotes} ${noteWord(totalNotes)} total.`;
      else if (matches >= matchTotal) summary = `Showing all ${matchTotal} matching ${noteWord(matchTotal)}`;
      else summary = `Showing ${matches} of ${matchTotal} matching notes`;
    }
    setText(el.talkFilterSummary, summary);
    if (el.talkFilterClear) el.talkFilterClear.hidden = !filterActive;
    setAttr(el.talkList, 'aria-label', filterActive
      ? `Filtered conversation, newest first. ${matches >= matchTotal ? `${matchTotal} matching ${noteWord(matchTotal)}` : `${matches} of ${matchTotal} matching notes`}.`
      : 'Conversation, team updates first, then routine watcher check-ins. Scroll down to open older updates.');

    const unloadedOnly = !allMessages.length && !filterActive && totalNotes > 0;
    if (!allMessages.length && !unloadedOnly && !filterActive) {
      el.talkList.replaceChildren();
      el.talkEmpty.hidden = false;
      el.talkEmpty.textContent = state.app
        ? 'No updates yet. New feed notes and live updates will appear here, newest first.'
        : 'Start the local folder server to load the team notes.';
      syncStoryboard();
      if (focusedMessageId || focusedMore) el.liveToggle.focus({ preventScroll: true });
      return;
    }
    if (!entries.length && !unloadedOnly) {
      el.talkList.replaceChildren();
      el.talkEmpty.hidden = false;
      el.talkEmpty.textContent = filterHistoryLoading
        ? 'Loading matching notes from the server…'
        : historyUnavailable
          ? 'Could not load matching notes. Check the local server and try again.'
          : 'No notes match these filters. Change the search or choose Clear filters.';
      syncStoryboard();
      if (focusedMessageId || focusedMore) {
        const fallback = el.talkSearch || el.liveToggle;
        if (fallback) fallback.focus({ preventScroll: true });
      }
      return;
    }
    el.talkEmpty.hidden = true;
    const fragment = document.createDocumentFragment();
    const firstNewId = focusedMore && entries[visibleBefore] ? entries[visibleBefore].message.id : '';
    let previousDay = '';
    let previousRoutine = false;
    entries.forEach(({ message, index, routine }, position) => {
      const dayKey = message.ts ? dateKeyLocal(new Date(message.ts)) : '';
      if (!filterActive && routine && !previousRoutine) {
        const routineDivider = document.createElement('li');
        routineDivider.className = 'talk-routine-divider';
        const routineLabel = document.createElement('span');
        routineLabel.textContent = 'Routine watcher check-ins';
        routineDivider.appendChild(routineLabel);
        fragment.appendChild(routineDivider);
        previousDay = dayKey;
      }
      previousRoutine = Boolean(routine);
      if (dayKey && dayKey !== previousDay) {
        const divider = document.createElement('li');
        divider.className = routine ? 'talk-routine-day' : 'talk-day';
        divider.dataset.day = dayKey;
        const dayLabel = document.createElement('span');
        dayLabel.textContent = talkDayLabel(message.ts);
        divider.appendChild(dayLabel);
        fragment.appendChild(divider);
        previousDay = dayKey;
      }
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'talk-item';
      button.dataset.index = String(index);
      button.dataset.messageId = message.id;
      button.dataset.agent = message.agent;
      if (message.projectId) button.dataset.app = message.projectId;
      if (isRoutineWatcher(message)) button.classList.add('is-watcher');
      if (state.newIds.has(message.id)) button.classList.add('is-new');
      const previous = position > 0 ? entries[position - 1] : null;
      if (previous && previous.index === index - 1 && previous.message.agent === message.agent && (previous.message.author || '') === (message.author || '') && (previous.message.session || '') === (message.session || '')) button.classList.add('is-followup');
      const timeLabel = message.ts ? clockTime(message.ts) : '';
      const shots = message.screenshots || {};
      const shotCount = (shots.before ? 1 : 0) + (shots.after ? 1 : 0);

      const avatar = document.createElement('span');
      avatar.className = 'talk-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = messageInitial(message);

      const body = document.createElement('span');
      const meta = document.createElement('span');
      meta.className = 'talk-meta';
      const name = document.createElement('span');
      name.className = 'talk-name';
      name.textContent = messageAuthor(message);
      if (message.session) name.title = `Session ${message.session}`;
      const time = document.createElement('span');
      time.className = 'talk-time';
      time.textContent = timeLabel;
      if (message.ts) time.title = new Date(message.ts).toLocaleString();
      meta.append(name);
      if (message.role) {
        const role = document.createElement('span');
        role.className = 'talk-role';
        role.textContent = message.role;
        meta.append(role);
      }
      if (message.projectName) {
        const project = document.createElement('span');
        project.className = 'talk-project';
        project.textContent = message.projectName;
        meta.append(project);
      }
      if (message.projectTag) {
        const projectTag = document.createElement('span');
        projectTag.className = 'talk-project-tag';
        projectTag.textContent = hubProjectLabel(message.projectTag);
        meta.append(projectTag);
      }
      meta.append(time);
      if (shotCount) {
        const badge = document.createElement('span');
        badge.className = 'talk-shots';
        badge.textContent = shotCount === 2 ? 'Before + after' : (shots.before ? 'Before' : 'After');
        meta.append(badge);
      }
      button.title = shotCount ? 'Open the before and after storyboard' : 'Open storyboard';
      button.setAttribute('aria-controls', 'talk-board');

      const text = document.createElement('span');
      text.className = 'talk-text';
      text.textContent = message.text;
      const replyName = replyTargetName(message, allMessages);
      if (replyName) {
        const reply = document.createElement('span');
        reply.className = 'talk-reply';
        reply.textContent = `Replying to ${replyName}`;
        body.append(meta, reply, text);
      } else {
        body.append(meta, text);
      }
      button.append(avatar, body);
      button.addEventListener('click', () => {
        RT.selectMessage(index);
        RT.openStoryboard(message.id);
      });
      li.appendChild(button);
      fragment.appendChild(li);
    });
    const archived = filterActive ? 0 : Math.max(0, totalNotes - entries.length);
    const archiveFailed = !filterActive && archived > 0 && Boolean(state.hubNotesError);
    const filteredRemaining = filterActive ? Math.max(0, matchTotal - matches) : 0;
    const filteredHasMore = filterActive && state.filterViewActive && state.filterHubHasMore && filteredRemaining > 0;
    const sentinel = document.createElement('li');
    sentinel.className = `talk-archive-sentinel${(archived || filteredHasMore) ? '' : ' is-end'}`;
    const note = document.createElement('span');
    note.id = 'talk-archive-note';
    note.className = 'talk-archive-note';
    note.textContent = filterActive
      ? filteredHasMore
        ? filterMoreError
          ? `Could not load more matching notes. ${filteredRemaining} matching ${noteWord(filteredRemaining)} ${filteredRemaining === 1 ? 'remains' : 'remain'}.`
          : `${filteredRemaining} more matching ${noteWord(filteredRemaining)} not loaded yet`
        : 'End of matching notes'
      : archiveFailed
        ? `Could not load older notes. ${archived} older update${archived === 1 ? '' : 's'} remain.`
        : archived
          ? `${archived} older update${archived === 1 ? '' : 's'} archived · scroll down to open`
          : 'Start of conversation';
    sentinel.appendChild(note);
    if (filteredHasMore) {
      const more = document.createElement('button');
      more.type = 'button';
      more.id = 'talk-more';
      more.className = 'talk-more';
      const nextCount = Math.max(1, Math.min(ARCHIVE_PAGE, filteredRemaining));
      more.textContent = filterMoreLoading ? 'Loading more matching notes…' : `Load ${nextCount} more matching ${noteWord(nextCount)}`;
      more.setAttribute('aria-label', filterMoreLoading ? 'Loading more matching notes' : `Load ${nextCount} more matching ${noteWord(nextCount)}`);
      if (filterMoreLoading) more.setAttribute('aria-busy', 'true');
      more.addEventListener('click', loadMoreFilteredNotes);
      sentinel.appendChild(more);
    } else if (!filterActive && archived > 0) {
      const more = document.createElement('button');
      more.type = 'button';
      more.id = 'talk-more';
      more.className = 'talk-more';
      const nextCount = Math.min(ARCHIVE_PAGE, archived);
      more.textContent = `Load ${nextCount} older update${nextCount === 1 ? '' : 's'}`;
      more.setAttribute('aria-label', `Load ${nextCount} older update${nextCount === 1 ? '' : 's'} from the archive`);
      more.addEventListener('click', revealOlder);
      sentinel.appendChild(more);
    }
    fragment.appendChild(sentinel);
    el.talkList.replaceChildren(fragment);
    if (archived > 0) {
      const needed = el.talkList.clientHeight + 40 - el.talkList.scrollHeight;
      if (needed > 0) sentinel.style.minHeight = `${Math.round(sentinel.getBoundingClientRect().height + needed)}px`;
    }
    if (mode === 'anchor') {
      const anchored = anchor
        ? [...el.talkList.querySelectorAll('.talk-item')].find(item => item.dataset.messageId === anchor.id)
        : null;
      if (anchored) {
        const listRect = el.talkList.getBoundingClientRect();
        const shift = (anchored.getBoundingClientRect().top - listRect.top) - anchor.offset;
        el.talkList.scrollTop = Math.max(0, el.talkList.scrollTop + shift);
      } else {
        el.talkList.scrollTop = oldTop + Math.max(0, el.talkList.scrollHeight - oldHeight);
      }
    } else if (mode === 'keep') el.talkList.scrollTop = oldTop;
    else el.talkList.scrollTop = 0;
    if (focusedMessageId) {
      const sameItem = [...el.talkList.querySelectorAll('.talk-item')].find(item => item.dataset.messageId === focusedMessageId);
      const fallback = sameItem || el.talkList.querySelector('.talk-item') || el.talkList.querySelector('#talk-more');
      if (fallback) fallback.focus({ preventScroll: true });
    } else if (focusedMore) {
      const moreAgain = el.talkList.querySelector('#talk-more');
      const firstNew = firstNewId ? [...el.talkList.querySelectorAll('.talk-item')].find(item => item.dataset.messageId === firstNewId) : null;
      if (moreAgain) moreAgain.focus({ preventScroll: true });
      else if (firstNew) firstNew.focus();
      else {
        const fallback = el.talkList.querySelector('.talk-item');
        if (fallback) fallback.focus({ preventScroll: true });
      }
    }
    updateActiveTalkItem(false);
  }

  async function revealOlder() {
    if (talkFiltersActive() || state.hubNotesLoading) return;
    if (archiveNeedsOlderHubNotes() && typeof RT.loadOlderHubNotes === 'function') {
      const moreBefore = el.talkList.querySelector('#talk-more');
      const moreTopBefore = moreBefore ? moreBefore.getBoundingClientRect().top : null;
      const result = await RT.loadOlderHubNotes(ARCHIVE_PAGE);
      if (!result || !result.loaded) {
        if (result?.error) el.liveRegion.textContent = 'Could not load older notes. Check the local server and try again.';
        renderFeed('keep');
        return;
      }
      state.visibleCount += ARCHIVE_PAGE;
      if (typeof RT.rebuildTalkFromHubCache === 'function') RT.rebuildTalkFromHubCache('keep');
      else renderFeed('keep');
      if (moreTopBefore !== null) {
        const moreAfter = el.talkList.querySelector('#talk-more');
        if (moreAfter) {
          const shift = moreAfter.getBoundingClientRect().top - moreTopBefore;
          if (Math.abs(shift) > 1) el.talkList.scrollTop += shift;
        }
      }
      return;
    }
    const ordered = orderedTalkEntries(state.messages);
    if (state.visibleCount >= ordered.length) return;
    state.visibleCount = Math.min(ordered.length, state.visibleCount + ARCHIVE_PAGE);
    renderFeed('keep');
  }

  function updateActiveTalkItem(scroll) {
    syncStoryboard();
    const items = [...el.talkList.querySelectorAll('.talk-item')];
    items.forEach(item => {
      const index = Number(item.dataset.index);
      const active = !state.override && index === state.activeIndex;
      if (item.classList.contains('is-active') !== active) item.classList.toggle('is-active', active);
      if (active) {
        if (item.getAttribute('aria-current') !== 'true') item.setAttribute('aria-current', 'true');
      } else if (item.hasAttribute('aria-current')) {
        item.removeAttribute('aria-current');
      }
    });
    if (!scroll || state.override) return;
    const active = el.talkList.querySelector(`.talk-item[data-index="${state.activeIndex}"]`);
    if (!active) return;
    const itemRect = active.getBoundingClientRect();
    const listRect = el.talkList.getBoundingClientRect();
    if (itemRect.top < listRect.top || itemRect.bottom > listRect.bottom) {
      el.talkList.scrollTo({
        top: Math.max(0, el.talkList.scrollTop + (itemRect.top - listRect.top) - 8),
        behavior: reducedMotion.matches ? 'auto' : 'smooth'
      });
    }
  }


  Object.assign(RT, { sortNewestFirst, orderedTalkEntries, firstDisplayedTalkIndex, renderFeed, revealOlder, updateActiveTalkItem, openStoryboard, closeStoryboard, initTalkBoard, initTalkFilters, resetTalkFilters, talkFiltersActive, talkFilterState, messageMatchesTalkFilters, refreshTalkFilter });
})(window.RoundTable);

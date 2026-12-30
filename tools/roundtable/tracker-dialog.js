// Day dialog: form fill, save and clear requests, and tracker response updates.
(function (RT) {
  'use strict';

  const {
    API_BASE, dateKeyLocal, el, emptyTracker, longDateLabel, round2, shortDateLabel, state, trackerFor
  } = RT;
  const isGitHubPages = /github\.io$/i.test(location.hostname || '');
  const { entryHasData } = RT.trackerRules;
  const { renderAppStats, renderTracker, trackerDay, trackerForApp } = RT;

  function setDayError(message) {
    el.dayError.textContent = message || '';
    el.dayError.hidden = !message;
  }

  function trackerFieldIds() {
    return ['mWork', 'mBugFixes', 'mAiIntegrations', 'mChecks', 'mHoursSaved', 'mCostSavings'];
  }

  function fillDayDialog(dateKey, appId) {
    const allScope = state.app?.scope === 'all';
    const project = state.apps.find(item => item.id === appId);
    const entry = trackerDay(dateKey, appId);
    const exists = entryHasData(entry);
    state.trackerDialogApp = appId;
    state.trackerDialogBase = trackerForApp(appId)?.days?.[dateKey]?.updatedAt || null;
    el.dayDialogTitle.textContent = exists ? 'Edit progress' : 'Log progress';
    el.dayDialogDate.textContent = allScope ? `${longDateLabel(dateKey)} · ${project?.name || appId}` : longDateLabel(dateKey);
    trackerFieldIds().forEach(id => {
      const input = document.getElementById(id);
      const value = entry[input.name];
      input.value = value ? String(value) : '';
    });
    document.getElementById('mNotes').value = entry.notes || '';
    const sourceEl = document.getElementById('day-source');
    if (sourceEl) {
      const source = entry.source || (entry.costSavings > 0 ? 'documented' : '');
      const labels = { 'count-derived': 'Count-derived (work, bugs, checks)', 'log-derived': 'Log-derived (live log span)', 'kept': 'Kept (original documented value)', 'documented': 'Documented (original tracker value)' };
      if (source && labels[source]) {
        sourceEl.textContent = `Hours source: ${labels[source]}`;
        sourceEl.hidden = false;
      } else {
        sourceEl.textContent = '';
        sourceEl.hidden = true;
      }
    }
    el.dayClear.hidden = !exists;
    el.dayClear.disabled = false;
    setDayError('');
    el.daySave.disabled = false;
    el.daySave.textContent = 'Save day';
  }

  function openDayDialog(dateKey, appId = null) {
    if (!state.app) return;
    const allScope = state.app.scope === 'all';
    let dialogAppId = state.app.id;
    if (allScope) {
      const projects = state.apps || [];
      dialogAppId = projects.some(project => project.id === appId) ? appId
        : (projects.some(project => project.id === state.trackerDialogApp) ? state.trackerDialogApp : projects[0]?.id);
      if (!dialogAppId) return;
      el.dayProject.replaceChildren();
      projects.forEach(project => {
        const option = document.createElement('option');
        option.value = project.id;
        option.textContent = project.name;
        el.dayProject.appendChild(option);
      });
      el.dayProject.value = dialogAppId;
    }
    el.dayProjectField.hidden = !allScope;
    el.dayProject.disabled = false;
    state.trackerDialogSeq += 1;
    state.trackerDialogDate = dateKey;
    fillDayDialog(dateKey, dialogAppId);
    if (!el.dayDialog.open) {
      if (typeof el.dayDialog.showModal === 'function') el.dayDialog.showModal();
      else el.dayDialog.setAttribute('open', '');
    }
    requestAnimationFrame(() => (allScope ? el.dayProject : document.getElementById('mWork'))?.focus());
  }

  function closeDayDialog() {
    if (el.dayDialog.open) {
      if (typeof el.dayDialog.close === 'function') el.dayDialog.close();
      else el.dayDialog.removeAttribute('open');
    }
    state.trackerDialogDate = null;
    state.trackerDialogApp = null;
    state.trackerDialogSeq += 1;
    state.trackerDialogBase = null;
  }

  function readDayForm() {
    const entry = { notes: String(document.getElementById('mNotes').value || '').trim() };
    const limits = { mWork: 1000000, mBugFixes: 1000000, mAiIntegrations: 1000000, mChecks: 1000000, mHoursSaved: 100000, mCostSavings: 1000000000 };
    for (const id of trackerFieldIds()) {
      const input = document.getElementById(id);
      const raw = String(input.value || '').trim();
      if (raw === '') { entry[input.name] = 0; continue; }
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) return { error: 'Use zero or a positive number for each value.' };
      if (value > limits[id]) return { error: 'One of the values is larger than this tracker allows.' };
      entry[input.name] = input.name === 'hoursSaved' || input.name === 'costSavings' ? round2(value) : Math.round(value);
    }
    if (!entryHasData(entry)) return { error: el.dayClear.hidden ? 'Add at least one value or a note before saving.' : 'Add at least one value or a note before saving. Use “Clear day” to remove a day.' };
    return { entry };
  }

  function postTracker(body) {
    if (isGitHubPages) throw new Error('Server unavailable on GitHub Pages.');
    return fetch(`${API_BASE}/api/tracker`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }).then(async response => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Server returned ${response.status}`);
      return payload;
    });
  }

  function applyTrackerResponse(payload) {
    state.pollSeq += 1;
    const nextTracker = payload && payload.tracker && typeof payload.tracker === 'object' ? payload.tracker : emptyTracker();
    const appId = String(payload?.app || state.trackerDialogApp || (state.app?.scope === 'all' ? '' : state.app?.id || '') || '');
    const applyItem = item => {
      if (!item) return;
      item.tracker = nextTracker;
      if (payload && payload.history && typeof payload.history === 'object') item.history = payload.history;
    };
    if (appId) {
      const appItem = state.apps.find(item => item.id === appId);
      applyItem(appItem);
      if (Array.isArray(state.lastPayload?.apps)) {
        const payloadItem = state.lastPayload.apps.find(item => item.id === appId);
        if (payloadItem && payloadItem !== appItem) applyItem(payloadItem);
      }
    }
    const combined = payload && payload.combinedTracker && typeof payload.combinedTracker === 'object'
      ? payload.combinedTracker
      : (state.lastPayload && state.lastPayload.tracker) || emptyTracker();
    if (state.lastPayload) state.lastPayload.tracker = combined;
    if (state.app && state.app.scope === 'all') {
      state.app.tracker = combined;
      state.tracker = combined;
    } else if (state.app) {
      state.tracker = trackerFor(state.app);
    } else {
      state.tracker = nextTracker;
    }
    renderTracker();
    renderAppStats();
    if (payload?.teamHub && typeof RT.updateTeamHub === 'function') {
      RT.updateTeamHub({ apps: state.apps, teamHub: payload.teamHub });
    }
  }

  function announceTracker(message) {
    el.trackerStatus.textContent = message;
  }

  function trackerErrorText(error) {
    const message = String(error?.message || error || '');
    if ((typeof TypeError !== 'undefined' && error instanceof TypeError) || /failed to fetch|networkerror|load failed|fetch failed|network error|aborted/i.test(message)) {
      return 'The local round-table server could not be reached. Check that it is running, then try again.';
    }
    return message || 'The tracker could not be saved. Try again.';
  }

  function restoreDayFocus(dateKey, appId) {
    requestAnimationFrame(() => {
      const button = appId
        ? el.trackerTbody.querySelector(`.day-action[data-tracker-date='${dateKey}'][data-tracker-app='${appId}']`)
        : el.trackerTbody.querySelector(`.day-action[data-tracker-date='${dateKey}']`);
      if (button && !button.disabled) button.focus();
      else if (el.trackerLog) el.trackerLog.focus();
    });
  }

  async function saveDayDialog(event) {
    if (event) event.preventDefault();
    if (!state.app || !state.trackerDialogDate || !state.trackerDialogApp || state.trackerSaving) return;
    const validation = readDayForm();
    if (validation.error) { setDayError(validation.error); return; }
    const dateKey = state.trackerDialogDate;
    const appId = state.trackerDialogApp;
    const projectName = state.apps.find(item => item.id === appId)?.name || appId;
    const allScope = state.app.scope === 'all';
    const dialogToken = state.trackerDialogSeq;
    state.trackerSaving = true;
    el.daySave.disabled = true;
    el.daySave.textContent = 'Saving…';
    el.dayProject.disabled = true;
    setDayError('');
    try {
      const payload = await postTracker({ app: appId, date: dateKey, entry: validation.entry, baseUpdatedAt: state.trackerDialogBase });
      const stillOpen = state.trackerDialogSeq === dialogToken && state.trackerDialogDate === dateKey && state.trackerDialogApp === appId;
      applyTrackerResponse(payload);
      if (stillOpen) closeDayDialog();
      announceTracker(allScope ? `Saved progress for ${shortDateLabel(dateKey)} in ${projectName}.` : `Saved progress for ${shortDateLabel(dateKey)}.`);
      if (stillOpen) restoreDayFocus(dateKey, appId);
    } catch (error) {
      const message = trackerErrorText(error);
      if (state.trackerDialogDate === dateKey && state.trackerDialogApp === appId) setDayError(message);
      else announceTracker(message);
    } finally {
      state.trackerSaving = false;
      el.daySave.disabled = false;
      el.daySave.textContent = 'Save day';
      el.dayProject.disabled = false;
    }
  }

  async function clearDayDialog() {
    if (!state.app || !state.trackerDialogDate || !state.trackerDialogApp || state.trackerSaving) return;
    const dateKey = state.trackerDialogDate;
    const appId = state.trackerDialogApp;
    const projectName = state.apps.find(item => item.id === appId)?.name || appId;
    const allScope = state.app.scope === 'all';
    const label = allScope ? `Clear all progress for ${longDateLabel(dateKey)} in ${projectName}?` : `Clear all progress for ${longDateLabel(dateKey)}?`;
    if (!window.confirm(label)) return;
    const dialogToken = state.trackerDialogSeq;
    state.trackerSaving = true;
    el.dayClear.disabled = true;
    el.daySave.disabled = true;
    el.dayProject.disabled = true;
    setDayError('');
    try {
      const payload = await postTracker({ app: appId, date: dateKey, delete: true, baseUpdatedAt: state.trackerDialogBase });
      const stillOpen = state.trackerDialogSeq === dialogToken && state.trackerDialogDate === dateKey && state.trackerDialogApp === appId;
      applyTrackerResponse(payload);
      if (stillOpen) closeDayDialog();
      announceTracker(allScope ? `Cleared progress for ${shortDateLabel(dateKey)} in ${projectName}.` : `Cleared progress for ${shortDateLabel(dateKey)}.`);
      if (stillOpen) restoreDayFocus(dateKey, appId);
    } catch (error) {
      const message = trackerErrorText(error);
      if (state.trackerDialogDate === dateKey && state.trackerDialogApp === appId) setDayError(message);
      else announceTracker(message);
    } finally {
      state.trackerSaving = false;
      el.dayClear.disabled = false;
      el.daySave.disabled = false;
      el.daySave.textContent = 'Save day';
      el.dayProject.disabled = false;
    }
  }

  function initTrackerDialog() {
    el.trackerLog.addEventListener('click', () => {
      if (!state.app) return;
      const today = dateKeyLocal();
      const dateKey = state.trackerDay || (today.startsWith(`${state.trackerMonth}-`) ? today : `${state.trackerMonth}-01`);
      openDayDialog(dateKey);
    });
    el.dayForm.addEventListener('submit', saveDayDialog);
    el.dayCancel.addEventListener('click', closeDayDialog);
    el.dayClear.addEventListener('click', clearDayDialog);
    el.dayProject.addEventListener('change', () => {
      if (state.trackerSaving || !state.trackerDialogDate || !state.trackerDialogApp) return;
      const next = el.dayProject.value;
      if (next && next !== state.trackerDialogApp) fillDayDialog(state.trackerDialogDate, next);
    });
    el.dayDialog.addEventListener('click', event => {
      if (event.target === el.dayDialog) closeDayDialog();
    });
    el.dayDialog.addEventListener('close', () => {
      if (!el.dayDialog.open) {
        state.trackerDialogDate = null;
        state.trackerDialogApp = null;
        state.trackerDialogBase = null;
      }
    });
    el.dayDialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const focusable = [...el.dayForm.querySelectorAll('input, select, textarea, button')]
        .filter(node => !node.hidden && !node.disabled && node.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !el.dayForm.contains(active)) { event.preventDefault(); last.focus(); }
      } else if (active === last || !el.dayForm.contains(active)) {
        event.preventDefault(); first.focus();
      }
    });
  }

  // Open today's tracker dialog for a project reminder. Switches scope when the
  // page is pinned to a different project.
  function openTrackerReminder(dateKey, appId = null) {
    if (!state.app || !Array.isArray(state.apps) || !state.apps.length) return;
    const today = typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : dateKeyLocal();
    const validApp = appId && state.apps.some(item => item.id === appId) ? appId : null;
    if (validApp && state.app.scope !== 'all' && state.app.id !== validApp && typeof RT.selectAppScope === 'function') {
      RT.selectAppScope(validApp);
    }
    if (state.app.scope === 'all') openDayDialog(today, validApp);
    else openDayDialog(today);
  }

  Object.assign(RT, { initTrackerDialog, openDayDialog, openTrackerReminder });
})(window.RoundTable);

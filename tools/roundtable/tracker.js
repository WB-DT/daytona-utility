// Project tracker views: month KPIs, charts, day table, and full-history stats.
(function (RT) {
  'use strict';

  const {
    API_BASE, dateKeyLocal, el, formatCount, formatHours, formatMoney, isMonthKey,
    longDateLabel, monthDayList, monthKeyLocal, monthLabel, renderActivityChart,
    renderMixChart, renderSavingsChart, round2, shiftMonth, shortDateLabel, state, trackerFor
  } = RT;
  const { entryHasData, normalizeTrackerEntry, totalsOf } = RT.trackerRules;

  function trackerForApp(appId) {
    if (appId === 'all') return state.tracker;
    const app = state.apps.find(item => item.id === appId) || (state.app && state.app.id === appId ? state.app : null);
    return trackerFor(app);
  }

  function trackerDay(dateKey, appId = state.appId) {
    const raw = trackerForApp(appId)?.days?.[dateKey];
    return normalizeTrackerEntry(raw || {});
  }

  function trackerRows(monthKey) {
    return monthDayList(monthKey).map(info => {
      const entry = trackerDay(info.key);
      return { ...info, entry, hasData: entryHasData(entry) };
    });
  }

  function trackerDetail(monthKey, dayKey) {
    const allScope = state.app?.scope === 'all';
    const monthRows = trackerRows(monthKey);
    if (!dayKey) {
      return { mode: 'month', rows: monthRows, logged: monthRows.filter(row => row.hasData).length, day: null };
    }
    const info = monthDayList(monthKey).find(item => item.key === dayKey);
    if (!info) return { mode: 'day', rows: [], logged: 0, day: null };
    if (!allScope) {
      const row = monthRows.find(item => item.key === dayKey);
      return { mode: 'day', rows: row ? [row] : [], logged: row && row.hasData ? 1 : 0, day: info };
    }
    const rows = (state.apps || []).map(project => {
      const entry = trackerDay(dayKey, project.id);
      return { ...info, entry, hasData: entryHasData(entry), projectId: project.id, projectName: project.name };
    });
    return { mode: 'day', rows, logged: rows.filter(row => row.hasData).length, day: info };
  }

  function renderKpis(totals) {
    const definitions = [
      { key: 'costSavings', label: 'Cost savings', color: '#2E7D64', value: formatMoney(totals.costSavings), sub: `${totals.daysLogged} day${totals.daysLogged === 1 ? '' : 's'} logged` },
      { key: 'hoursSaved', label: 'Hours saved', color: '#278E88', value: formatHours(totals.hoursSaved), sub: totals.hoursSaved ? 'Time saved this month' : 'No hours logged yet' },
      { key: 'work', label: 'Work items', color: '#3F8F6B', value: formatCount(totals.work), sub: 'Tasks and changes' },
      { key: 'bugFixes', label: 'Bug fixes', color: '#E4634B', value: formatCount(totals.bugFixes), sub: 'Defects fixed' },
      { key: 'aiIntegrations', label: 'AI integrations', color: '#5367C7', value: formatCount(totals.aiIntegrations), sub: 'AI features or automations' },
      { key: 'checks', label: 'Checks passed', color: '#D99A22', value: formatCount(totals.checks), sub: 'Tests and reviews' }
    ];
    el.trackerKpis.replaceChildren();
    definitions.forEach(def => {
      const card = document.createElement('div');
      card.className = 'kpi-card';
      card.dataset.metric = def.key;
      card.style.setProperty('--kpi-color', def.color);
      const label = document.createElement('span'); label.className = 'kpi-label'; label.textContent = def.label;
      const value = document.createElement('strong'); value.className = 'kpi-value'; value.textContent = def.value;
      const sub = document.createElement('span'); sub.className = 'kpi-sub'; sub.textContent = def.sub;
      card.append(label, value, sub);
      el.trackerKpis.appendChild(card);
    });
  }

  function renderDailyTable(detail, disabled) {
    el.trackerTbody.replaceChildren();
    const today = dateKeyLocal();
    const allScope = state.app?.scope === 'all';
    const formatters = {
      work: formatCount, bugFixes: formatCount, aiIntegrations: formatCount, checks: formatCount,
      hoursSaved: formatHours, costSavings: formatMoney
    };
    const columns = ['work', 'bugFixes', 'aiIntegrations', 'checks', 'hoursSaved', 'costSavings'];
    // In the current month's month view, keep logged days and days up to today.
    // Unlogged future days stay available in the day filter, but do not stretch the table.
    const currentMonth = detail.mode === 'month' && detail.rows.length && today.startsWith(`${String(detail.rows[0].key).slice(0, 7)}-`);
    const visibleRows = currentMonth ? detail.rows.filter(row => row.hasData || row.key <= today) : detail.rows;
    visibleRows.forEach(row => {
      const tr = document.createElement('tr');
      tr.dataset.date = row.key;
      if (row.projectId) tr.dataset.app = row.projectId;
      if (row.key === today) tr.classList.add('is-today');
      if (row.hasData) tr.classList.add('has-data');
      const dateCell = document.createElement('td');
      const dateWrap = document.createElement('div');
      dateWrap.className = 'day-date';
      const weekday = document.createElement('span'); weekday.className = 'day-weekday'; weekday.textContent = row.weekdayShort;
      const dayLabel = document.createElement('strong'); dayLabel.textContent = row.shortLabel;
      dateWrap.append(weekday, dayLabel);
      if (row.key === today) {
        const chip = document.createElement('span'); chip.className = 'today-chip'; chip.textContent = 'Today';
        dateWrap.append(chip);
      }
      dateCell.appendChild(dateWrap);
      if (row.projectName) {
        const project = document.createElement('span');
        project.className = 'day-project';
        project.textContent = row.projectName;
        dateCell.appendChild(project);
      }
      tr.appendChild(dateCell);
      columns.forEach(key => {
        const td = document.createElement('td');
        const value = row.entry[key];
        if (value > 0) {
          td.textContent = formatters[key](value);
          if (key === 'costSavings') td.className = 'metric-money';
        } else {
          const dash = document.createElement('span'); dash.className = 'metric-empty'; dash.textContent = '—';
          td.appendChild(dash);
        }
        tr.appendChild(td);
      });
      const noteCell = document.createElement('td');
      noteCell.className = 'note-cell';
      if (row.entry.notes) {
        const preview = document.createElement('span');
        preview.className = 'note-preview';
        preview.textContent = row.entry.notes;
        preview.title = row.entry.notes;
        noteCell.appendChild(preview);
      } else { const dash = document.createElement('span'); dash.className = 'metric-empty'; dash.textContent = '—'; noteCell.appendChild(dash); }
      tr.appendChild(noteCell);
      const actionCell = document.createElement('td');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'day-action';
      button.dataset.trackerDate = row.key;
      if (detail.mode === 'month' && allScope) {
        button.textContent = 'Detail';
        button.setAttribute('aria-label', `Show day detail for ${row.weekdayLong}, ${row.shortLabel}`);
        button.disabled = disabled;
        button.addEventListener('click', () => {
          state.trackerDay = row.key;
          renderTracker();
          requestAnimationFrame(() => {
            if (el.trackerDayFilter && !el.trackerDayFilter.disabled) el.trackerDayFilter.focus();
          });
        });
      } else {
        const rowAppId = row.projectId || state.appId || '';
        button.dataset.trackerApp = rowAppId;
        button.textContent = row.hasData ? 'Edit' : 'Log';
        button.setAttribute('aria-label', `${row.hasData ? 'Edit' : 'Log'} progress for ${row.weekdayLong}, ${row.shortLabel}${row.projectName ? ` in ${row.projectName}` : ''}`);
        button.disabled = disabled;
        button.addEventListener('click', () => RT.openDayDialog(row.key, row.projectId || null));
      }
      actionCell.appendChild(button);
      tr.appendChild(actionCell);
      el.trackerTbody.appendChild(tr);
    });
  }

  const HISTORY_KEYS = ['work', 'bugFixes', 'aiIntegrations', 'checks', 'hoursSaved', 'costSavings', 'daysLogged'];
  const HISTORY_METRICS = [
    ['work', formatCount], ['bugFixes', formatCount], ['aiIntegrations', formatCount],
    ['checks', formatCount], ['hoursSaved', formatHours], ['costSavings', formatMoney]
  ];
  const EMPTY_HISTORY = {
    daysLogged: 0, first: null, last: null,
    totals: { work: 0, bugFixes: 0, aiIntegrations: 0, checks: 0, hoursSaved: 0, costSavings: 0, daysLogged: 0 }
  };

  // History summaries come from the server's shared tracker module, so the
  // table shows the same numbers as the API and the workbook export.
  function historyFor(app) {
    const history = app && app.history && typeof app.history === 'object' ? app.history : null;
    if (!history) return EMPTY_HISTORY;
    const totals = history.totals && typeof history.totals === 'object' ? history.totals : {};
    const merged = { ...EMPTY_HISTORY.totals, ...totals };
    const daysLogged = Math.max(0, Math.round(Number(history.daysLogged ?? merged.daysLogged) || 0));
    return {
      daysLogged,
      first: typeof history.first === 'string' ? history.first : null,
      last: typeof history.last === 'string' ? history.last : null,
      totals: { ...merged, daysLogged }
    };
  }

  function formatHistoryRange(first, last) {
    if (!first) return 'No days logged';
    if (first === last) return shortDateLabel(first);
    return `${shortDateLabel(first)} – ${shortDateLabel(last)}`;
  }

  function historyLabel(count, noun, first, last) {
    const value = Math.max(0, Math.round(Number(count) || 0));
    return `${formatCount(value)} ${noun}${value === 1 ? '' : 's'} · ${formatHistoryRange(first, last)}`;
  }

  function metricCells(totals) {
    return HISTORY_METRICS.map(([key, formatter]) => {
      const td = document.createElement('td');
      td.textContent = formatter(totals[key] || 0);
      return td;
    });
  }

  function focusAppStatLink(appId) {
    if (!appId) return false;
    const link = [...el.appStatsBody.querySelectorAll('.app-stat-link')].find(button => button.dataset.app === appId);
    if (!link) return false;
    if (document.activeElement !== link) link.focus({ preventScroll: true });
    return true;
  }

  function appStatsRow(app, history) {
    const tr = document.createElement('tr');
    tr.dataset.app = app.id;
    if (state.appId === app.id) tr.className = 'is-selected';
    const appCell = document.createElement('td');
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'app-stat-link';
    link.dataset.app = app.id;
    link.textContent = app.name;
    link.setAttribute('aria-label', `Show ${app.name} tracker`);
    link.addEventListener('click', () => {
      RT.selectAppScope(app.id);
      if (state.appId === app.id) focusAppStatLink(app.id);
    });
    const range = document.createElement('span');
    range.className = 'app-stat-history';
    range.textContent = historyLabel(history.daysLogged, 'day', history.first, history.last);
    appCell.append(link, range);
    tr.append(appCell, ...metricCells(history.totals));
    return tr;
  }

  function renderAppStatsFoot(totals, first, last) {
    if (!el.appStatsFoot) return;
    const totalRow = document.createElement('tr');
    const totalHead = document.createElement('td');
    const totalName = document.createElement('strong');
    totalName.textContent = 'All projects';
    const totalRange = document.createElement('span');
    totalRange.className = 'app-stat-history';
    totalRange.textContent = historyLabel(totals.daysLogged, 'project-day', first, last);
    totalHead.append(totalName, totalRange);
    totalRow.append(totalHead, ...metricCells(totals));
    el.appStatsFoot.replaceChildren(totalRow);
  }

  function renderAppStats() {
    if (!el.appStatsCard) return;
    const apps = Array.isArray(state.apps) ? state.apps : [];
    if (!apps.length) {
      state.appStatsSignature = '';
      el.appStatsCard.hidden = true;
      el.appStatsBody.replaceChildren();
      if (el.appStatsFoot) el.appStatsFoot.replaceChildren();
      return;
    }
    el.appStatsCard.hidden = false;
    const histories = apps.map(app => ({ app, history: historyFor(app) }));
    const signature = JSON.stringify([
      state.appId,
      histories.map(({ app, history }) => [app.id, app.name, history.first, history.last, history.daysLogged, history.totals])
    ]);
    if (signature === state.appStatsSignature && el.appStatsBody.children.length) return;
    state.appStatsSignature = signature;
    const active = document.activeElement;
    const focusedApp = active && active.classList && active.classList.contains('app-stat-link') ? active.dataset.app : '';
    const totals = { work: 0, bugFixes: 0, aiIntegrations: 0, checks: 0, hoursSaved: 0, costSavings: 0, daysLogged: 0 };
    let first = '';
    let last = '';
    histories.forEach(({ history }) => {
      HISTORY_KEYS.forEach(key => { totals[key] += Number(history.totals[key]) || 0; });
      if (history.first && (!first || history.first < first)) first = history.first;
      if (history.last && (!last || history.last > last)) last = history.last;
    });
    totals.hoursSaved = round2(totals.hoursSaved);
    totals.costSavings = round2(totals.costSavings);
    totals.daysLogged = Math.round(totals.daysLogged);
    el.appStatsSub.textContent = `Full history for every project across all logged days (${formatHistoryRange(first, last)}). The month cards above follow the selected month; this table keeps the whole record.`;
    el.appStatsTotal.textContent = `${formatCount(totals.work)} work · ${formatCount(totals.bugFixes)} fixes · ${formatCount(totals.checks)} checks · ${formatHours(totals.hoursSaved)} · ${formatMoney(totals.costSavings)}`;
    const fragment = document.createDocumentFragment();
    histories.forEach(({ app, history }) => fragment.appendChild(appStatsRow(app, history)));
    el.appStatsBody.replaceChildren(fragment);
    renderAppStatsFoot(totals, first, last);
    if (focusedApp) {
      focusAppStatLink(focusedApp)
        || focusAppStatLink(state.appId)
        || focusAppStatLink(el.appStatsBody.querySelector('.app-stat-link')?.dataset.app);
    }
  }

  function renderTracker() {
    const app = state.app;
    const trackerSignature = JSON.stringify([
      state.appId, app?.scope || '', state.trackerMonth, state.trackerDay, state.tracker
    ]);
    if (trackerSignature === state.trackerRenderSignature && el.trackerKpis.children.length) return;
    state.trackerRenderSignature = trackerSignature;
    const previousFocus = document.activeElement;
    const focusedDayAction = previousFocus && previousFocus.classList && previousFocus.classList.contains('day-action')
      ? { date: previousFocus.dataset.trackerDate || '', app: previousFocus.dataset.trackerApp || '' }
      : null;
    const allScope = app?.scope === 'all';
    const monthKey = state.trackerMonth;
    el.trackerMonth.value = monthKey;
    const monthName = monthLabel(monthKey);
    const rows = trackerRows(monthKey);
    const totals = totalsOf(rows.map(row => row.entry));
    const dayOptions = monthDayList(monthKey);
    if (state.trackerDay && !dayOptions.some(info => info.key === state.trackerDay)) state.trackerDay = '';
    el.trackerDayFilter.replaceChildren();
    const allOption = document.createElement('option');
    allOption.value = '';
    allOption.textContent = 'All days';
    el.trackerDayFilter.appendChild(allOption);
    dayOptions.forEach(info => {
      const row = rows.find(item => item.key === info.key);
      const option = document.createElement('option');
      option.value = info.key;
      option.textContent = `${info.weekdayShort}, ${info.shortLabel}${row?.hasData ? ' · logged' : ''}`;
      el.trackerDayFilter.appendChild(option);
    });
    el.trackerDayFilter.value = state.trackerDay;
    const detail = trackerDetail(monthKey, state.trackerDay);
    el.trackerSub.textContent = !app
      ? 'Log work day by day, see the month build, and export the report as an Excel workbook.'
      : allScope
        ? `Combined progress for ${state.apps.length} monitored projects. Month totals include every project and refresh on each update; export all projects or pick one above.`
        : 'Log work day by day, see the month build, and export the report as an Excel workbook.';
    if (detail.mode === 'day' && detail.day) {
      el.trackerDailyTitle.textContent = `Day detail — ${detail.day.weekdayLong}, ${detail.day.shortLabel}`;
      el.trackerDailyNote.textContent = allScope
        ? `${detail.logged} of ${detail.rows.length} projects logged`
        : `${detail.logged ? 'Logged' : 'Not logged'} · ${monthName}`;
      el.trackerCaption.textContent = `Day detail for ${longDateLabel(detail.day.key)}${allScope ? ' across all projects' : ''}`;
    } else {
      el.trackerDailyTitle.textContent = `Day by day — ${monthName}`;
      const currentMonthView = dateKeyLocal().startsWith(`${monthKey}-`);
      el.trackerDailyNote.textContent = `${totals.daysLogged} of ${rows.length} days logged${currentMonthView ? ' · future days hidden' : ''}`;
      el.trackerCaption.textContent = `Daily progress for ${monthName}${allScope ? ' across all projects' : ''}`;
    }
    let hint = '';
    if (app) {
      if (detail.mode === 'day' && detail.logged === 0) {
        hint = allScope
          ? `No progress logged for ${longDateLabel(state.trackerDay)} yet. Use “Log” on a project row or “+ Log progress” to add it.`
          : `No progress logged for ${longDateLabel(state.trackerDay)} yet. Use “+ Log progress” or press “Log” on the day row.`;
      } else if (detail.mode === 'month' && totals.daysLogged === 0) {
        hint = allScope
          ? `No progress logged for ${monthName} yet across the monitored projects. Use “+ Log progress” to add a day.`
          : `No progress logged for ${monthName} yet. Use “+ Log progress” or press “Log” on any day.`;
      }
    }
    el.trackerHint.hidden = !hint;
    el.trackerHint.textContent = hint;
    if (el.trackerPath) el.trackerPath.textContent = app
      ? (allScope ? 'test-results/*/roundtable/tracker.json (one file per project)' : `test-results/${app.id}/roundtable/tracker.json`)
      : 'test-results/<app>/roundtable/tracker.json';
    const disabled = !app;
    if (app) {
      const exportScope = allScope ? 'all' : app.id;
      el.trackerExport.href = `${API_BASE}/api/export.xlsx?app=${encodeURIComponent(exportScope)}&month=${encodeURIComponent(monthKey)}`;
      el.trackerExportAll.href = `${API_BASE}/api/export.xlsx?app=${encodeURIComponent(exportScope)}&all=1`;
      el.trackerExport.title = allScope ? `Download ${monthName} for all projects as an Excel workbook` : `Download ${monthName} as an Excel workbook`;
      el.trackerExportAll.title = allScope ? 'Download all logged months for all projects as an Excel workbook' : 'Download all logged months as an Excel workbook';
      el.trackerExport.setAttribute('aria-disabled', 'false');
      el.trackerExportAll.setAttribute('aria-disabled', 'false');
      el.trackerExport.tabIndex = 0;
      el.trackerExportAll.tabIndex = 0;
    } else {
      el.trackerExport.href = '#';
      el.trackerExportAll.href = '#';
      el.trackerExport.setAttribute('aria-disabled', 'true');
      el.trackerExportAll.setAttribute('aria-disabled', 'true');
      el.trackerExport.tabIndex = -1;
      el.trackerExportAll.tabIndex = -1;
    }
    el.trackerLog.disabled = disabled;
    el.trackerPrev.disabled = disabled;
    el.trackerNext.disabled = disabled;
    el.trackerMonth.disabled = disabled;
    el.trackerThisMonth.disabled = disabled;
    el.trackerDayFilter.disabled = disabled;
    renderKpis(totals);
    renderSavingsChart(rows, totals, monthName);
    renderActivityChart(rows, totals, monthName);
    renderMixChart(totals, monthName);
    renderDailyTable(detail, disabled);
    if (focusedDayAction && focusedDayAction.date) {
      const nextButton = [...el.trackerTbody.querySelectorAll('.day-action')].find(button =>
        button.dataset.trackerDate === focusedDayAction.date
        && (!focusedDayAction.app || button.dataset.trackerApp === focusedDayAction.app));
      if (nextButton && !nextButton.disabled) {
        nextButton.focus({ preventScroll: true });
      } else {
        const fallback = (el.trackerDayFilter && !el.trackerDayFilter.disabled ? el.trackerDayFilter : null)
          || [...el.trackerTbody.querySelectorAll('.day-action')].find(button => !button.disabled)
          || el.trackerLog;
        if (fallback && !fallback.disabled) fallback.focus({ preventScroll: true });
      }
    }
  }

  function exportFileName(scope, all, monthKey) {
    return scope === 'all'
      ? `All-Projects-Tracker-${all ? 'all-months' : monthKey}.xlsx`
      : `Project-Tracker-${scope}-${all ? 'all-months' : monthKey}.xlsx`;
  }

  function announceWorkbook(message) {
    if (el.trackerStatus) el.trackerStatus.textContent = message;
  }

  // Builds the same workbook as /api/export.xlsx from the current page state,
  // so Export XLSX also works in the published GitHub Pages copy.
  function exportTrackerWorkbook(all = false) {
    const builder = window.RoundTableXlsx;
    if (!builder || typeof builder.buildAllProjectsWorkbook !== 'function' || typeof builder.buildTrackerWorkbook !== 'function') {
      announceWorkbook('The Excel workbook builder did not load. Reload the page and try again.');
      return '';
    }
    try {
      const apps = Array.isArray(state.apps) ? state.apps : [];
      const allScope = !state.appId || state.appId === 'all';
      const monthKey = state.trackerMonth;
      const generatedAt = new Date();
      let bytes;
      let scope;
      if (allScope) {
        scope = 'all';
        const projects = apps.map(app => ({
          id: app.id,
          name: app.name || app.id,
          tracker: app.tracker || { days: {} }
        }));
        const messages = apps.flatMap(app => (Array.isArray(app.feed) ? app.feed : []).map(message => ({
          ...message,
          id: `${app.id}:${message.id}`,
          app: app.id,
          projectName: app.name || app.id
        })));
        bytes = builder.buildAllProjectsWorkbook({
          projects,
          month: all ? null : monthKey,
          all,
          messages,
          generatedAt
        });
      } else {
        const app = apps.find(item => item.id === state.appId);
        if (!app) {
          announceWorkbook('Pick a project before exporting the workbook.');
          return '';
        }
        scope = app.id;
        bytes = builder.buildTrackerWorkbook({
          app: { id: app.id, name: app.name || app.id },
          tracker: app.tracker || { days: {} },
          month: all ? null : monthKey,
          all,
          messages: Array.isArray(app.feed) ? app.feed : [],
          generatedAt
        });
      }
      const filename = exportFileName(scope, all, monthKey);
      const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.rel = 'noopener';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      announceWorkbook(`Workbook downloaded: ${filename}.`);
      return filename;
    } catch (error) {
      announceWorkbook(`Could not build the Excel workbook: ${error?.message || 'unknown error'}.`);
      return '';
    }
  }

  function initTrackerControls() {
    el.trackerPrev.addEventListener('click', () => {
      state.trackerMonth = shiftMonth(state.trackerMonth, -1);
      state.trackerDay = '';
      renderTracker();
    });
    el.trackerNext.addEventListener('click', () => {
      state.trackerMonth = shiftMonth(state.trackerMonth, 1);
      state.trackerDay = '';
      renderTracker();
    });
    el.trackerThisMonth.addEventListener('click', () => {
      state.trackerMonth = monthKeyLocal();
      state.trackerDay = '';
      renderTracker();
    });
    el.trackerMonth.addEventListener('change', () => {
      const value = el.trackerMonth.value;
      if (isMonthKey(value)) {
        state.trackerMonth = value;
        state.trackerDay = '';
        renderTracker();
      } else {
        el.trackerMonth.value = state.trackerMonth;
      }
    });
    el.trackerDayFilter.addEventListener('change', () => {
      const value = el.trackerDayFilter.value;
      state.trackerDay = value && value.startsWith(`${state.trackerMonth}-`) ? value : '';
      renderTracker();
    });
    el.trackerExport.addEventListener('click', event => {
      event.preventDefault();
      if (el.trackerExport.getAttribute('aria-disabled') === 'true') return;
      exportTrackerWorkbook(false);
    });
    el.trackerExportAll.addEventListener('click', event => {
      event.preventDefault();
      if (el.trackerExportAll.getAttribute('aria-disabled') === 'true') return;
      exportTrackerWorkbook(true);
    });
  }

  Object.assign(RT, {
    initTrackerControls, renderTracker, renderAppStats, trackerForApp, trackerDay, exportTrackerWorkbook
  });
})(window.RoundTable);

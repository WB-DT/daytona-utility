/* Action Tracker — local Power BI-style report demo. Vanilla JS, no network. */
(() => {
  'use strict';

  const COLORS = ['#0f2a43', '#0e7c7b', '#2f6fed', '#d99a22', '#e4634b', '#64748b', '#5367c7', '#3e9671', '#8a4b1e'];
  const PAGE_ORDER = ['summary', 'audit', 'lifecycle', 'reps', 'org', 'upcoming', 'guide'];
  const TOUR_TEXT = {
    summary: {
      title: 'Executive Summary',
      text: 'Start with per action counts: Total Assigned, Emails Sent, Notes Saved and Actions Completed, then audit coverage, finish coverage and the upcoming three months. Action, Action Tag and Effective Action filters narrow every visual together.'
    },
    audit: {
      title: 'Audit vs Fact',
      text: 'This page reconciles the Dataverse Audit Log to the Fact Table on FactRecordID. It shows audit coverage and gaps by Action, with full counts by rep. Audit Match Rate measures the audit side; Audit Coverage measures the fact side.'
    },
    lifecycle: {
      title: 'Action Lifecycle',
      text: 'Follow Action, Action Tag and Effective Action changes from trigger to finish. It shows emails sent, notes saved, finish coverage and average days from the first to the last audit row by activity type and rep.'
    },
    reps: {
      title: 'Rep Performance',
      text: 'Compare every rep on total assigned, emails sent, notes saved, completed actions, audit coverage, finish coverage and cycle time. The scatter plot puts audit coverage against finish coverage so reps with weak tracking stand out.'
    },
    org: {
      title: 'Org Rollup',
      text: 'Roll total assigned, emails sent, notes saved and completed actions up by Department, Manager and SR Manager using the rep hierarchy. Find a team that trails, then open Rep Performance for the people behind the gap.'
    },
    upcoming: {
      title: 'Upcoming 3 Months',
      text: 'Look forward with the upcoming 3 Month Only Fact Table. It holds actions due from the start of this month through the next two months, with upcoming total assigned, emails sent, notes saved and audit coverage.'
    },
    guide: {
      title: 'How to Use',
      text: 'This page is the handover guide: what each page answers, exact metric definitions, model tables and refresh steps. Use Start demo tour to walk through the report in order.'
    }
  };

  const state = {
    data: null,
    orgByRep: new Map(),
    factById: new Map(),
    auditFactIds: new Set(),
    auditsByFact: new Map(),
    filters: { department: '', srManager: '', manager: '', action: '', actionTag: '', effectiveAction: '', activityType: '' },
    currentPage: 'summary',
    tables: new Map(),
    search: { auditTableSearch: '', repTableSearch: '' },
    tour: { active: false, index: 0 },
    lastTourTrigger: null,
    view: null
  };

  const byId = id => document.getElementById(id);
  const fmtInt = n => Math.round(Number(n) || 0).toLocaleString('en-US');
  const fmtPct = n => {
    if (n == null || !Number.isFinite(Number(n))) return '–';
    return `${(Number(n) * 100).toFixed(1)}%`;
  };
  const fmtDays = n => (n == null || !Number.isFinite(Number(n)) ? '–' : `${Number(n).toFixed(1)} d`);
  const fmtPctRaw = n => fmtPct(n);
  const pct = (part, total) => (total > 0 ? part / total : 0);

  function orgFor(rep) {
    return state.orgByRep.get(rep) || { Rep: rep, Manager: 'Unassigned', 'SR Manager': 'Unassigned', Department: 'Unassigned' };
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svgEl(tag, attrs = {}, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function clear(node) { if (node) node.replaceChildren(); }

  function dayDiff(a, b) {
    const t1 = Date.parse(a);
    const t2 = Date.parse(b);
    if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
    return Math.max(0, (t2 - t1) / 86400000);
  }

  // ---------------------------------------------------------------------------
  // Data loading and filtering
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Data source (live Dataverse via dv-live.js, or demo fallback)
  // ---------------------------------------------------------------------------
  const DATA_MODE = (window.DATA_MODE || 'live');
  const DV = (window.DV || null);

  async function loadData() {
    let data;
    if (DATA_MODE === 'url' && DV && DV.exportUrl) {
      data = await window.AT.loadFromUrl(DV.exportUrl, DV.exportToken);
    } else if (DATA_MODE === 'live' && window.AT) {
      const acct = await window.AT.dvReady();
      if (!acct) { window.AT.dvSignInRedirect(); data = await window.AT.loadDemo(); }
      else data = await window.AT.loadFromDataverse();
    } else {
      data = await window.AT.loadDemo();
    }
    state.data = data;
    for (const row of data.org || []) state.orgByRep.set(row.Rep, row);
    for (const fact of data.facts || []) {
      state.factById.set(fact.FactRecordID, fact);
      if (!state.orgByRep.has(fact.AccountRep)) state.orgByRep.set(fact.AccountRep, orgFor(fact.AccountRep));
    }
    for (const fact of data.facts3Month || []) {
      if (!state.orgByRep.has(fact.AccountRep)) state.orgByRep.set(fact.AccountRep, orgFor(fact.AccountRep));
    }
    for (const audit of data.audits || []) {
      state.auditFactIds.add(audit.FactRecordID);
      if (!state.auditsByFact.has(audit.FactRecordID)) state.auditsByFact.set(audit.FactRecordID, []);
      state.auditsByFact.get(audit.FactRecordID).push(audit);
    }
    return data;
  }

  function populateFilters() {
    const data = state.data;
    const unique = values => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const fill = (id, values, label) => {
      const select = byId(id);
      if (!select) return;
      clear(select);
      select.append(new Option(label, ''));
      for (const value of values) select.append(new Option(value, value));
    };
    fill('f-department', unique(data.org.map(row => row.Department)), 'All departments');
    fill('f-sr', unique(data.org.map(row => row['SR Manager'])), 'All SR managers');
    fill('f-manager', unique(data.org.map(row => row.Manager)), 'All managers');
    fill('f-action', unique([...data.facts, ...data.facts3Month].map(row => row.FactAction)), 'All actions');
    fill('f-tag', unique([...data.facts, ...data.facts3Month].map(row => row.FactActionFromNoteTag)), 'All action tags');
    fill('f-effective', unique([...data.facts, ...data.facts3Month].map(row => row.FactEffectiveAction)), 'All effective actions');
    fill('f-activity', unique([...data.facts, ...data.facts3Month].map(row => row.ActivityType)), 'All activity types');
  }

  function readFilters() {
    state.filters.department = byId('f-department')?.value || '';
    state.filters.srManager = byId('f-sr')?.value || '';
    state.filters.manager = byId('f-manager')?.value || '';
    state.filters.action = byId('f-action')?.value || '';
    state.filters.actionTag = byId('f-tag')?.value || '';
    state.filters.effectiveAction = byId('f-effective')?.value || '';
    state.filters.activityType = byId('f-activity')?.value || '';
  }

  function isEmailFact(f) {
    const activity = String(f.ActivityType || '').toLowerCase();
    const flag = String(f.IsEmailActivityRaw || '').toLowerCase();
    return activity.includes('email') || flag === 'yes' || flag === 'true' || String(f.EmailStatus || '').trim() !== '';
  }

  function hasNoteFact(f) {
    const activity = String(f.ActivityType || '').toLowerCase();
    if (activity.includes('email') || activity.includes('mvgo')) return false;
    return String(f.FactNoteText || '').trim() !== '' || activity.includes('note');
  }

  function computeMetrics(facts, upcoming) {
    const auditFactIds = state.auditFactIds;
    const auditsByFact = state.auditsByFact;
    const total = facts.length;
    const withAudit = facts.filter(f => auditFactIds.has(f.FactRecordID)).length;
    const finish = facts.filter(f => String(f.FactEffectiveAction || '').trim() !== '').length;
    const tracked = facts.filter(f => auditFactIds.has(f.FactRecordID) && String(f.FactEffectiveAction || '').trim() !== '').length;
    const emails = facts.filter(isEmailFact).length;
    const notes = facts.filter(hasNoteFact).length;
    const completed = facts.filter(f => String(f.FactEffectiveAction || '').trim() === 'Completed').length;
    const inProgress = facts.filter(f => String(f.FactEffectiveAction || '').trim() === 'In Progress').length;
    const pending = facts.filter(f => String(f.FactEffectiveAction || '').trim() === 'Pending').length;
    let daysSum = 0;
    let daysCount = 0;
    for (const fact of facts) {
      const rows = auditsByFact.get(fact.FactRecordID);
      if (!rows || !rows.length) continue;
      let first = rows[0].createdon;
      let last = rows[0].createdon;
      for (const row of rows) {
        if (Date.parse(row.createdon) < Date.parse(first)) first = row.createdon;
        if (Date.parse(row.createdon) > Date.parse(last)) last = row.createdon;
      }
      daysSum += dayDiff(first, last);
      daysCount += 1;
    }
    const upcomingTotal = upcoming.length;
    const upcomingWithAudit = upcoming.filter(f => auditFactIds.has(f.FactRecordID)).length;
    const upcomingEmails = upcoming.filter(isEmailFact).length;
    const upcomingNotes = upcoming.filter(hasNoteFact).length;
    return {
      total,
      emails,
      notes,
      completed,
      inProgress,
      pending,
      withAudit,
      withoutAudit: total - withAudit,
      coverage: pct(withAudit, total),
      finish,
      finishCoverage: pct(finish, total),
      tracked,
      trackedCoverage: pct(tracked, total),
      avgDays: daysCount ? daysSum / daysCount : null,
      auditedFacts: daysCount,
      upcomingTotal,
      upcomingEmails,
      upcomingNotes,
      upcomingWithAudit,
      upcomingWithoutAudit: upcomingTotal - upcomingWithAudit,
      upcomingCoverage: pct(upcomingWithAudit, upcomingTotal)
    };
  }

  function computeView() {
    const data = state.data;
    const f = state.filters;
    const orgActive = Boolean(f.department || f.srManager || f.manager);
    const allowedReps = new Set((data.org || []).filter(row =>
      (!f.department || row.Department === f.department) &&
      (!f.srManager || row['SR Manager'] === f.srManager) &&
      (!f.manager || row.Manager === f.manager)
    ).map(row => row.Rep));
    const repAllowed = rep => !orgActive || allowedReps.has(rep);
    const actionFilterActive = Boolean(f.action || f.actionTag || f.effectiveAction);
    const rowMatch = row => repAllowed(row.AccountRep) &&
      (!f.activityType || row.ActivityType === f.activityType) &&
      (!f.action || row.FactAction === f.action) &&
      (!f.actionTag || row.FactActionFromNoteTag === f.actionTag) &&
      (!f.effectiveAction || row.FactEffectiveAction === f.effectiveAction);

    const facts = data.facts.filter(rowMatch);
    const upcoming = data.facts3Month.filter(rowMatch);
    const factIds = new Set(facts.map(row => row.FactRecordID));
    const anyFilter = orgActive || actionFilterActive || Boolean(f.activityType);
    const audits = anyFilter ? data.audits.filter(row => factIds.has(row.FactRecordID)) : data.audits.slice();
    const auditIds = new Set(audits.map(row => row.auditid));
    const changes = data.auditChanges.filter(row => auditIds.has(row.auditid));

    const metrics = computeMetrics(facts, upcoming);
    const matchedAudits = audits.filter(row => state.factById.has(row.FactRecordID));
    const missingAudits = audits.length - matchedAudits.length;
    const auditedActions = metrics.withAudit;
    const auditRowsByFact = new Map();
    for (const audit of audits) {
      if (!auditRowsByFact.has(audit.FactRecordID)) auditRowsByFact.set(audit.FactRecordID, []);
      auditRowsByFact.get(audit.FactRecordID).push(audit);
    }

    // Per-rep grouping (include reps in the org filter even when they have no matching actions).
    const repNames = new Set();
    if (orgActive) allowedReps.forEach(rep => repNames.add(rep));
    facts.forEach(row => repNames.add(row.AccountRep));
    upcoming.forEach(row => repNames.add(row.AccountRep));
    const factRepMap = new Map((data.facts || []).map(row => [row.FactRecordID, row.AccountRep]));
    const auditsByRep = new Map();
    for (const audit of audits) {
      const rep = factRepMap.get(audit.FactRecordID);
      if (!rep) continue;
      if (!auditsByRep.has(rep)) auditsByRep.set(rep, []);
      auditsByRep.get(rep).push(audit);
    }
    const changesByRep = new Map();
    const factChangesByType = new Map();
    for (const change of changes) {
      const fact = state.factById.get(change.FactRecordID);
      const rep = fact?.AccountRep;
      if (rep) {
        if (!changesByRep.has(rep)) changesByRep.set(rep, []);
        changesByRep.get(rep).push(change);
      }
    }
    const repStats = [...repNames].map(rep => {
      const repFacts = facts.filter(row => row.AccountRep === rep);
      const repUpcoming = upcoming.filter(row => row.AccountRep === rep);
      const m = computeMetrics(repFacts, repUpcoming);
      const repAudits = auditsByRep.get(rep) || [];
      const repMatched = repAudits.filter(row => state.factById.has(row.FactRecordID)).length;
      const repChanges = changesByRep.get(rep) || [];
      const org = orgFor(rep);
      return {
        Rep: rep,
        Manager: org.Manager,
        'SR Manager': org['SR Manager'],
        Department: org.Department,
        ...m,
        auditRows: repAudits.length,
        matchedRows: repMatched,
        missingRows: repAudits.length - repMatched,
        triggerChanges: repChanges.filter(c => c.Field === 'cr714_action').length,
        tagChanges: repChanges.filter(c => c.Field === 'cr714_actionfromnotetag').length,
        effectiveChanges: repChanges.filter(c => c.Field === 'cr714_effectiveaction').length,
        changeEvents: repChanges.length
      };
    }).sort((a, b) => b.total - a.total || a.Rep.localeCompare(b.Rep));

    const activeReps = repStats.filter(row => row.total > 0);

    // Activity type breakdown.
    const typeStats = [...new Set([...facts, ...upcoming].map(row => row.ActivityType))].sort().map(type => {
      const typeFacts = facts.filter(row => row.ActivityType === type);
      const typeUpcoming = upcoming.filter(row => row.ActivityType === type);
      const m = computeMetrics(typeFacts, typeUpcoming);
      const typeFactIds = new Set(typeFacts.map(row => row.FactRecordID));
      const typeChanges = changes.filter(change => typeFactIds.has(change.FactRecordID));
      return {
        ActivityType: type,
        ...m,
        triggerChanges: typeChanges.filter(c => c.Field === 'cr714_action').length,
        tagChanges: typeChanges.filter(c => c.Field === 'cr714_actionfromnotetag').length,
        effectiveChanges: typeChanges.filter(c => c.Field === 'cr714_effectiveaction').length,
        changeEvents: typeChanges.length
      };
    }).sort((a, b) => b.total - a.total);

    const groupActionField = keyFn => {
      const names = [...new Set([...facts, ...upcoming].map(keyFn).filter(Boolean))].sort((a, b) => a.localeCompare(b));
      return names.map(name => {
        const groupFacts = facts.filter(row => keyFn(row) === name);
        const groupUpcoming = upcoming.filter(row => keyFn(row) === name);
        const gm = computeMetrics(groupFacts, groupUpcoming);
        const ids = new Set(groupFacts.map(row => row.FactRecordID));
        const gc = changes.filter(c => ids.has(c.FactRecordID));
        return { name, ...gm, changeEvents: gc.length };
      }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    };
    const actionStats = groupActionField(row => row.FactAction || '(Blank)');
    const tagStats = groupActionField(row => row.FactActionFromNoteTag || '(Blank)');
    const effectiveStats = groupActionField(row => row.FactEffectiveAction || '(Blank)');

    // Org rollups from filtered rep stats (so filters apply consistently).
    function rollup(keyFn, extraFn) {
      const groups = new Map();
      for (const row of repStats) {
        const key = keyFn(row);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
      }
      return [...groups.entries()].map(([name, rows]) => {
        const total = rows.reduce((s, r) => s + r.total, 0);
        const withAudit = rows.reduce((s, r) => s + r.withAudit, 0);
        const finish = rows.reduce((s, r) => s + r.finish, 0);
        const tracked = rows.reduce((s, r) => s + r.tracked, 0);
        const emails = rows.reduce((s, r) => s + (r.emails || 0), 0);
        const notes = rows.reduce((s, r) => s + (r.notes || 0), 0);
        const completed = rows.reduce((s, r) => s + (r.completed || 0), 0);
        const inProgress = rows.reduce((s, r) => s + (r.inProgress || 0), 0);
        const pending = rows.reduce((s, r) => s + (r.pending || 0), 0);
        const upcomingTotal = rows.reduce((s, r) => s + r.upcomingTotal, 0);
        const upcomingWithAudit = rows.reduce((s, r) => s + r.upcomingWithAudit, 0);
        const audited = rows.reduce((s, r) => s + r.auditedFacts, 0);
        const weightedDays = rows.reduce((s, r) => s + (r.avgDays ?? 0) * r.auditedFacts, 0);
        return {
          name,
          ...(extraFn ? extraFn(rows) : {}),
          reps: rows.length,
          repNames: rows.map(r => r.Rep).sort(),
          total,
          emails,
          notes,
          completed,
          inProgress,
          pending,
          withAudit,
          withoutAudit: total - withAudit,
          coverage: pct(withAudit, total),
          finish,
          finishCoverage: pct(finish, total),
          trackedCoverage: pct(tracked, total),
          avgDays: audited ? weightedDays / audited : null,
          upcomingTotal,
          upcomingWithAudit,
          upcomingCoverage: pct(upcomingWithAudit, upcomingTotal)
        };
      }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    }

    const deptStats = rollup(row => row.Department);
    const managerStats = rollup(row => row.Manager);
    const srStats = rollup(row => row['SR Manager']);
    const comboMap = new Map();
    for (const row of repStats) {
      const key = `${row.Department}|${row.Manager}|${row['SR Manager']}`;
      if (!comboMap.has(key)) comboMap.set(key, []);
      comboMap.get(key).push(row);
    }
    const comboStats = [...comboMap.values()].map(rows => {
      const total = rows.reduce((s, r) => s + r.total, 0);
      const withAudit = rows.reduce((s, r) => s + r.withAudit, 0);
      const finish = rows.reduce((s, r) => s + r.finish, 0);
      const audited = rows.reduce((s, r) => s + r.auditedFacts, 0);
      const weightedDays = rows.reduce((s, r) => s + (r.avgDays ?? 0) * r.auditedFacts, 0);
      const upcomingTotal = rows.reduce((s, r) => s + r.upcomingTotal, 0);
      const upcomingWithAudit = rows.reduce((s, r) => s + r.upcomingWithAudit, 0);
      const emails = rows.reduce((s, r) => s + (r.emails || 0), 0);
      const notes = rows.reduce((s, r) => s + (r.notes || 0), 0);
      const completed = rows.reduce((s, r) => s + (r.completed || 0), 0);
      return {
        Department: rows[0].Department,
        Manager: rows[0].Manager,
        'SR Manager': rows[0]['SR Manager'],
        reps: rows.length,
        total,
        emails,
        notes,
        completed,
        withAudit,
        withoutAudit: total - withAudit,
        coverage: pct(withAudit, total),
        finishCoverage: pct(finish, total),
        avgDays: audited ? weightedDays / audited : null,
        upcomingTotal,
        upcomingCoverage: pct(upcomingWithAudit, upcomingTotal)
      };
    }).sort((a, b) => b.total - a.total || a.Department.localeCompare(b.Department));

    const triggerChanges = changes.filter(c => c.Field === 'cr714_action').length;
    const tagChanges = changes.filter(c => c.Field === 'cr714_actionfromnotetag').length;
    const effectiveChanges = changes.filter(c => c.Field === 'cr714_effectiveaction').length;

    return {
      facts,
      upcoming,
      audits,
      changes,
      metrics,
      auditedActions,
      matchedAudits: matchedAudits.length,
      missingAudits,
      auditMatchRate: pct(matchedAudits.length, audits.length),
      repStats,
      activeReps,
      typeStats,
      actionStats,
      tagStats,
      effectiveStats,
      deptStats,
      managerStats,
      srStats,
      comboStats,
      triggerChanges,
      tagChanges,
      effectiveChanges,
      auditRowsByFact,
      factRepMap
    };
  }

  // ---------------------------------------------------------------------------
  // Chart and table renderers
  // ---------------------------------------------------------------------------
  function attachTip(node, html) {
    node.dataset.tip = html;
    node.tabIndex = 0;
  }

  function renderBars(containerId, rows, opts = {}) {
    const container = byId(containerId);
    if (!container) return;
    clear(container);
    if (!rows.length) {
      container.append(el('div', 'empty-viz', opts.emptyText || 'No data in this filter.'));
      return;
    }
    const max = opts.max ?? Math.max(...rows.map(row => Number(row.value) || 0), 1);
    rows.forEach((row, index) => {
      const bar = el('div', 'bar-row');
      bar.style.setProperty('--bar-color', row.color || opts.color || COLORS[index % COLORS.length]);
      const value = Number(row.value) || 0;
      const width = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
      bar.append(el('span', 'bar-label', row.label));
      const track = el('span', 'bar-track');
      const fill = el('span', 'bar-fill');
      fill.style.width = `${width}%`;
      track.append(fill);
      const valueNode = el('span', 'bar-value');
      valueNode.textContent = row.display != null ? row.display : fmtInt(value);
      if (row.sub) valueNode.append(el('small', '', row.sub));
      bar.append(track, valueNode);
      attachTip(bar, `<strong>${row.label}</strong>${row.tip || `${row.display ?? fmtInt(value)}`}`);
      container.append(bar);
    });
  }

  function renderColumns(containerId, rows, opts = {}) {
    const container = byId(containerId);
    if (!container) return;
    clear(container);
    if (!rows.length) {
      container.append(el('div', 'empty-viz', opts.emptyText || 'No data in this filter.'));
      return;
    }
    const max = opts.max ?? Math.max(...rows.map(row => Number(row.value) || 0), 1);
    rows.forEach((row, index) => {
      const value = Number(row.value) || 0;
      const height = max > 0 ? Math.max(1.5, (value / max) * 100) : 0;
      const item = el('div', 'col-item');
      const plot = el('div', 'col-plot');
      plot.append(el('span', 'col-value', row.display != null ? row.display : fmtInt(value)));
      const track = el('div', 'col-bar-track');
      const bar = el('div', 'col-bar');
      bar.style.height = `${height}%`;
      bar.style.setProperty('--bar-color', row.color || opts.color || COLORS[(index + 1) % COLORS.length]);
      track.append(bar);
      plot.append(track);
      const label = el('span', 'col-label', row.label);
      item.append(plot, label);
      if (row.sub) item.append(el('span', 'col-sub', row.sub));
      attachTip(item, `<strong>${row.label}</strong>${row.tip || `${row.display ?? fmtInt(value)}`}`);
      container.append(item);
    });
  }

  function renderDonut(containerId, rows, opts = {}) {
    const container = byId(containerId);
    if (!container) return;
    clear(container);
    const clean = rows.filter(row => (Number(row.value) || 0) > 0);
    const total = clean.reduce((sum, row) => sum + row.value, 0);
    if (!clean.length || total <= 0) {
      container.append(el('div', 'empty-viz', opts.emptyText || 'No data in this filter.'));
      return;
    }
    const figure = el('div', 'donut-figure');
    const svg = svgEl('svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': opts.ariaLabel || `${opts.label || 'Share'} chart` });
    const r = 42;
    const c = 2 * Math.PI * r;
    svg.append(svgEl('circle', { cx: 60, cy: 60, r, fill: 'none', stroke: '#edf2f8', 'stroke-width': 18 }));
    let offset = 0;
    clean.forEach((row, index) => {
      const fraction = row.value / total;
      const color = row.color || COLORS[index % COLORS.length];
      const segment = svgEl('circle', {
        cx: 60, cy: 60, r, fill: 'none', stroke: color, 'stroke-width': 18,
        'stroke-dasharray': `${fraction * c} ${c - fraction * c}`,
        'stroke-dashoffset': `${-offset * c}`,
        transform: 'rotate(-90 60 60)',
        'stroke-linecap': fraction > 0.02 ? 'butt' : 'round'
      });
      segment.dataset.tip = `<strong>${row.label}</strong>${fmtInt(row.value)} · ${fmtPct(fraction)}`;
      svg.append(segment);
      offset += fraction;
    });
    figure.append(svg);
    const center = el('div', 'donut-center');
    center.append(el('strong', '', opts.centerValue ?? fmtInt(total)), el('span', '', opts.centerLabel || 'Total'));
    figure.append(center);
    const legend = el('ul', 'donut-legend');
    clean.forEach((row, index) => {
      const fraction = row.value / total;
      const li = el('li');
      const swatch = el('span', 'donut-swatch');
      swatch.style.setProperty('--swatch', row.color || COLORS[index % COLORS.length]);
      const name = el('span', 'donut-legend-name', row.label);
      const valueNode = el('span', 'donut-legend-value', fmtInt(row.value));
      valueNode.append(el('small', '', fmtPct(fraction)));
      li.append(swatch, name, valueNode);
      li.dataset.tip = `<strong>${row.label}</strong>${fmtInt(row.value)} · ${fmtPct(fraction)}`;
      legend.append(li);
    });
    container.append(figure, legend);
  }

  function renderFunnel(containerId, steps) {
    const container = byId(containerId);
    if (!container) return;
    clear(container);
    const max = Math.max(...steps.map(s => s.value), 1);
    steps.forEach(step => {
      const row = el('div', 'funnel-step');
      row.append(el('span', 'funnel-label', step.label));
      const track = el('div', 'funnel-track');
      const fill = el('div', 'funnel-fill');
      fill.style.width = `${Math.max(0, (step.value / max) * 100)}%`;
      fill.style.setProperty('--funnel-color', step.color || '#0f2a43');
      track.append(fill);
      const value = el('span', 'funnel-value', fmtInt(step.value));
      value.append(el('small', '', fmtPct(pct(step.value, steps[0].value))));
      row.append(track, value);
      attachTip(row, `<strong>${step.label}</strong>${fmtInt(step.value)} · ${fmtPct(pct(step.value, steps[0].value))} of total actions`);
      container.append(row);
    });
  }

  function renderScatter(containerId, reps) {
    const container = byId(containerId);
    if (!container) return;
    clear(container);
    const rows = reps.filter(row => row.total > 0);
    if (!rows.length) {
      container.append(el('div', 'empty-viz', 'No rep data in this filter.'));
      return;
    }
    const W = 340;
    const H = 250;
    const left = 42;
    const right = 320;
    const top = 16;
    const bottom = 198;
    const x = v => left + v * (right - left);
    const y = v => bottom - v * (bottom - top);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Scatter plot of audit coverage against finish coverage by rep' });
    for (const tick of [0, 0.25, 0.5, 0.75, 1]) {
      svg.append(svgEl('line', { x1: left, y1: y(tick), x2: right, y2: y(tick), class: 'scatter-grid' }));
      svg.append(svgEl('line', { x1: x(tick), y1: top, x2: x(tick), y2: bottom, class: 'scatter-grid' }));
      svg.append(svgEl('text', { x: left - 5, y: y(tick) + 3, 'text-anchor': 'end', class: 'scatter-tick' }, `${Math.round(tick * 100)}%`));
      svg.append(svgEl('text', { x: x(tick), y: bottom + 13, 'text-anchor': 'middle', class: 'scatter-tick' }, `${Math.round(tick * 100)}%`));
    }
    svg.append(svgEl('line', { x1: left, y1: bottom, x2: right, y2: bottom, class: 'scatter-axis' }));
    svg.append(svgEl('line', { x1: left, y1: top, x2: left, y2: bottom, class: 'scatter-axis' }));
    svg.append(svgEl('text', { x: (left + right) / 2, y: H - 6, 'text-anchor': 'middle', class: 'scatter-axis-label' }, 'Audit coverage →'));
    svg.append(svgEl('text', { x: 11, y: (top + bottom) / 2, 'text-anchor': 'middle', transform: `rotate(-90 11 ${(top + bottom) / 2})`, class: 'scatter-axis-label' }, 'Finish coverage →'));
    rows.forEach((row, index) => {
      const g = svgEl('g', { class: 'scatter-dot' });
      const radius = Math.min(11, 4.8 + Math.sqrt(row.total) * 0.65);
      const cx = x(Math.max(0, Math.min(1, row.coverage)));
      const cy = y(Math.max(0, Math.min(1, row.finishCoverage)));
      const color = COLORS[(index + 1) % COLORS.length];
      g.append(svgEl('circle', { cx, cy, r: radius, fill: color, 'fill-opacity': '0.72', stroke: '#ffffff', 'stroke-width': 1.5 }));
      g.dataset.tip = `<strong>${row.Rep}</strong>${row.Department} · ${fmtInt(row.total)} actions<br>Audit coverage ${fmtPct(row.coverage)} · Finish coverage ${fmtPct(row.finishCoverage)}<br>Avg cycle ${fmtDays(row.avgDays)}`;
      const label = svgEl('text', { x: cx + radius + 3 > right - 30 ? cx - radius - 3 : cx + radius + 3, y: cy - 2, 'text-anchor': cx + radius + 3 > right - 30 ? 'end' : 'start', class: 'scatter-label' }, row.Rep.split(' ')[0]);
      g.append(label);
      g.append(svgEl('title', {}, `${row.Rep}: audit ${fmtPct(row.coverage)}, finish ${fmtPct(row.finishCoverage)}, ${fmtInt(row.total)} actions`));
      svg.append(g);
    });
    container.append(svg);
    container.append(el('p', 'scatter-note', 'Bubble size = action volume. Top-right reps track both audit and finish values.'));
  }

  function badgeFor(rate) {
    if (rate >= 0.85) return 'badge-good';
    if (rate >= 0.65) return 'badge-warn';
    return 'badge-bad';
  }

  function mountTable(containerId, config) {
    const wrap = byId(containerId);
    if (!wrap) return;
    const existing = state.tables.get(containerId) || {};
    const sortKey = config.columns.some(col => col.key === existing.sortKey) ? existing.sortKey : config.initialSort?.key || config.columns[0].key;
    const sortDir = existing.sortDir || config.initialSort?.dir || (config.columns.find(c => c.key === sortKey)?.numeric ? 'desc' : 'asc');
    state.tables.set(containerId, { config, sortKey, sortDir });
    paintTable(containerId);
  }

  function paintTable(containerId) {
    const wrap = byId(containerId);
    const tableState = state.tables.get(containerId);
    if (!wrap || !tableState) return;
    const { config, sortKey, sortDir } = tableState;
    clear(wrap);
    if (config.title) wrap.setAttribute('aria-label', config.title);
    const query = String(state.search[containerId] || '').trim().toLowerCase();
    let rows = config.rows.slice();
    if (query) {
      rows = rows.filter(row => (config.searchKeys || config.columns.map(col => col.key)).some(key => {
        const col = config.columns.find(c => c.key === key);
        const value = col?.get ? col.get(row) : row[key];
        return String(value ?? '').toLowerCase().includes(query);
      }));
    }
    const sortCol = config.columns.find(col => col.key === sortKey) || config.columns[0];
    rows.sort((a, b) => {
      const av = sortCol.get ? sortCol.get(a) : a[sortCol.key];
      const bv = sortCol.get ? sortCol.get(b) : b[sortCol.key];
      let cmp;
      if (sortCol.numeric) cmp = (Number(av) || 0) - (Number(bv) || 0);
      else cmp = String(av ?? '').localeCompare(String(bv ?? ''));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    if (!rows.length) {
      wrap.append(el('div', 'table-empty', config.emptyText || 'No rows match the current filter or search.'));
      return;
    }
    const table = el('table', 'pbi-table');
    if (config.caption) {
      const cap = el('caption', 'sr-only', config.caption);
      table.append(cap);
    }
    const thead = el('thead');
    const headRow = el('tr');
    config.columns.forEach(col => {
      const th = el('th');
      if (col.numeric) th.className = 'num';
      const button = el('button');
      button.type = 'button';
      button.setAttribute('aria-label', `Sort by ${col.label}`);
      const mark = el('span', 'sort-mark', sortKey === col.key ? (sortDir === 'asc' ? '▲' : '▼') : '');
      button.append(document.createTextNode(col.label), mark);
      button.addEventListener('click', () => {
        if (tableState.sortKey === col.key) tableState.sortDir = tableState.sortDir === 'asc' ? 'desc' : 'asc';
        else {
          tableState.sortKey = col.key;
          tableState.sortDir = col.numeric ? 'desc' : 'asc';
        }
        paintTable(containerId);
      });
      th.append(button);
      headRow.append(th);
    });
    thead.append(headRow);
    const tbody = el('tbody');
    rows.forEach(row => {
      const tr = el('tr');
      if (config.rowClass) tr.className = config.rowClass(row);
      config.columns.forEach(col => {
        const td = el('td');
        if (col.numeric) td.className = 'num';
        const raw = col.get ? col.get(row) : row[col.key];
        const display = col.format ? col.format(raw, row) : (raw == null || raw === '' ? '–' : String(raw));
        if (col.badge) {
          const badge = el('span', `badge ${col.badge(raw, row)}`, display);
          td.append(badge);
        } else {
          td.textContent = display;
        }
        if (col.strong) td.classList.add('strong');
        tr.append(td);
      });
      tbody.append(tr);
    });
    table.append(thead, tbody);
    wrap.append(table);
  }

  // ---------------------------------------------------------------------------
  // Page renderers
  // ---------------------------------------------------------------------------
  function renderSummary(view) {
    const m = view.metrics;
    const snapshot = byId('summarySnapshot');
    if (snapshot) snapshot.textContent = `${fmtInt(m.total)} assigned · ${fmtInt(m.emails)} emails · ${fmtInt(m.notes)} notes`;
    byId('kpiTotalActions').textContent = fmtInt(m.total);
    byId('kpiTotalActionsSub').textContent = `${view.activeReps.length ? view.activeReps.length : 0} reps · Total Assigned`;
    byId('kpiAuditCoverage').textContent = fmtPct(m.coverage);
    byId('kpiAuditCoverageSub').textContent = `${fmtInt(m.withAudit)} with audit · ${fmtInt(m.withoutAudit)} without`;
    byId('kpiFinishCoverage').textContent = fmtPct(m.finishCoverage);
    byId('kpiFinishCoverageSub').textContent = `${fmtInt(m.finish)} with Effective Action set`;
    byId('kpiAvgDays').textContent = fmtDays(m.avgDays);
    byId('kpiUpcomingActions').textContent = fmtInt(m.upcomingTotal);
    byId('kpiUpcomingSub').textContent = `${windowRangeLabel()} · ${fmtInt(m.upcomingWithAudit)} with audit`;
    byId('kpiUpcomingCoverage').textContent = fmtPct(m.upcomingCoverage);
    byId('kpiActionEmails').textContent = fmtInt(m.emails);
    byId('kpiActionNotes').textContent = fmtInt(m.notes);
    byId('kpiActionCompleted').textContent = fmtInt(m.completed);
    byId('kpiActionInProgress').textContent = fmtInt(m.inProgress);
    byId('kpiActionPending').textContent = fmtInt(m.pending);

    renderBars('summaryActionBars', view.actionStats.map(row => ({
      label: row.name, value: row.total, display: fmtInt(row.total),
      sub: `${fmtInt(row.emails)} emails · ${fmtInt(row.notes)} notes`,
      tip: `${fmtInt(row.total)} assigned · ${fmtInt(row.emails)} emails sent · ${fmtInt(row.notes)} notes saved · ${fmtInt(row.completed)} completed · audit ${fmtPct(row.coverage)}`
    })), { color: '#0e7c7b' });

    renderDonut('summaryTagDonut', view.tagStats.map(row => ({ label: row.name, value: row.total })), {
      label: 'Action tag mix', centerLabel: 'Assigned'
    });

    renderColumns('summaryActionColumns', view.actionStats.map(row => ({
      label: row.name, value: row.emails, display: fmtInt(row.emails),
      sub: `${fmtInt(row.notes)} notes`, tip: `${row.name}: ${fmtInt(row.emails)} emails sent · ${fmtInt(row.notes)} notes saved · ${fmtInt(row.total)} assigned`
    })), { color: '#2f6fed', emptyText: 'No email actions in this filter.' });

    mountTable('summaryActionTable', {
      title: 'Per action scorecard',
      caption: 'Per action scorecard',
      rows: view.actionStats,
      initialSort: { key: 'total', dir: 'desc' },
      searchKeys: ['name'],
      emptyText: 'No actions match these filters.',
      columns: [
        { key: 'name', label: 'Action', get: r => r.name, strong: true },
        { key: 'total', label: 'Assigned', numeric: true, get: r => r.total, format: v => fmtInt(v) },
        { key: 'emails', label: 'Emails Sent', numeric: true, get: r => r.emails, format: v => fmtInt(v) },
        { key: 'notes', label: 'Notes Saved', numeric: true, get: r => r.notes, format: v => fmtInt(v) },
        { key: 'completed', label: 'Completed', numeric: true, get: r => r.completed, format: v => fmtInt(v) },
        { key: 'coverage', label: 'Audit Coverage', numeric: true, get: r => r.coverage, format: v => fmtPct(v), badge: v => badgeFor(v) },
        { key: 'finishCoverage', label: 'Finish Coverage', numeric: true, get: r => r.finishCoverage, format: v => fmtPct(v), badge: v => badgeFor(v) }
      ]
    });
  }

  function renderAudit(view) {
    const m = view.metrics;
    byId('kpiAuditRows').textContent = fmtInt(view.audits.length);
    byId('kpiAuditRowsSub').textContent = 'Rows from ACT_Audits_Prepared';
    byId('kpiAuditedActions').textContent = fmtInt(view.auditedActions);
    byId('kpiAuditMatched').textContent = fmtInt(view.matchedAudits);
    byId('kpiAuditMissing').textContent = fmtInt(view.missingAudits);
    byId('kpiAuditMatchRate').textContent = fmtPct(view.auditMatchRate);
    if (byId('kpiAuditRowsSub')) byId('kpiAuditRowsSub').textContent = view.audits.length === state.data.audits.length ? 'Rows from ACT_Audits_Prepared (all rows)' : 'Audit rows for actions in the current filter';

    renderBars('auditRepBars', view.actionStats.slice().sort((a, b) => b.coverage - a.coverage).map(row => ({
      label: row.name, value: row.coverage * 100, display: fmtPct(row.coverage),
      sub: `${fmtInt(row.withAudit)} / ${fmtInt(row.total)} · ${fmtInt(row.emails)} emails · ${fmtInt(row.notes)} notes`,
      tip: `${fmtInt(row.total)} assigned · ${fmtInt(row.withAudit)} audited · ${fmtInt(row.withoutAudit)} without audit · ${fmtInt(row.emails)} emails sent · ${fmtInt(row.notes)} notes saved`,
      color: badgeFor(row.coverage) === 'badge-good' ? '#0e7c7b' : badgeFor(row.coverage) === 'badge-warn' ? '#d99a22' : '#e4634b'
    })), { max: 100 });

    const recon = byId('auditRecon');
    if (recon) {
      clear(recon);
      const total = view.audits.length;
      const bar = el('div', 'recon-bar');
      const matchedPct = total ? (view.matchedAudits / total) * 100 : 0;
      const missingPct = total ? (view.missingAudits / total) * 100 : 0;
      const matched = el('div', 'recon-seg matched', matchedPct > 8 ? `${fmtInt(view.matchedAudits)} matched` : '');
      matched.style.width = `${matchedPct}%`;
      const missing = el('div', 'recon-seg missing', missingPct > 8 ? `${fmtInt(view.missingAudits)} missing` : '');
      missing.style.width = `${missingPct}%`;
      matched.dataset.tip = `<strong>Matched audit rows</strong>${fmtInt(view.matchedAudits)} of ${fmtInt(total)} · ${fmtPct(pct(view.matchedAudits, total))}`;
      missing.dataset.tip = `<strong>Orphan audit rows</strong>${fmtInt(view.missingAudits)} of ${fmtInt(total)} · ${fmtPct(pct(view.missingAudits, total))}`;
      bar.append(matched, missing);
      const legend = el('div', 'recon-legend');
      const l1 = el('span'); l1.append(el('i', 'legend-dot'), document.createTextNode(`${fmtInt(view.matchedAudits)} matched (${fmtPct(pct(view.matchedAudits, total))})`));
      const l2 = el('span'); l2.append(el('i', 'legend-dot coral'), document.createTextNode(`${fmtInt(view.missingAudits)} missing in fact (${fmtPct(pct(view.missingAudits, total))})`));
      legend.append(l1, l2);
      recon.append(bar, legend);
    }

    const insights = byId('auditInsights');
    if (insights) {
      clear(insights);
      const low = view.repStats.filter(r => r.total > 0 && r.coverage < 0.75).sort((a, b) => a.coverage - b.coverage).slice(0, 2);
      const items = [];
      if (view.missingAudits > 0) items.push({ cls: 'warn', html: `<strong>${fmtInt(view.missingAudits)} audit row${view.missingAudits === 1 ? '' : 's'}</strong> do not match a FactRecordID in the current scope. Check deleted, filtered or re-keyed facts.` });
      else items.push({ cls: '', html: '<strong>Every audit row matches a fact record</strong> in the current scope. No orphan rows to investigate.' });
      if (low.length) items.push({ cls: 'bad', html: `<strong>${low.map(r => `${r.Rep} (${fmtPct(r.coverage)})`).join(', ')}</strong> have the lowest audit coverage. Review missing audit events with the rep.` });
      else items.push({ cls: '', html: '<strong>Audit coverage is at or above 75% for every rep</strong> in the current scope.' });
      items.push({ cls: '', html: `<strong>${fmtInt(m.total - m.withAudit)} action${m.total - m.withAudit === 1 ? '' : 's'}</strong> have no audit row; the Fact side coverage is ${fmtPct(m.coverage)}.` });
      for (const item of items) {
        const div = el('div', `insight-item ${item.cls}`.trim());
        div.innerHTML = item.html;
        insights.append(div);
      }
    }

    mountTable('auditRepTable', {
      title: 'Audit reconciliation by rep',
      caption: 'Audit reconciliation by rep',
      rows: view.repStats.filter(row => row.total > 0 || row.auditRows > 0),
      initialSort: { key: 'total', dir: 'desc' },
      searchKeys: ['Rep', 'Manager', 'SR Manager', 'Department'],
      emptyText: 'No audit rows match this filter or search.',
      columns: [
        { key: 'Rep', label: 'Rep', get: r => r.Rep, strong: true },
        { key: 'Department', label: 'Department', get: r => r.Department },
        { key: 'Manager', label: 'Manager', get: r => r.Manager },
        { key: 'total', label: 'Assigned', numeric: true, get: r => r.total, format: v => fmtInt(v) },
        { key: 'emails', label: 'Emails Sent', numeric: true, get: r => r.emails, format: v => fmtInt(v) },
        { key: 'notes', label: 'Notes Saved', numeric: true, get: r => r.notes, format: v => fmtInt(v) },
        { key: 'withAudit', label: 'With Audit', numeric: true, get: r => r.withAudit, format: v => fmtInt(v) },
        { key: 'withoutAudit', label: 'No Audit', numeric: true, get: r => r.withoutAudit, format: v => fmtInt(v) },
        { key: 'coverage', label: 'Coverage', numeric: true, get: r => r.coverage, format: v => fmtPct(v), badge: v => badgeFor(v) },
        { key: 'auditRows', label: 'Audit Rows', numeric: true, get: r => r.auditRows, format: v => fmtInt(v) },
        { key: 'matchedRows', label: 'Matched', numeric: true, get: r => r.matchedRows, format: v => fmtInt(v) },
        { key: 'missingRows', label: 'Orphan', numeric: true, get: r => r.missingRows, format: v => fmtInt(v) }
      ]
    });
  }

  function renderLifecycle(view) {
    const m = view.metrics;
    byId('kpiChangeEvents').textContent = fmtInt(view.changes.length);
    byId('kpiTriggerChanges').textContent = fmtInt(view.triggerChanges);
    byId('kpiEffectiveChanges').textContent = fmtInt(view.effectiveChanges);
    byId('kpiFinishValue').textContent = fmtInt(m.finish);
    byId('kpiFinishValueSub').textContent = `FactEffectiveAction populated · ${fmtPct(m.finishCoverage)}`;
    byId('kpiLifecycleAvgDays').textContent = fmtDays(m.avgDays);

    renderFunnel('lifecycleFunnel', [
      { label: 'Actions in fact', value: m.total, color: '#0f2a43' },
      { label: 'Have an audit row', value: m.withAudit, color: '#0e7c7b' },
      { label: 'Have finish value', value: m.finish, color: '#2f6fed' },
      { label: 'Audited + finish value', value: m.tracked, color: '#d99a22' }
    ]);

    renderBars('lifecycleFieldBars', [
      { label: 'Action', value: view.triggerChanges, display: fmtInt(view.triggerChanges), color: '#0e7c7b' },
      { label: 'Action Tag', value: view.tagChanges, display: fmtInt(view.tagChanges), color: '#2f6fed' },
      { label: 'Effective Action', value: view.effectiveChanges, display: fmtInt(view.effectiveChanges), color: '#d99a22' }
    ], { emptyText: 'No action-field changes in this filter.' });

    mountTable('lifecycleTypeTable', {
      title: 'Action counts by activity type',
      caption: 'Action counts by activity type',
      rows: view.typeStats,
      initialSort: { key: 'total', dir: 'desc' },
      columns: [
        { key: 'ActivityType', label: 'Activity Type', get: r => r.ActivityType, strong: true },
        { key: 'total', label: 'Assigned', numeric: true, get: r => r.total, format: v => fmtInt(v) },
        { key: 'emails', label: 'Emails Sent', numeric: true, get: r => r.emails, format: v => fmtInt(v) },
        { key: 'notes', label: 'Notes Saved', numeric: true, get: r => r.notes, format: v => fmtInt(v) },
        { key: 'withAudit', label: 'With Audit', numeric: true, get: r => r.withAudit, format: v => fmtInt(v) },
        { key: 'finishCoverage', label: 'Finish Coverage', numeric: true, get: r => r.finishCoverage, format: v => fmtPct(v), badge: v => badgeFor(v) },
        { key: 'avgDays', label: 'Avg Days', numeric: true, get: r => r.avgDays ?? -1, format: v => (v < 0 ? '–' : fmtDays(v)) },
        { key: 'triggerChanges', label: 'Action Changes', numeric: true, get: r => r.triggerChanges, format: v => fmtInt(v) },
        { key: 'effectiveChanges', label: 'Effective Changes', numeric: true, get: r => r.effectiveChanges, format: v => fmtInt(v) }
      ]
    });

    renderColumns('lifecycleRepColumns', view.repStats.filter(r => r.total > 0).sort((a, b) => (b.avgDays ?? -1) - (a.avgDays ?? -1)).map(row => ({
      label: row.Rep, value: row.avgDays ?? 0, display: fmtDays(row.avgDays),
      sub: `${fmtInt(row.auditedFacts)} audited`, tip: `${fmtInt(row.withAudit)} of ${fmtInt(row.total)} actions audited · ${fmtPct(row.coverage)} coverage`
    })), { color: '#d99a22', emptyText: 'No audited actions in this filter.' });
  }

  function renderReps(view) {
    const m = view.metrics;
    const active = view.activeReps;
    const top = active[0];
    const best = active.slice().sort((a, b) => b.coverage - a.coverage || b.total - a.total)[0];
    byId('kpiActiveReps').textContent = fmtInt(active.length);
    byId('kpiAvgActionsRep').textContent = active.length ? (m.total / active.length).toFixed(1) : '–';
    byId('kpiTopRep').textContent = top ? top.Rep : '–';
    byId('kpiTopRepSub').textContent = top ? `${fmtInt(top.total)} actions · ${top.Department}` : 'No actions in filter';
    byId('kpiBestCoverageRep').textContent = best ? best.Rep : '–';
    byId('kpiBestCoverageSub').textContent = best ? `${fmtPct(best.coverage)} · ${fmtInt(best.withAudit)} of ${fmtInt(best.total)}` : 'No audit coverage';

    renderBars('repsVolumeBars', active.map(row => ({
      label: row.Rep, value: row.total, display: fmtInt(row.total),
      sub: `${fmtInt(row.emails)} emails · ${fmtInt(row.notes)} notes`,
      tip: `${row.Department} · ${fmtInt(row.total)} assigned · ${fmtInt(row.emails)} emails sent · ${fmtInt(row.notes)} notes saved · ${fmtInt(row.completed)} completed · audit ${fmtPct(row.coverage)} · finish ${fmtPct(row.finishCoverage)}`,
      color: '#2f6fed'
    })), { color: '#2f6fed' });

    renderScatter('repsScatter', active);

    mountTable('repScoreTable', {
      title: 'Rep scorecard',
      caption: 'Rep scorecard',
      rows: view.repStats,
      initialSort: { key: 'total', dir: 'desc' },
      searchKeys: ['Rep', 'Manager', 'SR Manager', 'Department'],
      emptyText: 'No reps match these filters or search.',
      columns: [
        { key: 'Rep', label: 'Rep', get: r => r.Rep, strong: true },
        { key: 'Department', label: 'Department', get: r => r.Department },
        { key: 'Manager', label: 'Manager', get: r => r.Manager },
        { key: 'SR Manager', label: 'SR Manager', get: r => r['SR Manager'] },
        { key: 'total', label: 'Assigned', numeric: true, get: r => r.total, format: v => fmtInt(v) },
        { key: 'emails', label: 'Emails Sent', numeric: true, get: r => r.emails, format: v => fmtInt(v) },
        { key: 'notes', label: 'Notes Saved', numeric: true, get: r => r.notes, format: v => fmtInt(v) },
        { key: 'withAudit', label: 'With Audit', numeric: true, get: r => r.withAudit, format: v => fmtInt(v) },
        { key: 'coverage', label: 'Audit Coverage', numeric: true, get: r => r.coverage, format: v => fmtPct(v), badge: v => badgeFor(v) },
        { key: 'finishCoverage', label: 'Finish Coverage', numeric: true, get: r => r.finishCoverage, format: v => fmtPct(v), badge: v => badgeFor(v) },
        { key: 'avgDays', label: 'Avg Days', numeric: true, get: r => r.avgDays ?? -1, format: v => (v < 0 ? '–' : fmtDays(v)) },
        { key: 'upcomingTotal', label: 'Upcoming', numeric: true, get: r => r.upcomingTotal, format: v => fmtInt(v) },
        { key: 'upcomingCoverage', label: 'Upcoming Coverage', numeric: true, get: r => r.upcomingCoverage, format: (v, r) => (r.upcomingTotal ? fmtPct(v) : '–'), badge: (v, r) => (r.upcomingTotal ? badgeFor(v) : 'badge-neutral') }
      ]
    });
  }

  function renderOrg(view) {
    const deptAvg = view.deptStats.length ? view.deptStats.reduce((sum, row) => sum + row.coverage, 0) / view.deptStats.length : null;
    byId('kpiDeptCount').textContent = fmtInt(view.deptStats.length);
    byId('kpiManagerCount').textContent = fmtInt(view.managerStats.length);
    byId('kpiSrCount').textContent = fmtInt(view.srStats.length);
    byId('kpiDeptAvgCoverage').textContent = fmtPct(deptAvg);

    renderBars('orgDeptBars', view.deptStats.map(row => ({
      label: row.name, value: row.total, display: fmtInt(row.total), sub: `${fmtPct(row.coverage)} · ${fmtInt(row.emails)} emails · ${fmtInt(row.notes)} notes`,
      tip: `${fmtInt(row.total)} assigned · ${fmtInt(row.emails)} emails sent · ${fmtInt(row.notes)} notes saved · ${fmtInt(row.completed)} completed · coverage ${fmtPct(row.coverage)} · finish ${fmtPct(row.finishCoverage)} · ${row.reps} reps`
    })), { color: '#0e7c7b' });

    renderColumns('orgManagerColumns', view.managerStats.map(row => ({
      label: row.name, value: row.total, display: fmtInt(row.total),
      sub: fmtPct(row.coverage), tip: `${fmtInt(row.total)} assigned · ${fmtInt(row.emails)} emails sent · ${fmtInt(row.notes)} notes saved · ${fmtInt(row.completed)} completed · audit coverage ${fmtPct(row.coverage)} · ${row.reps} reps`
    })), { color: '#0f2a43' });

    renderDonut('orgSrDonut', view.srStats.map(row => ({ label: row.name, value: row.total })), {
      label: 'Actions by SR Manager', centerLabel: 'Actions'
    });

    mountTable('orgRollupTable', {
      title: 'Org rollup table',
      caption: 'Org rollup table',
      rows: view.comboStats,
      initialSort: { key: 'total', dir: 'desc' },
      emptyText: 'No org rows match these filters.',
      columns: [
        { key: 'Department', label: 'Department', get: r => r.Department, strong: true },
        { key: 'Manager', label: 'Manager', get: r => r.Manager },
        { key: 'SR Manager', label: 'SR Manager', get: r => r['SR Manager'] },
        { key: 'reps', label: 'Reps', numeric: true, get: r => r.reps, format: v => fmtInt(v) },
        { key: 'total', label: 'Assigned', numeric: true, get: r => r.total, format: v => fmtInt(v) },
        { key: 'emails', label: 'Emails Sent', numeric: true, get: r => r.emails, format: v => fmtInt(v) },
        { key: 'notes', label: 'Notes Saved', numeric: true, get: r => r.notes, format: v => fmtInt(v) },
        { key: 'completed', label: 'Completed', numeric: true, get: r => r.completed, format: v => fmtInt(v) },
        { key: 'withAudit', label: 'With Audit', numeric: true, get: r => r.withAudit, format: v => fmtInt(v) },
        { key: 'coverage', label: 'Audit Coverage', numeric: true, get: r => r.coverage, format: v => fmtPct(v), badge: v => badgeFor(v) },
        { key: 'finishCoverage', label: 'Finish Coverage', numeric: true, get: r => r.finishCoverage, format: v => fmtPct(v), badge: v => badgeFor(v) },
        { key: 'avgDays', label: 'Avg Days', numeric: true, get: r => r.avgDays ?? -1, format: v => (v < 0 ? '–' : fmtDays(v)) },
        { key: 'upcomingTotal', label: 'Upcoming', numeric: true, get: r => r.upcomingTotal, format: v => fmtInt(v) }
      ]
    });
  }

  function renderUpcoming(view) {
    const m = view.metrics;
    byId('upcomingWindowChip').textContent = windowRangeLabel();
    byId('kpiUpcomingTotal').textContent = fmtInt(m.upcomingTotal);
    byId('kpiUpcomingTotalSub').textContent = `FactActivityDate in ${windowRangeLabel()}`;
    byId('kpiUpcomingWithAudit').textContent = fmtInt(m.upcomingWithAudit);
    byId('kpiUpcomingWithoutAudit').textContent = fmtInt(m.upcomingWithoutAudit);
    byId('kpiUpcomingAuditCoverage').textContent = fmtPct(m.upcomingCoverage);
    byId('kpiUpcomingShare').textContent = fmtPct(pct(m.upcomingTotal, m.total));

    const months = [...new Set(view.upcoming.map(row => row.HorizonMonth || row.FactActivityDate.slice(0, 7)))].sort();
    renderColumns('upcomingMonthColumns', months.map(month => {
      const rows = view.upcoming.filter(row => (row.HorizonMonth || row.FactActivityDate.slice(0, 7)) === month);
      const withAudit = rows.filter(row => state.auditFactIds.has(row.FactRecordID)).length;
      const monthEmails = rows.filter(isEmailFact).length;
      const monthNotes = rows.filter(hasNoteFact).length;
      return {
        label: monthLabel(month), value: rows.length, display: fmtInt(rows.length),
        sub: `${fmtInt(withAudit)} audited · ${fmtInt(monthEmails)} emails`,
        tip: `${rows.length} upcoming assigned · ${fmtInt(monthEmails)} emails sent · ${fmtInt(monthNotes)} notes saved · ${fmtInt(withAudit)} with audit (${fmtPct(pct(withAudit, rows.length))})`
      };
    }), { color: '#2f6fed', emptyText: 'No upcoming actions in this filter.' });

    const upcomingByDept = new Map();
    for (const row of view.upcoming) {
      const dept = orgFor(row.AccountRep).Department;
      upcomingByDept.set(dept, (upcomingByDept.get(dept) || 0) + 1);
    }
    renderDonut('upcomingDeptDonut', [...upcomingByDept.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })), {
      label: 'Upcoming by department', centerLabel: 'Upcoming'
    });

    mountTable('upcomingRepTable', {
      title: 'Upcoming 3 month by rep',
      caption: 'Upcoming 3 month by rep',
      rows: view.repStats.filter(row => row.upcomingTotal > 0 || row.total > 0),
      initialSort: { key: 'upcomingTotal', dir: 'desc' },
      emptyText: 'No upcoming actions match these filters.',
      columns: [
        { key: 'Rep', label: 'Rep', get: r => r.Rep, strong: true },
        { key: 'Department', label: 'Department', get: r => r.Department },
        { key: 'upcomingTotal', label: 'Upcoming', numeric: true, get: r => r.upcomingTotal, format: v => fmtInt(v) },
        { key: 'upcomingWithAudit', label: 'With Audit', numeric: true, get: r => r.upcomingWithAudit, format: v => fmtInt(v) },
        { key: 'upcomingEmails', label: 'Upcoming Emails', numeric: true, get: r => r.upcomingEmails, format: v => fmtInt(v) },
        { key: 'upcomingNotes', label: 'Upcoming Notes', numeric: true, get: r => r.upcomingNotes, format: v => fmtInt(v) },
        { key: 'upcomingWithoutAudit', label: 'No Audit', numeric: true, get: r => r.upcomingWithoutAudit, format: v => fmtInt(v) },
        { key: 'upcomingCoverage', label: 'Coverage', numeric: true, get: r => r.upcomingCoverage, format: (v, r) => (r.upcomingTotal ? fmtPct(v) : '–'), badge: (v, r) => (r.upcomingTotal ? badgeFor(v) : 'badge-neutral') },
        { key: 'share', label: 'Share of Upcoming', numeric: true, get: r => pct(r.upcomingTotal, m.upcomingTotal), format: v => fmtPct(v) }
      ]
    });

    const compare = byId('upcomingCompare');
    if (compare) {
      clear(compare);
      const tiles = [
        { cls: 'accent', label: 'Total Assigned', value: fmtInt(m.total), extra: 'Fact Table in filter' },
        { cls: 'accent-coral', label: 'Upcoming 3 Months', value: fmtInt(m.upcomingTotal), extra: `${fmtPct(pct(m.upcomingTotal, m.total))} of total` },
        { cls: 'accent-teal', label: 'Upcoming Emails Sent', value: fmtInt(m.upcomingEmails), extra: 'Email actions in window' },
        { cls: 'accent-teal', label: 'Upcoming Notes Saved', value: fmtInt(m.upcomingNotes), extra: 'Saved notes in window' },
        { cls: 'accent-teal', label: 'Upcoming with Audit', value: fmtInt(m.upcomingWithAudit), extra: fmtPct(m.upcomingCoverage) },
        { cls: 'accent-amber', label: 'Upcoming Coverage Gap', value: fmtInt(m.upcomingWithoutAudit), extra: 'No audit row yet' }
      ];
      for (const tile of tiles) {
        const node = el('div', `compare-tile ${tile.cls}`);
        node.append(el('p', 'label', tile.label), el('p', 'value', tile.value), el('p', 'extra', tile.extra));
        compare.append(node);
      }
    }

    const insights = byId('upcomingInsights');
    if (insights) {
      clear(insights);
      const gaps = view.repStats.filter(row => row.upcomingWithoutAudit > 0).sort((a, b) => b.upcomingWithoutAudit - a.upcomingWithoutAudit).slice(0, 2);
      const items = [];
      items.push({
        cls: m.upcomingCoverage >= 0.8 ? '' : 'warn',
        html: `<strong>${fmtInt(m.upcomingWithAudit)} of ${fmtInt(m.upcomingTotal)} upcoming actions</strong> already have an audit row (${fmtPct(m.upcomingCoverage)} coverage).`
      });
      if (gaps.length) items.push({ cls: 'bad', html: `<strong>${gaps.map(r => `${r.Rep} (${fmtInt(r.upcomingWithoutAudit)})`).join(', ')}</strong> have the most upcoming actions without audit rows.` });
      items.push({ cls: '', html: `<strong>Upcoming action counts:</strong> ${fmtInt(m.upcomingTotal)} assigned · ${fmtInt(m.upcomingEmails)} emails sent · ${fmtInt(m.upcomingNotes)} notes saved.` });
      const monthsText = months.map(month => `${monthLabel(month)}: ${fmtInt(view.upcoming.filter(row => (row.HorizonMonth || row.FactActivityDate.slice(0, 7)) === month).length)}`).join(' · ');
      items.push({ cls: '', html: `<strong>Forward workload:</strong> ${monthsText || 'no upcoming actions in scope'}.` });
      for (const item of items) {
        const div = el('div', `insight-item ${item.cls}`.trim());
        div.innerHTML = item.html;
        insights.append(div);
      }
    }
  }

  function monthLabel(key) {
    const [year, month] = String(key).split('-').map(Number);
    if (!year || !month) return key || '';
    return new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }

  function windowRangeLabel() {
    const meta = state.data?.meta || {};
    const first = meta.windowStart ? monthLabel(meta.windowStart.slice(0, 7)) : 'Dec 2026';
    let lastLabel = 'Feb 2027';
    if (meta.windowEnd) {
      const [y, m] = meta.windowEnd.split('-').map(Number);
      if (y && m) lastLabel = new Date(y, m - 2, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }
    return `${first} – ${lastLabel}`;
  }

  function updateFilterStatus(view) {
    const status = byId('filterStatus');
    if (!status) return;
    const active = [];
    if (state.filters.department) active.push(state.filters.department);
    if (state.filters.srManager) active.push(state.filters.srManager);
    if (state.filters.manager) active.push(state.filters.manager);
    if (state.filters.action) active.push(state.filters.action);
    if (state.filters.actionTag) active.push(state.filters.actionTag);
    if (state.filters.effectiveAction) active.push(state.filters.effectiveAction);
    if (state.filters.activityType) active.push(state.filters.activityType);
    status.textContent = active.length
      ? `${fmtInt(view.facts.length)} assigned · ${active.join(' / ')}`
      : `All data · ${fmtInt(view.facts.length)} assigned`;
  }

  function renderAll() {
    readFilters();
    const view = computeView();
    state.view = view;
    updateFilterStatus(view);
    renderSummary(view);
    renderAudit(view);
    renderLifecycle(view);
    renderReps(view);
    renderOrg(view);
    renderUpcoming(view);
  }

  // ---------------------------------------------------------------------------
  // Navigation and guided tour
  // ---------------------------------------------------------------------------
  function goToPage(pageId, options = {}) {
    if (!PAGE_ORDER.includes(pageId)) return;
    const changed = pageId !== state.currentPage;
    state.currentPage = pageId;
    document.querySelectorAll('[data-page-panel]').forEach(panel => {
      panel.hidden = panel.dataset.pagePanel !== pageId;
    });
    document.querySelectorAll('.nav-item[data-page]').forEach(button => {
      if (button.dataset.page === pageId) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    document.documentElement.dataset.page = pageId;
    if (state.tour.active && !options.fromTour) {
      state.tour.index = PAGE_ORDER.indexOf(pageId);
      updateTourBar();
    }
    if (changed && !options.initial) {
      const main = byId('report-main');
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      if (options.focusMain && main) main.focus({ preventScroll: true });
    }
  }

  function updateTourBar() {
    const bar = byId('tourBar');
    if (!bar) return;
    const index = state.tour.index;
    const pageId = PAGE_ORDER[index];
    const info = TOUR_TEXT[pageId];
    byId('tourStep').textContent = `Page ${index + 1} of ${PAGE_ORDER.length}`;
    byId('tourTitle').textContent = info.title;
    byId('tourText').textContent = info.text;
    byId('tourPrev').disabled = index === 0;
    byId('tourNext').textContent = index === PAGE_ORDER.length - 1 ? 'Finish ✓' : 'Next →';
  }

  function startTour(trigger) {
    state.lastTourTrigger = trigger || document.activeElement;
    state.tour.active = true;
    state.tour.index = 0;
    byId('tourBar').hidden = false;
    updateTourBar();
    goToPage(PAGE_ORDER[state.tour.index], { fromTour: true });
  }

  function nextTour() {
    if (!state.tour.active) return;
    if (state.tour.index >= PAGE_ORDER.length - 1) {
      exitTour(true);
      return;
    }
    state.tour.index += 1;
    goToPage(PAGE_ORDER[state.tour.index], { fromTour: true });
    updateTourBar();
  }

  function prevTour() {
    if (!state.tour.active || state.tour.index <= 0) return;
    state.tour.index -= 1;
    goToPage(PAGE_ORDER[state.tour.index], { fromTour: true });
    updateTourBar();
  }

  function exitTour(finished = false) {
    if (!state.tour.active) return;
    state.tour.active = false;
    byId('tourBar').hidden = true;
    const trigger = state.lastTourTrigger;
    if (trigger && typeof trigger.focus === 'function' && document.contains(trigger)) trigger.focus({ preventScroll: true });
    const status = byId('filterStatus');
    if (status) {
      const original = status.textContent;
      status.textContent = finished ? 'Demo tour complete · all pages reviewed' : original;
      setTimeout(() => { if (byId('filterStatus') === status) updateFilterStatus(state.view || computeView()); }, 3200);
    }
  }

  // ---------------------------------------------------------------------------
  // Tooltip handling
  // ---------------------------------------------------------------------------
  function showTip(target, evt) {
    const tip = byId('vizTooltip');
    if (!tip || !target.dataset.tip) return;
    tip.innerHTML = target.dataset.tip;
    tip.hidden = false;
    const rect = target.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let left = (evt && typeof evt.clientX === 'number') ? evt.clientX + 14 : rect.left + rect.width / 2 - tipRect.width / 2;
    let top = (evt && typeof evt.clientY === 'number') ? evt.clientY + 16 : rect.top - tipRect.height - 8;
    left = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, left));
    top = Math.max(8, Math.min(window.innerHeight - tipRect.height - 8, top));
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function hideTip() {
    const tip = byId('vizTooltip');
    if (tip) tip.hidden = true;
  }

  function installTooltipHandlers() {
    document.addEventListener('mouseover', event => {
      const target = event.target.closest?.('[data-tip]');
      if (target) showTip(target, event);
    });
    document.addEventListener('mousemove', event => {
      const target = event.target.closest?.('[data-tip]');
      if (target) showTip(target, event);
    });
    document.addEventListener('mouseout', event => {
      const target = event.target.closest?.('[data-tip]');
      if (target) hideTip();
    });
    document.addEventListener('focusin', event => {
      const target = event.target.closest?.('[data-tip]');
      if (target) showTip(target);
    });
    document.addEventListener('focusout', event => {
      const target = event.target.closest?.('[data-tip]');
      if (target) hideTip();
    });
    window.addEventListener('scroll', hideTip, { passive: true });
  }

  // ---------------------------------------------------------------------------
  // Wire-up
  // ---------------------------------------------------------------------------
  function installHandlers() {
    document.querySelectorAll('.nav-item[data-page]').forEach(button => {
      button.addEventListener('click', () => goToPage(button.dataset.page, { focusMain: true }));
    });
    document.querySelectorAll('.guide-link[data-goto]').forEach(button => {
      button.addEventListener('click', () => goToPage(button.dataset.goto, { focusMain: true }));
    });
    ['f-department', 'f-sr', 'f-manager', 'f-action', 'f-tag', 'f-effective', 'f-activity'].forEach(id => {
      byId(id)?.addEventListener('change', renderAll);
    });
    const reset = () => {
      ['f-department', 'f-sr', 'f-manager', 'f-action', 'f-tag', 'f-effective', 'f-activity'].forEach(id => { if (byId(id)) byId(id).value = ''; });
      renderAll();
    };
    byId('resetFilters')?.addEventListener('click', reset);
    byId('guideResetFilters')?.addEventListener('click', reset);
    byId('auditTableSearch')?.addEventListener('input', event => {
      state.search.auditRepTable = event.target.value;
      paintTable('auditRepTable');
    });
    byId('repTableSearch')?.addEventListener('input', event => {
      state.search.repScoreTable = event.target.value;
      paintTable('repScoreTable');
    });
    const starts = [byId('railTourStart'), byId('topTourStart'), byId('guideTourStart')];
    starts.forEach(button => button?.addEventListener('click', () => startTour(button)));
    byId('tourNext')?.addEventListener('click', nextTour);
    byId('tourPrev')?.addEventListener('click', prevTour);
    byId('tourExit')?.addEventListener('click', () => exitTour(false));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && state.tour.active) {
        event.preventDefault();
        exitTour(false);
      }
    });
    installTooltipHandlers();
    const dvBtn = byId('dvSignInBtn');
    if (dvBtn) dvBtn.addEventListener('click', async () => {
      dvBtn.disabled = true;
      dvBtn.textContent = 'Signing in…';
      try {
        if (window.AT && window.AT.dvSignIn) await window.AT.dvSignIn();
        const data = await loadData();
        populateFilters();
        renderAll();
        dvBtn.textContent = 'Loaded: ' + (data.meta && data.meta.label ? data.meta.label : 'Dataverse');
      } catch (e) {
        dvBtn.textContent = 'Sign in to Dataverse';
        dvBtn.disabled = false;
        const loading = byId('loadingState');
        if (loading) { loading.hidden = false; loading.textContent = 'Dataverse load failed: ' + (e && e.message ? e.message : e); loading.style.color = '#b42318'; }
      }
    });
  }

  async function init() {
    installHandlers();
    try {
      await loadData();
      populateFilters();
      renderAll();
      goToPage('summary', { initial: true });
      const loading = byId('loadingState');
      if (loading) loading.hidden = true;
    } catch (error) {
      const loading = byId('loadingState');
      if (loading) {
        loading.textContent = `Could not load data: ${error.message}. Sign in to Dataverse or check dv-live.js / test-data.json.`;
        loading.style.color = '#b42318';
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

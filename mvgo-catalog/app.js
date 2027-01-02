/* MVGO Catalog Counts — local visual report
   Reads test-data.json (exported from the MVGO Catalog Combined table).
   Plain DOM only. All data goes in through textContent / setAttribute. */
(() => {
  'use strict';

  const GUIDE = [
    {
      name: 'MVGO Catalog Submitted',
      color: '#2f6fed',
      dataset: 'ACT Catalog Activity',
      body: 'Rep submitted a completed catalog request. This is the main catalog outcome in the ACT Catalog Activity dataset (SourceType AM, Cadence or Prospecting). The Action column shows the opportunity chosen.'
    },
    {
      name: 'MVGO Link Generated',
      color: '#0e9f8a',
      dataset: 'ACT Catalog Activity',
      body: 'A catalog link was generated for the customer. Logged in the ACT Catalog Activity dataset as a step before submission, and counted in the catalog total.'
    },
    {
      name: 'MVGO Sync',
      color: '#d98e04',
      dataset: 'ACT Catalog Activity',
      body: 'Catalog sync event on the customer record. Logged in the ACT Catalog Activity dataset (SourceType Cadence, AM or Prospecting).'
    },
    {
      name: 'MVGO-Form Request-Manual',
      color: '#7a5af8',
      dataset: 'ACT Catalog Activity',
      body: 'Manual catalog request captured through the MVGO form. Sits in the ACT Catalog Activity dataset with SourceType MVGO and Action MVGO-Manual-Form Entry. Notes and Action Message hold the call summary.'
    },
    {
      name: 'MVGO Catalog Opened',
      color: '#c2410c',
      dataset: 'ACT Catalog Activity',
      body: 'A catalog was opened. Rare event in the ACT Catalog Activity dataset; it is kept so the total matches the source rows.'
    },
    {
      name: 'Manual Catalog Request',
      color: '#0e7490',
      dataset: 'Manual Catalog Request',
      body: 'One row for every record in the Manual Catalog Request dataset (SourceType Manual Catalog). Requested Action and Category Opportunity come from the manual request; Notes hold the call instructions.'
    }
  ];
  const ACT = 'ACT Catalog Activity';
  const MANUAL = 'Manual Catalog Request';
  const PAGE_SIZE = 50;
  const NAV_TITLES = {
    overview: 'Overview',
    leaderboard: 'Last 2 Weeks Leaderboard',
    export: 'Last 2 Weeks Data Export',
    guide: 'Activity Type Guide',
    recommend: 'Catalog Recommendations'
  };

  const numberFmt = new Intl.NumberFormat('en-US');
  const pctFmt = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const $ = id => document.getElementById(id);
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }
  function fmtInt(value) { return numberFmt.format(Number(value) || 0); }
  function fmtPct(part, whole) { return whole > 0 ? pctFmt.format(part / whole) : '0.0%'; }
  function cleanText(value) {
    return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // Manual requests store Category as a JSON array string such as ["Foodservice","Breakroom"].
  // Show it as a plain list in the export table and CSV.
  function prettyCategory(value) {
    const raw = String(value ?? '').trim();
    if (!raw.startsWith('[')) return raw;
    try {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) return list.map(item => String(item).trim()).filter(Boolean).join('; ');
    } catch { /* keep the raw text */ }
    return raw.replace(/^\[|\]$/g, '').replace(/"/g, '').split(',').map(part => part.trim()).filter(Boolean).join('; ');
  }

  /* ---------- Dates (local calendar days, YYYY-MM-DD strings) ---------- */
  function isoOf(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  function todayIso() { return isoOf(new Date()); }
  function addDays(iso, days) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    return isoOf(dt);
  }
  function parseIso(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function fmtDay(iso) {
    const dt = parseIso(iso);
    return `${dt.getDate()} ${dt.toLocaleString('en-US', { month: 'short' })} ${dt.getFullYear()}`;
  }
  function fmtDayShort(iso) {
    const dt = parseIso(iso);
    return { day: String(dt.getDate()), month: dt.toLocaleString('en-US', { month: 'short' }) };
  }
  function fmtUsDate(iso) {
    const [y, m, d] = String(iso || '').split('-');
    return d ? `${m}/${d}/${y}` : '';
  }
  function rangeLabel(start, end) {
    if (!start && !end) return 'All dates';
    if (!start) return `Up to ${fmtDay(end)}`;
    if (!end) return `From ${fmtDay(start)}`;
    if (start > end) return 'Invalid date range';
    return start === end ? fmtDay(start) : `${fmtDay(start)} – ${fmtDay(end)}`;
  }

  /* ---------- State ---------- */
  const state = {
    rows: [],
    meta: null,
    page: 'overview',
    exportPage: 1,
    exportSearch: '',
    filters: {
      window: 'l2w', from: '', to: '',
      branch: '', dataset: '', activity: '', manager: '', department: '', rep: ''
    }
  };

  function l2wBounds() {
    const end = todayIso();
    return { start: addDays(end, -13), end };
  }
  function windowLabel() {
    const w = state.filters.window;
    if (w === 'l2w') return 'Last 2 Weeks';
    if (w === '30') return 'Last 30 Days';
    if (w === '90') return 'Last 90 Days';
    if (w === 'all') return 'All Time';
    return 'Custom Range';
  }
  function currentWindow() {
    const { window } = state.filters;
    const l2w = l2wBounds();
    if (window === 'l2w') return { start: l2w.start, end: l2w.end };
    if (window === 'all') return { start: '', end: '' };
    if (window === '30') return { start: addDays(l2w.end, -29), end: l2w.end };
    if (window === '90') return { start: addDays(l2w.end, -89), end: l2w.end };
    return { start: state.filters.from || '', end: state.filters.to || '' };
  }

  function matchNonRep(row) {
    const f = state.filters;
    if (f.branch && row.Branch !== f.branch) return false;
    if (f.dataset && row.Dataset !== f.dataset) return false;
    if (f.activity && row.ActivityType !== f.activity) return false;
    if (f.manager && row.Manager !== f.manager) return false;
    if (f.department && row.Department !== f.department) return false;
    return true;
  }
  function inRange(row, start, end) {
    const d = row.EventDate || '';
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  }
  function rowsForScope({ date = true, rep = true } = {}) {
    const win = date ? currentWindow() : null;
    const selectedRep = state.filters.rep;
    return state.rows.filter(row => {
      if (!matchNonRep(row)) return false;
      if (rep && selectedRep && row.Rep !== selectedRep) return false;
      if (win && !inRange(row, win.start, win.end)) return false;
      return true;
    });
  }

  /* ---------- Selects ---------- */
  function fillSelect(id, values) {
    const select = $(id);
    const current = select.value;
    const options = [select.options[0]];
    select.textContent = '';
    options.forEach(opt => select.append(opt));
    values.forEach(value => {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = value;
      select.append(opt);
    });
    select.value = values.includes(current) ? current : '';
  }
  function distinct(rows, key) {
    return [...new Set(rows.map(r => r[key]).filter(v => v !== null && v !== undefined && v !== ''))]
      .sort((a, b) => String(a).localeCompare(String(b), 'en', { sensitivity: 'base' }));
  }
  function buildSelects() {
    fillSelect('f-branch', distinct(state.rows, 'Branch'));
    fillSelect('f-dataset', distinct(state.rows, 'Dataset'));
    fillSelect('f-activity', distinct(state.rows, 'ActivityType'));
    fillSelect('f-manager', distinct(state.rows, 'Manager'));
    fillSelect('f-department', distinct(state.rows, 'Department'));
    fillSelect('f-rep', distinct(state.rows, 'Rep'));
  }

  /* ---------- Rendering helpers ---------- */
  function kpiCard({ label, value, sub, accent }) {
    const card = el('article', `kpi${accent ? ` accent-${accent}` : ''}`);
    card.append(el('p', 'kpi-label', label), el('p', 'kpi-value', value), el('p', 'kpi-sub', sub || ''));
    return card;
  }

  function renderBars(container, items, { total = 0, color = '', top = 8, emptyText = 'No records match the current filters.' } = {}) {
    container.textContent = '';
    if (!items.length) {
      container.append(el('li', 'empty-state', emptyText));
      return;
    }
    const sorted = [...items].sort((a, b) => b.value - a.value);
    const shown = sorted.slice(0, top);
    if (sorted.length > top) {
      const rest = sorted.slice(top);
      shown.push({ label: `Other (${rest.length})`, value: rest.reduce((sum, item) => sum + item.value, 0) });
    }
    const max = Math.max(1, ...shown.map(item => item.value));
    for (const item of shown) {
      const li = el('li', 'bar-row');
      const label = el('span', 'bar-label', item.label);
      label.title = item.label;
      const track = el('span', 'bar-track');
      const fill = el('span', `bar-fill${item.colorClass || color ? ` ${item.colorClass || color}` : ''}`);
      if (item.colorHex) {
        fill.classList.remove('teal', 'gold');
        fill.style.background = item.colorHex;
      }
      fill.style.width = `${Math.max(item.value > 0 ? 2 : 0, Math.round((item.value / max) * 100))}%`;
      track.append(fill);
      const value = el('span', 'bar-value', fmtInt(item.value));
      if (total > 0) {
        const share = el('span', 'bar-share', fmtPct(item.value, total));
        value.append(share);
      }
      li.append(label, track, value);
      container.append(li);
    }
  }

  function groupCount(rows, key) {
    const map = new Map();
    for (const row of rows) {
      const value = row[key] || 'Unassigned';
      map.set(value, (map.get(value) || 0) + 1);
    }
    return [...map.entries()].map(([label, value]) => ({ label, value }));
  }

  /* ---------- Overview ---------- */
  function renderOverview(rows) {
    const total = rows.length;
    const act = rows.filter(r => r.Dataset === ACT).length;
    const manual = rows.filter(r => r.Dataset === MANUAL).length;
    const reps = new Set(rows.map(r => r.Rep).filter(Boolean)).size;
    const notes = rows.filter(r => String(r.Notes ?? '').trim() !== '').length;

    const kpis = $('overviewKpis');
    kpis.textContent = '';
    kpis.append(
      kpiCard({ label: 'Total Catalog Count', value: fmtInt(total), sub: rangeLabel(currentWindow().start, currentWindow().end), accent: 'blue' }),
      kpiCard({ label: 'ACT Catalog Activity', value: fmtInt(act), sub: `${fmtPct(act, total)} of records`, accent: 'teal' }),
      kpiCard({ label: 'Manual Catalog Request', value: fmtInt(manual), sub: `${fmtPct(manual, total)} of records`, accent: 'gold' }),
      kpiCard({ label: 'Reps with Requests', value: fmtInt(reps), sub: `Avg ${total && reps ? (total / reps).toFixed(1) : '0.0'} per rep` }),
      kpiCard({ label: 'Notes Captured', value: fmtPct(notes, total), sub: `${fmtInt(notes)} of ${fmtInt(total)} records` })
    );

    // Signature: rolling 14-day strip (always the last-2-weeks bounds, under the non-date filters).
    const bounds = l2wBounds();
    const selectedRep = state.filters.rep;
    const stripRows = state.rows.filter(row => matchNonRep(row) && (!selectedRep || row.Rep === selectedRep) && inRange(row, bounds.start, bounds.end));
    const days = [];
    for (let i = 0; i < 14; i += 1) {
      const iso = addDays(bounds.start, i);
      const dayRows = stripRows.filter(r => r.EventDate === iso);
      days.push({
        iso,
        act: dayRows.filter(r => r.Dataset === ACT).length,
        manual: dayRows.filter(r => r.Dataset === MANUAL).length
      });
    }
    const maxDay = Math.max(1, ...days.map(d => d.act + d.manual));
    const strip = $('dailyStrip');
    strip.textContent = '';
    const barMaxPx = 124;
    let stripPeak = null;
    for (const day of days) {
      const totalDay = day.act + day.manual;
      if (!stripPeak || totalDay > stripPeak.total) stripPeak = { iso: day.iso, total: totalDay };
      const col = el('div', `strip-day${totalDay === 0 ? ' is-empty' : ''}`);
      const bar = el('div', 'strip-bar');
      const actPx = day.act > 0 ? Math.max(2, Math.round((day.act / maxDay) * barMaxPx)) : 0;
      const manPx = day.manual > 0 ? Math.max(2, Math.round((day.manual / maxDay) * barMaxPx)) : 0;
      if (day.manual > 0) {
        const seg = el('span', 'strip-manual');
        seg.style.height = `${manPx}px`;
        bar.append(seg);
      }
      if (day.act > 0) {
        const seg = el('span', 'strip-act');
        seg.style.height = `${actPx}px`;
        bar.append(seg);
      }
      col.append(el('span', 'strip-total', totalDay ? fmtInt(totalDay) : '–'), bar);
      const short = fmtDayShort(day.iso);
      const dateEl = el('span', 'strip-date');
      dateEl.append(el('strong', null, short.day), el('span', null, short.month));
      col.append(dateEl);
      col.title = `${fmtDay(day.iso)}: ${fmtInt(totalDay)} records (${fmtInt(day.act)} ACT, ${fmtInt(day.manual)} manual)`;
      strip.append(col);
    }
    strip.setAttribute('aria-label',
      `Catalog records per day from ${fmtDay(bounds.start)} to ${fmtDay(bounds.end)}. Peak: ${fmtDay(stripPeak.iso)} with ${stripPeak.total} records. Total ${stripRows.length} records.`);
    $('stripSub').textContent = `${rangeLabel(bounds.start, bounds.end)} · ${fmtInt(stripRows.length)} records · peak ${fmtDay(stripPeak.iso)} (${fmtInt(stripPeak.total)})`;

    renderBars($('branchBars'), groupCount(rows, 'Branch'), { total });
    renderBars($('topRepBars'), groupCount(rows, 'Rep'), { total, color: 'teal', top: 8 });
    renderBars($('deptBars'), groupCount(rows, 'Department'), { total, top: 8 });
    renderBars($('mgrBars'), groupCount(rows, 'Manager'), { total, top: 8 });

    const mix = GUIDE.map(item => {
      const value = rows.filter(r => r.ActivityType === item.name).length;
      return { label: item.name, value, colorHex: item.color };
    }).filter(item => item.value > 0);
    renderBars($('activityBars'), mix, { total, top: 6, emptyText: 'No records match the current filters.' });
  }

  /* ---------- Leaderboard ---------- */
  function buildLeaderboard() {
    const win = currentWindow();
    const bounds = { start: win.start, end: win.end };
    const pool = state.rows.filter(row => matchNonRep(row) && inRange(row, win.start, win.end));
    const byRep = new Map();
    for (const row of pool) {
      const name = row.Rep || 'Unassigned';
      if (!byRep.has(name)) {
        byRep.set(name, { rep: name, manager: row.Manager || '', department: row.Department || '', branch: row.Branch || '', act: 0, manual: 0, latest: '' });
      }
      const item = byRep.get(name);
      if (row.Dataset === ACT) item.act += 1; else item.manual += 1;
      const stamp = row.EventDateTime || '';
      if (stamp > item.latest) {
        item.latest = stamp;
        item.manager = row.Manager || item.manager;
        item.department = row.Department || item.department;
        item.branch = row.Branch || item.branch;
      }
    }
    const list = [...byRep.values()].map(item => ({ ...item, total: item.act + item.manual }));
    list.sort((a, b) => (b.total - a.total) || a.rep.localeCompare(b.rep));
    let rank = 0;
    let previousTotal = null;
    list.forEach((item, index) => {
      if (previousTotal === null || item.total !== previousTotal) {
        rank = index + 1;
        previousTotal = item.total;
      }
      item.rank = rank;
    });
    const grand = list.reduce((sum, item) => sum + item.total, 0);
    list.forEach(item => { item.share = grand > 0 ? item.total / grand : 0; });
    return { bounds, list, grand, poolCount: pool.length };
  }

  function renderLeaderboard() {
    const { bounds, list, grand, poolCount } = buildLeaderboard();
    if (state.page === 'leaderboard') $('pageTitle').textContent = `${windowLabel()} Leaderboard`;
    const selectedRep = state.filters.rep;
    const shown = selectedRep ? list.filter(item => item.rep === selectedRep) : list;
    const total = poolCount;
    const act = list.reduce((sum, item) => sum + item.act, 0);
    const manual = list.reduce((sum, item) => sum + item.manual, 0);
    const active = list.length;

    $('leaderboardNote').textContent = '';
    const note = $('leaderboardNote');
    note.append(
      el('strong', null, `${rangeLabel(bounds.start, bounds.end)}. `),
      document.createTextNode('Reps are ranked by total catalog records in this window under the current filters.')
    );

    const kpis = $('leaderboardKpis');
    kpis.textContent = '';
    kpis.append(
      kpiCard({ label: `${windowLabel()} Total`, value: fmtInt(total), sub: `${fmtInt(active)} active reps`, accent: 'blue' }),
      kpiCard({ label: `${windowLabel()} ACT`, value: fmtInt(act), sub: `${fmtPct(act, total)} of window`, accent: 'teal' }),
      kpiCard({ label: `${windowLabel()} Manual`, value: fmtInt(manual), sub: `${fmtPct(manual, total)} of window`, accent: 'gold' }),
      kpiCard({ label: `Reps Active`, value: fmtInt(active), sub: `Grand total ${fmtInt(grand)}` }),
      kpiCard({ label: 'Avg per Rep', value: active ? (total / active).toFixed(1) : '0.0', sub: 'Records per active rep' })
    );

    const body = $('leaderboardBody');
    body.textContent = '';
    if (!shown.length) {
      const tr = el('tr');
      const td = el('td', 'empty-state', list.length
        ? `The selected rep has no catalog records in ${rangeLabel(bounds.start, bounds.end)} under the current filters.`
        : `No catalog records in ${rangeLabel(bounds.start, bounds.end)} match the current filters.`);
      td.colSpan = 9;
      tr.append(td);
      body.append(tr);
      return;
    }
    const maxShare = Math.max(...list.map(item => item.share), 0.0001);
    const maxTotal = Math.max(...list.map(item => item.total), 1);
    for (const item of shown) {
      const tr = el('tr');
      if (item.rank <= 3) tr.className = 'is-top-3';
      else if (item.rank <= 5) tr.className = 'is-top-5';

      const rankTd = el('td', 'num');
      const pill = el('span', `rank-pill${item.rank <= 3 ? ' top-3' : item.rank <= 5 ? ' top-5' : ''}`, `#${item.rank}`);
      rankTd.append(pill);

      const repTd = el('td');
      repTd.append(el('strong', null, item.rep));

      tr.append(
        rankTd,
        repTd,
        el('td', null, item.manager || '—'),
        el('td', null, item.department || '—'),
        el('td', null, item.branch || '—'),
        el('td', 'num', fmtInt(item.act)),
        el('td', 'num', fmtInt(item.manual))
      );
      const totalTd = el('td', 'num total-cell', fmtInt(item.total));
      tr.append(totalTd);

      const shareTd = el('td', 'num share-cell');
      const wrap = el('span', 'share-wrap');
      const track = el('span', 'share-track');
      const fill = el('span', 'share-fill');
      fill.style.width = `${Math.max(item.total > 0 ? 4 : 0, Math.round((item.share / maxShare) * 100))}%`;
      track.append(fill);
      wrap.append(el('span', null, fmtPct(item.total, grand)), track);
      shareTd.append(wrap);
      tr.append(shareTd);
      tr.title = `${item.rep}: ${fmtInt(item.total)} of ${fmtInt(grand)} records`;
      tr.dataset.total = String(item.total);
      body.append(tr);
    }
  }

  /* ---------- Data export ---------- */
  function exportRows() {
    const rows = rowsForScope({ date: true, rep: true });
    const needle = state.exportSearch.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(row => {
      const hay = [row.Rep, row.Company, row.AccountNumber, row.Category, row.Notes, row.ContactName, row.Manager, row.Department, row.Branch, row.ActivityType, row.Dataset, row.Action, row.Concern]
        .map(value => String(value ?? '').toLowerCase()).join(' ');
      return hay.includes(needle);
    });
  }

  function renderExport() {
    const win = currentWindow();
    const rows = exportRows();
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (state.exportPage > totalPages) state.exportPage = totalPages;
    if (state.exportPage < 1) state.exportPage = 1;
    const start = (state.exportPage - 1) * PAGE_SIZE;
    const slice = rows.slice(start, start + PAGE_SIZE);

    const note = $('exportNote');
    note.textContent = '';
    note.append(
      el('strong', null, `${fmtInt(rows.length)} records in ${rangeLabel(win.start, win.end)}`),
      document.createTextNode(' with the current filters. Each row is one catalog event from ACT Catalog Activity or Manual Catalog Request. Download CSV gives every matching row, not only this page.')
    );

    const body = $('exportBody');
    body.textContent = '';
    if (!slice.length) {
      const tr = el('tr');
      const td = el('td', 'empty-state', 'No records match the current filters and search text.');
      td.colSpan = 13;
      tr.append(td);
      body.append(tr);
    } else {
      for (const row of slice) {
        const tr = el('tr');
        const notes = cleanText(row.Notes);
        tr.append(
          el('td', null, fmtUsDate(row.EventDate)),
          el('td', null, row.Dataset || ''),
          el('td', null, row.Rep || ''),
          el('td', null, row.Manager || ''),
          el('td', null, row.Department || ''),
          el('td', null, row.Branch || ''),
          el('td', null, row.ActivityType || ''),
          el('td', null, prettyCategory(row.Category)),
          el('td', null, row.Action || ''),
          el('td', null, row.Company || ''),
          el('td', null, row.AccountNumber || ''),
          el('td', null, row.ContactName || '')
        );
        const notesTd = el('td', 'notes-cell');
        const clip = el('span', 'notes-clip', notes || '—');
        clip.title = notes;
        notesTd.append(clip);
        tr.append(notesTd);
        body.append(tr);
      }
    }

    $('exportCount').textContent = rows.length
      ? `Showing ${fmtInt(start + 1)}–${fmtInt(start + slice.length)} of ${fmtInt(rows.length)} records`
      : 'No records to show';
    $('exportPage').textContent = `Page ${state.exportPage} of ${totalPages}`;
    $('exportPrev').disabled = state.exportPage <= 1;
    $('exportNext').disabled = state.exportPage >= totalPages;
    $('downloadCsv').disabled = rows.length === 0;
  }

  function csvCell(value) {
    let text = String(value ?? '');
    // Guard against spreadsheet formula injection.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function downloadCsv() {
    const rows = exportRows();
    if (!rows.length) return;
    const header = ['Date', 'Dataset', 'Rep', 'Manager', 'Department', 'Branch', 'Activity type', 'Category', 'Action', 'Company', 'Account number', 'Contact', 'Notes'];
    const lines = [header.map(csvCell).join(',')];
    for (const row of rows) {
      lines.push([
        row.EventDate, row.Dataset, row.Rep, row.Manager, row.Department, row.Branch,
        row.ActivityType, prettyCategory(row.Category), row.Action, row.Company, row.AccountNumber,
        row.ContactName, cleanText(row.Notes)
      ].map(csvCell).join(','));
    }
    const blob = new Blob(['\ufeff' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    const win = currentWindow();
    const stamp = `${win.start || 'start'}_to_${win.end || 'today'}`;
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = `mvgo-catalog-${stamp}.csv`;
    link.rel = 'noopener';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- Activity guide ---------- */
  function renderGuide(rows) {
    const total = rows.length;
    const cards = $('guideCards');
    cards.textContent = '';
    const counts = GUIDE.map(item => {
      const typeRows = rows.filter(r => r.ActivityType === item.name);
      const act = typeRows.filter(r => r.Dataset === ACT).length;
      const manual = typeRows.filter(r => r.Dataset === MANUAL).length;
      return { ...item, total: typeRows.length, act, manual };
    });
    for (const item of counts) {
      const card = el('article', 'guide-card');
      const chip = el('span', 'guide-chip');
      chip.style.background = item.color;
      const content = el('div');
      content.append(el('h3', null, item.name));
      const meta = el('p', 'guide-meta');
      meta.append(
        el('span', null, `${fmtInt(item.total)} records`),
        el('span', null, `${fmtPct(item.total, total)} of filtered rows`),
        el('span', 'dataset-tag', item.dataset)
      );
      content.append(meta, el('p', 'guide-body', item.body));
      card.append(chip, content);
      cards.append(card);
    }

    const body = $('guideBody');
    body.textContent = '';
    const sorted = [...counts].sort((a, b) => (b.total - a.total) || a.name.localeCompare(b.name));
    if (!sorted.length) {
      const tr = el('tr');
      const td = el('td', 'empty-state', 'No records match the current filters.');
      td.colSpan = 6;
      tr.append(td);
      body.append(tr);
      return;
    }
    for (const item of sorted) {
      const tr = el('tr');
      const nameTd = el('td');
      const dot = el('span', 'key-dot');
      dot.style.background = item.color;
      dot.style.marginRight = '8px';
      nameTd.append(dot, document.createTextNode(item.name));
      tr.append(
        nameTd,
        el('td', null, item.dataset),
        el('td', 'num', fmtInt(item.act)),
        el('td', 'num', fmtInt(item.manual)),
        el('td', 'num', fmtInt(item.total)),
        el('td', 'num', fmtPct(item.total, total))
      );
      body.append(tr);
    }
  }

  /* ---------- Status, page switch, main render ---------- */
  function updateStatus(rows) {
    const win = currentWindow();
    const warning = rangeWarning();
    const warningEl = $('filterWarning');
    if (warningEl) {
      warningEl.hidden = !warning;
      warningEl.textContent = warning;
    }
    const chip = $('windowChip');
    if (warning) {
      $('filterStatus').textContent = 'No records shown. Fix the custom date range to see results.';
      chip.textContent = '';
      chip.append(el('strong', null, '0 records'), document.createTextNode(' · Check custom dates'));
      return;
    }
    const totalAll = state.rows.length;
    const reps = new Set(rows.map(r => r.Rep).filter(Boolean)).size;
    $('filterStatus').textContent = rows.length
      ? `Showing ${fmtInt(rows.length)} of ${fmtInt(totalAll)} records · ${fmtInt(reps)} rep${reps === 1 ? '' : 's'} · ${rangeLabel(win.start, win.end)}`
      : `No records match the current filters for ${rangeLabel(win.start, win.end)}.`;
    chip.textContent = '';
    chip.append(el('strong', null, `${fmtInt(rows.length)} records`), document.createTextNode(` · ${rangeLabel(win.start, win.end)}`));
  }

  function showPage(name, updateUrl = true) {
    if (!NAV_TITLES[name]) name = 'overview';
    state.page = name;
    document.querySelectorAll('.nav-item').forEach(btn => {
      if (btn.dataset.page === name) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    ['overview', 'leaderboard', 'export', 'guide', 'recommend'].forEach(key => {
      $(`page-${key}`).hidden = key !== name;
    });
    if (name === 'leaderboard') $('pageTitle').textContent = `${windowLabel()} Leaderboard`;
    else $('pageTitle').textContent = NAV_TITLES[name];
    window.scrollTo(0, 0);
    if (updateUrl) syncUrl();
  }

  /* ---------- Recommendations (accounts to send a catalog) ---------- */
  function renderRecommendations() {
    // Use all history (ignore date window) but respect non-date filters.
    const rows = rowsForScope({ date: false, rep: true });
    const body = $('recommendBody');
    if (!body) return;
    body.textContent = '';
    const cutoff = addDays(todayIso(), -30);
    const byAccount = new Map();
    for (const row of rows) {
      const key = (row.Company || row.AccountNumber || '').trim() || 'Unknown';
      if (!byAccount.has(key)) {
        byAccount.set(key, { company: key, account: row.AccountNumber || '', rep: row.Rep || '', branch: row.Branch || '', manager: row.Manager || '', lastDate: '', count: 0 });
      }
      const item = byAccount.get(key);
      item.count += 1;
      const d = row.EventDate || '';
      if (d > item.lastDate) {
        item.lastDate = d;
        item.rep = row.Rep || item.rep;
        item.branch = row.Branch || item.branch;
        item.manager = row.Manager || item.manager;
        item.account = row.AccountNumber || item.account;
      }
    }
    const candidates = [...byAccount.values()]
      .filter(item => !item.lastDate || item.lastDate < cutoff)
      .sort((a, b) => (a.lastDate || '').localeCompare(b.lastDate || ''));
    if (!candidates.length) {
      const tr = el('tr');
      const td = el('td', 'empty-state', 'No accounts need a catalog right now.');
      td.colSpan = 8;
      tr.append(td);
      body.append(tr);
      return;
    }
    for (const item of candidates) {
      const tr = el('tr');
      tr.append(
        el('td', null, item.company),
        el('td', null, item.account || '—'),
        el('td', null, item.rep || 'Unassigned'),
        el('td', null, item.branch || 'Unassigned'),
        el('td', null, item.manager || 'Unassigned'),
        el('td', null, item.lastDate ? fmtDay(item.lastDate) : 'Never'),
        el('td', 'num', fmtInt(item.count)),
        el('td', null, 'Send catalog')
      );
      body.append(tr);
    }
  }

  function render() {
    if (!state.rows.length) return;
    const rows = rowsForScope({ date: true, rep: true });
    updateStatus(rows);
    renderOverview(rows);
    renderLeaderboard();
    renderExport();
    renderGuide(rows);
    renderRecommendations();
  }

  function resetFilters() {
    state.filters = { window: 'l2w', from: '', to: '', branch: '', dataset: '', activity: '', manager: '', department: '', rep: '' };
    state.exportSearch = '';
    state.exportPage = 1;
    ['f-branch', 'f-dataset', 'f-activity', 'f-manager', 'f-department', 'f-rep'].forEach(id => { $(id).value = ''; });
    $('f-window').value = 'l2w';
    const bounds = l2wBounds();
    $('f-from').value = bounds.start;
    $('f-to').value = bounds.end;
    $('fromField').hidden = true;
    $('toField').hidden = true;
    $('exportSearch').value = '';
    render();
    syncUrl();
  }

  function readFilters() {
    const f = state.filters;
    f.window = $('f-window').value;
    f.branch = $('f-branch').value;
    f.dataset = $('f-dataset').value;
    f.activity = $('f-activity').value;
    f.manager = $('f-manager').value;
    f.department = $('f-department').value;
    f.rep = $('f-rep').value;
    const custom = f.window === 'custom';
    $('fromField').hidden = !custom;
    $('toField').hidden = !custom;
    if (custom) {
      f.from = $('f-from').value;
      f.to = $('f-to').value;
    } else {
      f.from = '';
      f.to = '';
    }
  }

  /* ---------- URL state (keep page, filters, search and export page on refresh) ---------- */
  const FILTER_KEYS = ['branch', 'dataset', 'activity', 'manager', 'department', 'rep'];
  function isIsoDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const dt = parseIso(value);
    return !Number.isNaN(dt.getTime()) && isoOf(dt) === value;
  }
  function rangeWarning() {
    const f = state.filters;
    return f.window === 'custom' && f.from && f.to && f.from > f.to
      ? 'From date is after To date. Choose a From date on or before the To date.'
      : '';
  }
  function syncUrl() {
    const params = new URLSearchParams();
    if (NAV_TITLES[state.page] && state.page !== 'overview') params.set('page', state.page);
    const f = state.filters;
    if (f.window && f.window !== 'l2w') params.set('window', f.window);
    if (f.window === 'custom') {
      if (f.from) params.set('from', f.from);
      if (f.to) params.set('to', f.to);
    }
    FILTER_KEYS.forEach(key => { if (f[key]) params.set(key, f[key]); });
    if (state.exportSearch) params.set('q', state.exportSearch);
    if (state.exportPage > 1) params.set('exportPage', String(state.exportPage));
    const query = params.toString();
    const nextUrl = `${location.pathname}${query ? `?${query}` : ''}${location.hash}`;
    if (`${location.pathname}${location.search}${location.hash}` !== nextUrl) {
      try { history.replaceState(null, '', nextUrl); } catch { /* keep the page usable when history is blocked */ }
    }
  }
  function restoreFromUrl() {
    const params = new URLSearchParams(location.search);
    const page = params.get('page') || '';
    if (NAV_TITLES[page]) state.page = page;
    const win = params.get('window') || 'l2w';
    state.filters.window = ['l2w', 'all', '30', '90', 'custom'].includes(win) ? win : 'l2w';
    $('f-window').value = state.filters.window;
    FILTER_KEYS.forEach(key => {
      const select = $(`f-${key}`);
      const value = params.get(key) || '';
      select.value = [...select.options].some(opt => opt.value === value) ? value : '';
    });
    const bounds = l2wBounds();
    const from = params.get('from') || '';
    const to = params.get('to') || '';
    $('f-from').value = isIsoDate(from) ? from : bounds.start;
    $('f-to').value = isIsoDate(to) ? to : bounds.end;
    readFilters();
    state.exportSearch = params.get('q') || '';
    $('exportSearch').value = state.exportSearch;
    const pageNumber = Number.parseInt(params.get('exportPage') || '1', 10);
    state.exportPage = Number.isFinite(pageNumber) && pageNumber > 0 ? pageNumber : 1;
  }

  function wireEvents() {
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => showPage(btn.dataset.page));
    });
    const filterIds = ['f-window', 'f-branch', 'f-dataset', 'f-activity', 'f-manager', 'f-department', 'f-rep', 'f-from', 'f-to'];
    filterIds.forEach(id => {
      $(id).addEventListener('change', () => {
        if (id === 'f-window' && $('f-window').value === 'custom') {
          const bounds = l2wBounds();
          if (!$('f-from').value) $('f-from').value = bounds.start;
          if (!$('f-to').value) $('f-to').value = bounds.end;
        }
        readFilters();
        state.exportPage = 1;
        render();
        syncUrl();
      });
    });
    $('f-reset').addEventListener('click', resetFilters);
    $('exportSearch').addEventListener('input', event => {
      state.exportSearch = event.target.value;
      state.exportPage = 1;
      renderExport();
      syncUrl();
    });
    $('exportPrev').addEventListener('click', () => {
      state.exportPage -= 1;
      renderExport();
      syncUrl();
    });
    $('exportNext').addEventListener('click', () => {
      state.exportPage += 1;
      renderExport();
      syncUrl();
    });
    $('downloadCsv').addEventListener('click', downloadCsv);
  }

  function showLoadError(error) {
    $('loadError').hidden = false;
    if (error) $('loadError').append(el('pre', 'muted', String(error.message || error)));
    $('filterStatus').textContent = 'Data not loaded.';
    $('windowChip').textContent = 'Data not loaded';
  }

  async function init() {
    wireEvents();
    showPage('overview', false);
    const bounds = l2wBounds();
    $('f-from').value = bounds.start;
    $('f-to').value = bounds.end;
    try {
      let data;
      if (typeof window.loadMVGOData === 'function') {
        $('filterStatus').textContent = 'Loading live data from Dataverse…';
        data = await window.loadMVGOData();
      } else {
        const res = await fetch('test-data.json', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status} for test-data.json`);
        data = await res.json();
      }
      if (!Array.isArray(data.rows)) throw new Error('Data has no rows list.');
      state.rows = data.rows;
      state.meta = { generatedAt: data.generatedAt, rowCount: data.rowCount, sourceNote: (data.meta && data.meta.sourceNote) || '' };
      const note = $('dataSourceNote');
      if (note && state.meta.sourceNote) note.textContent = state.meta.sourceNote;
      buildSelects();
      restoreFromUrl();
      showPage(state.page, true);
      render();
    } catch (error) {
      showLoadError(error);
    }
  }

  init();
})();

(function () {
  'use strict';

  const {
    esc, num, fmtInt, fmtMoney, fmtMoney2, fmtPct, fmtNum1, fmtNum2,
    kpi, bars, columns, lineChart, setCard, fillTable, tableBlock
  } = window.ReportingUI;

  const REFRESH_MS = 300000;
  const PAGES = {
    overview: { title: 'Overview', eyebrow: 'Reporting Suite', sub: 'One local view for actions, 12-month sales, calls, logins, logistics, leads and workforce.' },
    actions: { title: 'Actions', eyebrow: 'Action Tracker', sub: 'Per action counts: Total Assigned, Emails Sent, Notes Saved and Actions Completed by Action, Action tag and Effective action.' },
    sales: { title: 'Sales', eyebrow: '12-Month Tracking', sub: 'Sales and gross profit per action, per account, per rep and per status.' },
    calls: { title: 'Calls', eyebrow: 'Call Detail', sub: 'Call volume, direction, result and hourly pattern from CSW Calls plus the Avaya catalog.' },
    logins: { title: 'Login / Logout', eyebrow: 'Logged In Today', sub: 'Who is logged in on the latest data day, plus login volume, hours and shift flags.' },
    logistics: { title: 'Logistics & Leads', eyebrow: 'Issue Flow and Lead Conversion', sub: 'Logistics status and completion time plus lead volume, quotes and conversion.' },
    workforce: { title: 'Workforce', eyebrow: 'People and Requests', sub: 'Employees, time off, approvals, reviews, MVGO requests and prospecting.' },
    sources: { title: 'Data Sources', eyebrow: 'Catalog and Field Dictionary', sub: 'What was ingested, how each table is used, and the normalized field names.' }
  };
  const state = { data: null, sales: { rep: '', action: '', status: '', month: '' }, calls: { rep: '', direction: '', result: '' }, loginQuery: '' };
  let countdownLeft = REFRESH_MS / 1000;
  let loading = false;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];

  function countdownText() {
    const m = Math.floor(countdownLeft / 60);
    const s = Math.max(0, countdownLeft % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function updateClock() {
    const el = $('#countdown');
    if (el) el.textContent = countdownText();
  }

  function resetCountdown() {
    countdownLeft = Math.round(REFRESH_MS / 1000);
    updateClock();
  }

  function renderLoginBanner() {
    const s = state.data.logins.summary;
    const banner = withTestIds => `<div>
      <p class="big"${withTestIds ? ' data-testid="login-banner-title"' : ''}>${fmtInt(s.loggedInLatestDay)} agents logged in on the latest data day</p>
      <p>Latest data day: <strong>${esc(s.latestDate)}</strong>. First login ${esc(s.firstLoginLatestDay || '—')}, last logout ${esc(s.lastLogoutLatestDay || '—')}. In a live refresh, this is today.</p>
    </div>
    <div class="banner-stats">
      <div><b${withTestIds ? ' data-testid="login-today-count"' : ''}>${fmtInt(s.loggedInLatestDay)}</b><span>Logged in latest day</span></div>
      <div><b>${fmtNum2(s.avgHoursLatestDay)}</b><span>Avg hours latest day</span></div>
      <div><b>${fmtInt(s.shortLatestDay)}</b><span>Short shifts</span></div>
      <div><b>${fmtInt(s.extendedLatestDay)}</b><span>Extended shifts</span></div>
    </div>`;
    const b = $('#loginBanner'); if (b) b.innerHTML = banner(false);
    const p = $('#loginPageBanner'); if (p) p.innerHTML = banner(true);
    const chip = $('#dataAsOfChip'); if (chip) chip.textContent = 'Data as of ' + s.latestDate;
  }

  function renderOverview() {
    const d = state.data;
    const o = d.overview;
    setCard('overviewKpis', [
      kpi('Tracked Actions', fmtInt(o.totalActions), `Audit coverage ${fmtPct(o.auditCoverage)} · Upcoming ${fmtInt(o.upcoming)}`, '', 'kpi-overview-actions'),
      kpi('12M Sales', fmtMoney(o.sales), `Gross margin ${fmtPct(o.margin)}`, 'good', 'kpi-overview-sales'),
      kpi('Calls', fmtInt(o.calls), `${fmtPct(d.calls.summary.answerRate)} established · ${fmtNum2(d.calls.summary.avgMinutes)} min avg`, '', 'kpi-overview-calls'),
      kpi('Logged In Latest Day', fmtInt(o.loggedInLatestDay), `Latest data day ${esc(o.latestLoginDate)}`, 'good', 'kpi-overview-logged-in'),
      kpi('Active Employees', fmtInt(o.activeEmployees), `of ${fmtInt(d.workforce.employees.summary.total)} employees`, ''),
      kpi('Logistics Logs', fmtInt(o.logistics), `${fmtPct(d.logistics.summary.completed / Math.max(1, d.logistics.summary.logs))} completed`, ''),
      kpi('Leads', fmtInt(o.leads), `${fmtPct(d.leads.summary.conversionRate)} converted`, '', 'kpi-overview-leads'),
      kpi('Upcoming 3 Months', fmtInt(o.upcoming), `${fmtPct(d.actions.upcomingCoverage)} have audit evidence`, 'warn')
    ].join(''));
    setCard('overviewSalesCard', `<h3>12-month sales trend</h3><p class="card-sub">${esc(d.sales.summary.windowStart)} to ${esc(d.sales.summary.windowEnd)} · ${fmtInt(d.sales.summary.orders)} invoice lines</p>` + lineChart(d.sales.monthly.map(m => ({ label: m.month, value: m.sales })), { format: v => '$' + Math.round(v / 1000) + 'k', label: m => m.label.slice(5), aria: '12-month sales trend' }));
    setCard('overviewActionCard', `<h3>Actions by department</h3><p class="card-sub">Audit coverage by team</p>` + bars(d.actions.byDept.map(x => ({ label: x.name, value: x.total })), { limit: 8, color: 'var(--teal)' }));
    setCard('overviewCallsCard', `<h3>Calls by result</h3><p class="card-sub">${fmtInt(d.calls.summary.calls)} calls in the local extract</p>` + bars(d.calls.byResult.map(x => ({ label: x.name, value: x.calls })), { limit: 5, colors: ['var(--teal)', 'var(--amber)', 'var(--coral)'] }));
    setCard('overviewWorkforceCard', `<h3>Employees by department</h3><p class="card-sub">${fmtInt(d.workforce.employees.summary.active)} active of ${fmtInt(d.workforce.employees.summary.total)}</p>` + bars(d.workforce.employees.byDept.map(x => ({ label: x.name, value: x.count })), { limit: 7, colors: ['var(--navy-2)', 'var(--teal)', 'var(--amber)', 'var(--coral)'] }));
    const map = [
      ['sales', 'Sales', '12-month sales by action, account, rep and status.'],
      ['calls', 'Calls', 'Volume, direction, result and hourly pattern.'],
      ['logins', 'Login / Logout', 'Logged in today and shift quality.'],
      ['logistics', 'Logistics & Leads', 'Issue flow, completion time and lead conversion.'],
      ['workforce', 'Workforce', 'Employees, time off, approvals, reviews, MVGO and prospecting.'],
      ['sources', 'Data Sources', 'Source catalog and normalized field dictionary.']
    ];
    $('#pageMap').innerHTML = map.map(([page, title, text]) => `<button type="button" class="map-card" data-goto="${page}"><strong>${esc(title)}</strong><span>${esc(text)}</span></button>`).join('');
    $$('#pageMap [data-goto]').forEach(btn => btn.addEventListener('click', () => showPage(btn.dataset.goto)));
    $('#overviewNotes').innerHTML = `<strong>Local test build.</strong> ${d.meta.notes.map(esc).join(' ')}`;
  }

  function renderActions() {
    const a = state.data.actions;
    setCard('actionsKpis', [
      kpi('Total Assigned', fmtInt(a.totalAssigned ?? a.total), `${fmtInt(a.activeReps)} active reps · ${fmtNum1(a.avgPerRep)} per rep`, '', 'kpi-actions-assigned'),
      kpi('Emails Sent', fmtInt(a.emailsSent), 'Fact actions with an email activity', '', 'kpi-actions-emails'),
      kpi('Notes Saved', fmtInt(a.notesSaved), 'Non-email facts with a saved note', '', 'kpi-actions-notes'),
      kpi('Actions Completed', fmtInt(a.completed), `${fmtInt(a.inProgress)} in progress · ${fmtInt(a.pending)} pending`, 'good', 'kpi-actions-completed'),
      kpi('Audit Coverage', fmtPct(a.auditCoverage), `${fmtInt(a.withAudit)} with audit · ${fmtInt(a.withoutAudit)} without`, a.auditCoverage >= 0.7 ? 'good' : 'warn', 'kpi-actions-audit-coverage'),
      kpi('Finish Coverage', fmtPct(a.finishCoverage), `${fmtInt(a.withFinish)} with a finish value`, 'good', 'kpi-actions-finish-coverage'),
      kpi('Avg Start to Finish', fmtNum1(a.avgDays) + ' days', 'First audit row to last audit row', '', 'kpi-actions-avg-days'),
      kpi('Upcoming 3 Months', fmtInt(a.upcoming), `${fmtPct(a.upcomingCoverage)} have audit evidence`, 'warn', 'kpi-actions-upcoming')
    ].join(''));
    setCard('actionsByActionCard', `<h3>Action counts by action</h3><p class="card-sub">Total assigned per Action value</p>` + bars((a.byAction || []).map(x => ({ label: x.name, value: x.total })), { limit: 8, color: 'var(--teal)' }));
    setCard('actionsByTagCard', `<h3>Action counts by action tag</h3><p class="card-sub">Action Tag parsed from the saved note</p>` + bars((a.byTag || []).map(x => ({ label: x.name, value: x.total })), { limit: 8, color: 'var(--navy-2)' }));
    setCard('actionsByEffectiveCard', `<h3>Action counts by effective action</h3><p class="card-sub">Effective Action finish value</p>` + bars((a.byEffective || []).map(x => ({ label: x.name, value: x.total })), { limit: 8, colors: ['var(--teal)', 'var(--amber)', 'var(--coral)', 'var(--navy-2)'] }));
    setCard('actionsUpcomingCard', `<h3>Upcoming actions by month</h3><p class="card-sub">Current month plus the next two months</p>` + columns(a.upcomingMonths.map(x => ({ label: x.name.slice(5), value: x.count })), { color: 'var(--coral)', aria: 'Upcoming actions by month' }));
    setCard('actionsFieldCard', `<h3>Audit field changes</h3><p class="card-sub">Action, Action tag and Effective action change events</p>` + bars(a.fields.map(x => ({ label: x.name, value: x.count })), { limit: 8, colors: ['var(--amber)', 'var(--teal)', 'var(--coral)'] }));
    fillTable('actionsScorecard', {
      caption: 'Per action scorecard',
      headers: ['Action', 'Assigned', 'Emails sent', 'Notes saved', 'Completed', 'Audited', 'Audit cover', 'Finish cover'],
      rows: (a.byAction || []).map(r => [esc(r.name), fmtInt(r.total), fmtInt(r.emails), fmtInt(r.notes), fmtInt(r.completed), fmtInt(r.audited), fmtPct(r.coverage), fmtPct(r.finishCoverage)]),
      numeric: [1, 2, 3, 4, 5, 6, 7]
    });
    const rows = a.byRep.map(r => [esc(r.Rep), esc(r.Department), fmtInt(r.Total), fmtInt(r.Emails ?? 0), fmtInt(r.Notes ?? 0), fmtInt(r.Audited), fmtInt(r.Finish), fmtInt(r.Upcoming), fmtPct(r.AuditCoverage), fmtNum1(r.AvgDays) + ' d']);
    fillTable('actionsRepTable', {
      caption: 'Rep action counts',
      headers: ['Rep', 'Department', 'Assigned', 'Emails sent', 'Notes saved', 'Audited', 'Finish', 'Upcoming', 'Audit cover', 'Avg days'],
      rows, numeric: [2, 3, 4, 5, 6, 7, 8, 9]
    });
  }

  function salesFiltered() {
    const detail = state.data.sales.detail || [];
    const f = state.sales;
    const rows = detail.filter(r => (!f.rep || r.rep === f.rep) && (!f.action || r.action === f.action) && (!f.status || r.status === f.status) && (!f.month || r.month === f.month));
    const sales = rows.reduce((s, r) => s + num(r.sales), 0);
    const gp = rows.reduce((s, r) => s + num(r.gp), 0);
    const orders = rows.reduce((s, r) => s + num(r.orders), 0);
    const accounts = new Set(rows.map(r => r.account)).size;
    return { rows, sales, gp, margin: sales ? gp / sales : 0, orders, accounts, avgOrder: orders ? sales / orders : 0 };
  }

  function fillSelect(id, values, labelAll) {
    const el = document.getElementById(id);
    if (!el) return;
    const current = el.value;
    el.innerHTML = `<option value="">${esc(labelAll)}</option>` + values.map(v => `<option value="${esc(v.value)}">${esc(v.label)}</option>`).join('');
    if (values.some(v => String(v.value) === current)) el.value = current;
  }

  function initSalesFilters() {
    const s = state.data.sales;
    fillSelect('salesRep', s.byRep.map(r => ({ value: r.rep, label: r.rep })), 'All reps');
    fillSelect('salesAction', s.byAction.map(r => ({ value: r.action, label: r.action || 'No action' })), 'All actions');
    fillSelect('salesStatus', s.byStatus.map(r => ({ value: r.status, label: r.status || 'No status' })), 'All statuses');
    fillSelect('salesMonth', s.monthly.map(r => ({ value: r.month, label: r.month })), 'All months');
    ['salesRep', 'salesAction', 'salesStatus', 'salesMonth'].forEach(id => {
      const el = document.getElementById(id);
      if (el && !el.dataset.bound) {
        el.dataset.bound = '1';
        el.addEventListener('change', () => {
          state.sales.rep = $('#salesRep').value;
          state.sales.action = $('#salesAction').value;
          state.sales.status = $('#salesStatus').value;
          state.sales.month = $('#salesMonth').value;
          renderSales();
        });
      }
    });
    const reset = $('#salesReset');
    if (reset && !reset.dataset.bound) {
      reset.dataset.bound = '1';
      reset.addEventListener('click', () => {
        state.sales = { rep: '', action: '', status: '', month: '' };
        ['salesRep', 'salesAction', 'salesStatus', 'salesMonth'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        renderSales();
      });
    }
  }

  function sumBy(rows, keyFn, valueFn) {
    const totals = new Map();
    rows.forEach(row => {
      const key = keyFn(row) || '—';
      totals.set(key, (totals.get(key) || 0) + num(valueFn(row)));
    });
    return [...totals.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  }

  function renderSales() {
    const d = state.data.sales;
    const f = salesFiltered();
    const month = state.sales.month;
    const hasFilter = Boolean(state.sales.rep || state.sales.action || state.sales.status || state.sales.month);
    const trendMap = new Map();
    f.rows.forEach(r => trendMap.set(r.month, (trendMap.get(r.month) || 0) + num(r.sales)));
    const trend = [...trendMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([m, sales]) => ({ month: m, sales }));
    const repCount = new Set(f.rows.map(r => r.rep)).size;
    setCard('salesKpis', [
      kpi(month ? `Sales · ${month}` : '12M Sales', fmtMoney(f.sales), month ? `Filtered to ${month}` : '12 months ending ' + d.summary.windowEnd, 'good', 'sales-total'),
      kpi(month ? `Gross Profit · ${month}` : '12M Gross Profit', fmtMoney(f.gp), `Margin ${fmtPct(f.margin)}`, '', 'sales-gp'),
      kpi('Sales Orders', fmtInt(f.orders), `${fmtNum2(f.avgOrder)} average order`, ''),
      kpi('Active Accounts', fmtInt(f.accounts), `of ${fmtInt(d.summary.accounts)} total accounts`, ''),
      kpi('Gross Margin', fmtPct(f.margin), `Sales window ${esc(d.summary.windowStart)} to ${esc(d.summary.windowEnd)}`, ''),
      kpi('Sales per Rep', fmtMoney(f.sales / Math.max(1, repCount)), `${repCount} reps in view`, '')
    ].join(''));
    setCard('salesTrendCard', `<h3>12M sales by month</h3><p class="card-sub">${hasFilter ? 'Filtered sales by month' : 'Trailing 12 months'}</p>` + lineChart(trend.map(m => ({ label: m.month, value: m.sales })), { format: v => '$' + Math.round(v / 1000) + 'k', label: m => m.label.slice(5), aria: '12M sales by month' }));
    const repRows = sumBy(f.rows, r => r.rep, r => r.sales);
    setCard('salesRepCard', `<h3>Sales by rep</h3><p class="card-sub">${hasFilter ? 'Filtered sales' : 'All actions, statuses and months'}</p>` + bars(repRows, { limit: 10, format: fmtMoney, colors: ['var(--teal)', 'var(--navy-2)', 'var(--amber)', 'var(--coral)'] }));
    const itemRows = sumBy(f.rows, r => r.itemGroup || 'Unclassified', r => r.sales);
    setCard('salesItemCard', `<h3>Sales by item group</h3><p class="card-sub">${hasFilter ? 'Filtered sales' : 'All 12-month local sales'}</p>` + bars(itemRows, { limit: 6, format: fmtMoney, colors: ['var(--teal)', 'var(--navy-2)', 'var(--amber)'] }));
    const actionRows = sumBy(f.rows, r => r.action || 'No action', r => r.sales);
    setCard('salesActionCard', `<h3>Sales by action</h3><p class="card-sub">${hasFilter ? 'Filtered sales' : 'All reps, statuses and months'}</p>` + bars(actionRows, { limit: 8, format: fmtMoney, colors: ['var(--amber)', 'var(--teal)'] }));
    const statusRows = sumBy(f.rows, r => r.status || 'No status', r => r.sales);
    setCard('salesStatusCard', `<h3>Sales by status</h3><p class="card-sub">${hasFilter ? 'Filtered sales' : 'All reps, actions and months'}</p>` + bars(statusRows, { limit: 8, format: fmtMoney, colors: ['var(--coral)', 'var(--teal)', 'var(--amber)'] }));
    const rows = f.rows.slice(0, 80).map(r => [esc(r.month), esc(r.accountName), esc(r.rep), esc(r.itemGroup || '—'), esc(r.action), esc(r.status), fmtMoney2(r.sales), fmtMoney2(r.gp), fmtPct(r.margin), fmtInt(r.orders)]);
    $('#salesDetailSub').textContent = `Showing ${Math.min(80, rows.length)} of ${f.rows.length} month, account, rep, item group, action and status rows.`;
    fillTable('salesDetailTable', {
      caption: 'Sales detail',
      headers: ['Month', 'Account', 'Rep', 'Item group', 'Action', 'Status', 'Sales', 'Gross profit', 'Margin', 'Orders'],
      rows, numeric: [6, 7, 8, 9], empty: 'No rows match these filters.'
    });
  }

  function initCallFilters() {
    const c = state.data.calls;
    const repNames = [...new Set((c.byRep || []).map(r => r.rep).concat((c.detail || []).map(r => r.rep)))].filter(Boolean).sort((a, b) => a.localeCompare(b));
    fillSelect('callsRep', repNames.map(rep => ({ value: rep, label: rep })), 'All reps');
    fillSelect('callsDirection', c.byDirection.map(r => ({ value: r.name, label: r.name })), 'All directions');
    fillSelect('callsResult', c.byResult.map(r => ({ value: r.name, label: r.name })), 'All results');
    ['callsRep', 'callsDirection', 'callsResult'].forEach(id => {
      const el = document.getElementById(id);
      if (el && !el.dataset.bound) {
        el.dataset.bound = '1';
        el.addEventListener('change', () => {
          state.calls.rep = $('#callsRep').value;
          state.calls.direction = $('#callsDirection').value;
          state.calls.result = $('#callsResult').value;
          renderCalls();
        });
      }
    });
    const reset = $('#callsReset');
    if (reset && !reset.dataset.bound) {
      reset.dataset.bound = '1';
      reset.addEventListener('click', () => {
        state.calls = { rep: '', direction: '', result: '' };
        ['callsRep', 'callsDirection', 'callsResult'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        renderCalls();
      });
    }
  }

  function renderCalls() {
    const c = state.data.calls;
    const detail = c.detail || [];
    const f = state.calls;
    const hasFilter = Boolean(f.rep || f.direction || f.result);
    const rows = detail.filter(r => (!f.rep || r.rep === f.rep) && (!f.direction || r.direction === f.direction) && (!f.result || r.result === f.result));
    const sum = (list, key) => list.reduce((s, r) => s + num(r[key]), 0);
    const total = sum(rows, 'calls');
    const inbound = sum(rows.filter(r => r.direction === 'Inbound'), 'calls');
    const outbound = sum(rows.filter(r => r.direction === 'Outbound'), 'calls');
    const established = sum(rows.filter(r => r.result === 'Established'), 'calls');
    const minutes = sum(rows, 'durationMinutes');
    const avg = total ? minutes / total : 0;
    setCard('callsKpis', [
      kpi('Total Calls', fmtInt(total), hasFilter ? 'Filtered calls' : `${c.summary.windowStart} to ${c.summary.windowEnd}`, '', 'calls-total'),
      kpi('Inbound Calls', fmtInt(inbound), f.direction === 'Inbound' ? 'Filtered to inbound' : 'Calls shown', '', 'calls-inbound'),
      kpi('Outbound Calls', fmtInt(outbound), f.direction === 'Outbound' ? 'Filtered to outbound' : 'Calls shown', '', 'calls-outbound'),
      kpi('Established Calls', fmtInt(established), `${fmtPct(total ? established / total : 0)} answer rate`, 'good', 'calls-established'),
      kpi('Avg Call Minutes', fmtNum2(avg), `${fmtInt(minutes)} total minutes`, ''),
      kpi('Call Reps', fmtInt(new Set(rows.map(r => r.rep)).size), hasFilter ? 'Reps in filtered view' : 'Distinct reps in the extract', '')
    ].join(''));
    setCard('callsTrendCard', `<h3>Calls by month</h3><p class="card-sub">All calls in the local 2026 extract (ignores rep, direction and result filters)</p>` + lineChart(c.monthly.map(m => ({ label: m.month, value: m.calls })), { format: v => Math.round(v / 1000) + 'k', label: m => m.label.slice(5), aria: 'Calls by month' }));
    setCard('callsHourCard', `<h3>Calls by hour</h3><p class="card-sub">All calls by hour (ignores rep, direction and result filters)</p>` + columns(c.byHour.map(h => ({ label: String(h.hour).padStart(2, '0'), value: h.calls })), { color: 'var(--teal)', aria: 'Calls by hour' }));
    const directionRows = sumBy(rows, r => r.direction, r => r.calls);
    const resultRows = sumBy(rows, r => r.result, r => r.calls);
    setCard('callsDirectionCard', `<h3>Calls by direction</h3><p class="card-sub">${hasFilter ? 'Filtered calls' : 'All calls, inbound vs outbound'}</p>` + bars(directionRows, { limit: 4, colors: ['var(--navy-2)', 'var(--teal)'] }));
    setCard('callsResultCard', `<h3>Calls by result</h3><p class="card-sub">${hasFilter ? 'Filtered calls' : 'All calls, established, missed or no answer'}</p>` + bars(resultRows, { limit: 5, colors: ['var(--teal)', 'var(--amber)', 'var(--coral)'] }));
    const repMap = new Map();
    rows.forEach(r => {
      const key = r.rep || '—';
      let rep = repMap.get(key);
      if (!rep) {
        rep = { rep: key, calls: 0, inbound: 0, outbound: 0, established: 0, minutes: 0 };
        repMap.set(key, rep);
      }
      const calls = num(r.calls);
      rep.calls += calls;
      rep.minutes += num(r.durationMinutes);
      if (r.direction === 'Inbound') rep.inbound += calls;
      if (r.direction === 'Outbound') rep.outbound += calls;
      if (r.result === 'Established') rep.established += calls;
    });
    const repRows = [...repMap.values()]
      .filter(r => r.calls > 0)
      .map(r => ({ ...r, avgMinutes: r.calls ? r.minutes / r.calls : 0 }))
      .sort((a, b) => b.calls - a.calls || a.rep.localeCompare(b.rep))
      .slice(0, 20);
    const tableRows = repRows.map(r => [esc(r.rep), fmtInt(r.calls), fmtInt(r.inbound), fmtInt(r.outbound), fmtInt(r.established), fmtNum2(r.avgMinutes)]);
    fillTable('callsRepTable', {
      caption: 'Calls by rep',
      headers: ['Rep', 'Calls', 'Inbound', 'Outbound', 'Established', 'Avg min'],
      rows: tableRows, numeric: [1, 2, 3, 4, 5], empty: 'No reps match this filter.'
    });
  }

  function renderLogins() {
    const l = state.data.logins;
    const s = l.summary;
    setCard('loginKpis', [
      kpi('Logged In Latest Day', fmtInt(s.loggedInLatestDay), `Latest data day ${esc(s.latestDate)}`, 'good', 'login-today-kpi'),
      kpi('Avg Hours Latest Day', fmtNum2(s.avgHoursLatestDay), `2026 average ${fmtNum2(s.avgHours)}`, ''),
      kpi('Short Shifts Latest Day', fmtInt(s.shortLatestDay), `${fmtInt(s.shortShifts)} short shifts in 2026`, 'warn'),
      kpi('Extended Shifts Latest Day', fmtInt(s.extendedLatestDay), `${fmtInt(s.extendedShifts)} extended shifts in 2026`, ''),
      kpi('Agents in 2026', fmtInt(s.agents2026), `${fmtInt(s.rows2026)} login rows`, ''),
      kpi('Active Employees', fmtInt(state.data.workforce.employees.summary.active), 'Employee HUB active roster', '')
    ].join(''));
    setCard('loginTrendCard', `<h3>Monthly login rows</h3><p class="card-sub">2024 to latest 2026 data</p>` + lineChart(l.monthly.map(m => ({ label: m.MonthKey, value: m.Logins })), { format: v => Math.round(v / 1000) + 'k', label: m => m.label.slice(2), aria: 'Monthly login rows' }));
    setCard('loginShiftCard', `<h3>Shift flags in 2026</h3><p class="card-sub">Regular, short and extended shifts</p>` + bars(l.byShift.map(x => ({ label: x.shift, value: x.rows })), { limit: 4, colors: ['var(--teal)', 'var(--amber)', 'var(--coral)'] }));
    setCard('loginTopCard', bars(l.topAgents.map(a => ({ label: a.agent, value: a.hours })), { limit: 15, format: v => fmtNum1(v) + ' h', colors: ['var(--navy-2)', 'var(--teal)'] }));
    renderLoginTable();
  }

  function renderLoginTable() {
    const l = state.data.logins;
    const q = state.loginQuery.trim().toLowerCase();
    const rows = l.latestDay.filter(r => !q || r.agent.toLowerCase().includes(q));
    $('#loginTableSub').textContent = `Showing ${rows.length} of ${l.latestDay.length} agents on ${l.summary.latestDate}. Search to find a person.`;
    fillTable('loginTable', {
      caption: 'Latest day logins', captionSrOnly: true,
      headers: ['Agent', 'Login', 'Logout', 'Hours', 'Shift', 'Status'],
      rows: rows.map(r => [esc(r.agent), esc(r.login || '—'), esc(r.logout || '—'), fmtNum2(r.hours), esc(r.shift), esc(r.status)]),
      numeric: [3], empty: 'No agents match that search.'
    });
  }

  function renderLogistics() {
    const l = state.data.logistics;
    const s = l.summary;
    setCard('logisticsKpis', [
      kpi('Logistics Logs', fmtInt(s.logs), `${esc(s.windowStart)} to ${esc(s.windowEnd)}`, ''),
      kpi('Completed', fmtInt(s.completed), `${fmtPct(s.completed / Math.max(1, s.logs))} completion rate`, 'good'),
      kpi('Escalated', fmtInt(s.escalated), `${fmtInt(s.sentBack)} sent back`, s.escalated ? 'warn' : ''),
      kpi('Avg Completion Hours', fmtNum1(s.avgHours), 'Start to completion', ''),
      kpi('Coaching Opps', fmtInt(s.coachingOpps), 'Flagged in the log', ''),
      kpi('Recent Rows Kept', fmtInt(s.logs), 'Most recent 2,000 rows', '')
    ].join(''));
    setCard('logisticsStatusCard', `<h3>By status</h3><p class="card-sub">Log status mix</p>` + bars(l.byStatus.map(x => ({ label: x.name, value: x.count })), { limit: 8, colors: ['var(--teal)', 'var(--amber)', 'var(--coral)', 'var(--navy-2)'] }));
    setCard('logisticsIssueCard', `<h3>By issue type</h3><p class="card-sub">Top issue types</p>` + bars(l.byIssue.map(x => ({ label: x.name, value: x.count })), { limit: 8, color: 'var(--navy-2)' }));
    setCard('logisticsMonthCard', `<h3>By month</h3><p class="card-sub">Log volume</p>` + lineChart(l.monthly.map(m => ({ label: m.month, value: m.count })), { format: v => Math.round(v), label: m => m.label.slice(2), aria: 'Logistics by month' }));
    const logRows = l.recent.map(r => [esc(r.LogDate), esc(r.Rep), esc(r.AccountNumber), esc(r.Status), esc(r.IssueType), esc(r.Warehouse), fmtNum1(r.CompletionHours)]);
    fillTable('logisticsRecentTable', {
      caption: 'Recent logistics logs', captionSrOnly: true,
      headers: ['Date', 'Rep', 'Account', 'Status', 'Issue', 'Warehouse', 'Hours'],
      rows: logRows, numeric: [6], empty: 'No logistics rows.'
    });
    const ld = state.data.leads;
    const ls = ld.summary;
    setCard('leadsKpis', [
      kpi('Total Leads', fmtInt(ls.leads), `${fmtInt(ls.reps)} assigned reps`, '', 'leads-total'),
      kpi('Converted Leads', fmtInt(ls.converted), `${fmtPct(ls.conversionRate)} conversion`, ''),
      kpi('Quoted Leads', fmtInt(ls.quotes), 'Quote flag', ''),
      kpi('Large Opp Leads', fmtInt(ls.largeOpps), 'Large opportunity flag', ''),
      kpi('Assignments', fmtInt(ls.leads), 'Lead rows in the extract', '')
    ].join(''));
    setCard('leadsRepCard', `<h3>Leads by rep</h3><p class="card-sub">Lead volume</p>` + bars(ld.byRep.map(x => ({ label: x.rep, value: x.leads })), { limit: 10, color: 'var(--teal)' }));
    setCard('leadsRegionCard', `<h3>Leads by region</h3><p class="card-sub">Region in the source</p>` + bars(ld.byRegion.map(x => ({ label: x.name, value: x.leads })), { limit: 8, color: 'var(--amber)' }));
    fillTable('leadsRepTable', {
      caption: 'Leads by rep',
      headers: ['Rep', 'Leads', 'Converted', 'Quoted'],
      rows: ld.byRep.map(r => [esc(r.rep), fmtInt(r.leads), fmtInt(r.converted), fmtInt(r.quotes)]),
      numeric: [1, 2, 3]
    });
    fillTable('leadsRecentTable', {
      caption: 'Sample leads', captionSrOnly: true,
      headers: ['Account', 'Assigned rep', 'Quote', 'Large opp', 'Converted'],
      rows: ld.recent.slice(0, 20).map(r => [esc(r.AccountName), esc(r.AssignedRep), r.Quote ? 'Yes' : 'No', r.LargeOpp ? 'Yes' : 'No', r.Converted ? 'Yes' : 'No']),
      empty: 'No leads.'
    });
  }

  function initWorkforceTabs() {
    $$('.subtab').forEach(btn => btn.addEventListener('click', () => {
      $$('.subtab').forEach(b => b.setAttribute('aria-selected', String(b === btn)));
      $$('.subtab-panel').forEach(p => p.classList.toggle('active', p.dataset.tabPanel === btn.dataset.tab));
    }));
  }

  function renderWorkforce() {
    const w = state.data.workforce;
    const e = w.employees;
    setCard('wf-employees', `<div class="note"><strong>Employee HUB:</strong> ${fmtInt(e.summary.total)} employees, ${fmtInt(e.summary.active)} active and ${fmtInt(e.summary.inactive)} inactive.</div>
      <div class="kpi-grid">${kpi('Employees', fmtInt(e.summary.total), `${fmtInt(e.summary.departments)} departments`, '')}${kpi('Active', fmtInt(e.summary.active), 'Current roster', 'good')}${kpi('Inactive', fmtInt(e.summary.inactive), 'Not active', '')}${kpi('Managers', fmtInt(e.summary.managers), 'Distinct managers', '')}</div>
      <div class="grid-2"><div class="card"><h3>Employees by department</h3><p class="card-sub">Top departments</p>${bars(e.byDept.map(x => ({ label: x.name, value: x.count })), { limit: 10, color: 'var(--teal)' })}</div>
      <div class="card"><h3>Employees by manager</h3><p class="card-sub">Top managers</p>${bars(e.byManager.map(x => ({ label: x.name, value: x.count })), { limit: 10, color: 'var(--navy-2)' })}</div></div>
      <div class="card"><h3>Employee sample</h3><p class="card-sub">First 40 rows in the extract.</p>${tableBlock(['Employee', 'Status', 'Department', 'Title', 'Manager', 'Location'], e.sample.map(r => [esc(r['Employee Name']), esc(r.Status), esc(r.Department), esc(r.Title), esc(r.Manager), esc(r.Location)]), { caption: 'Employee sample', captionSrOnly: true })}</div>`);

    const t = w.timeOff;
    setCard('wf-timeoff', `<div class="kpi-grid">${kpi('Time Off Requests', fmtInt(t.summary.requests), `${esc(t.summary.windowStart)} to ${esc(t.summary.windowEnd)}`, '')}${kpi('PTO Hours', fmtNum1(t.summary.ptoHours), 'Requested hours', '')}${kpi('Approved', fmtInt(t.summary.approved), `${fmtPct(t.summary.approvalRate)} approval rate`, 'good')}${kpi('Completed', fmtInt(t.summary.completed), 'Marked completed', '')}</div>
      <div class="grid-3"><div class="card"><h3>By leave type</h3><p class="card-sub">Top leave types</p>${bars(t.byLeave.map(x => ({ label: x.name, value: x.count })), { limit: 8, color: 'var(--teal)' })}</div>
      <div class="card"><h3>By department</h3><p class="card-sub">Requests</p>${bars(t.byDept.map(x => ({ label: x.name, value: x.count })), { limit: 8, color: 'var(--navy-2)' })}</div>
      <div class="card"><h3>By month</h3><p class="card-sub">Request volume</p>${lineChart(t.monthly.map(m => ({ label: m.month, value: m.count })), { label: m => m.label.slice(2), aria: 'Time off by month' })}</div></div>
      <div class="card"><h3>Recent time off requests</h3><p class="card-sub">Most recent 20 rows.</p>${tableBlock(['Created', 'Employee', 'Department', 'Leave type', 'PTO hours', 'Approval', 'Completed'], t.recent.map(r => [esc((r.CreatedOn || '').slice(0, 10)), esc(r.EmployeeName), esc(r.Department), esc(r.LeaveType), fmtNum1(r.PTOHours), esc(r.ManagerApproval), esc(r.Completed)]), { caption: 'Recent time off requests', captionSrOnly: true, numeric: [4] })}</div>`);

    const a = w.approvals;
    setCard('wf-approvals', `<div class="kpi-grid">${kpi('Approvals', fmtInt(a.summary.total), 'Workflow rows', '')}${kpi('Approved', fmtInt(a.summary.approved), `${fmtPct(a.summary.approvalRate)} approval rate`, 'good')}${kpi('Completed', fmtInt(a.summary.completed), 'Completed status', '')}${kpi('Pending', fmtInt(a.summary.pending), 'Not completed', a.summary.pending ? 'warn' : '')}</div>
      <div class="card"><h3>Recent approvals</h3><p class="card-sub">Latest 20 rows.</p>${tableBlock(['Created', 'Completed', 'Owner', 'Status', 'Result', 'Priority'], a.recent.map(r => [esc((r.CreatedOn || '').slice(0, 10)), esc((r.CompletedOn || '').slice(0, 10)), esc(r.OwnerName), esc(r.Status), esc(r.Result), esc(r.Priority)]), { caption: 'Recent approvals', captionSrOnly: true })}</div>`);

    const r = w.reviews;
    setCard('wf-reviews', `<div class="kpi-grid">${kpi('Performance Reviews', fmtInt(r.summary.total), 'Review rows', '')}${kpi('Exceeds Ratings', fmtInt(r.summary.exceeds), 'Overall rating', 'good')}${kpi('Meets Ratings', fmtInt(r.summary.meets), 'Overall rating', '')}${kpi('Avg Outbound Calls', fmtInt(r.summary.avgOutbound), `${fmtInt(r.summary.outboundCalls)} total`, '')}</div>
      <div class="card"><h3>Review list</h3><p class="card-sub">All review rows in the local extract.</p>${tableBlock(['Employee', 'Review date', 'Type', 'Department', 'Manager', 'Overall rating', 'Outbound calls', 'Approval'], r.list.map(x => [esc(x.EmployeeName), esc(x.ReviewDate), esc(x.ReviewType), esc(x.Department), esc(x.Manager), esc(x.OverallRating), fmtInt(x.OutboundCalls), esc(x.ApprovalStatus)]), { caption: 'Review list', captionSrOnly: true, numeric: [6] })}</div>`);

    const m = w.mvgo;
    const ms = m.summary;
    setCard('wf-mvgo', `<div class="note"><strong>MVGO focus:</strong> recent 5,000 manual requests with normalized rep names, requested actions, primary concerns and primary categories.</div>
      <div class="kpi-grid">${kpi('MVGO Requests', fmtInt(ms.requests), `${esc(ms.windowStart)} to ${esc(ms.windowEnd)}`, '', 'kpi-mvgo-requests')}${kpi('MVGO Reps', fmtInt(ms.reps), `${fmtInt(ms.accounts)} accounts`, '', 'kpi-mvgo-reps')}${kpi('MVGO Notes Saved', fmtInt(ms.notesSaved), `${fmtPct(ms.notesRate)} of requests`, 'good', 'kpi-mvgo-notes')}${kpi('MVGO Action Requests', fmtInt(ms.actionRequests), 'Requested action is not Unspecified', '', 'kpi-mvgo-actions')}${kpi('MVGO Category Requests', fmtInt(ms.categoryRequests), 'Has a category opportunity', '', 'kpi-mvgo-categories')}${kpi('MVGO Pricing Concerns', fmtInt(ms.pricingConcerns), `Pricing · ${fmtInt(ms.completed)} completed`, 'warn', 'kpi-mvgo-pricing')}</div>
      <div class="grid-2"><div class="card"><h3>MVGO by requested action</h3><p class="card-sub">Normalized action mix</p>${bars((m.byAction || []).map(x => ({ label: x.name, value: x.count })), { limit: 8, color: 'var(--teal)' })}</div>
      <div class="card"><h3>MVGO by primary concern</h3><p class="card-sub">Top normalized concerns</p>${bars((m.byConcern || []).map(x => ({ label: x.name, value: x.count })), { limit: 8, color: 'var(--amber)' })}</div></div>
      <div class="grid-2"><div class="card"><h3>MVGO by primary category</h3><p class="card-sub">Top normalized categories</p>${bars((m.byCategory || []).map(x => ({ label: x.name, value: x.count })), { limit: 8, color: 'var(--navy-2)' })}</div>
      <div class="card"><h3>MVGO requests by month</h3><p class="card-sub">Request month trend for the recent view</p>${columns((m.byMonth || []).map(x => ({ label: x.name.slice(2), value: x.count })), { color: 'var(--teal)', aria: 'MVGO requests by month' })}</div></div>
      <div class="grid-2"><div class="card"><h3>MVGO requests by rep</h3><p class="card-sub">Top reps: requests, action requests and notes saved</p>${tableBlock(['Rep', 'Requests', 'Action requests', 'Notes saved'], (m.byRep || []).map(x => [esc(x.name), fmtInt(x.requests), fmtInt(x.actions), fmtInt(x.notes)]), { caption: 'MVGO requests by rep', captionSrOnly: true, numeric: [1, 2, 3] })}</div>
      <div class="card"><h3>Recent MVGO requests</h3><p class="card-sub">Latest 20 rows with primary concern.</p>${tableBlock(['Date', 'Employee', 'Company', 'Requested action', 'Primary concern', 'Status'], (m.recent || []).map(x => [esc((x.RequestDate || '').slice(0, 10)), esc(x.EmployeeName), esc(x.Company), esc(x.RequestedAction), esc(x.PrimaryConcern), esc(x.Status)]), { caption: 'Recent MVGO requests', captionSrOnly: true })}</div></div>`);

    const p = w.prospecting;
    setCard('wf-prospecting', `<div class="kpi-grid">${kpi('Prospecting Accounts', fmtInt(p.summary.accounts), `${esc(p.summary.windowStart)} to ${esc(p.summary.windowEnd)}`, '')}${kpi('Reps', fmtInt(p.summary.reps), 'Distinct reps', '')}${kpi('Actions', fmtInt(p.summary.actions), 'Distinct actions', '')}${kpi('Rows Kept', fmtInt(p.summary.accounts), 'Most recent 1,000 rows', '')}</div>
      <div class="grid-2"><div class="card"><h3>By action</h3><p class="card-sub">Top actions</p>${bars(p.byAction.map(x => ({ label: x.name, value: x.count })), { limit: 8, color: 'var(--teal)' })}</div>
      <div class="card"><h3>By rep</h3><p class="card-sub">Top reps</p>${bars(p.byRep.map(x => ({ label: x.name, value: x.count })), { limit: 10, color: 'var(--navy-2)' })}</div></div>
      <div class="card"><h3>Recent prospecting rows</h3><p class="card-sub">Latest 20 rows.</p>${tableBlock(['Created', 'Account', 'Rep', 'Action', 'Help status', 'Follow up'], p.recent.map(x => [esc((x.CreatedOn || '').slice(0, 10)), esc(x.AccountName), esc(x.Rep), esc(x.Action), esc(x.HelpStatus), esc(x.FollowUp)]), { caption: 'Recent prospecting rows', captionSrOnly: true })}</div>`);
  }

  function renderSources() {
    const d = state.data;
    const rows = d.sources;
    const totalRows = rows.reduce((s, r) => s + num(r.Rows), 0);
    const catalog = d.reportCatalog || [];
    const garage = catalog.filter(x => x.Source === 'Garage');
    const avaya = catalog.filter(x => x.Source === 'Avaya');
    const kindCount = (list, kind) => list.filter(x => x.Kind === kind).length;
    const catalogSub = `Garage: ${kindCount(garage, 'Page')} pages, ${kindCount(garage, 'Field')} fields, ${kindCount(garage, 'Measure')} measure · Avaya: ${kindCount(avaya, 'Page')} pages, ${kindCount(avaya, 'Measure')} measures`;
    setCard('sourcesKpis', [
      kpi('Source Tables', fmtInt(rows.length), `${new Set(rows.map(r => r.Source)).size} source groups`, ''),
      kpi('Catalog Rows', fmtInt(totalRows), 'Rows reported by the source catalog', ''),
      kpi('Local Sales Rows', fmtInt(d.sales.summary.orders), '12-month synthetic test rows', ''),
      kpi('Garage & Avaya Items', fmtInt(catalog.length), catalogSub, ''),
      kpi('Latest Data Day', d.meta.dataAsOf, 'Login/logout extract', 'good', 'sources-data-as-of')
    ].join(''));
    fillTable('sourcesTable', {
      caption: 'Source catalog', captionSrOnly: true,
      headers: ['Source', 'File', 'Table', 'Rows', 'Columns', 'Refresh', 'Notes'],
      rows: rows.map(r => [esc(r.Source), esc(r.File), esc(r.Table), fmtInt(r.Rows), fmtInt(r.Columns), esc(r.Refresh), esc(r.Notes)]),
      numeric: [3, 4]
    });
    fillTable('reportCatalogTable', {
      caption: 'Garage and Avaya catalog', captionSrOnly: true,
      headers: ['Source', 'Report', 'Kind', 'Name', 'Detail'],
      rows: catalog.map(r => [esc(r.Source), esc(r.Report), esc(r.Kind), esc(r.Name), esc(r.Detail)]),
      empty: 'No catalog rows.'
    });
    const dict = [
      ['Action', 'Actions, Sales, Leads, Prospecting', 'Readable action name. Audit field labels are Action, Action Tag and Effective Action.'],
      ['Account Name', 'Sales, Customers, Leads', 'Customer account name joined from the customer dimension.'],
      ['Rep Name', 'Sales, Calls, Leads, Logistics', 'Rep or owner name on the record.'],
      ['Invoice Date', 'Sales', 'Invoice date in the 12-month sales window.'],
      ['Invoice Month', 'Sales', 'Invoice month in yyyy-MM form.'],
      ['Sales', 'Sales', 'Invoice line sales amount.'],
      ['Gross Profit', 'Sales', 'Invoice line gross profit.'],
      ['Gross Margin %', 'Sales', 'Gross profit divided by sales.'],
      ['Status', 'Actions, Sales, Logistics, Approvals', 'Readable status value.'],
      ['Login Date', 'Logins', 'Date of the login session.'],
      ['Logged In Today', 'Logins, Overview', 'Agents with a login on the latest data day.'],
      ['Hours Worked', 'Logins', 'Hours between login and logout.'],
      ['Shift Flag', 'Logins', 'Regular, Short or Extended.'],
      ['Call Month', 'Calls', 'Call month in yyyy-MM form.'],
      ['Call Date', 'Calls, Call Hours', 'First day of the call month for the Calendar relationship.'],
      ['Direction', 'Calls', 'Inbound or Outbound.'],
      ['Result', 'Calls', 'Established, Missed or No Answer.'],
      ['Leave Type', 'Time Off', 'Requested leave type.'],
      ['PTO Hours', 'Time Off', 'PTO hours requested.'],
      ['Overall Rating', 'Performance Reviews', 'Review overall rating.'],
      ['Help Status', 'Prospecting', 'Prospecting help status.']
    ];
    fillTable('dictionaryTable', {
      caption: 'Field dictionary', captionSrOnly: true,
      headers: ['Front-end field', 'Used in', 'Definition'],
      rows: dict.map(r => [`<strong>${esc(r[0])}</strong>`, esc(r[1]), esc(r[2])])
    });
    $('#sourcesNotes').innerHTML = `<strong>Refresh cadence:</strong> this app reloads its local data every 5 minutes and has a manual refresh button. The Power BI project uses the same local test data for new tables and keeps the original Dataverse sources for the existing Action Tracker tables.`;
  }

  function renderAll() {
    const d = state.data;
    $('#dataLabelChip').textContent = d.meta.label;
    $('#footerMeta').textContent = `Data generated ${d.meta.generatedAt.replace('T', ' ')} · auto-refresh every ${d.meta.refreshMinutes} min`;
    renderLoginBanner();
    renderOverview();
    renderActions();
    initSalesFilters();
    renderSales();
    initCallFilters();
    renderCalls();
    renderLogins();
    renderLogistics();
    renderWorkforce();
    renderSources();
  }

  function showPage(page) {
    if (!PAGES[page]) page = 'overview';
    $$('.page').forEach(p => p.classList.toggle('active', p.dataset.pagePanel === page));
    $$('#nav button').forEach(b => b.setAttribute('aria-current', b.dataset.page === page ? 'page' : 'false'));
    const meta = PAGES[page];
    $('#pageTitle').textContent = meta.title;
    $('#pageEyebrow').textContent = meta.eyebrow;
    $('#pageSub').textContent = meta.sub;
    if (location.hash !== '#' + page) history.replaceState(null, '', '#' + page);
    const main = $('.main'); if (main) main.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  async function loadData(manual) {
    if (loading) return;
    loading = true;
    const btn = $('#refreshNow');
    if (btn) btn.classList.add('spinning');
    try {
      const res = await fetch('test-data.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      state.data = await res.json();
      $('#loading').hidden = true;
      $('#error').hidden = true;
      $('#pages').hidden = false;
      const now = new Date();
      const stamp = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      $('#lastUpdated').textContent = 'Updated ' + stamp;
      renderAll();
      resetCountdown();
      if (manual) $('#lastUpdated').textContent = 'Refreshed ' + stamp;
    } catch (err) {
      $('#loading').hidden = true;
      $('#error').hidden = false;
      $('#error').innerHTML = `Could not load local test data. Serve this folder from the Local App Shelf and open it from there.<code>${esc(err && err.message ? err.message : String(err))}</code>`;
    } finally {
      loading = false;
      if (btn) setTimeout(() => btn.classList.remove('spinning'), 600);
    }
  }

  function init() {
    $$('#nav button').forEach(btn => btn.addEventListener('click', () => showPage(btn.dataset.page)));
    const refresh = $('#refreshNow');
    if (refresh) refresh.addEventListener('click', () => loadData(true));
    const search = $('#loginSearch');
    if (search) search.addEventListener('input', () => { state.loginQuery = search.value; if (state.data) renderLoginTable(); });
    initWorkforceTabs();
    const hash = (location.hash || '').replace('#', '');
    if (PAGES[hash]) showPage(hash);
    updateClock();
    setInterval(() => {
      countdownLeft -= 1;
      if (countdownLeft <= 0) { loadData(false); countdownLeft = Math.round(REFRESH_MS / 1000); }
      updateClock();
    }, 1000);
    loadData(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

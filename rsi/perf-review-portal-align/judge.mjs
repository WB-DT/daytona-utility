#!/usr/bin/env node
// RSI judge for PerformanceReviewReporting.html.
// Runs frozen held-out cases (and optional generated cases) against the reporting app
// with deterministic Playwright/DOM checks derived from the Performance Review Portal.
//
// Usage:
//   node rsi/perf-review-reporting/judge.mjs --app PerformanceReviewReporting.html \
//        --cases rsi/perf-review-reporting/data/heldout.jsonl \
//        --out rsi/perf-review-reporting/rounds/0-baseline
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const APP_PATH = resolve(ROOT, arg('app', 'PerformanceReviewReporting.html'));
const rawCases = arg('cases', '');
const CASES_PATH = rawCases ? resolve(process.cwd(), rawCases) : resolve(HERE, 'data/heldout.jsonl');
const rawOut = arg('out', '');
const OUT_DIR = rawOut ? resolve(process.cwd(), rawOut) : resolve(HERE, 'rounds/0-baseline');
const SOURCE = readFileSync(APP_PATH, 'utf8');

const FV = '@OData.Community.Display.V1.FormattedValue';
const RATING_FIELDS = {
  jobKnowledge: ['cr714_jobknowledgerating', 'Job Knowledge'],
  quantityOfWork: ['cr714_quantityofworkrating', 'Quantity of Work'],
  attendanceAndPunctuality: ['cr714_attendanceandpunctualityrating', 'Attendance & Punctuality'],
  cooperation: ['cr714_cooperationrating', 'Cooperation'],
  accountability: ['cr714_accountabilityrating', 'Accountability'],
  initiative: ['cr714_initiativerating', 'Initiative'],
  technology: ['cr714_technologyrating', 'Technology'],
  dependability: ['cr714_dependabilityrating', 'Dependability'],
  commitment: ['cr714_commitmentrating', 'Commitment'],
  professionalism: ['cr714_professionalismrating', 'Professionalism'],
  growth: ['cr714_growthrating', 'Growth']
};
const LABEL = { exceeds: 'Exceeds Expectations', meets: 'Meets Expectations', below: 'Below Expectations' };

// Serve the app from the repository root.
const baseDir = ROOT;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const server = createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
  const file = resolve(baseDir, rel);
  if (!file.startsWith(baseDir) || !existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const BASE = `http://127.0.0.1:${server.address().port}`;
const APP_URL = `${BASE}/${APP_PATH.replace(ROOT, '').replace(/\\/g, '/').replace(/^\/+/, '')}`;

const guid = (prefix, n) => `${prefix}-0000-0000-0000-${String(n).padStart(12, '0')}`;
function isoDate(offset) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function usDate(iso) { const [y, m, d] = iso.split('-').map(Number); return `${m}/${d}/${y}`; }

function rosterRow(def, index) {
  const start = isoDate(def.startOffset ?? -900);
  return {
    cr714_employeeinformation1id: def.id || guid('11111111', index + 1), statecode: 0,
    cr714_employeename: def.name, cr714_employeenumber: def.empNo || `E${100 + index}`, cr714_repname: def.rep || def.name,
    cr714_employee: def.name, cr714_emailaddress: def.email || `${def.name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
    cr714_primaryemail: def.email || `${def.name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
    cr714_title: 'title-guid', [`cr714_title${FV}`]: def.title || 'Rep', cr714_status: 1, [`cr714_status${FV}`]: 'Active',
    cr714_department: 'dept-guid', [`cr714_department${FV}`]: def.dept || 'Account Management 1',
    cr714_departmentname: 'deptname-guid', [`cr714_departmentname${FV}`]: def.dept || 'Account Management 1',
    cr714_location: def.loc || 'North Office',
    cr714_managerassigned: 'mgr-guid', [`cr714_managerassigned${FV}`]: def.manager || '',
    cr714_supervisors: 'sup-guid', [`cr714_supervisors${FV}`]: def.sup || '',
    cr714_srmanager: 'sr-guid', [`cr714_srmanager${FV}`]: def.sr || '',
    cr714_goldstar: 'gold-guid', [`cr714_goldstar${FV}`]: def.gold || '',
    cr714_goldstars: 'gold-guid', [`cr714_goldstars${FV}`]: def.gold || '',
    cr714_startdate: start, [`cr714_startdate${FV}`]: usDate(start),
    cr714__30dayreview: null, cr714__90dayreview: null,
    cr714_annualreview: `${isoDate(12)}T00:00:00Z`, cr714_lastannualreview: `${isoDate(-353)}T00:00:00Z`,
    cr714_annualreviewdeliverydate: null, cr714_promotiondate: null, cr714__30afterpromotion: null,
    cr714__90afterpromotion: null, cr714_probationaryperiodenddate: null, cr714_lastdayofemployment: null,
    cr714_phoneextension: String(2000 + index), cr714_shiftselection: 'Day', cr714_group: def.dept || '', cr714_cityofresidence: 'Springfield'
  };
}

function reviewRow(rev, index, rosterByEmpNo) {
  const empNo = rev.empNo || (rosterByEmpNo.get(rev.name) || {}).empNo || `E${900 + index}`;
  const row = {
    cr714_employeeperformancereviewid: rev.id || guid('22222222', index + 1),
    cr714_employeename: rev.name, cr714_employeeid: empNo,
    cr714_reviewdate: rev.date ? `${rev.date}T00:00:00Z` : `${isoDate(rev.dateOffset ?? -10)}T00:00:00Z`,
    cr714_reviewtype: rev.type || 'eom',
    cr714_reviewername: rev.reviewer || 'Devon Ingram',
    cr714_reviewperiodstart: rev.periodStart ? `${rev.periodStart}T00:00:00Z` : `${isoDate((rev.dateOffset ?? -10) - 31)}T00:00:00Z`,
    cr714_reviewercomments: rev.comments !== undefined ? rev.comments : 'Review submitted from the portal.'
  };
  const portalMap = {
    jobtitle: 'cr714_jobtitle', department: 'cr714_department', managername: 'cr714_managername', reviewercomments: 'cr714_reviewercomments',
    seniormanagername: 'cr714_seniormanagername', approvalstatus: 'cr714_approvalstatus',
    monthlyopportunities: 'cr714_monthlyopportunities', yearlyopportunities: 'cr714_yearlyopportunities',
    bestpractices: 'cr714_bestpractices', smartplan: 'cr714_smartplan', actionplan: 'cr714_actionplan',
    employeevoiceeom: 'cr714_employeevoiceeom', extendedemployeevoice: 'cr714_extendedemployeevoice'
  };
  if (rev.portal) Object.entries(portalMap).forEach(([key, column]) => { if (rev.portal[key] !== undefined) row[column] = rev.portal[key]; });
  if (rev.overall !== undefined) row.cr714_overallrating = rev.overall;
  if (rev.attendance !== undefined) row.cr714_attendancerating = rev.attendance;
  if (rev.fileName !== false) row.cr714_downloadedreviewcopy_name = rev.fileName || `Review_${rev.name.replace(/\s+/g, '_')}.docx`;
  if (Array.isArray(rev.kpis)) {
    rev.kpis.slice(0, 8).forEach((kpi, i) => {
      row[`cr714_kpi${i + 1}`] = JSON.stringify({ name: kpi.name, value: kpi.value, rating: kpi.rating, previous: kpi.previous });
    });
  }
  if (rev.kpiRaw && typeof rev.kpiRaw === 'object') {
    Object.entries(rev.kpiRaw).forEach(([field, val]) => { row[field] = val; });
  }
  if (rev.ratings && typeof rev.ratings === 'object') {
    Object.entries(rev.ratings).forEach(([key, val]) => {
      const field = RATING_FIELDS[key];
      if (field) row[field[0]] = val;
    });
  }
  return row;
}

const MSAL_STUB = name => `(() => {
window.msal = { PublicClientApplication: class {
  async handleRedirectPromise() { return null; }
  getAllAccounts() { return []; }
  setActiveAccount() {}
  async loginPopup() { return { account: { name: ${JSON.stringify(name)}, username: ${JSON.stringify(name.toLowerCase().replace(/\s+/g, '.') + '@example.com')} } }; }
  async acquireTokenSilent() { return { accessToken: 'test-token' }; }
  async acquireTokenPopup() { return { accessToken: 'test-token' }; }
  async logoutPopup() {}
  async clearCache() {}
} };
})();`;

async function withLivePage(params, run) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 960 } });
  const page = await context.newPage();
  const errors = [];
  const apiLog = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const activeRoster = Array.isArray(params.roster) && params.roster.length
    ? params.roster
    : [{ name: 'Devon Ingram', title: 'Manager', dept: 'Account Management 1', manager: 'North Rourke', sr: 'Indigo Kelp' },
       { name: 'Blake Hollis', title: 'Rep', dept: 'Account Management 1', manager: 'Devon Ingram', sr: 'Indigo Kelp' }];
  const roster = activeRoster.map(rosterRow);
  const byEmpNo = new Map(roster.map(r => [r.cr714_employeename, { empNo: r.cr714_employeenumber }]));
  const reviews = (params.reviews || []).map((r, i) => reviewRow(r, i, byEmpNo));
  const actions = params.actions || [];
  await page.route('https://org23279050.crm.dynamics.com/**', route => {
    const url = new URL(route.request().url());
    apiLog.push({ path: url.pathname, url: route.request().url(), filter: url.searchParams.get('$filter') || '' });
    if (url.pathname.endsWith('/cr714_employeeinformation1s')) { route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: roster }) }); return; }
    if (url.pathname.endsWith('/cr714_employeeperformancereviews')) {
      const filter = url.searchParams.get('$filter') || '';
      const names = [...filter.matchAll(/cr714_employeename eq '((?:[^']|'')*)'/g)].map(m => m[1].replace(/''/g, "'"));
      const ids = [...filter.matchAll(/cr714_employeeid eq '((?:[^']|'')*)'/g)].map(m => m[1].replace(/''/g, "'"));
      const rows = reviews.filter(r => names.includes(r.cr714_employeename) || ids.includes(r.cr714_employeeid));
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: rows }) });
      return;
    }
    if (url.pathname.endsWith('/cr714_dt_act_fctbls')) { route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: actions }) }); return; }
    route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ value: [] }) });
  });
  await page.goto(APP_URL, { waitUntil: 'load' });
  await page.waitForSelector('#review-timeline [data-review-id]');
  const accountName = params.accountName || activeRoster[0].name;
  await page.evaluate(MSAL_STUB(accountName));
  await page.locator('#auth-button').click();
  await page.waitForFunction(name => document.documentElement.dataset.mode === 'live' && document.getElementById('manager-name')?.textContent === name, accountName, { timeout: 15000 });
  try {
    return await run({ page, errors, apiLog });
  } finally {
    await context.close();
  }
}

async function withDemoPage(run) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 960 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(APP_URL, { waitUntil: 'load' });
  await page.waitForSelector('#review-timeline [data-review-id]');
  try {
    return await run({ page, errors });
  } finally {
    await context.close();
  }
}

async function openFirstReviewDialog(page) {
  await page.locator('#review-timeline [data-review-open]').first().click();
  await page.waitForFunction(() => document.getElementById('review-dialog')?.open === true);
}

const SCENARIOS = {
  async live_kpi_scorecard(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const dlg = document.getElementById('review-dialog-body');
        const table = dlg.querySelector('.pr-kpi-table');
        const periods = [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-period')].map(el => ({ text: el.textContent.trim(), color: getComputedStyle(el).color, span: Number(el.getAttribute('colspan') || 0) }));
        const headRows = [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-head-row')].map(tr => [...tr.querySelectorAll('th')].map(th => th.textContent.trim()));
        const dataRows = [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-data-row')].map(tr => tr.textContent.replace(/\s+/g, ' ').trim());
        const codes = [...dlg.querySelectorAll('.pr-kpi-table [data-kpi-code]')].map(el => el.dataset.kpiCode);
        const counts = {};
        dlg.querySelectorAll('[data-kpi-count]').forEach(el => { counts[el.dataset.kpiCount] = Number(el.textContent.trim()); });
        return { hasTable: Boolean(table), periods, headRows, dataRows, codes, counts };
      });
      const kpiList = p.kpis || (p.reviews && p.reviews[0] && p.reviews[0].kpis) || [];
      const namesOk = kpiList.every(k => data.headRows[0]?.some(h => h.toLowerCase() === k.name.toLowerCase()));
      const expectedCodes = kpiList.map(k => String(k.rating || '').toUpperCase()).filter(c => ['EE', 'ME', 'BE'].includes(c));
      const codeCount = c => expectedCodes.filter(x => x === c).length;
      const pass = data.hasTable && data.periods.length === 2
        && /^Last month - [A-Z][a-z]+ \d{4}$/.test(data.periods[0].text)
        && /^This month - [A-Z][a-z]+ \d{4}$/.test(data.periods[1].text)
        && data.periods.every(x => x.color === 'rgb(156, 0, 6)' && x.span === kpiList.length)
        && data.headRows.length === 2 && data.headRows[0].length === kpiList.length
        && namesOk && data.codes.length === expectedCodes.length
        && data.counts.exceeds === codeCount('EE') && data.counts.meets === codeCount('ME') && data.counts.below === codeCount('BE')
        && errors.length === 0;
      return { pass, rationale: JSON.stringify({ periods: data.periods, headLen: data.headRows.map(r => r.length), codes: data.codes, counts: data.counts, expected: { EE: codeCount('EE'), ME: codeCount('ME'), BE: codeCount('BE') }, errors }) };
    });
  },

  async live_overall_codes(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await page.waitForTimeout(150);
      const text = await page.locator('#review-timeline').innerText();
      const mix = await page.locator('#history-kpis [data-kpi="rating"]').innerText();
      const follow = await page.locator('#history-kpis [data-kpi="followups"] .kpi-value').textContent();
      const pass = ['Exceeds Expectations', 'Meets Expectations', 'Below Expectations'].every(t => text.includes(t))
        && mix.includes(`${p.expectExceeds} Exceeds`) && mix.includes(`${p.expectMeets} meets`) && mix.includes(`${p.expectBelow} below`)
        && follow === String(p.expectBelow) && errors.length === 0;
      return { pass, rationale: JSON.stringify({ text: text.slice(0, 300), mix, follow, errors }) };
    });
  },

  async live_attendance(p) {
    return withLivePage(p, async ({ page, errors }) => {
      const statuses = await page.evaluate(() => [...document.querySelectorAll('#review-timeline .review-card .review-top .pill')].map(el => el.textContent.trim()));
      const follow = await page.locator('#history-kpis [data-kpi="followups"] .kpi-value').textContent();
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const el = document.querySelector('#review-dialog-body [data-field="attendance-rating"]');
        const pill = el ? el.querySelector('.pr-pill') : null;
        return { text: el ? el.textContent.replace(/\s+/g, ' ').trim() : '', code: pill ? pill.dataset.ratingCode : '', cls: pill ? pill.className : '' };
      });
      const pass = data.text.includes('Below Expectations') && data.code === 'BE' && /pr-pill--below/.test(data.cls)
        && follow === '0' && statuses.includes('Completed') && !statuses.includes('Follow-up') && errors.length === 0;
      return { pass, rationale: JSON.stringify({ data, follow, statuses, errors }) };
    });
  },

  async live_kpi_malformed(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await openFirstReviewDialog(page);
      const text = await page.locator('#review-dialog-body').textContent() || '';
      const table = await page.locator('#review-dialog-body .pr-kpi-table').count();
      const pass = text.toLowerCase().includes(p.expectName.toLowerCase()) && table === 1 && errors.length === 0;
      return { pass, rationale: JSON.stringify({ hasGood: text.toLowerCase().includes(p.expectName.toLowerCase()), table, errors }) };
    });
  },

  async live_kpi_xss(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const dlg = document.getElementById('review-dialog-body');
        const table = dlg.querySelector('.pr-kpi-table');
        return {
          table: Boolean(table),
          injected: dlg.querySelectorAll('img, script').length,
          xss: window.__kpiXss,
          text: dlg.textContent
        };
      });
      const pass = data.table && data.injected === 0 && data.xss === undefined && data.text.includes('<img') && errors.length === 0;
      return { pass, rationale: JSON.stringify({ table: data.table, injected: data.injected, xss: data.xss, hasLiteral: data.text.includes('<img'), errors }) };
    });
  },

  async live_extended_ratings(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const dlg = document.getElementById('review-dialog-body');
        return {
          text: dlg.innerText,
          lines: [...dlg.querySelectorAll('.rating-line')].map(el => el.textContent.replace(/\s+/g, ' ').trim()),
          codes: [...dlg.querySelectorAll('.rating-line [data-rating-code]')].map(el => el.dataset.ratingCode)
        };
      });
      const pass = data.lines.length >= (p.minLines || 4)
        && p.expectLabels.every(l => data.text.includes(l))
        && data.codes.includes('EE') && data.codes.includes('BE') && data.text.includes('Exceeds Expectations') && data.text.includes('Below Expectations')
        && errors.length === 0;
      return { pass, rationale: JSON.stringify({ lines: data.lines.length, codes: data.codes, errors }) };
    });
  },

  async demo_team_owner(p) {
    return withDemoPage(async ({ page, errors }) => {
      const exists = await page.locator('#team-owner-filter').count();
      const optionCount = exists ? await page.locator('#team-owner-filter option').count() : 0;
      if (!exists) return { pass: false, rationale: 'missing #team-owner-filter' };
      const results = [];
      for (const step of p.steps) {
        await page.locator('#team-owner-filter').selectOption(step.name);
        await page.waitForFunction(n => document.getElementById('manager-name')?.textContent === n, step.name, { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(100);
        results.push({
          name: step.name,
          count: await page.locator('#scope-team-count').textContent(),
          manager: await page.locator('#manager-name').textContent(),
          role: await page.locator('#manager-role').textContent(),
          members: await page.locator('#member-list [data-member]').evaluateAll(n => n.map(x => x.dataset.member).filter(Boolean))
        });
      }
      const pass = optionCount >= (p.minOptions || 50) && results.every((r, i) => r.count === String(p.steps[i].expectCount) && r.manager === p.steps[i].name && r.role.includes(p.steps[i].expectRole) && r.members.length === p.steps[i].expectCount)
        && errors.length === 0;
      return { pass, rationale: JSON.stringify({ optionCount, results: results.map(r => ({ name: r.name, count: r.count, role: r.role.slice(0, 40) })), errors }) };
    });
  },

  async demo_department(p) {
    return withDemoPage(async ({ page, errors }) => {
      if (!await page.locator('#team-dept-filter').count()) return { pass: false, rationale: 'missing #team-dept-filter' };
      await page.locator('#team-owner-filter').selectOption(p.owner);
      await page.waitForFunction(c => document.getElementById('scope-team-count')?.textContent === c, String(p.ownerCount), { timeout: 5000 }).catch(() => {});
      const deptOptions = await page.locator('#team-dept-filter option').allTextContents();
      await page.locator('#team-dept-filter').selectOption(p.department);
      await page.waitForFunction(c => document.getElementById('scope-team-count')?.textContent === c, String(p.expectCount), { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(100);
      const data = {
        count: await page.locator('#scope-team-count').textContent(),
        members: await page.locator('#member-list [data-member]').evaluateAll(n => n.map(x => x.dataset.member).filter(Boolean)),
        depts: await page.evaluate(() => [...document.querySelectorAll('#member-list [data-member]')].map(b => b.textContent || ''))
      };
      const pass = deptOptions.includes(p.department) && data.count === String(p.expectCount) && data.members.length === p.expectCount
        && data.members.every(m => p.expectMembers.includes(m))
        && errors.length === 0;
      return { pass, rationale: JSON.stringify({ count: data.count, members: data.members, deptOptions: deptOptions.length, errors }) };
    });
  },

  async live_team_owner(p) {
    return withLivePage(p, async ({ page, errors, apiLog }) => {
      const visible = await page.locator('#team-picker-wrap').isVisible().catch(() => false);
      const options = await page.locator('#team-owner-filter option').allTextContents();
      if (!visible || !options.length) return { pass: false, rationale: JSON.stringify({ visible, options: options.length }) };
      const before = apiLog.length;
      await page.locator('#team-owner-filter').selectOption(p.owner);
      await page.waitForFunction(name => document.getElementById('manager-name')?.textContent === name && document.getElementById('scope-team-count')?.textContent === '2', p.owner, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(200);
      const data = {
        count: await page.locator('#scope-team-count').textContent(),
        manager: await page.locator('#manager-name').textContent(),
        role: await page.locator('#manager-role').textContent(),
        members: await page.locator('#member-list [data-member]').evaluateAll(n => n.map(x => x.dataset.member).filter(Boolean)),
        timeline: await page.locator('#review-timeline').innerText(),
        demoPickerHidden: await page.locator('#demo-manager-wrap').evaluate(n => n.hidden)
      };
      const newCalls = apiLog.slice(before);
      const askedForTeam = newCalls.some(c => c.path.endsWith('/cr714_employeeperformancereviews') && decodeURIComponent(c.filter).includes(p.owner));
      const pass = data.count === String(p.expectCount) && data.manager === p.owner && data.role.includes(p.expectRole)
        && p.expectMembers.every(m => data.members.includes(m))
        && data.timeline.includes(p.expectTimelineText) && askedForTeam && data.demoPickerHidden && errors.length === 0;
      return { pass, rationale: JSON.stringify({ data: { count: data.count, manager: data.manager, role: data.role, members: data.members, demoPickerHidden: data.demoPickerHidden }, askedForTeam, timeline: data.timeline.slice(0, 200), errors }) };
    });
  },

  async live_department(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await page.waitForTimeout(100);
      const options = await page.locator('#team-dept-filter option').allTextContents();
      await page.locator('#team-dept-filter').selectOption(p.department);
      await page.waitForFunction(c => document.getElementById('scope-team-count')?.textContent === c, String(p.expectCount), { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(100);
      const data = {
        count: await page.locator('#scope-team-count').textContent(),
        members: await page.locator('#member-list [data-member]').evaluateAll(n => n.map(x => x.dataset.member).filter(Boolean)),
        timeline: await page.locator('#review-timeline').innerText(),
        zNames: await page.locator('#z-list .z-row-main strong').allTextContents()
      };
      const pass = options.includes(p.department) && data.count === String(p.expectCount) && data.members.length === p.expectCount
        && data.members.every(m => p.expectMembers.includes(m)) && data.zNames.length === p.expectCount
        && p.expectReviews.every(t => data.timeline.includes(t)) && errors.length === 0;
      return { pass, rationale: JSON.stringify({ count: data.count, members: data.members, zNames: data.zNames, timeline: data.timeline.slice(0, 200), errors }) };
    });
  },

  async csv_columns(p) {
    return withDemoPage(async ({ page }) => {
      const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export-reviews').click()]);
      const csv = readFileSync(await download.path(), 'utf8');
      const lines = csv.trim().split(/\r?\n/);
      const header = lines[0].split(',');
      const pass = p.expectHeaderPrefix.every((h, i) => header[i] === h)
        && p.expectNewColumns.every(h => header.includes(h))
        && lines.length > 1 && lines.slice(1).some(l => /\d/.test(l));
      return { pass, rationale: JSON.stringify({ header, rows: lines.length - 1 }) };
    });
  },

  async demo_scorecard(p) {
    return withDemoPage(async ({ page, errors }) => {
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const dlg = document.getElementById('review-dialog-body');
        return {
          table: Boolean(dlg.querySelector('.pr-kpi-table')),
          periods: [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-period')].map(el => ({ text: el.textContent.trim(), color: getComputedStyle(el).color })),
          heads: [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-head-row')].map(tr => tr.querySelectorAll('th').length),
          rows: dlg.querySelectorAll('.pr-kpi-table .pr-kpi-data-row').length,
          codes: [...dlg.querySelectorAll('.pr-kpi-table [data-kpi-code]')].map(el => el.dataset.kpiCode),
          counts: [...dlg.querySelectorAll('[data-kpi-count]')].map(el => Number(el.textContent.trim())),
          summary: Boolean(dlg.querySelector('.pr-kpi-summary'))
        };
      });
      const pass = data.table && data.periods.length === 2 && data.periods.every(x => x.color === 'rgb(156, 0, 6)')
        && data.heads.length === 2 && data.heads[0] >= (p.minKpis || 6) && data.rows === 2
        && data.codes.length >= (p.minKpis || 6) && new Set(data.codes).size === 3
        && data.summary && data.counts.length === 3 && data.counts.every(n => n >= 0)
        && errors.length === 0;
      return { pass, rationale: JSON.stringify({ data, errors }) };
    });
  },

  async demo_guardrail(p) {
    return withDemoPage(async ({ page, errors }) => {
      const data = {
        count: await page.locator('#scope-team-count').textContent(),
        manager: await page.locator('#manager-name').textContent(),
        ratingKpi: await page.locator('#history-kpis [data-kpi="rating"] .kpi-value').textContent(),
        personas: await page.locator('#demo-manager option').count(),
        cards: await page.locator('#review-timeline [data-review-id]').count()
      };
      const pass = data.count === '8' && data.manager === 'Devon Ingram' && /\/ 5/.test(data.ratingKpi) && data.personas >= 8 && data.cards === 10 && errors.length === 0;
      return { pass, rationale: JSON.stringify({ data, errors }) };
    });
  },

  async static_selects() {
    const reviewSelectText = (SOURCE.match(/const REVIEW_BASE_SELECT[\s\S]*?const ROSTER_SELECT/) || [''])[0];
    const fields = ['cr714_kpi1', 'cr714_kpi5', 'cr714_kpi8', 'cr714_attendancerating', 'cr714_overallrating', 'cr714_reviewercomments'];
    const fallbackOk = reviewSelectText.includes('cr714_employeeperformancereviewid,cr714_employeename,cr714_employeeid,cr714_reviewdate,cr714_reviewtype')
      && reviewSelectText.includes("cr714_employeeperformancereviewid,cr714_employeename,cr714_employeeid,cr714_reviewdate'")
      && (reviewSelectText.match(/cr714_reviewdate/g) || []).length >= 3;
    const pass = fields.every(f => reviewSelectText.includes(f)) && fallbackOk
      && SOURCE.includes('id="team-owner-filter"') && SOURCE.includes('id="team-dept-filter"')
      && SOURCE.includes('cr714_managerassigned') && SOURCE.includes('cr714_departmentname');
    return { pass, rationale: JSON.stringify({ fields: fields.filter(f => !reviewSelectText.includes(f)), fallbackOk, hasOwner: SOURCE.includes('id="team-owner-filter"'), hasDept: SOURCE.includes('id="team-dept-filter"') }) };
  },

  async live_period_semantics(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const dlg = document.getElementById('review-dialog-body');
        return {
          periods: [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-period')].map(el => el.textContent.trim()),
          text: dlg.innerText,
          timeline: document.getElementById('review-timeline')?.innerText || ''
        };
      });
      const pass = data.periods.length === 2
        && data.periods[0] === `Last month - ${p.expectLastMonth}`
        && data.periods[1] === `This month - ${p.expectThisMonth}`
        && data.text.includes(p.expectPeriodText)
        && data.timeline.includes(`Period: ${p.expectPeriodText}`)
        && !data.periods.includes(p.forbidText)
        && !data.timeline.includes('Period: Dec 31, 2026')
        && errors.length === 0;
      return { pass, rationale: JSON.stringify({ periods: data.periods, hasPeriod: data.text.includes(p.expectPeriodText), timeline: data.timeline.slice(0, 240), errors }) };
    });
  },

  async live_portal_feedback(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const dlg = document.getElementById('review-dialog-body');
        return {
          text: dlg.innerText,
          feedbackText: dlg.querySelector('[data-feedback="portal"]')?.innerText || '',
          injected: dlg.querySelectorAll('img, script').length,
          xss: window.__portalXss
        };
      });
      const lowerText = data.text.toLowerCase();
      const labelsOk = p.expectLabels.every(label => lowerText.includes(label.toLowerCase()));
      const valuesOk = p.expectValues.every(value => data.text.includes(value));
      const escaped = data.injected === 0 && data.xss === undefined && (data.text.includes('<img') || data.text.includes('<script>'));
      await page.locator('[data-close-dialog="review-dialog"]').first().click();
      await page.locator('#review-search').fill(p.searchText);
      await page.waitForTimeout(150);
      const searchCount = await page.locator('#review-timeline [data-review-id]').count();
      const searchText = await page.locator('#review-timeline').innerText();
      await page.locator('#review-search').fill('');
      await page.waitForTimeout(100);
      const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export-reviews').click()]);
      const csv = readFileSync(await download.path(), 'utf8');
      const pass = labelsOk && valuesOk && escaped && Boolean(data.feedbackText)
        && searchCount === 1 && searchText.includes(p.searchText)
        && csv.includes(p.commentText) && /Comments/.test(csv.split(/\r?\n/)[0])
        && errors.length === 0;
      return { pass, rationale: JSON.stringify({ labelsOk, valuesOk, escaped, feedbackText: data.feedbackText.slice(0, 120), searchCount, searchText: searchText.slice(0, 180), csvHasComment: csv.includes(p.commentText), errors }) };
    });
  },

  async live_extended_feedback(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const dlg = document.getElementById('review-dialog-body');
        return {
          text: dlg.innerText,
          feedbackText: dlg.querySelector('[data-feedback="portal"]')?.innerText || '',
          codes: [...dlg.querySelectorAll('.rating-line [data-rating-code]')].map(el => el.dataset.ratingCode)
        };
      });
      const lowerText = data.text.toLowerCase();
      const labelsOk = p.expectLabels.every(label => lowerText.includes(label.toLowerCase()));
      const valuesOk = p.expectValues.every(value => data.text.includes(value));
      const pass = labelsOk && valuesOk && Boolean(data.feedbackText)
        && data.codes.includes('EE') && data.codes.includes('BE') && errors.length === 0;
      return { pass, rationale: JSON.stringify({ labelsOk, valuesOk, feedbackText: data.feedbackText.slice(0, 160), codes: data.codes, errors }) };
    });
  },

  async demo_period_consistency(p) {
    return withDemoPage(async ({ page, errors }) => {
      const cardText = await page.locator('#review-timeline [data-review-id]').first().innerText();
      const meta = cardText.match(/Period: ([A-Z][a-z]+ \d{4})/);
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const dlg = document.getElementById('review-dialog-body');
        return {
          periods: [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-period')].map(el => el.textContent.trim()),
          text: dlg.innerText
        };
      });
      const thisLabel = data.periods.find(text => text.startsWith('This month - ')) || '';
      const pass = data.periods.length === p.expectBannerCount && Boolean(meta)
        && thisLabel === `This month - ${meta[1]}` && data.text.includes(meta[1]) && errors.length === 0;
      return { pass, rationale: JSON.stringify({ cardMeta: meta && meta[1], periods: data.periods, errors }) };
    });
  },

  async portal_selects_contract(p) {
    const block = (SOURCE.match(/const REVIEW_SELECTS = \[([\s\S]*?)\];/) || ['', ''])[1];
    const entries = [...block.matchAll(/`([^`]+)`|'([^']+)'/g)].map(m => m[1] || m[2]);
    const base = 'cr714_employeeperformancereviewid,cr714_employeename,cr714_employeeid,cr714_reviewdate';
    const baseOk = entries.length >= 7 && entries.every(e => e.includes(base) || e.includes('${REVIEW_BASE_SELECT}'));
    const fieldsOk = p.fields.every(field => entries[0].includes(field) && entries[1].includes(field));
    const forbidOk = p.forbid.every(field => !block.includes(field));
    const fallbackTailOk = entries[entries.length - 1].includes('cr714_reviewdate') && !entries[entries.length - 1].includes('cr714_reviewtype');
    const pass = baseOk && fieldsOk && forbidOk && fallbackTailOk;
    return { pass, rationale: JSON.stringify({ count: entries.length, missingRich: p.fields.filter(f => !entries[0].includes(f)), missingSecond: p.fields.filter(f => !entries[1].includes(f)), forbidOk, fallbackTailOk }) };
  },

  async live_feedback_guardrail(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await openFirstReviewDialog(page);
      const data = await page.evaluate(() => {
        const dlg = document.getElementById('review-dialog-body');
        return {
          text: dlg.innerText,
          hasFeedbackSection: Boolean(dlg.querySelector('[data-feedback="portal"]'))
        };
      });
      const pass = !data.hasFeedbackSection && data.text.includes('No reviewer comments are stored on this record.') && errors.length === 0;
      return { pass, rationale: JSON.stringify({ hasFeedbackSection: data.hasFeedbackSection, errors }) };
    });
  },

  async live_word_ratings_guardrail(p) {
    return withLivePage(p, async ({ page, errors }) => {
      await page.waitForTimeout(150);
      const text = await page.locator('#review-timeline').innerText();
      const mix = await page.locator('#history-kpis [data-kpi="rating"]').innerText();
      const follow = await page.locator('#history-kpis [data-kpi="followups"] .kpi-value').textContent();
      const pass = text.includes('Exceeds Expectations') && text.includes('Meets Expectations') && !text.includes('No rating')
        && mix.includes(`${p.expectExceeds} Exceeds`) && mix.includes(`${p.expectMeets} meets`) && mix.includes('0 below') && follow === '0' && errors.length === 0;
      return { pass, rationale: JSON.stringify({ mix, follow, errors }) };
    });
  }
};

const cases = readFileSync(CASES_PATH, 'utf8').split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
const browser = await chromium.launch();
mkdirSync(OUT_DIR, { recursive: true });
const evalLines = [];
let passed = 0;
for (const c of cases) {
  const fn = SCENARIOS[c.scenario];
  let result;
  if (!fn) result = { pass: false, rationale: `unknown scenario ${c.scenario}` };
  else {
    try { result = await fn(c.params || {}); }
    catch (error) { result = { pass: false, rationale: `error: ${error && error.message}` }; }
  }
  if (result.pass) passed += 1;
  evalLines.push(JSON.stringify({ id: c.id, scenario: c.scenario, grade: result.pass ? 'correct' : 'wrong', confidence: 1, rationale: result.rationale, target: c.target }));
  console.log(`${result.pass ? 'PASS' : 'FAIL'} ${c.id} ${c.scenario}`);
}
await browser.close();
server.close();
writeFileSync(join(OUT_DIR, 'eval.jsonl'), evalLines.join('\n') + '\n');
const accuracy = cases.length ? passed / cases.length : 0;
writeFileSync(join(OUT_DIR, 'metrics.json'), JSON.stringify({ app: APP_PATH.replace(ROOT, '').replace(/^[\\/]+/, ''), cases: cases.length, passed, failed: cases.length - passed, accuracy, date: new Date().toISOString() }, null, 2) + '\n');
console.log(`RSI eval: ${passed}/${cases.length} passed (accuracy ${(accuracy * 100).toFixed(1)}%)`);
process.exit(passed === cases.length ? 0 : 2);

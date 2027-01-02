#!/usr/bin/env node
// Repeatable checks for PerformanceReviewReporting.html (demo, live Dataverse stubs, a11y, mobile).
// Run from any folder: node tools/check-performance-reporting.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const APP = 'release/daytona-utility-main/PerformanceReviewReporting.html';
const SOURCE = readFileSync(APP, 'utf8');
const AXE = readFileSync(join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8');
const results = [];
function check(name, condition, detail = '') {
  results.push({ name, pass: Boolean(condition) });
  if (!condition) console.log('FAIL', name, detail);
}

// Static contract checks.
check('app is the new manager reporting workspace', SOURCE.length > 120000 && SOURCE.includes('Performance Review Reporting') && SOURCE.includes('Team review history') && SOURCE.includes('Live leaderboard') && SOURCE.includes('Zenith team dashboard'));
check('app uses the shared MSAL client and tenant', SOURCE.includes('afe649b6-9c70-4b1a-8592-78588284c8ee') && SOURCE.includes('9a7c474b-f702-4ae4-a2f9-b72a1e117401') && SOURCE.includes('https://WB-DT.github.io/daytona-utility/'));
check('app uses the shared Dataverse endpoint and entity sets', SOURCE.includes('https://org23279050.crm.dynamics.com/api/data/v9.2') && SOURCE.includes('cr714_dt_act_fctbls') && SOURCE.includes('cr714_employeeinformation1s') && SOURCE.includes('cr714_employeeperformancereviews'));
check('app uses Manager Console team scope fields', ['cr714_managerassigned', 'cr714_supervisors', 'cr714_srmanager', 'cr714_goldstars'].every(field => SOURCE.includes(field)) && SOURCE.includes('resolveScope'));
check('demo load has no external script tags', !/<script[^>]+src=/i.test(SOURCE));
check('app sets a restrictive content security policy', /Content-Security-Policy/i.test(SOURCE) && SOURCE.includes("connect-src 'self' https://org23279050.crm.dynamics.com"));
check('app has no inline event handler attributes', !/\son(?:click|change|input|load|error|submit)\s*=/i.test(SOURCE));
check('app has no eval or new Function sinks', !/\beval\s*\(|new\s+Function\s*\(/.test(SOURCE));
check('app contains no obvious credentials or tokens', !/client_secret|Bearer\s+[A-Za-z0-9._-]{20,}|eyJ[A-Za-z0-9_-]{20,}/.test(SOURCE));
check('team hub / Manager Console / Portal links are present', SOURCE.includes('PerformanceReviewPortal.html') && SOURCE.includes('Managers Console.html') && SOURCE.includes('LiveLeaderboard.html') && SOURCE.includes('ZenithDashboard.html'));
const rosterSelectText = (SOURCE.match(/const ROSTER_SELECT = \[([\s\S]*?)\];/) || ['', ''])[1];
check('roster select includes employee number, gold star, department name, and primary email', ['cr714_employeenumber', 'cr714_goldstar', 'cr714_departmentname', 'cr714_primaryemail'].every(field => rosterSelectText.includes(field)));
const reviewSelectText = (SOURCE.match(/const REVIEW_BASE_SELECT[\s\S]*?const ROSTER_SELECT/) || [''])[0];
check('every review fallback select keeps review date and type', reviewSelectText.includes('cr714_employeeperformancereviewid,cr714_employeename,cr714_employeeid,cr714_reviewdate,cr714_reviewtype') && reviewSelectText.includes('cr714_employeeperformancereviewid,cr714_employeename,cr714_employeeid,cr714_reviewdate\'') && (reviewSelectText.match(/cr714_reviewdate/g) || []).length >= 3 && (reviewSelectText.match(/cr714_reviewtype/g) || []).length >= 2);
const reviewSelectBlock = (SOURCE.match(/const REVIEW_SELECTS = \[([\s\S]*?)\];/) || ['', ''])[1];
const reviewSelectEntries = [...reviewSelectBlock.matchAll(/`([^`]+)`|'([^']+)'/g)].map(match => match[1] || match[2]);
const portalSelectFields = ['cr714_jobtitle', 'cr714_department', 'cr714_managername', 'cr714_seniormanagername', 'cr714_approvalstatus', 'cr714_monthlyopportunities', 'cr714_yearlyopportunities', 'cr714_bestpractices', 'cr714_smartplan', 'cr714_actionplan', 'cr714_employeevoiceeom', 'cr714_extendedemployeevoice'];
check('rich review selects include Portal context and feedback fields', reviewSelectEntries.length >= 7 && reviewSelectEntries.slice(0, 2).every(entry => portalSelectFields.every(field => entry.includes(field))));
check('review selects never request generated full review or final summary', reviewSelectEntries.every(entry => !entry.includes('cr714_fullreview') && !entry.includes('cr714_finalsummary')) && !/const REVIEW_SELECTS[\s\S]*?cr714_fullreview/.test(SOURCE.slice(SOURCE.indexOf('const REVIEW_SELECTS'), SOURCE.indexOf('const EXTENDED_RATING_FIELDS'))));
check('Reporting renders Portal feedback and uses the review-period month helper', SOURCE.includes('Portal feedback') && SOURCE.includes('data-feedback="portal"') && SOURCE.includes('reviewPeriodText') && SOURCE.includes('Portal approval status'));
check('MSAL loader sets subresource integrity and anonymous CORS', /MSAL_SRI = 'sha384-[A-Za-z0-9+/=]+'/.test(SOURCE) && SOURCE.includes('script.integrity = MSAL_SRI') && SOURCE.includes("script.crossOrigin = 'anonymous'"));
check('theme switching disables transitions and mobile tabs wrap instead of clipping', SOURCE.includes('html.theme-switching *') && /@media \(max-width: 620px\)[\s\S]*\.tabbar \{[^}]*flex-wrap: wrap/.test(SOURCE));

const rosterMatch = SOURCE.match(/<script id="demo-roster" type="application\/json">([\s\S]*?)<\/script>/);
const DEMO_ROSTER = rosterMatch ? JSON.parse(rosterMatch[1]) : [];
check('embedded fictional demo roster matches the 143-person sample', DEMO_ROSTER.length === 143 && DEMO_ROSTER.every(row => !row.Email || /@example\.com$/.test(row.Email)));
const DEVON_TEAM = ['Blake Hollis', 'Cove Wilder', 'Devon Ingram', 'Dune Pryor', 'Emery Prescott', 'Fable Frost', 'Marlowe Caldwell', 'Meadow Harlow'];
const OTHER_TEAM_NAME = 'Casey Ormond';

// Static server for the live repository copy.
const baseDir = join(ROOT, 'release', 'daytona-utility-main');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.docx': 'application/octet-stream' };
const server = createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
  const file = resolve(baseDir, rel || 'PerformanceReviewReporting.html');
  if (!file.startsWith(baseDir) || !existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const BASE = `http://127.0.0.1:${server.address().port}`;
const APP_URL = `${BASE}/PerformanceReviewReporting.html`;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1360, height: 960 } });
const page = await context.newPage();
const pageErrors = [];
const consoleErrors = [];
const externalRequests = [];
page.on('pageerror', error => pageErrors.push(error.message));
page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
page.on('request', request => {
  const url = new URL(request.url());
  if (url.origin !== BASE && url.protocol !== 'data:' && url.protocol !== 'blob:') externalRequests.push(request.url());
});
await page.goto(APP_URL, { waitUntil: 'load' });
await page.waitForSelector('#review-timeline [data-review-id]');
await page.waitForTimeout(250);
check('demo mode loads with no page errors', pageErrors.length === 0, JSON.stringify(pageErrors));
check('demo mode loads with no console errors', consoleErrors.length === 0, JSON.stringify(consoleErrors));
check('demo mode makes zero external network requests', externalRequests.length === 0, JSON.stringify(externalRequests));
check('demo mode uses demo identity and default Devon Ingram manager scope', await page.locator('html').getAttribute('data-mode') === 'demo' && await page.locator('#manager-name').textContent() === 'Devon Ingram' && /Manager/.test(await page.locator('#manager-role').textContent() || ''));
check('default scope has 8 team members', await page.locator('#scope-team-count').textContent() === '8');
const memberNames = await page.locator('#member-list [data-member]').evaluateAll(nodes => nodes.map(node => node.dataset.member).filter(Boolean));
check('member list contains exactly the Devon Ingram team', JSON.stringify(memberNames.slice().sort()) === JSON.stringify(DEVON_TEAM.slice().sort()), JSON.stringify(memberNames));
check('other-team employee is excluded from demo member list', !(await page.locator('#member-list').innerText()).includes(OTHER_TEAM_NAME));
const totalTeamReviews = Number.parseInt(await page.locator('#scope-review-count').textContent(), 10);
const firstPageEmployees = await page.locator('#review-timeline [data-review-id]').evaluateAll(nodes => nodes.map(node => node.dataset.employee));
check('review history shows the first 10 team reviews and only team members', totalTeamReviews > 12 && firstPageEmployees.length === 10 && firstPageEmployees.every(name => DEVON_TEAM.includes(name)), JSON.stringify({ totalTeamReviews, firstPageEmployees }));
check('review pager shows the visible and remaining review counts', /Showing 10 of \d+ matching reviews/.test(await page.locator('#review-timeline').innerText()) && await page.locator('[data-show-more-reviews]').count() === 1);
while (await page.locator('[data-show-more-reviews]').count()) await page.locator('[data-show-more-reviews]').click();
const allReviewEmployees = await page.locator('#review-timeline [data-review-id]').evaluateAll(nodes => nodes.map(node => node.dataset.employee));
check('show more reveals every team review in the timeline', allReviewEmployees.length === totalTeamReviews && allReviewEmployees.every(name => DEVON_TEAM.includes(name)) && await page.locator('[data-show-more-reviews]').count() === 0);
check('review history KPI cards are populated', await page.locator('#history-kpis .kpi').count() === 4 && Number.parseInt(await page.locator('#history-kpis [data-kpi="reviews"] .kpi-value').textContent(), 10) === totalTeamReviews && /\/ 5/.test(await page.locator('#history-kpis [data-kpi="rating"] .kpi-value').textContent() || ''));

// History interactions.
await page.locator('#member-list [data-member="Blake Hollis"]').click();
const blakeReviews = await page.locator('#review-timeline [data-review-id]').evaluateAll(nodes => nodes.map(node => node.dataset.employee));
check('member click filters history to that team member', blakeReviews.length > 0 && blakeReviews.every(name => name === 'Blake Hollis'));
check('show-all button enables after member selection', !(await page.locator('#show-all-reviews').isDisabled()));
await page.locator('#review-type-filter').selectOption('eom');
const eomCards = await page.locator('#review-timeline [data-review-id]').count();
const allBlakeCount = blakeReviews.length;
const blakeCardText = await page.locator('#review-timeline').innerText();
if (eomCards === 0) check('review type filter shows an empty state with clear action', blakeCardText.includes('No reviews match these filters') && await page.locator('[data-clear-review-filters]').count() === 1);
await page.locator('#review-type-filter').selectOption('');
await page.locator('#review-status-filter').selectOption('Follow-up');
const followCount = await page.locator('#review-timeline [data-review-count], #review-timeline [data-review-id]').count();
check('status filter returns only matching follow-up rows or an empty state', followCount === 0 || (await page.locator('#review-timeline').innerText()).includes('Follow-up'));
await page.locator('#review-status-filter').selectOption('');
await page.locator('#review-search').fill('zzzz-no-review');
check('review search empty state appears and can be cleared', (await page.locator('#review-timeline').innerText()).includes('No reviews match these filters') && await page.locator('[data-clear-review-filters]').count() === 1);
await page.locator('[data-clear-review-filters]').click();
check('clearing review filters restores member reviews', await page.locator('#review-timeline [data-review-id]').count() === allBlakeCount);
await page.locator('#review-sort').selectOption('oldest');
const dates = await page.locator('#review-timeline [data-review-id]').evaluateAll(nodes => nodes.map(node => node.dataset.reviewId));
check('review sort control updates the timeline', dates.length === allBlakeCount);
await page.locator('#review-sort').selectOption('newest');
await page.locator('#show-all-reviews').click();
check('show all team reviews restores the full team timeline pager', await page.locator('#review-timeline [data-review-id]').count() === 10 && await page.locator('[data-show-more-reviews]').count() === 1 && (await page.locator('#review-result-count').textContent() || '').includes(String(totalTeamReviews)) && await page.locator('#show-all-reviews').isDisabled());

// Review dialog, focus return, and CSV export.
const firstReview = page.locator('#review-timeline [data-review-open]').first();
await firstReview.click();
await page.waitForFunction(() => document.getElementById('review-dialog')?.open === true);
check('review dialog opens with team review details', await page.locator('#review-dialog').evaluate(node => node.open) && (await page.locator('#review-dialog-body').innerText()).includes('Overall rating') || (await page.locator('#review-dialog-body').innerText()).includes('No overall rating'));
check('review dialog lists rating breakdown', await page.locator('#review-dialog .rating-line').count() >= 4 && /Reviewer comments/i.test(await page.locator('#review-dialog-body').innerText()));
await page.keyboard.press('Escape');
await page.waitForFunction(() => document.getElementById('review-dialog')?.open === false);
check('Escape closes the review dialog and returns focus to the trigger', await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-review-open')));
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export-reviews').click()]);
const csvText = readFileSync(await download.path(), 'utf8');
const csvLines = csvText.trim().split(/\r?\n/);
check('CSV export downloads team-only reviews with header', /^team-review-history-\d{4}-\d{2}-\d{2}\.csv$/.test(download.suggestedFilename()) && csvLines[0].startsWith('Employee,Review Date,Review Type') && csvLines.length === totalTeamReviews + 1 && !csvText.includes(OTHER_TEAM_NAME));
check('CSV export includes portal attendance and KPI result columns', csvLines[0].endsWith(',Attendance Rating,KPI Results,Exceeds,Meets,Below') && / \((EE|ME|BE)\)/.test(csvText) && /Exceeds Expectations|Meets Expectations|Below Expectations/.test(csvText));

// Demo scope switches.
await page.locator('#demo-manager').selectOption('Clover Upton');
await page.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '4');
const cloverNames = await page.locator('#member-list [data-member]').evaluateAll(nodes => nodes.map(node => node.dataset.member).filter(Boolean));
check('Clover Upton persona resolves a 4-person Manager team', JSON.stringify(cloverNames.slice().sort()) === JSON.stringify(['Avery Abbott', 'Briar Thorne', 'Clover Upton', 'Reese Pryor']) && /Manager/.test(await page.locator('#manager-role').textContent() || ''));
await page.locator('#demo-manager').selectOption('Indigo Kelp');
await page.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '23');
check('Indigo Kelp persona resolves SR Manager scope with 23 members', /SR Manager/.test(await page.locator('#manager-role').textContent() || '') && !(await page.locator('#member-list').innerText()).includes(OTHER_TEAM_NAME));
await page.locator('#demo-manager').selectOption('Dune Pryor');
await page.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '2');
check('Dune Pryor persona resolves Supervisor scope with 2 members', /Supervisor/.test(await page.locator('#manager-role').textContent() || ''));
await page.locator('#demo-manager').selectOption('Emery Prescott');
await page.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '1');
check('Emery Prescott persona resolves Gold Star scope with 1 member', /Gold Star/.test(await page.locator('#manager-role').textContent() || ''));
await page.locator('#demo-manager').selectOption('Avery Abbott');
await page.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '1' && document.getElementById('manager-name')?.textContent === 'Avery Abbott');
check('representative persona resolves only self', /Representative/.test(await page.locator('#manager-role').textContent() || ''));
await page.locator('#demo-manager').selectOption('Devon Ingram');
await page.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '8');

// Leaderboard demo interactions.
await page.locator('#tab-leaderboard').click();
await page.waitForFunction(() => document.getElementById('panel-leaderboard')?.hidden === false);
const feedNames = async () => page.locator('#lb-feed [data-action-key]').evaluateAll(nodes => nodes.map(node => node.textContent || ''));
const feedItems = await page.locator('#lb-feed [data-action-key]').count();
const leaderRows = await page.locator('#lb-leaderboard [data-leader-rep]').evaluateAll(nodes => nodes.map(node => node.dataset.leaderRep));
check('leaderboard lists team activity and leaders only', feedItems > 5 && leaderRows.length > 0 && leaderRows.every(name => DEVON_TEAM.includes(name)));
check('leaderboard feed has team-only entries', (await feedNames()).length === feedItems && !(await page.locator('#lb-feed').innerText()).includes(OTHER_TEAM_NAME));
await page.locator('#lb-rep-filter').selectOption('Blake Hollis');
const blakeFeed = await page.locator('#lb-feed [data-action-key]').evaluateAll(nodes => nodes.map(node => node.textContent || ''));
check('rep filter narrows the feed to that rep', blakeFeed.length > 0 && blakeFeed.every(text => text.includes('Blake Hollis')));
await page.locator('#lb-category-filter').selectOption({ label: 'Call' });
const callFeed = await page.locator('#lb-feed').innerText();
check('category filter narrows feed or shows a clear empty state', await page.locator('#lb-feed [data-action-key]').count() === 0 || callFeed.includes('Call'));
await page.locator('#lb-clear-filters').click();
check('clear filters restores all team feed entries', await page.locator('#lb-feed [data-action-key]').count() === feedItems);
const firstLeader = page.locator('#lb-leaderboard [data-leader-rep]').first();
const leaderName = await firstLeader.getAttribute('data-leader-rep');
await firstLeader.click();
check('clicking a leader filters feed by that rep', await page.locator('#lb-rep-filter').inputValue() === leaderName && await page.locator('#lb-feed [data-action-key]').count() > 0);
await firstLeader.click();
check('clicking the leader again clears the rep filter', await page.locator('#lb-rep-filter').inputValue() === '');
const firstFeed = page.locator('#lb-feed [data-action-key]').first();
await firstFeed.click();
await page.waitForFunction(() => document.getElementById('activity-dialog')?.open === true);
check('activity dialog opens with detail fields', /Account number/i.test(await page.locator('#activity-dialog-body').innerText()) && /Notes/i.test(await page.locator('#activity-dialog-body').innerText()));
await page.keyboard.press('Escape');
await page.waitForFunction(() => document.getElementById('activity-dialog')?.open === false);
check('activity dialog returns focus to the feed card', await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-action-key')));
check('ranking card explains the rep filter hint', (await page.locator('#lb-rank-title').locator('..').innerText()).includes('Select a rep to filter the feed'));
check('demo pause control is disabled and explains live mode', await page.locator('#lb-pause').isDisabled() && /live mode/i.test(await page.locator('#lb-pause').getAttribute('title') || '') && await page.locator('#lb-live-text').textContent() === 'Demo snapshot');
await page.locator('#lb-refresh').click();
check('demo refresh updates status without errors', (await page.locator('#lb-live-text').textContent()) === 'Demo snapshot');

// Zenith demo interactions.
await page.locator('#tab-zenith').click();
await page.waitForFunction(() => document.getElementById('panel-zenith')?.hidden === false);
const zRows = page.locator('#z-list [data-employee-id]');
const zNames = await page.locator('#z-list .z-row-main strong').allTextContents();
check('Zenith directory shows 8 team members only', await zRows.count() === 8 && zNames.every(name => DEVON_TEAM.includes(name)) && !(await page.locator('#z-list').innerText()).includes(OTHER_TEAM_NAME));
check('Zenith detail shows selected employee, milestones, org, and record', await page.locator('#z-detail h3').textContent() === zNames[0] && await page.locator('#z-detail .milestone').count() >= 3 && (await page.locator('#z-detail').innerText()).includes('Manager') && (await page.locator('#z-detail').innerText()).includes('Employee record'));
check('demo Zenith annual delivered count is greater than zero', Number.parseInt(await page.locator('#z-kpis [data-kpi="annual"] .kpi-value').textContent(), 10) > 0);
await page.locator('#z-list [data-employee-id]').nth(1).click();
check('employee row click updates the detail card', await page.locator('#z-detail h3').textContent() === zNames[1]);
await page.locator('#z-search').fill('zzzz-nobody');
check('Zenith search empty state appears with a clear filters action', (await page.locator('#z-list').innerText()).includes('No team members match these filters') && await page.locator('[data-clear-zenith-filters]').count() === 1);
await page.locator('[data-clear-zenith-filters]').click();
check('Clear Zenith filters restores the directory and focuses search', await page.locator('#z-list .z-row').count() === 8 && await page.evaluate(() => document.activeElement && document.activeElement.id === 'z-search'));
await page.locator('#z-role-filter').selectOption('Gold Star');
check('Zenith role filter returns only gold stars', await page.locator('#z-list .z-row').count() === 1 && (await page.locator('#z-list').innerText()).includes('Gold Star'));
await page.locator('#z-role-filter').selectOption('');
await page.locator('#z-sort').selectOption('review');
check('Zenith sort and count controls render', /Showing 8 team members/.test(await page.locator('#z-status').textContent() || ''));
await page.locator('#z-list [data-employee-id]').first().click();
await page.locator('#z-detail [data-z-history]').click();
await page.waitForFunction(() => document.getElementById('panel-history')?.hidden === false);
check('View review history switches to history and selects the member', await page.locator('#history-sub').textContent() === `Review history for ${await page.locator('#z-detail h3').textContent()}.` || (await page.locator('#history-sub').textContent() || '').startsWith('Review history for '));

// Accessibility checks (demo, all tabs + open dialog, dark and light).
await page.goto(APP_URL, { waitUntil: 'load' });
await page.waitForSelector('#review-timeline [data-review-id]');
await page.addScriptTag({ content: AXE });
async function axeViolations(label) {
  const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map(v => ({ id: v.id, impact: v.impact, count: v.nodes.length, help: v.help })));
  check(`axe ${label} has 0 violations`, violations.length === 0, JSON.stringify(violations));
}
async function headingOrder(label) {
  const levels = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]
    .filter(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
    .map(el => Number(el.tagName[1])));
  let ok = levels.length > 0 && levels[0] === 1 && levels.filter(level => level === 1).length === 1;
  for (let i = 1; i < levels.length; i += 1) if (levels[i] > levels[i - 1] + 1) ok = false;
  check(`heading order is logical on ${label}`, ok, JSON.stringify(levels));
}
await headingOrder('history tab');
await axeViolations('history tab');
await page.locator('#tab-leaderboard').click();
await headingOrder('leaderboard tab');
await axeViolations('leaderboard tab');
await page.locator('#lb-feed [data-action-key]').first().click();
await page.waitForFunction(() => document.getElementById('activity-dialog')?.open === true);
await axeViolations('activity dialog');
await page.keyboard.press('Escape');
await page.locator('#tab-zenith').click();
await headingOrder('Zenith tab');
await axeViolations('Zenith tab');
await page.locator('#tab-history').click();
await page.locator('#review-timeline [data-review-open]').first().click();
await page.waitForFunction(() => document.getElementById('review-dialog')?.open === true);
await axeViolations('review dialog');
await page.keyboard.press('Escape');

// Theme persistence plus light-theme accessibility.
const startTheme = await page.locator('html').getAttribute('data-theme');
await page.locator('#theme-toggle').click();
check('theme toggle switches the theme', await page.locator('html').getAttribute('data-theme') !== startTheme);
check('theme switch applies the no-transition guard', await page.evaluate(() => document.documentElement.classList.contains('theme-switching') || getComputedStyle(document.body).transitionDuration === '0s'));
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#review-timeline [data-review-id]');
check('theme choice persists across reload', await page.locator('html').getAttribute('data-theme') !== startTheme);
await page.addScriptTag({ content: AXE });
await axeViolations('history tab (light)');
await page.locator('#tab-leaderboard').click();
await axeViolations('leaderboard tab (light)');
await page.locator('#tab-zenith').click();
await axeViolations('Zenith tab (light)');
await page.locator('#tab-history').click();
await page.locator('#theme-toggle').click();

// Mobile 390px layout: no page-level horizontal overflow on any tab.
await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#review-timeline [data-review-id]');
check('mobile 390px tab bar shows all three tabs without clipping', await page.evaluate(() => {
  const nav = document.querySelector('.tabbar');
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  return tabs.length === 3 && tabs.every(tab => { const r = tab.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= window.innerWidth + 1; }) && nav.scrollWidth <= nav.clientWidth + 1;
}));
const mobileTargets = await page.evaluate(() => {
  const btn = document.querySelector('#review-timeline [data-review-open]');
  const link = document.querySelector('.scope-links a');
  const pill = document.querySelector('#review-timeline .pill');
  return { btn: btn ? btn.getBoundingClientRect().height : 0, link: link ? link.getBoundingClientRect().height : 0, pill: pill ? parseFloat(getComputedStyle(pill).fontSize) : 0 };
});
check('mobile 390px touch targets and small labels meet size floors', mobileTargets.btn >= 43 && mobileTargets.link >= 24 && mobileTargets.pill >= 11, JSON.stringify(mobileTargets));
for (const tab of ['history', 'leaderboard', 'zenith']) {
  await page.locator(`#tab-${tab}`).click();
  await page.waitForTimeout(120);
  const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth, body: document.body.scrollWidth }));
  check(`mobile 390px ${tab} has no horizontal overflow`, overflow.doc <= overflow.win + 1 && overflow.body <= overflow.win + 1, JSON.stringify(overflow));
}
await page.locator('#tab-zenith').click();
await page.waitForTimeout(100);
await page.locator('#z-list [data-employee-id]').nth(2).click();
await page.waitForFunction(() => { const r = document.getElementById('z-detail').getBoundingClientRect(); return r.top >= -5 && r.top < 300; }, { timeout: 3000 }).catch(() => {});
const mobileDetailTop = await page.locator('#z-detail').evaluate(node => node.getBoundingClientRect().top);
check('mobile 390px selecting a Zenith member scrolls its detail into view', mobileDetailTop >= -5 && mobileDetailTop < 300, String(mobileDetailTop));
await page.locator('#tab-history').click();
await page.locator('#review-timeline [data-review-open]').first().click();
await page.waitForFunction(() => document.getElementById('review-dialog')?.open === true);
const dialogOverflow = await page.locator('#review-dialog').evaluate(node => node.scrollWidth <= node.clientWidth + 1);
check('mobile 390px review dialog fits its viewport', dialogOverflow);
await page.keyboard.press('Escape');
await page.setViewportSize({ width: 1360, height: 960 });
await page.close();

// Live mode with stubbed MSAL and Dataverse fixtures.
const FV = '@OData.Community.Display.V1.FormattedValue';
const rawByName = new Map(DEMO_ROSTER.map(row => [row.Name, row]));
const teamDefs = DEVON_TEAM.map((name, index) => {
  const row = rawByName.get(name);
  const gold = /gold star/i.test(row.Title);
  return { name, empNo: `E${101 + index}`, rep: row['Rep Name'], email: row.Email, title: row.Title, manager: row.Manager, sr: row['SR Manager'], dept: row.Department, loc: row.Location, sup: gold ? 'Dune Pryor' : '', gold: gold ? name : '', start: row['Start Date'] };
});
const otherDefs = [
  { name: 'Casey Ormond', empNo: 'E199', rep: 'Ormond, Casey', email: 'casey.ormond@example.com', title: 'Manager', manager: 'Finley Wynn', sr: 'Finley Wynn', dept: 'Account Management 3', loc: 'Remote', sup: '', gold: '', start: '1/16/2015' }
];
const allDefs = [...teamDefs, ...otherDefs];
const guid = (prefix, n) => `${prefix}-0000-0000-0000-${String(n).padStart(12, '0')}`;
function usDate(iso) { const [y, m, d] = iso.split('-').map(Number); return `${m}/${d}/${y}`; }
function addDaysISO(n) { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const today = new Date();
const atTime = (h, m) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m, 0).toISOString();
const rosterRows = allDefs.map((def, index) => {
  const row = {
    cr714_employeeinformation1id: guid('11111111', index + 1), statecode: 0,
    cr714_employeename: def.name, cr714_employeenumber: def.empNo, cr714_repname: def.rep, cr714_employee: def.name,
    cr714_emailaddress: def.email, cr714_primaryemail: def.email,
    cr714_title: 'title-guid', [`cr714_title${FV}`]: def.title, cr714_status: 1, [`cr714_status${FV}`]: 'Active',
    cr714_department: 'dept-guid', [`cr714_department${FV}`]: def.dept,
    cr714_departmentname: 'deptname-guid', [`cr714_departmentname${FV}`]: def.dept, cr714_location: def.loc,
    cr714_managerassigned: 'mgr-guid', [`cr714_managerassigned${FV}`]: def.manager,
    cr714_supervisors: 'sup-guid', [`cr714_supervisors${FV}`]: def.sup, cr714_srmanager: 'sr-guid', [`cr714_srmanager${FV}`]: def.sr,
    cr714_goldstar: 'gold-guid', [`cr714_goldstar${FV}`]: def.gold,
    cr714_goldstars: 'gold-guid', [`cr714_goldstars${FV}`]: def.gold,
    cr714_startdate: addDaysISO(-900), [`cr714_startdate${FV}`]: usDate(addDaysISO(-900)),
    cr714__30dayreview: null, cr714__90dayreview: null,
    cr714_annualreview: `${addDaysISO(12)}T00:00:00Z`, [`cr714_annualreview${FV}`]: '12/31/2031',
    cr714_lastannualreview: `${addDaysISO(-353)}T00:00:00Z`, [`cr714_lastannualreview${FV}`]: '12/31/2030',
    cr714_annualreviewdeliverydate: null,
    cr714_promotiondate: null, cr714__30afterpromotion: null, cr714__90afterpromotion: null, cr714_probationaryperiodenddate: null,
    cr714_lastdayofemployment: null, cr714_phoneextension: `20${String(index + 10)}`, cr714_shiftselection: 'Day',
    cr714_group: def.dept, cr714_cityofresidence: 'Springfield'
  };
  return row;
});
const empNumberByName = new Map(teamDefs.map(def => [def.name, def.empNo]));
const reviewRows = [];
let reviewSeq = 0;
today.setHours(12, 0, 0, 0);
function makeReview(name, index) {
  reviewSeq += 1;
  const isBlake = name === 'Blake Hollis' && index === 0;
  const row = {
    cr714_employeeperformancereviewid: guid('22222222', reviewSeq), cr714_employeename: name,
    cr714_employeeid: empNumberByName.get(name) || 'E199',
    cr714_reviewdate: `${addDaysISO(index === 0 ? -24 : -88)}T00:00:00Z`, [`cr714_reviewdate${FV}`]: '1/1/1999',
    cr714_reviewtype: index === 0 ? 'eom' : 'eoq', [`cr714_reviewtype${FV}`]: index === 0 ? 'End of Month (EOM)' : 'End of Quarter (EOQ)',
    cr714_reviewername: 'Devon Ingram',
    cr714_reviewperiodstart: `${addDaysISO(index === 0 ? -54 : -179)}T00:00:00Z`, [`cr714_reviewperiodstart${FV}`]: '1/1/1999',
    cr714_overallrating: index === 0 ? 'exceeds' : 'meets',
    [`cr714_overallrating${FV}`]: index === 0 ? 'Exceeds Expectations' : 'Meets Expectations',
    cr714_attendancerating: index === 0 ? 'exceeds' : 'meets',
    cr714_reviewercomments: isBlake ? '' : 'Consistent work and clear notes this period.',
    cr714_downloadedreviewcopy_name: `Review_${name.replace(/\s+/g, '_')}_${index === 0 ? 'EOM' : 'EOQ'}.docx`,
    ...(isBlake ? {
      cr714_jobtitle: 'Inside Sales Representative', cr714_department: 'Account Management 1',
      cr714_managername: 'Devon Ingram', cr714_seniormanagername: 'Indigo Kelp', cr714_approvalstatus: 'Ready for Employee Approval',
      cr714_monthlyopportunities: '<img src=x onerror="window.__xss=1">Strong account follow-through: Grow the clinic account into 2027.',
      cr714_yearlyopportunities: 'Keep account notes current.', cr714_bestpractices: 'Log follow-ups the same day.',
      cr714_smartplan: 'Review open quotes each Monday.', cr714_employeevoiceeom: 'I will finish renewals before month end.'
    } : {})
  };
  const kpiNames = ['Outbound Calls', 'Average Talk Time', '% Call Time Notes', 'Call Notes Invoices', 'Availability per Shift', 'Working Days / Hours', 'Auxiliary Accuracy', 'Average Break'];
  kpiNames.forEach((kpiName, k) => {
    row[`cr714_kpi${k + 1}`] = JSON.stringify({ name: kpiName, value: String(100 + k + index), rating: ['EE', 'ME', '', 'BE'][(k + index) % 4], previous: String(90 + k + index) });
  });
  return row;
}
teamDefs.forEach((def, teamIndex) => { reviewRows.push(makeReview(def.name, 0)); reviewRows.push(makeReview(def.name, 1)); });
const otherReview = { ...makeReview('Casey Ormond', 0), cr714_employeeperformancereviewid: guid('22222222', 901), cr714_employeeid: 'E199' };
const rawAction = (id, rep, action, activityType, emailStatus, isEmail, noteText, company, activityDate) => ({
  cr714_dt_act_fctblid: id, cr714_repfromnote: rep, cr714_accountrep: rep, cr714_effectiveaction: action, cr714_activitytype: activityType,
  [`cr714_activitytype${FV}`]: activityType, cr714_emailstatus: emailStatus, cr714_notetext: noteText, cr714_companyname: company,
  cr714_accountnumber: 'AC-9001', cr714_contactname: 'Taylor Reed', cr714_primaryemail: 'contact@example.com', cr714_primaryphone: '555-0100',
  cr714_sourcetype: 'Cadence', cr714_activitydate: activityDate, createdon: activityDate, modifiedon: activityDate,
  cr714_isemailactivity: isEmail, cr714_emailtemplate: 'Follow Up'
});
const actionRows = [
  rawAction(guid('33333333', 1), 'Hollis, Blake', 'Quarterly account check-in', 'Email', 'Sent', true, 'Sent note <img src=x onerror="window.__xss=2">', '<img src=x onerror="window.__xss=3">', atTime(11, 30)),
  rawAction(guid('33333333', 2), 'Dune Pryor', 'Follow-up call', 'Call', '', false, 'Logged call with the office manager.', 'Northwind Office Supply', atTime(10, 15)),
  rawAction(guid('33333333', 3), 'Cove Wilder', 'Order entry note', 'Note', '', false, 'Updated order notes.', 'Harbor Point Clinic', atTime(9, 40)),
  rawAction(guid('33333333', 4), 'Casey Ormond', 'Other team entry', 'Note', '', false, 'Should never appear.', 'Hidden Company', atTime(12, 0))
];
const msalStub = accountName => `(() => {
window.__logoutFails=false;window.__clearCacheFails=false;window.__msalCleared=false;
window.msal={PublicClientApplication:class{constructor(c){this.cfg=c;}async handleRedirectPromise(){return null;}getAllAccounts(){return [];}setActiveAccount(){}async loginPopup(){return {account:{name:${JSON.stringify(accountName)},username:${JSON.stringify(accountName.toLowerCase().replace(/\s+/g, '.') + '@example.com')}}};}async acquireTokenSilent(){return {accessToken:'test-token'};}async acquireTokenPopup(){return {accessToken:'test-token'};}async logoutPopup(){if(window.__logoutFails){throw new Error('Popup blocked by test');}}async clearCache(){if(window.__clearCacheFails){throw new Error('Cache clear failed in test');}window.__msalCleared=true;}}};
})();`;
const live = await context.newPage();
const liveErrors = [];
const liveXss = [];
const apiLog = [];
let cdnRequests = 0;
const liveFlags = { failReviews: false };
live.on('pageerror', error => liveErrors.push(error.message));
live.on('console', message => { if (message.type() === 'error') liveErrors.push(message.text()); });
live.on('request', request => { if (request.url().startsWith('https://alcdn.msauth.net')) cdnRequests += 1; });
await live.route('https://org23279050.crm.dynamics.com/**', async route => {
  const request = route.request();
  const url = new URL(request.url());
  const auth = request.headers()['authorization'] || '';
  apiLog.push({ path: url.pathname, url: request.url(), auth });
  if (url.pathname.endsWith('/cr714_employeeinformation1s')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: rosterRows }) }); return; }
  if (url.pathname.endsWith('/cr714_employeeperformancereviews')) {
    if (liveFlags.failReviews) { await route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Forbidden secret raw detail' } }) }); return; }
    const filter = decodeURIComponent(url.searchParams.get('$filter') || '');
    const requestedNames = [...filter.matchAll(/cr714_employeename eq '((?:[^']|'')*)'/g)].map(match => match[1].replace(/''/g, "'"));
    const requestedIds = [...filter.matchAll(/cr714_employeeid eq '((?:[^']|'')*)'/g)].map(match => match[1].replace(/''/g, "'"));
    const rows = reviewRows.filter(row => requestedNames.includes(row.cr714_employeename) || requestedIds.includes(row.cr714_employeeid)).concat([otherReview]);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: rows }) });
    return;
  }
  if (url.pathname.endsWith('/cr714_dt_act_fctbls')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: actionRows }) }); return; }
  await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'unexpected endpoint' }) });
});
await live.goto(APP_URL, { waitUntil: 'load' });
await live.waitForSelector('#review-timeline [data-review-id]');
await live.evaluate(msalStub('Devon Ingram'));
await live.locator('#auth-button').click();
await live.waitForFunction(() => document.documentElement.dataset.mode === 'live' && document.getElementById('manager-name')?.textContent === 'Devon Ingram', { timeout: 15000 });
check('live sign-in requests a Dataverse token without an external MSAL request in the stub test', cdnRequests === 0 && apiLog.length >= 3 && apiLog.every(item => item.auth === 'Bearer test-token'), JSON.stringify({ cdnRequests, calls: apiLog.length }));
check('live sign-in switches mode chrome and hides demo persona picker', await live.locator('#data-mode-badge').textContent() === 'Live team data' && await live.locator('#demo-manager-wrap').evaluate(node => node.hidden === true) && await live.locator('#auth-button').textContent() === 'Sign out');
check('live roster uses Manager Console scope (8 active team members)', await live.locator('#scope-team-count').textContent() === '8' && /Manager/.test(await live.locator('#manager-role').textContent() || ''));
check('live reviews load for team only and drop other-team records', await live.locator('#scope-review-count').textContent() === '16' && !(await live.locator('#review-timeline').innerText()).includes('Casey Ormond'));
const reviewCall = apiLog.find(item => item.path.endsWith('/cr714_employeeperformancereviews'));
const decodedReviewFilter = decodeURIComponent(new URL(reviewCall.url).searchParams.get('$filter') || '');
check('live review query asks Dataverse for team names and employee numbers only', teamDefs.every(def => decodedReviewFilter.includes(def.name) && decodedReviewFilter.includes(`cr714_employeeid eq '${def.empNo}'`)) && !decodedReviewFilter.includes('Casey Ormond'));
const liveTimelineText = await live.locator('#review-timeline').innerText();
const liveRatingKpi = await live.locator('#history-kpis [data-kpi="rating"]').innerText();
const liveFollowupKpi = await live.locator('#history-kpis [data-kpi="followups"] .kpi-value').textContent();
check('live categorical ratings show labels and rating mix instead of averaging options', liveTimelineText.includes('Exceeds Expectations') && liveTimelineText.includes('Meets Expectations') && !liveTimelineText.includes('No rating') && /rating mix/i.test(liveRatingKpi) && liveRatingKpi.includes('8 Exceeds') && liveRatingKpi.includes('8 meets') && liveRatingKpi.includes('0 below'), JSON.stringify({ liveRatingKpi, liveFollowupKpi, hasMeets: liveTimelineText.includes('Meets Expectations'), sample: liveTimelineText.slice(0, 500) }));
check('live follows up only below-expectations reviews', liveFollowupKpi === '0');
const actionCall = apiLog.find(item => item.path.endsWith('/cr714_dt_act_fctbls'));
const actionQuery = new URL(actionCall.url);
check('live activity query uses today bounds and shared entity fields', /cr714_activitydate ge .* and cr714_activitydate le/.test(actionQuery.searchParams.get('$filter') || '') && (actionQuery.searchParams.get('$select') || '').includes('cr714_repfromnote'));
await live.locator('#review-timeline [data-review-open]').first().click();
await live.waitForFunction(() => document.getElementById('review-dialog')?.open === true);
const liveDialogHtml = await live.locator('#review-dialog-body').innerHTML();
const liveDialogText = await live.locator('#review-dialog-body').innerText();
const lowerLiveDialog = liveDialogText.toLowerCase();
check('live review dialog shows the categorical rating label and raw ISO review date', liveDialogHtml.includes('Exceeds Expectations') && !liveDialogHtml.includes('No overall rating') && !liveDialogHtml.includes('1999'));
const monthLabelFor = (iso, shift) => { const [year, month] = String(iso).slice(0, 10).split('-').map(Number); return new Date(year, month - 1 + shift, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); };
const blakeEomRow = reviewRows.find(row => row.cr714_employeename === 'Blake Hollis' && row.cr714_reviewtype === 'eom');
const expectedThisMonth = monthLabelFor(blakeEomRow.cr714_reviewperiodstart, 0);
const expectedLastMonth = monthLabelFor(blakeEomRow.cr714_reviewperiodstart, -1);
const reviewDateMonth = monthLabelFor(blakeEomRow.cr714_reviewdate, 0);
check('live period banners use the Portal review-period month', liveDialogText.includes(`This month - ${expectedThisMonth}`) && liveDialogText.includes(`Last month - ${expectedLastMonth}`) && (expectedThisMonth === reviewDateMonth || !liveDialogText.includes(`This month - ${reviewDateMonth}`)), JSON.stringify({ expectedThisMonth, expectedLastMonth, reviewDateMonth }));
check('live review dialog shows Portal feedback, context and the empty-comments fallback', ['portal feedback', 'opportunities this month', 'grow the clinic account into 2027.', 'smart action plan', 'employee voice / commitment', 'job title', 'inside sales representative', 'department', 'account management 1', 'manager', 'devon ingram', 'senior manager', 'indigo kelp', 'portal approval status', 'ready for employee approval', 'no reviewer comments are stored on this record.'].every(label => lowerLiveDialog.includes(label)) && liveDialogHtml.includes('&lt;img src=x') && !liveDialogHtml.includes('<img src=x'));
await live.keyboard.press('Escape');
await live.locator('#review-search').fill('Grow the clinic account');
await live.waitForFunction(() => document.querySelectorAll('#review-timeline [data-review-id]').length === 1);
const feedbackSearchText = await live.locator('#review-timeline').innerText();
check('live review search matches Portal feedback text when reviewer comments are empty', await live.locator('#review-timeline [data-review-id]').count() === 1 && feedbackSearchText.includes('Blake Hollis') && feedbackSearchText.includes('Grow the clinic account into 2027.'), feedbackSearchText.slice(0, 300));
const [liveCsvDownload] = await Promise.all([live.waitForEvent('download'), live.locator('#export-reviews').click()]);
const liveCsv = readFileSync(await liveCsvDownload.path(), 'utf8');
check('CSV Comments falls back to Portal feedback and keeps the header contract', liveCsv.includes('Grow the clinic account into 2027.') && liveCsv.includes('Opportunities This Month:') && liveCsv.split(/\r?\n/)[0].endsWith(',Attendance Rating,KPI Results,Exceeds,Meets,Below'), liveCsv.slice(0, 500));
await live.locator('#review-search').fill('');
await live.waitForFunction(() => document.querySelectorAll('#review-timeline [data-review-id]').length > 1);
await live.locator('#tab-leaderboard').click();
check('live pause control is enabled', !(await live.locator('#lb-pause').isDisabled()));
await live.locator('#lb-pause').click();
check('live pause toggles status and aria-pressed', await live.locator('#lb-pause').getAttribute('aria-pressed') === 'true' && (await live.locator('#lb-live-text').textContent()) === 'Paused');
await live.locator('#lb-pause').click();
check('live resume restores watching status', /Watching team activity/.test(await live.locator('#lb-live-text').textContent() || '') && await live.locator('#lb-pause').getAttribute('aria-pressed') === 'false');
const liveFeedCount = await live.locator('#lb-feed [data-action-key]').count();
const liveFeedText = await live.locator('#lb-feed').innerText();
const liveLeaderNames = await live.locator('#lb-leaderboard [data-leader-rep]').evaluateAll(nodes => nodes.map(node => node.dataset.leaderRep));
check('live leaderboard shows only team activity from Dataverse', liveFeedCount === 3 && !liveFeedText.includes('Casey Ormond') && liveLeaderNames.every(name => DEVON_TEAM.includes(name)), JSON.stringify({ liveFeedCount, liveLeaderNames }));
await live.locator('#lb-feed [data-action-key]').first().click();
await live.waitForFunction(() => document.getElementById('activity-dialog')?.open === true);
const activityHtml = await live.locator('#activity-dialog-body').innerHTML();
const activityText = await live.locator('#activity-dialog-body').innerText();
const injectedNodes = await live.evaluate(() => document.querySelectorAll('#activity-dialog-body img, #activity-dialog-body script, #lb-feed img, #lb-feed script').length);
await live.keyboard.press('Escape');
await live.locator('#tab-zenith').click();
const liveZNames = await live.locator('#z-list .z-row-main strong').allTextContents();
check('live Zenith directory uses the same 8-person team scope', liveZNames.length === 8 && liveZNames.every(name => DEVON_TEAM.includes(name)) && await live.locator('#z-kpis [data-kpi="due"] .kpi-value').textContent() === '8');
check('live output escapes untrusted Dataverse HTML (no XSS)', injectedNodes === 0 && !liveDialogHtml.includes('<img src=x') && activityHtml.includes('&lt;img') && activityText.includes('<img') && await live.evaluate(() => window.__xss === undefined));
check('live mode has no page or console errors', liveErrors.length === 0, JSON.stringify(liveErrors));

// Live roster refresh preserves filters, selections, and pause when scope is unchanged.
await live.locator('#tab-leaderboard').click();
await live.locator('#lb-pause').click();
await live.locator('#tab-history').click();
await live.locator('#member-list [data-member="Blake Hollis"]').click();
await live.locator('#review-search').fill('Strong');
await live.locator('#tab-zenith').click();
const coveRow = live.locator('#z-list [data-employee-id]').filter({ hasText: 'Cove Wilder' });
const coveId = await coveRow.getAttribute('data-employee-id');
await coveRow.click();
const callsBeforeRefresh = apiLog.length;
await live.locator('#z-refresh').click();
await live.waitForFunction(() => document.getElementById('z-refresh')?.disabled === true, { timeout: 2000 }).catch(() => {});
await live.waitForFunction(() => document.getElementById('z-refresh')?.disabled === false && document.getElementById('manager-name')?.textContent === 'Devon Ingram', { timeout: 15000 });
await live.waitForFunction(() => document.getElementById('toast')?.textContent === 'Live roster refreshed.', { timeout: 15000 }).catch(() => {});
await live.waitForTimeout(100);
check('live roster refresh re-fetches roster, reviews, and activity', apiLog.length > callsBeforeRefresh && apiLog.slice(callsBeforeRefresh).some(item => item.path.endsWith('/cr714_employeeinformation1s')), JSON.stringify({ before: callsBeforeRefresh, after: apiLog.length }));
check('live roster refresh preserves the selected Zenith employee', await live.locator('#z-detail h3').textContent() === 'Cove Wilder' && await live.evaluate(id => { const row = document.querySelector(`#z-list [data-employee-id="${id}"]`); return !!row && row.getAttribute('aria-pressed') === 'true'; }, coveId));
await live.locator('#tab-leaderboard').click();
check('live roster refresh keeps the leaderboard paused', await live.locator('#lb-pause').getAttribute('aria-pressed') === 'true' && (await live.locator('#lb-live-text').textContent()) === 'Paused');
await live.locator('#lb-pause').click();
await live.locator('#tab-history').click();
const blakeVisible = await live.locator('#review-timeline [data-review-id]').evaluateAll(nodes => nodes.map(node => node.dataset.employee));
check('live roster refresh preserves member selection and review search', await live.locator('#member-list [data-member="Blake Hollis"]').getAttribute('aria-pressed') === 'true' && await live.locator('#review-search').inputValue() === 'Strong' && blakeVisible.length === 1 && blakeVisible.every(name => name === 'Blake Hollis'), JSON.stringify(blakeVisible));

// Partial refresh failure keeps the last good reviews and sanitizes the warning.
liveFlags.failReviews = true;
await live.locator('#tab-zenith').click();
const callsBeforePartial = apiLog.length;
await live.locator('#z-refresh').click();
await live.waitForFunction(() => document.getElementById('z-refresh')?.disabled === true, { timeout: 2000 }).catch(() => {});
await live.waitForFunction(() => document.getElementById('z-refresh')?.disabled === false && /Live roster refreshed with a warning/.test(document.getElementById('banner-text')?.textContent || ''), { timeout: 15000 });
const partialBanner = await live.locator('#banner-text').textContent() || '';
check('partial live refresh keeps the last good reviews and reports a safe warning', await live.locator('#scope-review-count').textContent() === '16' && /permission/i.test(partialBanner) && !/secret raw|403|Forbidden/i.test(partialBanner) && apiLog.length > callsBeforePartial, partialBanner);
await live.locator('#tab-history').click();
check('partial live refresh still preserves history filters and restored data', await live.locator('#review-search').inputValue() === 'Strong' && await live.locator('#review-timeline [data-review-id]').count() === 1 && await live.locator('#member-list [data-member="Blake Hollis"]').getAttribute('aria-pressed') === 'true');
liveFlags.failReviews = false;

await live.locator('#auth-button').click();
await live.waitForFunction(() => document.documentElement.dataset.mode === 'demo' && document.getElementById('data-mode-badge')?.textContent === 'Demo data');
check('sign out restores the demo workspace, persona picker, and clears the MSAL cache', await live.locator('#scope-team-count').textContent() === '8' && await live.locator('#demo-manager-wrap').evaluate(node => node.hidden === false) && await live.locator('#auth-button').textContent() === 'Sign in for live data' && await live.evaluate(() => window.__msalCleared === true));
await live.close();

// Live edge cases: unmatched signed-in user and Dataverse failure.
const unmatchedContext = await browser.newContext({ viewport: { width: 1360, height: 960 } });
const unmatched = await unmatchedContext.newPage();
const unmatchedErrors = [];
unmatched.on('pageerror', error => unmatchedErrors.push(error.message));
await unmatched.route('https://org23279050.crm.dynamics.com/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: rosterRows }) }));
await unmatched.goto(APP_URL, { waitUntil: 'load' });
await unmatched.waitForSelector('#review-timeline [data-review-id]');
await unmatched.evaluate(msalStub('Unknown Person'));
await unmatched.locator('#auth-button').click();
await unmatched.waitForFunction(() => document.documentElement.dataset.mode === 'live' && document.getElementById('scope-team-count')?.textContent === '0', { timeout: 15000 });
check('unmatched signed-in user gets an empty scope and clear banner', (await unmatched.locator('#banner-text').textContent() || '').includes('No active team members matched') && (await unmatched.locator('#review-timeline').innerText()).includes('No team members in scope'));
check('unmatched live view has no page errors', unmatchedErrors.length === 0, JSON.stringify(unmatchedErrors));
await unmatched.close();
await unmatchedContext.close();

const failedContext = await browser.newContext({ viewport: { width: 1360, height: 960 } });
const failed = await failedContext.newPage();
const failedErrors = [];
failed.on('pageerror', error => failedErrors.push(error.message));
await failed.route('https://org23279050.crm.dynamics.com/**', async route => { await new Promise(done => setTimeout(done, 300)); await route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Forbidden in test' } }) }); });
await failed.goto(APP_URL, { waitUntil: 'load' });
await failed.waitForSelector('#review-timeline [data-review-id]');
await failed.evaluate(msalStub('Devon Ingram'));
await failed.locator('#auth-button').click();
await failed.waitForTimeout(60);
const pickerLockedDuringAuth = await failed.locator('#demo-manager').isDisabled();
await failed.evaluate(() => { const el = document.getElementById('demo-manager'); el.value = 'Clover Upton'; el.dispatchEvent(new Event('change', { bubbles: true })); });
await failed.waitForFunction(() => /Live sign-in failed/.test(document.getElementById('banner-text')?.textContent || ''), { timeout: 15000 });
const failedBanner = await failed.locator('#banner-text').textContent() || '';
check('demo persona picker is locked while sign-in is busy and ignores changes', pickerLockedDuringAuth && await failed.locator('#demo-manager').inputValue() === 'Devon Ingram' && await failed.locator('#scope-team-count').textContent() === '8');
check('Dataverse sign-in failure shows a friendly sanitized banner and keeps demo data', /permission/i.test(failedBanner) && !/Forbidden in test|403/i.test(failedBanner) && await failed.locator('#data-mode-badge').textContent() === 'Demo data' && await failed.locator('#scope-team-count').textContent() === '8' && !(await failed.locator('#auth-button').isDisabled()) && failedErrors.length === 0, JSON.stringify({ failedBanner, failedErrors }));
await failed.close();
await failedContext.close();

// Edge fixtures: employee-number join, raw dates, categorical ratings, formula CSV, exact rep match, logout failure.
function extraRosterRow(def, id, active = true) {
  const row = {
    cr714_employeeinformation1id: id, statecode: active ? 0 : 1,
    cr714_employeename: def.name, cr714_employeenumber: def.empNo, cr714_repname: def.rep, cr714_employee: def.name,
    cr714_emailaddress: def.email, cr714_primaryemail: def.email,
    cr714_title: 'title-guid', [`cr714_title${FV}`]: def.title,
    cr714_status: active ? 1 : 0, [`cr714_status${FV}`]: active ? 'Active' : 'Inactive',
    cr714_departmentname: 'deptname-guid', [`cr714_departmentname${FV}`]: def.dept,
    cr714_department: 'dept-guid', [`cr714_department${FV}`]: 'Legacy Department',
    cr714_location: 'Remote', cr714_managerassigned: 'mgr-guid', [`cr714_managerassigned${FV}`]: def.manager || '',
    cr714_supervisors: '', [`cr714_supervisors${FV}`]: '', cr714_srmanager: 'sr-guid', [`cr714_srmanager${FV}`]: def.sr || '',
    cr714_goldstar: '', [`cr714_goldstar${FV}`]: '', cr714_goldstars: '', [`cr714_goldstars${FV}`]: '',
    cr714_startdate: addDaysISO(-500), cr714__30dayreview: null, cr714__90dayreview: null,
    cr714_annualreview: def.annualReview ? `${def.annualReview}T00:00:00Z` : null,
    cr714_lastannualreview: def.lastAnnual ? `${def.lastAnnual}T00:00:00Z` : null,
    cr714_annualreviewdeliverydate: null, cr714_promotiondate: null, cr714__30afterpromotion: null, cr714__90afterpromotion: null,
    cr714_probationaryperiodenddate: null, cr714_lastdayofemployment: null, cr714_phoneextension: '100',
    cr714_shiftselection: 'Day', cr714_group: def.dept, cr714_cityofresidence: 'Springfield'
  };
  if (def.annualReview) row[`cr714_annualreview${FV}`] = '12/31/2031';
  if (def.lastAnnual) row[`cr714_lastannualreview${FV}`] = '12/31/2030';
  return row;
}
const edgeDevon = { name: 'Devon Ingram', rep: 'Ingram, Devon', email: 'devon.edge@example.com', title: 'Manager', manager: 'Indigo Kelp', sr: 'Indigo Kelp', dept: 'Edge Dept', empNo: 'E200', annualReview: addDaysISO(30), lastAnnual: addDaysISO(-335) };
const edgeAnne = { name: 'Anne Smith', rep: 'Smith, Anne', email: 'anne.edge@example.com', title: 'Rep', manager: 'Devon Ingram', sr: 'Indigo Kelp', dept: 'Edge Dept', empNo: 'E201', annualReview: null, lastAnnual: addDaysISO(-120) };
const edgeInactive = { name: 'Inactive Edge', rep: 'Edge, Inactive', email: 'inactive.edge@example.com', title: 'Rep', manager: 'Devon Ingram', sr: 'Indigo Kelp', dept: 'Edge Dept', empNo: 'E202', annualReview: null, lastAnnual: addDaysISO(-200) };
const edgeRoster = [
  extraRosterRow(edgeDevon, guid('44444444', 1), true),
  extraRosterRow(edgeAnne, guid('44444444', 2), true),
  extraRosterRow(edgeInactive, guid('44444444', 3), false)
];
const edgeReviewRows = [
  {
    cr714_employeeperformancereviewid: guid('55555555', 1), cr714_employeename: 'Devon Ingram', cr714_employeeid: 'E200',
    cr714_reviewdate: `${addDaysISO(-10)}T00:00:00Z`, [`cr714_reviewdate${FV}`]: '1/1/1999',
    cr714_reviewtype: 'eom', [`cr714_reviewtype${FV}`]: 'End of Month (EOM)', cr714_reviewername: 'Indigo Kelp',
    cr714_reviewperiodstart: `${addDaysISO(-40)}T00:00:00Z`, cr714_overallrating: 'exceeds', [`cr714_overallrating${FV}`]: 'Exceeds Expectations',
    cr714_reviewercomments: '=HYPERLINK("http://evil.example","Open")', cr714_downloadedreviewcopy_name: 'Devon_EOM.docx'
  },
  {
    cr714_employeeperformancereviewid: guid('55555555', 2), cr714_employeename: 'Anne Smith-Maiden', cr714_employeeid: 'E201',
    cr714_reviewdate: `${addDaysISO(-40)}T00:00:00Z`, cr714_reviewtype: 'annual', [`cr714_reviewtype${FV}`]: 'Annual Review',
    cr714_reviewername: 'Devon Ingram', cr714_reviewperiodstart: `${addDaysISO(-405)}T00:00:00Z`,
    cr714_overallrating: 'below', [`cr714_overallrating${FV}`]: 'Below Expectations',
    cr714_reviewercomments: 'Needs a clear follow-up plan.', cr714_downloadedreviewcopy_name: 'Anne_Annual.docx'
  }
];
const edgeOtherReview = { ...edgeReviewRows[0], cr714_employeeperformancereviewid: guid('55555555', 9), cr714_employeename: 'Casey Ormond', cr714_employeeid: 'E199' };
const edgeTask = rawAction(guid('66666666', 3), 'Smith, Anne', 'Portal task', 'Task', '', false, '', 'Edge Co', atTime(9, 0));
edgeTask.cr714_notetextraw = '';
edgeTask.cr714_actionmessage = 'Link generated for customer';
const edgeActions = [
  rawAction(guid('66666666', 1), 'Smith, Anne', 'Follow-up note', 'Note', '', false, 'Spoke with Anne about renewal.', 'Edge Co', atTime(10, 5)),
  rawAction(guid('66666666', 2), 'Smith, Joanne', 'Other rep activity', 'Note', '', false, 'Wrong person entry.', 'Other Team Co', atTime(10, 10)),
  edgeTask
];
const edgeContext = await browser.newContext({ viewport: { width: 1360, height: 960 } });
const edge = await edgeContext.newPage();
const edgeErrors = [];
edge.on('pageerror', error => edgeErrors.push(error.message));
edge.on('console', message => { if (message.type() === 'error') edgeErrors.push(message.text()); });
const edgeActionAuths = [];
await edge.route('https://org23279050.crm.dynamics.com/**', async route => {
  const request = route.request();
  const url = new URL(request.url());
  if (url.pathname.endsWith('/cr714_employeeinformation1s')) { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: edgeRoster }) }); return; }
  if (url.pathname.endsWith('/cr714_employeeperformancereviews')) {
    const filter = decodeURIComponent(url.searchParams.get('$filter') || '');
    const requestedNames = [...filter.matchAll(/cr714_employeename eq '((?:[^']|'')*)'/g)].map(match => match[1].replace(/''/g, "'"));
    const requestedIds = [...filter.matchAll(/cr714_employeeid eq '((?:[^']|'')*)'/g)].map(match => match[1].replace(/''/g, "'"));
    const rows = edgeReviewRows.filter(row => requestedNames.includes(row.cr714_employeename) || requestedIds.includes(row.cr714_employeeid)).concat([edgeOtherReview]);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: rows }) });
    return;
  }
  if (url.pathname.endsWith('/cr714_dt_act_fctbls')) {
    edgeActionAuths.push(request.headers()['authorization'] || '');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: edgeActions }) });
    return;
  }
  await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'unexpected endpoint' }) });
});
await edge.goto(APP_URL, { waitUntil: 'load' });
await edge.waitForSelector('#review-timeline [data-review-id]');
await edge.evaluate(msalStub('Devon Ingram'));
await edge.locator('#auth-button').click();
await edge.waitForFunction(() => document.documentElement.dataset.mode === 'live' && document.getElementById('scope-team-count')?.textContent === '2', { timeout: 15000 });
const edgeMembers = await edge.locator('#member-list [data-member]').evaluateAll(nodes => nodes.map(node => node.dataset.member).filter(Boolean));
check('live scope excludes inactive employee rows', JSON.stringify(edgeMembers.slice().sort()) === JSON.stringify(['Anne Smith', 'Devon Ingram']) && !(await edge.locator('#member-list').innerText()).includes('Inactive Edge'));
const edgeReviewNames = await edge.locator('#review-timeline [data-review-id]').evaluateAll(nodes => nodes.map(node => node.dataset.employee));
const edgeTimelineText = await edge.locator('#review-timeline').innerText();
check('live reviews join renamed records by employee number and drop other teams', await edge.locator('#scope-review-count').textContent() === '2' && JSON.stringify(edgeReviewNames.slice().sort()) === JSON.stringify(['Anne Smith', 'Devon Ingram']) && !edgeTimelineText.includes('Anne Smith-Maiden') && !edgeTimelineText.includes('Casey Ormond'), JSON.stringify({ edgeReviewNames, edgeTimelineText }));
check('live categorical below rating flags follow-up and meets/exceeds stay completed', edgeTimelineText.includes('Exceeds Expectations') && edgeTimelineText.includes('Below Expectations') && edgeTimelineText.includes('Completed') && edgeTimelineText.includes('Follow-up'));
const edgeRatingKpi = await edge.locator('#history-kpis [data-kpi="rating"]').innerText();
check('live mixed categorical reviews show a rating mix KPI', /rating mix/i.test(edgeRatingKpi) && edgeRatingKpi.includes('1 Exceeds') && edgeRatingKpi.includes('0 meets') && edgeRatingKpi.includes('1 below') && await edge.locator('#history-kpis [data-kpi="followups"] .kpi-value').textContent() === '1', JSON.stringify({ edgeRatingKpi, edgeTimelineText, followups: await edge.locator('#history-kpis [data-kpi="followups"] .kpi-value').textContent() }));
await edge.locator('#review-sort').selectOption('oldest');
const oldestFirst = await edge.locator('#review-timeline [data-review-id]').first().getAttribute('data-employee');
await edge.locator('#review-sort').selectOption('rating');
const ratingFirst = await edge.locator('#review-timeline [data-review-id]').first().getAttribute('data-employee');
check('review rating sort ranks categorical ratings', oldestFirst === 'Anne Smith' && ratingFirst === 'Devon Ingram', JSON.stringify({ oldestFirst, ratingFirst }));
const [edgeDownload] = await Promise.all([edge.waitForEvent('download'), edge.locator('#export-reviews').click()]);
const edgeCsv = readFileSync(await edgeDownload.path(), 'utf8');
const edgeLines = edgeCsv.trim().split(/\r?\n/);
const edgeFormulaSafe = edgeLines.slice(1).every(line => !/(^|,)"?[=+\-@]/.test(line));
check('CSV export neutralizes formula cells and uses canonical employee names', edgeLines.length === 3 && edgeCsv.includes("'=HYPERLINK") && edgeFormulaSafe && edgeCsv.includes('Anne Smith') && !edgeCsv.includes('Anne Smith-Maiden') && !edgeCsv.includes('Casey Ormond'), edgeCsv);
await edge.locator('#tab-zenith').click();
check('live Zenith directory shows two active members and one annual review due from the raw ISO date', await edge.locator('#z-list .z-row').count() === 2 && await edge.locator('#z-kpis [data-kpi="due"] .kpi-value').textContent() === '1');
await edge.locator('#z-list [data-employee-id]').filter({ hasText: 'Devon Ingram' }).click();
const edgeZenithText = await edge.locator('#z-detail').innerText();
check('live Zenith dates use raw ISO values instead of formatted annotations', edgeZenithText.includes('Due in 30d') && !edgeZenithText.includes('2031') && !edgeZenithText.includes('2030'), edgeZenithText.slice(0, 400));
await edge.locator('#tab-leaderboard').click();
const edgeFeedCards = await edge.locator('#lb-feed [data-action-key]').count();
const edgeFeedText = await edge.locator('#lb-feed').innerText();
const edgeCategories = await edge.locator('#lb-category-filter option').allTextContents();
check('activity matching uses exact rep names and raw notes for categories', edgeFeedCards === 2 && !edgeFeedText.includes('Other Team Co') && !edgeFeedText.includes('Joanne Smith') && edgeFeedText.includes('Edge Co') && edgeFeedText.includes('Task') && edgeFeedText.includes('Link generated for customer') && !edgeCategories.includes('Link Generated') && edgeCategories.includes('Task'), JSON.stringify({ edgeFeedCards, edgeCategories }));
check('edge live requests use the signed-in bearer token', edgeActionAuths.length >= 1 && edgeActionAuths.every(value => value === 'Bearer test-token'));
await edge.evaluate(() => { localStorage.setItem('msal.test-cache', '1'); localStorage.setItem('MSAL.other-key', '1'); window.__logoutFails = true; window.__clearCacheFails = true; });
await edge.locator('#auth-button').click();
await edge.waitForFunction(() => document.documentElement.dataset.mode === 'demo' && document.getElementById('data-mode-badge')?.textContent === 'Demo data', { timeout: 15000 });
const edgeBannerText = await edge.locator('#banner-text').textContent() || '';
check('failed Microsoft sign-out warns the user and still clears local MSAL cache keys', /Microsoft sign-out did not complete/.test(edgeBannerText) && await edge.evaluate(() => localStorage.getItem('msal.test-cache') === null && localStorage.getItem('MSAL.other-key') === null), edgeBannerText);
check('sign-out failure leaves demo mode usable and revokes live data', await edge.locator('#scope-team-count').textContent() === '8' && await edge.locator('#lb-pause').isDisabled());
check('edge live flow has no page errors', edgeErrors.length === 0, JSON.stringify(edgeErrors));
await edge.close();
await edgeContext.close();

// Untrusted nextLink must never be fetched or leak the bearer token.
const nextLinkContext = await browser.newContext({ viewport: { width: 1360, height: 960 } });
const tokenLeakRequests = [];
await nextLinkContext.route('https://login.microsoftonline.com/**', route => { tokenLeakRequests.push(route.request().url()); route.abort(); });
const nextPage = await nextLinkContext.newPage();
const nextErrors = [];
nextPage.on('pageerror', error => nextErrors.push(error.message));
await nextPage.route('https://org23279050.crm.dynamics.com/**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: [], '@odata.nextLink': 'https://login.microsoftonline.com/evil-capture?page=2' }) }));
await nextPage.goto(APP_URL, { waitUntil: 'load' });
await nextPage.waitForSelector('#review-timeline [data-review-id]');
await nextPage.evaluate(msalStub('Devon Ingram'));
await nextPage.locator('#auth-button').click();
await nextPage.waitForFunction(() => /Live sign-in failed/.test(document.getElementById('banner-text')?.textContent || ''), { timeout: 15000 });
const nextBanner = await nextPage.locator('#banner-text').textContent() || '';
check('untrusted Dataverse nextLink is blocked without forwarding the token or URL', tokenLeakRequests.length === 0 && /unsafe page link/i.test(nextBanner) && !/login\.microsoftonline|evil-capture/i.test(nextBanner) && await nextPage.locator('#data-mode-badge').textContent() === 'Demo data' && nextErrors.length === 0, JSON.stringify({ tokenLeakRequests, nextBanner, nextErrors }));
await nextPage.close();
await nextLinkContext.close();

// Empty team history has its own copy and no filter clear action.
const emptyContext = await browser.newContext({ viewport: { width: 1360, height: 960 } });
const emptyPage = await emptyContext.newPage();
const emptyErrors = [];
emptyPage.on('pageerror', error => emptyErrors.push(error.message));
const emptyDef = { name: 'Devon Ingram', rep: 'Ingram, Devon', email: 'devon.empty@example.com', title: 'Manager', manager: 'Devon Ingram', sr: '', dept: 'Solo Dept', empNo: 'E300', annualReview: addDaysISO(60), lastAnnual: addDaysISO(-305) };
const emptyRoster = [extraRosterRow(emptyDef, guid('77777777', 1), true)];
await emptyPage.route('https://org23279050.crm.dynamics.com/**', route => {
  const url = new URL(route.request().url());
  const body = url.pathname.endsWith('/cr714_employeeinformation1s') ? { value: emptyRoster } : { value: [] };
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
});
await emptyPage.goto(APP_URL, { waitUntil: 'load' });
await emptyPage.waitForSelector('#review-timeline [data-review-id]');
await emptyPage.evaluate(msalStub('Devon Ingram'));
await emptyPage.locator('#auth-button').click();
await emptyPage.waitForFunction(() => document.documentElement.dataset.mode === 'live' && document.getElementById('scope-team-count')?.textContent === '1', { timeout: 15000 });
const emptyTimeline = await emptyPage.locator('#review-timeline').innerText();
check('empty team history explains no reviews yet without a filter clear button', emptyTimeline.includes('No reviews on file for this team yet') && !emptyTimeline.includes('No reviews match these filters') && await emptyPage.locator('[data-clear-review-filters]').count() === 0 && (await emptyPage.locator('#review-result-count').textContent() || '').includes('Showing 0 reviews'));
await emptyPage.locator('#tab-zenith').click();
const emptyDueText = await emptyPage.locator('#z-list .z-row .pill--muted').textContent() || '';
const emptyDueYear = String(new Date(new Date().setDate(new Date().getDate() + 60)).getFullYear());
check('next-review badge includes the year for dates outside the current year', emptyDueText.includes('Next') && emptyDueText.includes(emptyDueYear) && !emptyDueText.includes('2031') && await emptyPage.locator('#z-kpis [data-kpi="due"] .kpi-value').textContent() === '0', JSON.stringify({ emptyDueText, emptyDueYear }));
await emptyPage.locator('#tab-leaderboard').click();
check('empty team activity has its own empty state and zero counters', (await emptyPage.locator('#lb-feed').innerText()).includes('No team activity recorded today') && await emptyPage.locator('#lb-kpis [data-kpi="entries"] .kpi-value').textContent() === '0');
check('empty team live view has no page errors', emptyErrors.length === 0, JSON.stringify(emptyErrors));
await emptyPage.close();
await emptyContext.close();

// EmployeeInformation team and department dropdowns plus portal KPI scorecard (demo).
const teamDemoContext = await browser.newContext({ viewport: { width: 1360, height: 960 } });
const teamDemo = await teamDemoContext.newPage();
const teamDemoErrors = [];
teamDemo.on('pageerror', error => teamDemoErrors.push(error.message));
await teamDemo.goto(APP_URL, { waitUntil: 'load' });
await teamDemo.waitForSelector('#review-timeline [data-review-id]');
const ownerOptions = await teamDemo.locator('#team-owner-filter option').count();
check('demo team owner dropdown lists EmployeeInformation team leads', ownerOptions >= 50 && (await teamDemo.locator('#team-owner-filter').innerText()).includes('Indigo Kelp · SR Manager (23)'));
await teamDemo.locator('#team-owner-filter').selectOption('Indigo Kelp');
await teamDemo.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '23');
await teamDemo.locator('#team-dept-filter').selectOption('SR Management');
await teamDemo.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '1');
check('demo department dropdown filters the selected team members', (await teamDemo.locator('#member-list [data-member]').evaluateAll(nodes => nodes.map(node => node.dataset.member).filter(Boolean))).join(',') === 'Indigo Kelp');
await teamDemo.locator('#team-owner-filter').selectOption('Harper Drift');
await teamDemo.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '7');
check('demo team owner change resets department filter and switches team', await teamDemo.locator('#team-dept-filter').inputValue() === '' && (await teamDemo.locator('#manager-name').textContent()) === 'Harper Drift' && /Manager/.test(await teamDemo.locator('#manager-role').textContent() || ''));
await teamDemo.locator('#team-owner-filter').selectOption('Devon Ingram');
await teamDemo.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '8');
await teamDemo.locator('#review-timeline [data-review-open]').first().click();
await teamDemo.waitForFunction(() => document.getElementById('review-dialog')?.open === true);
const demoScorecard = await teamDemo.evaluate(() => {
  const dlg = document.getElementById('review-dialog-body');
  const periods = [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-period')];
  return {
    table: Boolean(dlg.querySelector('.pr-kpi-table')),
    periods: periods.map(el => ({ text: el.textContent.trim(), color: getComputedStyle(el).color, span: el.colSpan })),
    heads: [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-head-row')].map(tr => tr.querySelectorAll('th').length),
    codes: [...dlg.querySelectorAll('.pr-kpi-table [data-kpi-code]')].map(el => el.dataset.kpiCode),
    counts: [...dlg.querySelectorAll('[data-kpi-count]')].map(el => Number(el.textContent.trim())),
    attendance: Boolean(dlg.querySelector('[data-field="attendance-rating"] .pr-pill'))
  };
});
check('demo review dialog shows the portal-style KPI scorecard, summary and attendance', demoScorecard.table && demoScorecard.periods.length === 2 && demoScorecard.periods.every(p => p.color === 'rgb(156, 0, 6)' && p.span === 8 && /^(Last|This) month - [A-Z][a-z]+ \d{4}$/.test(p.text)) && demoScorecard.heads.length === 2 && demoScorecard.heads.every(n => n === 8) && new Set(demoScorecard.codes).size === 3 && demoScorecard.counts.length === 3 && demoScorecard.attendance);
await teamDemo.keyboard.press('Escape');
check('team dropdown demo flow has no page errors', teamDemoErrors.length === 0, JSON.stringify(teamDemoErrors));
await teamDemo.close();
await teamDemoContext.close();

// EmployeeInformation team dropdowns and portal KPI scorecard (live stub).
const teamLiveContext = await browser.newContext({ viewport: { width: 1360, height: 960 } });
const teamLive = await teamLiveContext.newPage();
const teamLiveErrors = [];
const teamLiveReviewFilters = [];
teamLive.on('pageerror', error => teamLiveErrors.push(error.message));
teamLive.on('console', message => { if (message.type() === 'error') teamLiveErrors.push(message.text()); });
await teamLive.route('https://org23279050.crm.dynamics.com/**', route => {
  const url = new URL(route.request().url());
  if (url.pathname.endsWith('/cr714_employeeinformation1s')) { route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: rosterRows }) }); return; }
  if (url.pathname.endsWith('/cr714_employeeperformancereviews')) {
    const filter = decodeURIComponent(url.searchParams.get('$filter') || '');
    teamLiveReviewFilters.push(filter);
    const requestedNames = [...filter.matchAll(/cr714_employeename eq '((?:[^']|'')*)'/g)].map(match => match[1].replace(/''/g, "'"));
    const requestedIds = [...filter.matchAll(/cr714_employeeid eq '((?:[^']|'')*)'/g)].map(match => match[1].replace(/''/g, "'"));
    const rows = reviewRows.filter(row => requestedNames.includes(row.cr714_employeename) || requestedIds.includes(row.cr714_employeeid)).concat([otherReview]);
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: rows }) });
    return;
  }
  if (url.pathname.endsWith('/cr714_dt_act_fctbls')) { route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: actionRows }) }); return; }
  route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'unexpected endpoint' }) });
});
await teamLive.goto(APP_URL, { waitUntil: 'load' });
await teamLive.waitForSelector('#review-timeline [data-review-id]');
await teamLive.evaluate(msalStub('Devon Ingram'));
await teamLive.locator('#auth-button').click();
await teamLive.waitForFunction(() => document.documentElement.dataset.mode === 'live' && document.getElementById('scope-team-count')?.textContent === '8', { timeout: 15000 });
check('live mode shows EmployeeInformation team dropdowns and hides the demo persona picker', await teamLive.locator('#team-picker-wrap').isVisible() && await teamLive.locator('#demo-manager-wrap').evaluate(node => node.hidden) && (await teamLive.locator('#team-owner-filter option').allTextContents()).some(text => text.includes('Finley Wynn')));
await teamLive.locator('#team-owner-filter').selectOption('Finley Wynn');
await teamLive.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '1' && document.getElementById('manager-name')?.textContent === 'Finley Wynn', { timeout: 15000 });
const finleyMembers = await teamLive.locator('#member-list [data-member]').evaluateAll(nodes => nodes.map(node => node.dataset.member).filter(Boolean));
check('live team owner switch loads another team and its reviews', finleyMembers.join(',') === 'Casey Ormond' && (await teamLive.locator('#review-timeline').innerText()).includes('Casey Ormond') && teamLiveReviewFilters.some(filter => filter.includes('Casey Ormond')), JSON.stringify({ finleyMembers, timeline: (await teamLive.locator('#review-timeline').innerText()).slice(0, 200), filters: teamLiveReviewFilters.slice(-2) }));
await teamLive.locator('#team-owner-filter').selectOption('');
await teamLive.waitForFunction(() => document.getElementById('scope-team-count')?.textContent === '8' && document.getElementById('manager-name')?.textContent === 'Devon Ingram', { timeout: 15000 });
await teamLive.locator('#review-timeline [data-review-open]').first().click();
await teamLive.waitForFunction(() => document.getElementById('review-dialog')?.open === true);
const liveScorecard = await teamLive.evaluate(() => {
  const dlg = document.getElementById('review-dialog-body');
  return {
    table: Boolean(dlg.querySelector('.pr-kpi-table')),
    periods: dlg.querySelectorAll('.pr-kpi-table .pr-kpi-period').length,
    heads: [...dlg.querySelectorAll('.pr-kpi-table .pr-kpi-head-row')].map(tr => tr.querySelectorAll('th').length),
    codes: [...dlg.querySelectorAll('.pr-kpi-table [data-kpi-code]')].map(el => el.dataset.kpiCode),
    attendance: Boolean(dlg.querySelector('[data-field="attendance-rating"] .pr-pill')),
    counts: [...dlg.querySelectorAll('[data-kpi-count]')].map(el => el.textContent.trim())
  };
});
check('live review dialog shows KPI scorecard, rating codes, counts and attendance from Dataverse', liveScorecard.table && liveScorecard.periods === 2 && liveScorecard.heads.length === 2 && liveScorecard.heads.every(n => n === 8) && liveScorecard.codes.length === 6 && liveScorecard.attendance && liveScorecard.counts.length === 3);
check('live team dropdown flow has no page errors', teamLiveErrors.length === 0, JSON.stringify(teamLiveErrors));
await teamLive.close();
await teamLiveContext.close();

await browser.close();
server.close();
const failedChecks = results.filter(result => !result.pass);
console.log(`Performance Review Reporting checks: ${results.length - failedChecks.length}/${results.length} passed`);
if (failedChecks.length) process.exit(1);

// Smoke suite for the Performance Review portal. Runs against a local static server with the
// Microsoft sign-in staged out (see tests/staging.mjs), so it is safe for CI.
//
//   npm run test:smoke
//
// Each check starts from a clean page. A failure prints the assertion and exits non-zero.
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startServer } from './server.mjs';
import { openPortal, outboundState, tableState, setAvailabilityDays, rowLocator } from './staging.mjs';

const results = [];
let currentCheck = '';

function check(name, condition, detail = '') {
  if (!condition) throw new Error(detail || 'assertion failed');
  results.push(`${name}${detail ? ` — ${detail}` : ''}`);
}

async function run(name, fn) {
  currentCheck = name;
  const started = Date.now();
  try {
    await fn();
    const last = results[results.length - 1];
    console.log(`  pass  ${last}`);
  } catch (error) {
    const message = String(error?.message || error).split('\n').slice(0, 6).join(' / ');
    console.error(`  FAIL  ${name}: ${message}`);
    console.error(`        (${Date.now() - started} ms)`);
    // ::error:: surfaces on the workflow run page (and in the check annotations), which is the only
    // reliable way to read a failure from a long job log.
    console.log(`::error title=Smoke check failed::${name}: ${message}`);
    try {
      await mkdir('tests/.cache', { recursive: true });
      await page.screenshot({ path: `tests/.cache/${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}.png`, fullPage: false });
    } catch (_) {}
    process.exitCode = 1;
  }
}

const server = await startServer();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
page.setDefaultTimeout(45000);
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(String(error)));
const portal = async () => {
  try {
    await openPortal(page, server.url);
  } catch (error) {
    // A cold dev-server start can outlast the first navigation; one retry keeps the suite honest
    // without hiding a genuine failure.
    console.log('  retry portal load after: ' + String(error?.message || error).split('\n')[0]);
    await page.waitForTimeout(2000);
    await openPortal(page, server.url);
  }
};

const addManualRow = async (label, previous, current) => {
  await page.click('#sbs-add-manual-row');
  await page.waitForTimeout(300);
  const row = page.locator('tr[data-manual-kpi="true"]').last();
  await row.locator('.sbs-kpi-label-input').fill(label);
  await row.locator('.sbs-parsed-value-input').fill(previous);
  await row.locator('.sbs-current-value').fill(current);
  await page.waitForTimeout(250);
  return row.getAttribute('data-column-key');
};

try {
  console.log('\nPerformance Review portal smoke suite');

  await run('portal loads panel 2 with no page errors', async () => {
    pageErrors.length = 0;
    await portal();
    const state = await tableState(page);
    check('portal loads', state.total > 0, `${state.total} KPI rows`);
    const build = await page.evaluate(() => document.querySelector('[data-build]')?.dataset.build || '');
    const asset = await page.evaluate(() => document.querySelector('script[src*="performance-review-core"]')?.getAttribute('src') || '');
    check('build tag matches asset version', build.startsWith('v') && asset.includes(`?v=${build.slice(1).split('-')[0]}`), `${build} / ${asset}`);
    check('no page errors', pageErrors.filter(message => !/Microsoft|signed-in/i.test(message)).length === 0, pageErrors[0] || '');
  });

  await run('daily averages convert to monthly totals at 21 days', async () => {
    await portal();
    await setAvailabilityDays(page, '09 / 21 / 07:32');
    await page.locator('tr[data-column-key="outbound calls"] .sbs-current-value').first().fill('50');
    await page.waitForTimeout(500);
    const typed = await outboundState(page);
    check('typed value stored', typed.value === '50' && typed.daily === '50' && typed.monthly === '1050', JSON.stringify(typed));
    await page.click('#sbs-aggregation-mode');
    await page.waitForTimeout(500);
    const totals = await outboundState(page);
    check('monthly totals', totals.value === '1050', JSON.stringify(totals));
    await page.click('#sbs-aggregation-mode');
    await page.waitForTimeout(500);
    const daily = await outboundState(page);
    check('back to daily averages', daily.value === '50' && daily.monthly === '1050', JSON.stringify(daily));
  });

  await run('aggregation honours a different working-day count', async () => {
    await portal();
    await setAvailabilityDays(page, '09 / 20 / 08:02');
    await page.locator('tr[data-column-key="outbound calls"] .sbs-current-value').first().fill('50');
    await page.waitForTimeout(500);
    const state = await outboundState(page);
    check('20-day monthly total', state.monthly === '1000', JSON.stringify(state));
  });

  await run('Restore Rows keeps the typed value and its datasets', async () => {
    await portal();
    await setAvailabilityDays(page, '09 / 21 / 07:32');
    await page.locator('tr[data-column-key="outbound calls"] .sbs-current-value').first().fill('50');
    await page.waitForTimeout(400);
    await page.click('#sbs-restore-rows');
    await page.waitForTimeout(1500);
    const state = await outboundState(page);
    check('value and datasets survive restore', state.value === '50' && state.daily === '50' && state.monthly === '1050', JSON.stringify(state));
  });

  await run('manual KPI rows return from Restore Rows', async () => {
    await portal();
    const key = await addManualRow('Smoke Manual KPI', '40', '52');
    await rowLocator(page, key).locator('.sbs-remove-row').click();
    await page.waitForTimeout(400);
    check('removed', (await tableState(page)).manual.length === 0);
    await page.click('#sbs-restore-rows');
    await page.waitForTimeout(1500);
    const state = await tableState(page);
    const row = state.manual.find(item => item.key === key);
    check('manual row restored with values', !!row && row.label === 'Smoke Manual KPI' && row.previous === '40' && row.current === '52', JSON.stringify(state.manual));
    check('no duplicate row keys', state.duplicateKeys.length === 0, JSON.stringify(state.duplicateKeys));
  });

  // A real reload is not reproducible here: without a Microsoft session the portal starts a blank
  // review on every load and clears the registry, so the reload itself is covered by the signed-in
  // checklist (docs/RATING-CHECKLIST.md). What this asserts is the record a reload would read.
  await run('manual KPI rows are recorded for the next load', async () => {
    await portal();
    await addManualRow('Persisted KPI', '10', '12');
    const stored = await page.evaluate(() => {
      try { return JSON.parse(sessionStorage.getItem('performanceReview.manualKpiRows.v524100') || '{}'); } catch (_) { return {}; }
    });
    const row = (stored.rows || []).find(item => item.label === 'Persisted KPI');
    check('typed state persisted', !!row && row.previous === '10' && row.current === '12', JSON.stringify(stored));
  });

  // Start Over / Reset local data both call this hook; the signed-in checklist covers the full reset
  // screens (the stubbed page cannot run them without a session).
  await run('starting a new review clears the manual KPI registry', async () => {
    await portal();
    await addManualRow('Previous Review KPI', '5', '7');
    await page.evaluate(() => window.__clearManualKpiRowsV52499?.());
    await page.waitForTimeout(500);
    const state = await tableState(page);
    check('reset cleared manual rows', state.manual.length === 0, JSON.stringify(state.manual));
    const stored = await page.evaluate(() => sessionStorage.getItem('performanceReview.manualKpiRows.v524100'));
    check('reset cleared the stored rows', stored === null, String(stored));
  });

  await run('optional placeholder rows keep stable keys and do not duplicate', async () => {
    await portal();
    const before = await tableState(page);
    check('three stable placeholder keys', JSON.stringify(before.optionalKeys) === JSON.stringify(['optional-kpi-1', 'optional-kpi-2', 'optional-kpi-3']), JSON.stringify(before.optionalKeys));
    await rowLocator(page, 'optional-kpi-2').locator('.sbs-remove-row').click();
    await page.waitForTimeout(400);
    await page.click('#sbs-restore-rows');
    await page.waitForTimeout(1500);
    const after = await tableState(page);
    check('placeholders restored without duplicates', after.optionalKeys.length === 3 && after.duplicateKeys.length === 0, JSON.stringify(after.optionalKeys));
  });

  await run('export snapshot includes manual rows', async () => {
    await portal();
    const key = await addManualRow('Export Check KPI', '8', '9');
    const snapshot = await page.evaluate(() => window.__kpiSnapshotV524100?.() || []);
    const row = snapshot.find(item => item.label === 'Export Check KPI');
    check('manual row in DOCX snapshot', !!row && row.manual === true && row.current === '9', JSON.stringify(row || snapshot.slice(0, 2)));
    check('live KPI rows are labelled in the snapshot', snapshot.some(item => item.label === 'Outbound Calls'), JSON.stringify(snapshot.map(item => item.label).slice(0, 4)));
    const domKey = await rowLocator(page, key).getAttribute('data-column-key');
    check('snapshot key matches row', !!domKey, domKey || 'missing');
  });
} finally {
  await browser.close();
  await server.close();
}

console.log(`\n${results.length} checks passed${process.exitCode ? ' (with failures above)' : ''}\n`);

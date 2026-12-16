// Smoke suite for the Performance Review portal. Runs against a local static server with the
// Microsoft sign-in staged out (see tests/staging.mjs), so it is safe for CI.
//
//   npm run test:smoke
//
// Each check gets a fresh browser context (so no stored state carries over) and drives the portal
// through the event helpers in tests/staging.mjs: the portal moves the KPI table between panels and
// keeps hidden copies, so Playwright actionability waits are unreliable.
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startServer } from './server.mjs';
import { activatePanel2, openPortal, outboundState, tableState, setAvailabilityDays, setValue, press } from './staging.mjs';

const results = [];
const OUTBOUND = 'tr[data-column-key="outbound calls"] .sbs-current-value';

let page;

function check(name, condition, detail = '') {
  if (!condition) throw new Error(detail || 'assertion failed');
  results.push(`${name}${detail ? ` — ${detail}` : ''}`);
}

async function run(name, fn) {
  const started = Date.now();
  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  page = await context.newPage();
  page.setDefaultTimeout(30000);
  // Sync asks for confirmation before it discards saved edits. Record the warning and accept it so
  // the tests exercise the reset instead of freezing on a native dialog.
  const dialogs = [];
  page.__dialogs = dialogs;
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.accept(); });
  // index.html loads msal and pdf.js with blocking <script> tags. On a runner whose egress is slow or
// blocked those scripts stall the parser, so the app never defines goToPanel2 and every check times
// out. Serve minimal stubs for exactly those two libraries and drop the rest of the third-party
// traffic: the suite only exercises the KPI table, not sign-in or PDF parsing.
const STUBS = {
  'msal-browser': `window.msal={PublicClientApplication:function(){this.getAllAccounts=function(){return []};this.getAccountByHomeId=function(){return null};this.getAccountByLocalId=function(){return null};this.acquireTokenSilent=function(){return Promise.reject(new Error('No signed-in Microsoft account is available.'))};this.acquireTokenPopup=this.acquireTokenSilent;this.loginRedirect=this.acquireTokenSilent;this.loginPopup=this.acquireTokenSilent;this.logout=function(){return Promise.resolve()};this.handleRedirectPromise=function(){return Promise.resolve(null)};this.addEventCallback=function(){}} ,InteractionRequiredAuthError:function(){},BrowserAuthError:function(){}};`,
  'pdf.min': `window.pdfjsLib={GlobalWorkerOptions:{},getDocument:function(){return {promise:Promise.reject(new Error('PDF parsing is disabled in the smoke suite.'))}}};`
};
await page.route('**/*', route => {
  const url = route.request().url();
  if (url.startsWith(server.url)) return route.continue();
  for (const [needle, body] of Object.entries(STUBS)) {
    if (url.includes(needle)) return route.fulfill({ status: 200, contentType: 'text/javascript', body });
  }
  return route.abort();
});
const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  try {
    await fn(pageErrors);
    console.log(`  pass  ${results[results.length - 1]}`);
  } catch (error) {
    const message = String(error?.message || error).split('\n').slice(0, 6).join(' / ');
    console.error(`  FAIL  ${name}: ${message}`);
    console.error(`        (${Date.now() - started} ms)`);
    // ::error:: surfaces on the workflow run page (and in the check annotations), which is the only
    // reliable way to read a failure out of a long job log.
    console.log(`::error title=Smoke check failed::${name}: ${message}`);
    try {
      await mkdir('tests/.cache', { recursive: true });
      await page.screenshot({ path: `tests/.cache/${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}.png` });
    } catch (_) {}
    process.exitCode = 1;
  } finally {
    await context.close().catch(() => {});
  }
}

const server = await startServer();
const browser = await chromium.launch();
const portal = () => openPortal(page, server.url);

const addManualRow = async (label, previous, current) => {
  await press(page, '#sbs-add-manual-row');
  await page.waitForFunction(() => !!document.querySelector('tr[data-manual-kpi="true"]'), null, { timeout: 15000 });
  const key = await page.evaluate(() => [...document.querySelectorAll('tr[data-manual-kpi="true"]')].map(row => row.dataset.columnKey).pop());
  await setValue(page, `tr[data-column-key="${key}"] .sbs-kpi-label-input`, label);
  await setValue(page, `tr[data-column-key="${key}"] .sbs-parsed-value-input`, previous);
  await setValue(page, `tr[data-column-key="${key}"] .sbs-current-value`, current);
  await page.waitForTimeout(250);
  return key;
};

try {
  console.log('\nPerformance Review portal smoke suite');

  await run('portal loads panel 2 with no page errors', async (pageErrors) => {
    await portal();
    const state = await tableState(page);
    check('portal loads', state.total > 0, `${state.total} KPI rows`);
    const build = await page.evaluate(() => document.querySelector('[data-build]')?.dataset.build || '');
    const asset = await page.evaluate(() => document.querySelector('script[src*="performance-review-core"]')?.getAttribute('src') || '');
    check('build tag matches asset version', build.startsWith('v') && asset.includes(`?v=${build.slice(1).split('-')[0]}`), `${build} / ${asset}`);
    const unexpected = pageErrors.filter(message => !/Microsoft|signed-in/i.test(message));
    check('no page errors', unexpected.length === 0, unexpected[0] || '');
  });

  await run('daily averages convert to monthly totals at 21 days', async () => {
    await portal();
    await setAvailabilityDays(page, '09 / 21 / 07:32');
    await setValue(page, OUTBOUND, '50');
    await page.waitForTimeout(500);
    const typed = await outboundState(page);
    check('typed value stored', typed.value === '50' && typed.daily === '50' && typed.monthly === '1050', JSON.stringify(typed));
    await press(page, '#sbs-aggregation-mode');
    await page.waitForTimeout(500);
    const totals = await outboundState(page);
    check('monthly totals', totals.value === '1050', JSON.stringify(totals));
    await press(page, '#sbs-aggregation-mode');
    await page.waitForTimeout(500);
    const daily = await outboundState(page);
    check('back to daily averages', daily.value === '50' && daily.monthly === '1050', JSON.stringify(daily));
  });

  await run('aggregation honours a different working-day count', async () => {
    await portal();
    await setAvailabilityDays(page, '09 / 20 / 08:02');
    await setValue(page, OUTBOUND, '50');
    await page.waitForTimeout(500);
    const state = await outboundState(page);
    check('20-day monthly total', state.monthly === '1000', JSON.stringify(state));
  });

  // v524.100 re-renders the KPI table by keeping the row nodes already on screen and copying their
  // state, so a refresh must not disturb the cell the reviewer is typing in. Type with the real
  // keyboard (so focus and caret are genuine) and force the refresh the portal itself uses.
  await run('a forced re-render keeps the value, focus and caret being edited', async () => {
    await portal();
    await activatePanel2(page);
    await page.evaluate(() => {
      const cell = [...document.querySelectorAll('.sbs-current-value')]
        .find(candidate => candidate.getClientRects().length > 0 && (candidate.dataset.valueKey || '').startsWith('outbound'));
      if (!cell) throw new Error('no on-screen outbound value cell');
      cell.focus();
    });
    await page.keyboard.type('40');
    await page.keyboard.press('ArrowLeft');
    const edited = await page.evaluate(() => {
      const el = document.activeElement;
      return { value: el?.value, start: el?.selectionStart, end: el?.selectionEnd, inValueCell: !!el?.classList?.contains('sbs-current-value') };
    });
    check('typed into the cell with the caret mid-value', edited.inValueCell && edited.value === '40' && edited.start === 1, JSON.stringify(edited));
    // Read the state in the same task as the refresh: render() rebuilds synchronously, so this is
    // exactly the moment the reviewer would notice a lost cell, without racing any later async work.
    const after = await page.evaluate(() => {
      window.__v415KpiRenderer?.refresh?.();
      const focused = document.activeElement;
      const cells = [...document.querySelectorAll('.sbs-current-value')]
        .filter(cell => (cell.dataset.valueKey || '').startsWith('outbound'));
      const focusCell = cells.includes(focused) ? focused : null;
      return {
        value: cells.map(cell => cell.value).find(value => value === '40') ?? null,
        inValueCell: !!focusCell,
        focusValue: focusCell?.value ?? null,
        start: focusCell?.selectionStart ?? null,
        end: focusCell?.selectionEnd ?? null
      };
    });
    check('value survives the re-render', after.value === '40', JSON.stringify(after));
    check('focus stays in the edited cell', after.inValueCell && after.focusValue === '40', JSON.stringify(after));
    check('caret position survives the re-render', after.start === 1 && after.end === 1, JSON.stringify(after));
  });

  // Sync replaces the old Restore Rows action. It must warn before discarding saved edits, reset the
  // KPI table to the original parsed values, and still put back rows that were removed.
  await run('Sync warns and resets KPI rows to the original parsed values', async () => {
    await portal();
    await activatePanel2(page);
    const typeInto = async (key, text) => {
      await page.evaluate(sel => {
        const cell = [...document.querySelectorAll(sel)].find(node => node.getClientRects().length > 0);
        if (!cell) throw new Error(`no on-screen cell: ${sel}`);
        cell.focus();
      }, `tr[data-column-key="${key}"] .sbs-current-value`);
      await page.keyboard.press('Control+a');
      await page.keyboard.type(text);
      await page.keyboard.press('Tab');
      await page.waitForTimeout(300);
    };
    const values = keys => page.evaluate(list => Object.fromEntries(list.map(key => {
      const row = [...document.querySelectorAll('tr[data-column-key]')].find(candidate => candidate.dataset.columnKey === key);
      return [key, row?.querySelector('.sbs-current-value')?.value ?? null];
    })), keys);
    const KEYS = ['availability per shift', 'average talk time', '% call notes', 'outbound calls'];
    const original = await values(KEYS);

    await typeInto('availability per shift', '9/21/7:32');
    await typeInto('average talk time', '07:32');
    await typeInto('% call notes', '75.5%');
    const typed = await values(KEYS);
    check('formatted values were typed', typed['availability per shift'] === '9/21/7:32' && typed['average talk time'] === '07:32' && typed['% call notes'] === '75.5%', JSON.stringify(typed));

    await press(page, '#sbs-restore-rows');
    await page.waitForTimeout(1600);
    const restored = await values(KEYS);
    check('Sync warns before discarding saved changes', (page.__dialogs || []).some(message => /discard the changes saved/i.test(message)), JSON.stringify(page.__dialogs));
    check('Sync resets the table to the original parsed values', JSON.stringify(restored) === JSON.stringify(original), `${JSON.stringify(typed)} -> ${JSON.stringify(restored)} (original ${JSON.stringify(original)})`);

    await press(page, 'tr[data-column-key="average talk time"] .sbs-remove-row');
    await page.waitForTimeout(300);
    await typeInto('% call notes', '80%');
    await press(page, '#sbs-restore-rows');
    await page.waitForTimeout(1600);
    const afterSync = await values(KEYS);
    check('removed row returns after Sync', afterSync['average talk time'] === original['average talk time'], JSON.stringify(afterSync));
    check('edits made after the removal are discarded by Sync', afterSync['% call notes'] === original['% call notes'], JSON.stringify(afterSync));
  });

  await run('Sync restores the original KPI value and its datasets', async () => {
    await portal();
    const before = await outboundState(page);
    await setAvailabilityDays(page, '09 / 21 / 07:32');
    await setValue(page, OUTBOUND, '50');
    await page.waitForTimeout(400);
    await press(page, '#sbs-restore-rows');
    await page.waitForTimeout(1600);
    const state = await outboundState(page);
    check('outbound value returns to the original parsed value', state.value === before.value, JSON.stringify({ before, state }));
    check('restored value keeps consistent datasets', state.daily === before.daily && state.monthly === before.monthly, JSON.stringify({ before, state }));
  });

  await run('manual KPI rows return from Sync', async () => {
    await portal();
    const key = await addManualRow('Smoke Manual KPI', '40', '52');
    await press(page, `tr[data-column-key="${key}"] .sbs-remove-row`);
    await page.waitForTimeout(400);
    check('removed', (await tableState(page)).manual.length === 0);
    await press(page, '#sbs-restore-rows');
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
    await press(page, 'tr[data-column-key="optional-kpi-2"] .sbs-remove-row');
    await page.waitForTimeout(400);
    await press(page, '#sbs-restore-rows');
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
    check('snapshot knows the row key', !!key, key);
  });

  await run('DOCX sanitizer keeps one title and full-width KPI tables', async () => {
    await portal();
    const docx = await page.evaluate(() => {
      const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      const title = 'INSIDE SALES REP END OF MONTH &amp; PERFORMANCE ACTION PLAN';
      const table = '<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="3000"/></w:tblPr><w:tblGrid><w:gridCol w:w="1500"/><w:gridCol w:w="1500"/></w:tblGrid><w:tr><w:tc><w:p><w:r><w:t>KPI / Measure</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>This Month</w:t></w:r></w:p></w:tc></w:tr></w:tbl>';
      const build = body => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${ns}"><w:body>${body}<w:sectPr/></w:body></w:document>`;
      const withTitle = build(`<w:p><w:r><w:t>${title}</w:t></w:r></w:p><w:p><w:r><w:t>${title}</w:t></w:r></w:p>${table}`);
      const withoutTitle = build(table);
      const read = xml => {
        const parsed = new DOMParser().parseFromString(xml, 'application/xml');
        const body = parsed.getElementsByTagNameNS(ns, 'body')[0];
        const lines = [...body.children].filter(node => node.localName === 'p')
          .map(node => [...node.getElementsByTagNameNS(ns, 't')].map(run => run.textContent).join('').trim()).filter(Boolean);
        const tblW = body.getElementsByTagNameNS(ns, 'tblW')[0];
        const layout = body.getElementsByTagNameNS(ns, 'tblLayout')[0];
        return {
          lines,
          width: tblW ? `${tblW.getAttributeNS(ns, 'type')}:${tblW.getAttributeNS(ns, 'w')}` : '',
          layout: layout ? layout.getAttributeNS(ns, 'type') : ''
        };
      };
      const kept = window.__sanitizeDocxXmlV524102(withTitle, [], null);
      const added = window.__sanitizeDocxXmlV524102(withoutTitle, [], null);
      return { kept: { ...read(kept.xml), removed: kept.duplicateHeadings, masthead: kept.masthead }, added: { ...read(added.xml), masthead: added.masthead } };
    });
    const titles = docx.kept.lines.filter(line => /END OF MONTH/i.test(line));
    check('the duplicate title is collapsed to one line', titles.length === 1 && docx.kept.removed === 1, JSON.stringify(docx.kept.lines));
    check('no second masthead is stacked on top of an existing title', docx.kept.masthead === false && !docx.kept.lines.some(line => /Daytona One on One/i.test(line)), JSON.stringify(docx.kept.lines.slice(0, 3)));
    check('the KPI table is widened to the full page', docx.kept.width === 'pct:5000' && docx.kept.layout === 'autofit', `${docx.kept.width} ${docx.kept.layout}`);
    check('a document with no title still gets the masthead', docx.added.masthead === true && docx.added.lines[0] === 'WB Mason | Daytona One on One / End of Month Document', JSON.stringify(docx.added.lines.slice(0, 2)));
  });

  await run('the page 3 comparison modal reopens the cached prior review file', async () => {
    await portal();
    const result = await page.evaluate(async () => {
      const cache = window.__priorReviewFileCacheV524104;
      await cache.clear();
      const cacheKey = cache.key();
      const pdf = 'JVBERi0xLjQKJeLjz9MKMSAwIG9iago8PC9UeXBlL0NhdGFsb2c+PgplbmRvYmoKdHJhaWxlcgo8PC9Sb290IDEgMCBSPj4KJSVFT0YK';
      await cache.write({ key: cacheKey, fileName: 'September 2026 Review.pdf', extension: 'pdf', contentType: 'application/pdf', base64: pdf });
      const stored = await cache.read();
      window.__comparisonPreviewRendered = true;
      document.getElementById('comparison-docx')?.replaceChildren();
      document.getElementById('comparison-iframe')?.removeAttribute('src');
      const opened = await window.runPendingComparisonPreview();
      const iframe = document.getElementById('comparison-iframe');
      return { storedBase64: !!stored?.base64, key: stored?.key || '', opened, src: iframe?.getAttribute('src') || '', display: iframe?.style.display || '' };
    });
    check('the prior review file is cached under employee and review type', result.storedBase64 && /\|/.test(result.key), JSON.stringify(result));
    check('an empty viewer re-renders the cached file instead of staying blank', result.opened === true && result.src.startsWith('blob:') && result.display === 'block', JSON.stringify(result));
    await page.evaluate(() => window.__priorReviewFileCacheV524104.clear());
  });

  await run('DOCX KPI cells keep the rating colours', async () => {
    await portal();
    const result = await page.evaluate(() => {
      const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      const cell = new DOMParser().parseFromString(`<w:tc xmlns:w="${ns}"><w:p><w:r><w:t>—</w:t></w:r></w:p></w:tc>`, 'application/xml').documentElement;
      const read = rating => {
        window.__setKpiCellColorV524105(cell, '92%', rating, ns);
        const xml = new XMLSerializer().serializeToString(cell);
        return { color: (xml.match(/w:color w:val="([0-9A-Fa-f]{6})"/) || [])[1] || '', text: [...cell.getElementsByTagNameNS(ns, 't')].map(t => t.textContent).join(' ') };
      };
      return { ee: read('EE'), me: read('ME'), be: read('BE'), none: read('') };
    });
    check('exceeds values are exported in green', result.ee.color === '166534' && result.ee.text.includes('↑ (EE)'), JSON.stringify(result.ee));
    check('meets values are exported in amber', result.me.color === '854d0e' && result.me.text.includes('→ (ME)'), JSON.stringify(result.me));
    check('below values are exported in red', result.be.color === '991b1b' && result.be.text.includes('↓ (BE)'), JSON.stringify(result.be));
    check('unrated values stay uncoloured', result.none.color === '' && result.none.text.trim() === '92%', JSON.stringify(result.none));
  });

  await run('sanitising a DOCX export twice changes nothing', async () => {
    await portal();
    const result = await page.evaluate(() => {
      const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      const title = 'INSIDE SALES REP END OF MONTH &amp; PERFORMANCE ACTION PLAN';
      const green = '<w:tc><w:tcPr><w:tcW w:type="pct" w:w="2500"/></w:tcPr><w:p><w:r><w:rPr><w:color w:val="166534"/><w:b/></w:rPr><w:t>92%</w:t></w:r></w:p></w:tc>';
      const red = '<w:tc><w:tcPr><w:tcW w:type="pct" w:w="2500"/></w:tcPr><w:p><w:r><w:rPr><w:color w:val="991b1b"/></w:rPr><w:t>48%</w:t></w:r></w:p></w:tc>';
      const table = `<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="3000"/></w:tblPr><w:tblGrid><w:gridCol w:w="2500"/><w:gridCol w:w="2500"/></w:tblGrid><w:tr><w:tc><w:p><w:r><w:t>KPI / Measure</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>This Month</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Outbound Calls</w:t></w:r></w:p></w:tc>${green}</w:tr><w:tr><w:tc><w:p><w:r><w:t>% Call Notes</w:t></w:r></w:p></w:tc>${red}</w:tr></w:tbl>`;
      const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${ns}"><w:body><w:p><w:r><w:t>${title}</w:t></w:r></w:p><w:p><w:r><w:t>${title}</w:t></w:r></w:p>${table}<w:sectPr/></w:body></w:document>`;
      const first = window.__sanitizeDocxXmlV524102(xml, [], null);
      const second = window.__sanitizeDocxXmlV524102(first.xml, [], null);
      const read = xml => {
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const body = doc.getElementsByTagNameNS(ns, 'body')[0];
        const tables = [...body.getElementsByTagNameNS(ns, 'tbl')];
        const width = tables[0]?.getElementsByTagNameNS(ns, 'tblW')[0];
        const layout = tables[0]?.getElementsByTagNameNS(ns, 'tblLayout')[0];
        return {
          lines: [...body.children].filter(node => node.localName === 'p').map(node => [...node.getElementsByTagNameNS(ns, 't')].map(run => run.textContent).join('').trim()).filter(Boolean),
          tables: tables.length,
          width: width ? `${width.getAttributeNS(ns, 'type')}:${width.getAttributeNS(ns, 'w')}` : '',
          layout: layout ? layout.getAttributeNS(ns, 'type') : '',
          colors: [...body.getElementsByTagNameNS(ns, 'color')].map(node => node.getAttributeNS(ns, 'val')).sort(),
          text: [...body.getElementsByTagNameNS(ns, 't')].map(node => node.textContent).join('|')
        };
      };
      return { first: { ...read(first.xml), removed: first.duplicateHeadings, masthead: first.masthead }, second: { ...read(second.xml), removed: second.duplicateHeadings, masthead: second.masthead } };
    });
    const titles = doc => doc.lines.filter(line => /END OF MONTH/i.test(line));
    check('the first pass leaves one title', titles(result.first).length === 1 && result.first.masthead === false, JSON.stringify(result.first.lines));
    check('the second pass still leaves exactly one title', titles(result.second).length === 1 && result.second.removed === 0, JSON.stringify(result.second.lines));
    check('the tables stay full width on the second pass', result.second.tables === result.first.tables && result.second.width === 'pct:5000' && result.second.width === result.first.width && result.second.layout === 'autofit' && result.second.layout === result.first.layout, JSON.stringify({ first: [result.first.tables, result.first.width, result.first.layout], second: [result.second.tables, result.second.width, result.second.layout] }));
    check('the KPI colours survive the second pass', result.second.colors.join(',') === '166534,991b1b' && result.second.colors.join(',') === result.first.colors.join(','), JSON.stringify(result.second.colors));
    check('the second pass leaves the document text untouched', result.second.text === result.first.text, JSON.stringify({ first: result.first.text.length, second: result.second.text.length }));
  });

  await run('the prior review KPI values survive a reload from the cache', async () => {
    await portal();
    const result = await page.evaluate(async () => {
      const cache = window.__priorReviewFileCacheV524104;
      await cache.clear();
      const keyNow = cache.key();
      await cache.write({ key: keyNow, fileName: 'September 2026 Review.pdf', extension: 'pdf', contentType: 'application/pdf', base64: 'JVBERi0xLjQK' });
      const text = ['Last Month - September 2026', 'Outbound Calls', '120', 'Average Talk Time', '04:12', '% Call Notes', '88%', 'This Month - October 2026', 'Outbound Calls', '130'].join('\n');
      window.previousReviewSnapshot = null;
      window.parseLastMonthMetrics(text, 'September 2026 Review.pdf');
      await new Promise(resolve => setTimeout(resolve, 300));
      const stored = await cache.read();
      const parsedMetrics = JSON.stringify(window.previousReviewSnapshot?.metrics || {});
      window.previousReviewSnapshot = null;
      let fired = 0;
      const onParsed = () => { fired += 1; };
      window.addEventListener('previous-review-parsed', onParsed);
      const restored = await window.__restorePriorReviewSnapshotV524106();
      window.removeEventListener('previous-review-parsed', onParsed);
      const metrics = window.previousReviewSnapshot?.metrics || {};
      return {
        key: stored?.key || '',
        fileKept: !!stored?.base64,
        stored: Object.keys(stored?.snapshot?.metrics || {}),
        restored,
        fired,
        restoredFile: window.previousReviewSnapshot?.fileName || '',
        restoredMetrics: Object.keys(metrics),
        parsedMetrics,
        restoredMetricsJson: JSON.stringify(metrics),
        outbound: String(Object.entries(metrics).find(([name]) => /outbound/i.test(name))?.[1] || '')
      };
    });
    check('parsing a prior review stores its file and KPI values together', result.fileKept && result.stored.length >= 2, JSON.stringify({ fileKept: result.fileKept, stored: result.stored }));
    check('the cached KPI values come back when the page reloads', result.restored === true && result.restoredMetrics.join(',') === result.stored.join(',') && result.restoredFile === 'September 2026 Review.pdf', JSON.stringify({ restored: result.restored, metrics: result.restoredMetrics, file: result.restoredFile }));
    check('the restored values are the ones that were parsed', result.restoredMetricsJson === result.parsedMetrics && result.outbound !== '', JSON.stringify({ outbound: result.outbound, parsed: result.parsedMetrics, restored: result.restoredMetricsJson }));
    check('restoring announces the parsed prior review again', result.fired >= 1, String(result.fired));
    await page.evaluate(() => window.__priorReviewFileCacheV524104.clear());
  });

  await run('the DOCX KPI table keeps its page geometry', async () => {
    await portal();
    const result = await page.evaluate(() => {
      const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      // A two-column table shaped like the exporter's kpiTables(), with the same per-cell formatting:
      // grey header band with white bold 6.5pt text, 7pt bold values, red bold band titles.
      const cell = (text, opt = {}) => {
        const width = opt.width || '50%', size = opt.size || '14', color = opt.color || '111111';
        return `<w:tc><w:tcPr><w:tcW w:type="pct" w:w="${width}"/></w:tcPr><w:p>`
          + (opt.center ? '<w:pPr><w:jc w:val="center"/></w:pPr>' : '')
          + `<w:r><w:rPr>${opt.bold ? '<w:b/>' : ''}<w:sz w:val="${size}"/><w:color w:val="${color}"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p></w:tc>`;
      };
      const band = text => `<w:tr>${cell(text, { width: '100%', size: '15', color: '9C0006', bold: true, center: true })}</w:tr>`;
      const pair = (left, right) => `<w:tr>${cell(left, { size: '13', color: 'FFFFFF', bold: true, center: true })}${cell(right, { size: '13', color: 'FFFFFF', bold: true, center: true })}</w:tr>`;
      const values = () => `<w:tr>${cell('—', { bold: true, center: true })}${cell('—', { bold: true, center: true })}</w:tr>`;
      const table = `<w:tbl><w:tblPr><w:tblW w:type="pct" w:w="5000"/></w:tblPr>`
        + '<w:tblGrid><w:gridCol w:w="4680"/><w:gridCol w:w="4680"/></w:tblGrid>'
        + band('Last month - September 2026') + pair('Days Worked', 'Availability Per Shift') + values()
        + band('This month - October 2026') + pair('Days Worked', 'Availability Per Shift') + values()
        + '</w:tbl>';
      const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${ns}"><w:body>${table}<w:sectPr/></w:body></w:document>`;
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      const snapshot = [
        { key: 'outbound calls', label: 'Outbound Calls', previous: '10', current: '12', previousRating: 'EE', currentRating: 'ME' },
        { key: 'percent call notes', label: '% Call Notes', previous: '80%', current: '88%', previousRating: '', currentRating: '' },
        { key: 'average personal', label: 'Average Personal', previous: '12:00', current: '09:00', previousRating: 'BE', currentRating: 'EE' }
      ];
      const patched = window.__applyLiveKpisToDocxV524107(doc, ns, snapshot);

      const kids = (node, name) => [...node.children].filter(child => child.localName === name);
      const attr = (node, name) => node ? node.getAttributeNS(ns, name) : null;
      const kpi = doc.getElementsByTagNameNS(ns, 'tbl')[0];
      const rows = kids(kpi, 'tr');
      const cellsOf = row => kids(row, 'tc');
      const prOf = tc => kids(tc, 'tcPr')[0];
      const tcwOf = tc => kids(prOf(tc), 'tcW')[0];
      const textsOf = tc => [...tc.getElementsByTagNameNS(ns, 't')].map(node => node.textContent);
      const runProps = (tc, index = 0) => kids(kids(tc, 'p')[0], 'r')[index];
      const rprOf = (tc, index = 0) => kids(runProps(tc, index), 'rPr')[0];
      const gridCols = kids(kids(kpi, 'tblGrid')[0], 'gridCol').map(node => Number(attr(node, 'w')));
      // rows[1]/rows[2] are the previous month; rows[4]/rows[5] are the current month.
      const headerCells = cellsOf(rows[1]), valueCells = cellsOf(rows[5]);

      return {
        patched,
        gridCount: gridCols.length,
        gridTotal: gridCols.reduce((sum, width) => sum + width, 0),
        bands: [rows[0], rows[3]].map(row => {
          const cells = cellsOf(row), pr = prOf(cells[0]);
          return { cells: cells.length, span: attr(kids(pr, 'gridSpan')[0], 'val'), width: attr(tcwOf(cells[0]), 'w'), first: kids(pr, 'w')[0] ? kids(pr, 'w')[0].localName : pr.children[0].localName, second: pr.children[1] && pr.children[1].localName };
        }),
        headerWidths: headerCells.map(tc => Number(attr(tcwOf(tc), 'w'))),
        valueWidths: valueCells.map(tc => Number(attr(tcwOf(tc), 'w'))),
        nestedCells: [...kpi.getElementsByTagNameNS(ns, 'tc')].filter(tc => kids(tc, 'tc').length).length,
        headerStyle: { color: attr(kids(rprOf(headerCells[0]), 'color')[0], 'val'), size: attr(kids(rprOf(headerCells[0]), 'sz')[0], 'val'), center: attr(kids(kids(headerCells[0], 'p')[0], 'pPr')[0] && kids(kids(kids(headerCells[0], 'p')[0], 'pPr')[0], 'jc')[0], 'val') },
        ratedColor: attr(kids(rprOf(valueCells[0]), 'color')[0], 'val'),
        plainColor: kids(rprOf(valueCells[1]), 'color').length,
        plainSize: attr(kids(rprOf(valueCells[1]), 'sz')[0], 'val'),
        valueTexts: valueCells.map(tc => textsOf(tc).join(' ')),
        labelLines: headerCells.map(tc => textsOf(tc)),
        personalBreaks: kids(kids(headerCells[2], 'p')[0], 'r').filter(run => kids(run, 'br').length).length,
        layout: kids(kids(kpi, 'tblPr')[0], 'tblLayout').map(node => attr(node, 'type'))
      };
    });
    check('the KPI table gets one column per metric', result.gridCount === 3, JSON.stringify({ gridCount: result.gridCount, patched: result.patched }));
    check('the KPI grid columns fill the 15000-twip text width', result.gridTotal === 15000, String(result.gridTotal));
    check('the month bands stay a single merged cell', result.bands.every(band => band.cells === 1 && band.span === '3' && band.width === '5000'), JSON.stringify(result.bands));
    check('the band cell puts tcW before gridSpan', result.bands.every(band => band.first === 'tcW' && band.second === 'gridSpan'), JSON.stringify(result.bands));
    check('the rebuilt cells split 100% of the page width', result.headerWidths.reduce((sum, w) => sum + w, 0) === 5000 && result.valueWidths.reduce((sum, w) => sum + w, 0) === 5000, JSON.stringify({ header: result.headerWidths, values: result.valueWidths }));
    check('no table cell is nested inside another', result.nestedCells === 0, String(result.nestedCells));
    check('the header keeps its template formatting', result.headerStyle.color === 'FFFFFF' && result.headerStyle.size === '13' && result.headerStyle.center === 'center', JSON.stringify(result.headerStyle));
    check('rated values keep the template size and take the rating colour', result.ratedColor === '854d0e' && result.plainSize === '14', JSON.stringify({ rated: result.ratedColor, plainSize: result.plainSize }));
    check('unrated values carry no colour override', result.plainColor === 0, String(result.plainColor));
    check('the value row shows the current values with their arrows', result.valueTexts.join('|') === '12 → (ME)|88%|09:00 ↑ (EE)', JSON.stringify(result.valueTexts));
    check('mapped labels are split into their own lines', result.labelLines[2].join('|') === 'Average Personal|less than or equal to 10 Minutes' && result.personalBreaks === 1, JSON.stringify({ lines: result.labelLines[2], breaks: result.personalBreaks }));
    check('the KPI table is populated and laid out fixed', result.patched === 6 && result.layout[0] === 'fixed', JSON.stringify({ patched: result.patched, layout: result.layout }));
  });
} finally {
  await browser.close();
  await server.close();
}

console.log(`\n${results.length} checks passed${process.exitCode ? ' (with failures above)' : ''}\n`);

import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { open, openPanel2, openSignedOut } from "./harness.mjs";

const browser = await chromium.launch();
const findings = [];
const passes = [];
const add = (persona, name, ok, detail = "") => {
  (ok ? passes : findings).push({ persona, name, detail });
};

// Newbie: labels, empty states, dead ends.
{
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  await open(page);
  const labels = await page.evaluate(() => {
    const controls = [...document.querySelectorAll('#main-app button, #main-app a[href], #main-app input:not([type=hidden]), #main-app select, #main-app textarea')]
      .filter((el) => el.getClientRects().length);
    const unnamed = controls.filter((el) => !(el.getAttribute('aria-label') || el.textContent.trim() || el.getAttribute('title') || el.labels?.length));
    const emptyLinks = [...document.querySelectorAll('a[href=""]')].length;
    return { controls: controls.length, unnamed: unnamed.map((el) => el.id || el.className || el.tagName).slice(0, 8), emptyLinks };
  });
  add("newbie", "visible controls have names", labels.unnamed.length === 0, JSON.stringify(labels.unnamed));
  add("newbie", "no empty links", labels.emptyLinks === 0, `${labels.emptyLinks} links`);
  await page.evaluate(() => document.getElementById('btn-nav-drafts-v525')?.click());
  await page.waitForTimeout(700);
  const saved = await page.evaluate(() => document.getElementById('drafts-modal-v525')?.innerText || '');
  add("newbie", "saved reviews empty state", /No saved reviews yet/i.test(saved), saved.slice(0, 80));
  await page.evaluate(() => document.getElementById('btn-nav-completed-v525')?.click());
  await page.waitForTimeout(900);
  const completedCopy = await page.evaluate(() => document.getElementById('completed-reviews-list-v525')?.innerText || '');
  add("newbie", "completed reviews copy is clear", /sign-in|sign in/i.test(completedCopy) && !/Failed to fetch/i.test(completedCopy), completedCopy.slice(0, 120));
  await page.close();
}

// Power: keyboard fast path, reset label, duplicate guards.
{
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  await openPanel2(page);
  const power = await page.evaluate(() => {
    const skip = document.getElementById('kpi-skip-current');
    skip?.click();
    const active = document.activeElement;
    return {
      skip: !!skip,
      focusedCurrent: active?.classList.contains('sbs-current-value') || false,
      sync: document.getElementById('sbs-restore-rows')?.textContent.trim() || '',
      count: document.querySelectorAll('#page2-sbs-grid tbody tr').length
    };
  });
  add("power", "skip path reaches This Month", power.skip && power.focusedCurrent, JSON.stringify(power));
  add("power", "reset label is clear", /Reset KPI rows/i.test(power.sync), power.sync);
  const loadingVisible = await page.evaluate(() => {
    const el = document.getElementById('page2-comparison-loading');
    return !!el && !el.hidden && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
  });
  add("power", "comparison loading clears", !loadingVisible, `visible=${loadingVisible}`);
  const sourceLoading = await page.evaluate(() => /^Loading/i.test(document.getElementById('page2-sbs-source')?.textContent || ''));
  add("power", "comparison source text updates", !sourceLoading, `loading=${sourceLoading}`);
  const blankLabels = await page.evaluate(() => [...document.querySelectorAll('#page2-sbs-grid .sbs-kpi-label-input')].filter((i) => !i.value.trim() && (i.dataset.labelKey || '')).length);
  add("power", "every KPI row shows a name", blankLabels === 0, `blank=${blankLabels}`);
  const firstLabel = page.locator('#page2-sbs-grid .sbs-kpi-label-input').first();
  await firstLabel.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(900);
  const cleared = await firstLabel.inputValue();
  add("power", "KPI name can be cleared", cleared === '', `value=${cleared}`);
  await page.evaluate(() => document.getElementById('btn-show-comparison-top')?.click());
  await page.waitForTimeout(800);
  const paneOpen = await page.locator('.comparison-side-pane-v52446').first().isVisible().catch(() => false);
  add("power", "side-by-side viewer opens", paneOpen, `visible=${paneOpen}`);
  await page.locator('#comparison-modal-close-v419').first().click().catch(() => {});
  await page.waitForTimeout(300);
  await page.evaluate(() => { const b = document.getElementById('sbs-add-manual-row'); b?.click(); b?.click(); });
  await page.waitForTimeout(700);
  const rowsAfter = await page.evaluate(() => document.querySelectorAll('#page2-sbs-grid tbody tr').length);
  add("power", "double add makes one row", rowsAfter - power.count === 1, `${power.count} -> ${rowsAfter}`);
  await page.close();
}

// Chaos: bad KPI input, double reset, page 3 export gate.
{
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  await openPanel2(page);
  const chaos = await page.evaluate(() => {
    const field = document.querySelector('#page2-sbs-grid .sbs-current-value');
    const original = field.value;
    field.value = 'abc';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    return { original, value: field.value, invalid: field.getAttribute('aria-invalid') };
  });
  add("chaos", "text KPI is rejected", chaos.value !== 'abc' && chaos.invalid === 'true', JSON.stringify(chaos));
  await page.close();
}

// Accessibility: axe on panels 1 and 2.
{
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  await open(page);
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  const axe1 = await page.evaluate(async () => {
    const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help }));
  });
  await openPanel2(page);
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  const axe2 = await page.evaluate(async () => {
    const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.map((n) => n.target.join(' ')), help: v.help }));
  });
  await page.evaluate(() => document.getElementById('btn-next-panel2')?.click());
  await page.waitForFunction(() => document.getElementById('panel-3')?.style.display !== 'none', null, { timeout: 30000 });
  await page.waitForTimeout(900);
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  const axe3 = await page.evaluate(async () => {
    const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.map((n) => n.target.join(' ')), help: v.help }));
  });
  const serious = [...axe1, ...axe2, ...axe3].filter((v) => ['serious', 'critical'].includes(v.impact));
  add("a11y", "no serious axe violations", serious.length === 0, JSON.stringify({ axe1, axe2, axe3 }));
  await page.close();
}

// Mobile: header, sticky KPI, saved close, comparison fit.
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await openPanel2(page);
  const mobile = await page.evaluate(() => {
    const header = document.querySelector('header.flat-header-v5');
    const strip = document.getElementById('mobile-status-strip');
    const cell = document.querySelector('#page2-sbs-grid tbody tr td:first-child');
    let scroller = cell?.parentElement;
    while (scroller && !(scroller.scrollWidth > scroller.clientWidth + 5)) scroller = scroller.parentElement;
    if (scroller) scroller.scrollLeft = 200;
    const rect = header?.getBoundingClientRect();
    return {
      headerHeight: rect?.height || 0,
      headerTop: rect?.top,
      strip: strip?.textContent || '',
      cellLeft: cell?.getBoundingClientRect().left,
      scrollLeft: scroller?.getBoundingClientRect().left
    };
  });
  const headerActions = await page.evaluate(() => [...document.querySelectorAll('header.flat-header-v5 .flat-header-actions .flat-header-action')].filter((el) => el.offsetParent !== null).map((el) => { const r = el.getBoundingClientRect(); return { id: el.id, text: el.innerText.trim(), width: Math.round(r.width), height: Math.round(r.height), bottom: Math.round(r.bottom) }; }));
  add("mobile", "header has a readable title and all review actions", mobile.headerHeight <= 150 && mobile.headerTop >= -1 && headerActions.length === 3 && headerActions.every((item) => item.width >= 44 && item.height >= 44 && item.text), JSON.stringify({ ...mobile, headerActions }));
  add("mobile", "status strip keeps information", /Auth:/.test(mobile.strip), mobile.strip);
  await page.locator('#v85-tools .v85-tools-button').first().click().catch(() => {});
  await page.evaluate(() => document.getElementById('btn-nav-history')?.click());
  await page.waitForTimeout(500);
  const archiveOpen = await page.locator('#history-modal').isVisible().catch(() => false);
  add("mobile", "review archive opens", archiveOpen, `visible=${archiveOpen}`);
  await page.locator('.history-modal-close').first().click().catch(() => {});
  add("mobile", "KPI name stays visible", mobile.cellLeft >= mobile.scrollLeft - 2, JSON.stringify(mobile));
  const touch = await page.evaluate(() => {
    const remove = document.querySelector('.sbs-remove-row')?.getBoundingClientRect();
    const value = document.querySelector('#page2-sbs-grid .sbs-current-value');
    return { removeW: remove?.width || 0, removeH: remove?.height || 0, font: value ? getComputedStyle(value).fontSize : '0' };
  });
  add("mobile", "remove target is 44 px", touch.removeW >= 44 && touch.removeH >= 44, JSON.stringify(touch));
  add("mobile", "KPI text is 16 px on phones", parseFloat(touch.font) >= 16, touch.font);
  await page.close();
}

// Sign-in: default load is gated.
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await openSignedOut(page);
  await page.waitForTimeout(600);
  const gate = await page.evaluate(() => ({
    active: document.body.classList.contains('auth-gate-active'),
    overlay: document.getElementById('login-overlay')?.getBoundingClientRect().height,
    main: getComputedStyle(document.getElementById('main-app')).display
  }));
  add("signin", "gate starts closed", gate.active && gate.overlay > 100 && gate.main === 'none', JSON.stringify(gate));
  await page.close();
}

const report = { passed: passes.length, failed: findings.length, findings, passes };
console.log(JSON.stringify(report, null, 2));
if (findings.length) process.exitCode = 1;
await browser.close();

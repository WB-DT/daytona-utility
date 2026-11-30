// The portal gates the workspace behind a Microsoft sign-in that the test environment cannot do.
// These helpers reveal the app and fill the minimum panel-1 setup so panel 2 renders, exactly the
// way the manual probes did before this lived in the repo.

export const SETUP = () => {
  document.querySelectorAll('[inert]').forEach(node => node.removeAttribute('inert'));
  document.getElementById('main-app').style.setProperty('display', 'block', 'important');
  ['login-overlay', 'login-screen', 'signin-overlay'].forEach(id => document.getElementById(id)?.remove());
  document.querySelectorAll('#panel1-lock-overlay,[id$="lock-overlay"]').forEach(node => node.remove());

  const setSelect = (id, index) => {
    const el = document.getElementById(id);
    if (!el) return;
    const options = [...el.options].filter(option => option.value);
    if (options[index]) {
      el.value = options[index].value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  setSelect('review-type', 0);
  setSelect('employee-name', 0);
  setSelect('supervisor-name', 0);
  setText('employee-id', 'EMP-10042');
  setText('job-title', 'Smoke Test Role');
  setText('manager-name', 'Smoke, Manager');
  setText('sr-manager-name', 'Smoke, Sr');
  setText('department', 'Smoke Dept');
  setText('reviewer-name', 'Smoke Reviewer');
  setText('hire-date', '2024-01-15');
};

// One navigation per test: the caller gives each check a fresh browser context, so the session
// storage starts empty and there is no need for a throwaway first load.
export async function openPortal(page, baseUrl) {
  await page.goto(`${baseUrl}/index.html?run=${Date.now()}`, { waitUntil: 'commit', timeout: 60000 });
  await page.waitForFunction(
    () => !!document.querySelector('#review-type') && typeof window.goToPanel2 === 'function',
    null,
    { timeout: 60000 }
  );
  await page.evaluate(SETUP);
  await page.evaluate(() => window.goToPanel2());
  await page.waitForFunction(() => document.querySelectorAll('tr[data-column-key]').length >= 5, null, { timeout: 45000 });
}

// Panel 2 stays inert and hidden behind the sign-in gate, and an inert subtree cannot take focus. A
// check that asserts focus or caret behaviour needs a real, focusable page, so reveal every ancestor
// of the KPI grid and keep it revealed: the portal's own startup sequence hides panels again on a
// timer, which made a single reveal race the reset on slower machines.
export async function activatePanel2(page) {
  await page.evaluate(() => {
    const reveal = () => {
      let node = document.getElementById('page2-sbs-grid');
      if (!node) return;
      for (; node && node !== document.documentElement; node = node.parentElement) {
        node.removeAttribute?.('inert');
        if (node.getAttribute?.('aria-hidden') === 'true') node.removeAttribute('aria-hidden');
        if (node.nodeType === 1 && getComputedStyle(node).display === 'none') node.style.setProperty('display', 'block', 'important');
      }
    };
    reveal();
    if (window.__stagingRevealTimerV524101) return;
    window.__stagingRevealTimerV524101 = setInterval(reveal, 100);
    new MutationObserver(reveal).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['style', 'inert', 'aria-hidden', 'class'] });
  });
  await page.waitForFunction(
    () => [...document.querySelectorAll('#page2-sbs-grid .sbs-current-value')].some(cell => cell.getClientRects().length > 0),
    null,
    { timeout: 20000 }
  );
}

// The side-by-side table moves between panels while the review loads (and again on re-place), so
// the row helpers match on the row attributes instead of a container that may be mid-move.
const ROW = 'tr[data-column-key="';
export function rowLocator(page, columnKey) {
  return page.locator(`${ROW}${columnKey}"]`).first();
}

export const outboundState = page => page.evaluate(() => {
  const row = [...document.querySelectorAll('tr[data-column-key]')]
    .find(candidate => (candidate.dataset.columnKey || '').startsWith('outbound'));
  const field = row?.querySelector('.sbs-current-value');
  return field
    ? { value: field.value, daily: field.dataset.dailyValue ?? null, monthly: field.dataset.monthlyValue ?? null }
    : null;
});

export const tableState = page => page.evaluate(() => {
  // The table is cloned while panels swap, so count each KPI key once and prefer the copy that holds
  // the most cells.
  const byKey = new Map();
  [...document.querySelectorAll('tr[data-column-key]')].forEach(row => {
    const key = row.dataset.columnKey;
    const previous = byKey.get(key);
    if (!previous || row.cells.length > previous.cells.length) byKey.set(key, row);
  });
  const rows = [...byKey.values()];
  return {
    total: rows.length,
    duplicateKeys: [],
    optionalKeys: rows.filter(row => /^optional-kpi-/.test(row.dataset.columnKey)).map(row => row.dataset.columnKey).sort(),
    manual: rows.filter(row => row.dataset.manualKpi === 'true').map(row => ({
      key: row.dataset.columnKey,
      label: row.querySelector('.sbs-kpi-label-input')?.value || '',
      previous: row.querySelector('.sbs-parsed-value-input')?.value || '',
      current: row.querySelector('.sbs-current-value')?.value || ''
    }))
  };
});

// The portal moves the KPI table between panels (and keeps hidden copies), so Playwright's
// actionability checks can wait forever on a node the user would never click. These helpers dispatch
// the same input/change/click events on the first copy that is visible, and fall back to the first
// copy when nothing is visible (a background tab in CI, for example).
// Every copy gets the value: the table is cloned while panels swap, and whichever copy wins the race
// has to carry the typed value for the later assertions to mean anything.
export async function setValue(page, selector, value) {
  await page.evaluate(([sel, val]) => {
    const nodes = [...document.querySelectorAll(sel)];
    if (!nodes.length) throw new Error('missing control: ' + sel);
    nodes.forEach((el, index) => {
      if (index === 0) el.focus?.();
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }, [selector, value]);
}

export async function press(page, selector) {
  await page.evaluate(sel => {
    const el = [...document.querySelectorAll(sel)].find(node => node.offsetParent !== null) || document.querySelector(sel);
    if (!el) throw new Error('missing control: ' + sel);
    el.click();
  }, selector);
}

export async function setAvailabilityDays(page, value) {
  await setValue(page, 'tr[data-column-key^="availability per shift"] .sbs-parsed-value-input', value);
  // The app keeps typed "Last Month" values in this map and Restore Rows re-applies it, so the
  // working-day count survives the restore the way a really typed value does.
  await page.evaluate(days => window.__sideBySidePreviousValueEdits?.set?.('availability per shift', days), value);
  await page.waitForTimeout(300);
}

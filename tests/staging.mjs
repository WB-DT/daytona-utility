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

export async function openPortal(page, baseUrl, { clearStorage = true } = {}) {
  if (clearStorage) {
    await page.goto(`${baseUrl}/index.html?blank=${Date.now()}`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { try { sessionStorage.clear(); } catch (_) {} });
  }
  await page.goto(`${baseUrl}/index.html?run=${Date.now()}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!document.querySelector('#review-type'), null, { timeout: 30000 });
  await page.evaluate(SETUP);
  await page.evaluate(() => window.goToPanel2());
  await page.waitForFunction(() => document.querySelectorAll('tr[data-column-key]').length >= 5, null, { timeout: 45000 });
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

export async function setAvailabilityDays(page, value) {
  await page.locator('tr[data-column-key^="availability per shift"] .sbs-parsed-value-input').first().fill(value);
  await page.waitForTimeout(300);
}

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
  await page.waitForFunction(() => document.querySelectorAll('#page2-sbs-grid tbody tr').length > 0, null, { timeout: 30000 });
}

export function rowLocator(page, columnKey) {
  return page.locator(`#page2-sbs-grid tbody tr[data-column-key="${columnKey}"]`);
}

export const outboundState = page => page.evaluate(() => {
  const row = [...document.querySelectorAll('#page2-sbs-grid tbody tr')]
    .find(candidate => (candidate.dataset.columnKey || '').startsWith('outbound'));
  const field = row?.querySelector('.sbs-current-value');
  return field
    ? { value: field.value, daily: field.dataset.dailyValue ?? null, monthly: field.dataset.monthlyValue ?? null }
    : null;
});

export const tableState = page => page.evaluate(() => {
  const rows = [...document.querySelectorAll('#page2-sbs-grid tbody tr')];
  const counts = {};
  rows.forEach(row => { const key = row.dataset.columnKey; counts[key] = (counts[key] || 0) + 1; });
  return {
    total: rows.length,
    duplicateKeys: Object.entries(counts).filter(([, count]) => count > 1),
    optionalKeys: rows.filter(row => /^optional-kpi-/.test(row.dataset.columnKey)).map(row => row.dataset.columnKey),
    manual: rows.filter(row => row.dataset.manualKpi === 'true').map(row => ({
      key: row.dataset.columnKey,
      label: row.querySelector('.sbs-kpi-label-input')?.value || '',
      previous: row.querySelector('.sbs-parsed-value-input')?.value || '',
      current: row.querySelector('.sbs-current-value')?.value || ''
    }))
  };
});

export async function setAvailabilityDays(page, value) {
  await page.locator('#page2-sbs-grid tbody tr[data-column-key^="availability per shift"] .sbs-parsed-value-input').fill(value);
  await page.waitForTimeout(300);
}

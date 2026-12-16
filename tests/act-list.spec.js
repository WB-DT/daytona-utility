// ACT account list and one detail view, on fixture data with a fake session.
// Run: npx playwright test tests/act-list.spec.js --reporter=line

const { test, expect } = require("@playwright/test");
const { openAct, cards, fixture, visibleCount, APP_URL } = require("./helpers/act-session");

test("1. the list loads all 41 records", async ({ page }) => {
  const { errors } = await openAct(page);

  await expect(page.locator("#stat-total")).toHaveText("41");
  await expect(page.locator("#gallery-visible-count")).toContainText("of 41 visible");
  await expect(cards(page).first()).toBeVisible();
  await expect(page.locator("#record-gallery-list")).not.toContainText("Records not loaded.");
  expect(errors).toEqual([]);
});

test("2. the Has Notes filter narrows the list and Reset Filters restores it", async ({ page }) => {
  await openAct(page);
  await expect.poll(() => visibleCount(page)).toBe(41);

  await page.locator("#filter-hasnotes").check();
  await expect.poll(() => visibleCount(page)).toBe(37);
  await expect(page.locator("#gallery-visible-count")).toContainText("of 37 visible");
  await expect(page.locator("#filter-reset-toolbar-btn")).toBeVisible();

  await page.locator("#filter-reset-toolbar-btn").click();
  await expect.poll(() => visibleCount(page)).toBe(41);
  await expect(page.locator("#filter-hasnotes")).not.toBeChecked();
});

test("3. search drops the list to the accounts that match", async ({ page }) => {
  await openAct(page);

  const number = String(fixture.cr714_dt_act_fctbls.value.find((r) => r.cr714_accountnumber)?.cr714_accountnumber || "").trim();
  expect(number.length).toBeGreaterThan(2);

  await page.locator("#search-bar").fill(number);
  await expect.poll(() => visibleCount(page)).toBeLessThan(41);
  await expect(cards(page).first()).toContainText(number);
  for (const text of await cards(page).allInnerTexts()) {
    expect(text).toContain(number);
  }

  await page.locator("#search-bar").fill("");
  await expect.poll(() => visibleCount(page)).toBe(41);
});

test("4. one card opens the detail view for that account", async ({ page }) => {
  await openAct(page);

  const firstCard = cards(page).first();
  await expect(firstCard).toBeVisible();
  await firstCard.click();
  await expect(firstCard).toHaveClass(/is-selected/);

  await expect.poll(() => page.locator("#contact-name-most").inputValue(), { timeout: 15000 }).not.toBe("");
  await expect(page.locator("#contact-name-most")).toHaveAttribute("readonly", "");
});

test("5. an account link selects that account", async ({ page }) => {
  const number = String(fixture.cr714_accountmanagementdatasets.value[0].cr714_accountnum || "").trim();
  expect(number).not.toBe("");

  const { errors } = await openAct(page, { url: `${APP_URL}?account=${encodeURIComponent(number)}` });
  await expect.poll(() => page.evaluate(() => window.currentSelectedRecord?.cr714_id || "")).toBe(number);
  await expect(page.locator("#acct-number-header")).toHaveText(number);
  expect(errors).toEqual([]);
});

test("6. cards open with the keyboard and browsing sends no Masonville write", async ({ page }) => {
  const writes = [];
  page.on("request", (request) => {
    if (request.method() !== "POST") return;
    const body = request.postData() || "";
    const isSalesCall = /mss_salescalls/i.test(request.url());
    const isNoteSync = /powerplatform/i.test(request.url()) && /"notesPayload"|"accountId"/.test(body);
    if (isSalesCall || isNoteSync) writes.push({ url: request.url(), body });
  });

  const { errors } = await openAct(page);
  const first = cards(page).first();
  await first.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.locator("#contact-name-most").inputValue(), { timeout: 15000 }).not.toBe("");

  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await expect(page.locator("#display-intro")).toHaveText("Yes");

  await page.evaluate(() => {
    const record = window.currentSelectedRecord;
    record.cr714_intro = false;
    record.sources.forEach((source) => { source.rawNotes = String(source.rawNotes || "").replace(/Intro=[^|}]*/g, "Intro="); });
    window.populateForm(record);
  });
  await expect(page.locator("#display-intro")).toHaveText("--");

  const total = Math.min(5, await cards(page).count());
  for (let index = 1; index < total; index++) {
    await cards(page).nth(index).click();
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(1200);

  expect(writes, "selection must not create a Masonville sales call").toEqual([]);
  expect(errors).toEqual([]);
});

test("7. search text is escaped in the filter legend", async ({ page }) => {
  const payload = '<img src=x onerror="window.__xss=1">';
  await openAct(page);

  await page.locator("#search-bar").fill(payload);
  await expect.poll(() => visibleCount(page)).toBe(0);
  const state = await page.evaluate(() => ({
    xss: window.__xss || 0,
    legend: document.getElementById("filter-legend-text")?.textContent || "",
    injected: document.querySelectorAll("#filter-legend-text img").length,
  }));
  expect(state.xss).toBeFalsy();
  expect(state.injected).toBe(0);
  expect(state.legend).toContain(payload);
});

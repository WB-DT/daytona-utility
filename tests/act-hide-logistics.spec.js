// Regression: reps can hide logistics notes from the ACT history feed.
// The checkbox persists in localStorage, updates the visible count, and stays in
// sync with the Review Workspace Note History panel. Run:
// npx playwright test tests/act-hide-logistics.spec.js --reporter=line

const { test, expect } = require("@playwright/test");
const { openAct } = require("./helpers/act-session");

const EMPTY_ACCOUNT = "C9100021";
const LOGISTICS_ONLY_ACCOUNT = "C9100017";

const FACT_ROWS = [
  {
    cr714_dt_act_fctblid: "note-regular-1",
    cr714_accountnumber: "C9100036",
    cr714_activitydate: "2026-12-12T12:00:00Z",
    cr714_activitytype: "General Note",
    cr714_notetext: "Regular note one",
    cr714_sourcetype: "LB",
  },
  {
    cr714_dt_act_fctblid: "note-regular-2",
    cr714_accountnumber: "C9100036",
    cr714_activitydate: "2026-12-11T12:00:00Z",
    cr714_activitytype: "General Note",
    cr714_notetext: "Regular note two",
    cr714_sourcetype: "LB",
  },
];

const LOGISTICS_ROWS = [
  {
    cr714_salesordernumber: "S123456789",
    cr714_description: "Broken pallet",
    cr714_logisticsnotes: "Reship Friday",
    cr714_disposition: "Open",
    cr714_logisticsowner: "Dana",
    createdon: "2026-12-10T12:00:00Z",
  },
  {
    cr714_salesordernumber: "S987654321",
    cr714_description: "Late truck",
    cr714_logisticsnotes: "Driver called",
    cr714_disposition: "Complete",
    cr714_logisticsowner: "Chris",
    createdon: "2026-12-09T12:00:00Z",
  },
];

async function stubHistory(page) {
  await page.route(/cr714_logisticslog_2s/i, (route) => {
    const url = decodeURIComponent(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ value: url.includes(EMPTY_ACCOUNT) ? [] : LOGISTICS_ROWS }),
    });
  });
  await page.route(/cr714_dt_act_fctbls/i, (route) => {
    const url = decodeURIComponent(route.request().url());
    if (!/top=300/i.test(url)) return route.fallback();
    const empty = url.includes(EMPTY_ACCOUNT) || url.includes(LOGISTICS_ONLY_ACCOUNT);
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ value: empty ? [] : FACT_ROWS }),
    });
  });
}

async function openFixtureHistory(page) {
  await stubHistory(page);
  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await expect(page.locator("#qb-notes-preview .tlcard")).toHaveCount(4, { timeout: 15000 });
}

test("Hide logistics hides logistics notes, updates counts, persists, and syncs with Review Workspace", async ({ page }) => {
  const { errors } = await openAct(page);
  await openFixtureHistory(page);

  const cards = page.locator("#qb-notes-preview .tlcard");
  const logisticsCards = page.locator("#qb-notes-preview .tlcard.logistics");
  const regularCards = page.locator("#qb-notes-preview .tlcard:not(.logistics)");
  const hideMain = page.locator("#history-hide-logistics");
  const hideReview = page.locator("#ar-hide-logistics");
  const gallery = page.locator("#record-gallery-list > div.gallery-item");

  await expect(cards).toHaveCount(4);
  await expect(logisticsCards).toHaveCount(2);
  await expect(page.locator("#history-count-pill")).toHaveText("4");
  await expect(page.locator("#history-subtitle")).toHaveText("4 items");
  await expect(hideMain).not.toBeChecked();

  await hideMain.check();
  await expect(logisticsCards.first()).toBeHidden();
  await expect(regularCards.first()).toBeVisible();
  await expect(page.locator("#history-count-pill")).toHaveText("2");
  await expect(page.locator("#qb-notes-preview .tlhead .tlcount")).toHaveText("2");
  await expect(page.locator("#history-subtitle")).toContainText("Showing 2 of 4");
  await expect(page.locator("#history-subtitle")).toContainText("2 logistics hidden");

  // Searching for a hidden logistics note explains why nothing is shown.
  await page.locator("#history-search").fill("Broken pallet");
  await expect(page.locator("#history-count-pill")).toHaveText("0");
  await expect(page.locator("#qb-notes-preview .tlfilterempty")).toBeVisible();
  await expect(page.locator("#qb-notes-preview .tlfilterempty")).toContainText(/logistics/i);
  await page.locator("#history-search").fill("");
  await expect(page.locator("#history-count-pill")).toHaveText("2");

  // An account with zero history resets the pill and subtitle.
  await gallery.nth(1).click();
  await expect(page.locator("#acct-number-header")).toHaveText(EMPTY_ACCOUNT);
  await expect(cards).toHaveCount(0);
  await expect(page.locator("#history-count-pill")).toHaveText("0");
  await expect(page.locator("#history-subtitle")).toHaveText("No activity in the last six months");
  await expect(page.locator("#qb-notes-preview .tlempty")).toContainText("No matching activity in the last six months.");
  await expect(hideMain).toBeChecked();

  // Another populated account keeps the preference.
  await gallery.nth(2).click();
  await expect(page.locator("#acct-number-header")).toHaveText("C9100005");
  await expect(cards).toHaveCount(4);
  await expect(logisticsCards.first()).toBeHidden();
  await expect(page.locator("#history-hide-logistics")).toBeChecked();
  await expect(page.locator("#history-count-pill")).toHaveText("2");

  // Review Workspace Note History uses the same preference.
  await page.evaluate(() => window.openACTReviewWorkspace());
  await expect(page.locator("#act-review-workspace")).toHaveClass(/open/);
  const reviewCards = page.locator("#ar-history-feed .history-note-card");
  await expect(reviewCards).toHaveCount(4);
  await expect(page.locator("#ar-history-feed .history-note-card.logistics").first()).toBeHidden();
  await expect(hideReview).toBeChecked();
  await expect(page.locator("#ar-history-feed .tlhead .tlcount")).toHaveText("2");

  // Changing the toggle in Review Workspace updates the main history feed.
  await hideReview.uncheck();
  await expect(hideMain).not.toBeChecked();
  await expect(reviewCards).toHaveCount(4);
  await expect(page.locator("#ar-history-feed .history-note-card.logistics").first()).toBeVisible();
  await expect(page.locator("#qb-notes-preview .tlcard.logistics").first()).toBeVisible();
  await expect(page.locator("#history-count-pill")).toHaveText("4");
  await hideReview.check();
  await expect(page.locator("#qb-notes-preview .tlcard.logistics").first()).toBeHidden();
  await page.locator("#ar-close").click();

  // An account with only logistics notes shows the hidden-logistics empty state.
  await gallery.nth(3).click();
  await expect(page.locator("#acct-number-header")).toHaveText(LOGISTICS_ONLY_ACCOUNT);
  await expect(cards).toHaveCount(2);
  await expect(logisticsCards).toHaveCount(2);
  await expect(logisticsCards.first()).toBeHidden();
  await expect(logisticsCards.last()).toBeHidden();
  await expect(page.locator("#history-count-pill")).toHaveText("0");
  await expect(page.locator("#history-subtitle")).toHaveText("Showing 0 of 2 • 2 logistics hidden");
  await expect(page.locator("#qb-notes-preview .tlfilterempty")).toBeVisible();
  await expect(page.locator("#qb-notes-preview .tlfilterempty")).toHaveText("Logistics notes are hidden. Clear Hide logistics to show them.");
  await hideMain.uncheck();
  await expect(logisticsCards.first()).toBeVisible();
  await expect(page.locator("#history-count-pill")).toHaveText("2");
  await hideMain.check();

  // The preference survives a page reload.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", { timeout: 45000 });
  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await expect(page.locator("#qb-notes-preview .tlcard")).toHaveCount(4, { timeout: 15000 });
  await expect(page.locator("#history-hide-logistics")).toBeChecked();
  await expect(page.locator("#qb-notes-preview .tlcard.logistics").first()).toBeHidden();
  await expect(page.locator("#history-count-pill")).toHaveText("2");

  await page.locator("#history-hide-logistics").uncheck();
  await expect(page.locator("#qb-notes-preview .tlcard.logistics").first()).toBeVisible();
  await expect(page.locator("#history-count-pill")).toHaveText("4");
  await expect(page.locator("#history-subtitle")).toHaveText("4 items");
  expect(await page.evaluate(() => localStorage.getItem("actHistoryHideLogistics"))).toBe("0");
  expect(errors).toEqual([]);
});

test("Hide logistics fits beside Compact at 390 px without overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await openAct(page);
  await openFixtureHistory(page);

  const layout = await page.evaluate(() => {
    const toolbar = document.querySelector(".history-toolbar");
    const hide = document.querySelector(".history-logistics-toggle")?.getBoundingClientRect();
    const compact = document.querySelector(".history-compact-toggle")?.getBoundingClientRect();
    return {
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      toolbarOverflow: toolbar ? toolbar.scrollWidth - toolbar.clientWidth : 0,
      hide: hide ? { x: hide.x, y: hide.y, width: hide.width, right: hide.right } : null,
      compact: compact ? { x: compact.x, y: compact.y, width: compact.width, right: compact.right } : null,
    };
  });
  expect(layout.pageWidth).toBeLessThanOrEqual(layout.viewportWidth + 1);
  expect(layout.toolbarOverflow).toBeLessThanOrEqual(1);
  expect(layout.hide.width).toBeGreaterThan(80);
  expect(layout.compact.width).toBeGreaterThan(80);
  expect(Math.abs(layout.hide.y - layout.compact.y)).toBeLessThan(2);

  await page.locator("#history-hide-logistics").check();
  await expect(page.locator("#qb-notes-preview .tlcard.logistics").first()).toBeHidden();
  await expect(page.locator("#history-count-pill")).toHaveText("2");
  expect(errors).toEqual([]);
});

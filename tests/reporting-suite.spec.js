// Reporting Suite local HTML app: navigation, filters, 5-minute refresh
// label, latest-day login view, workforce tabs, sources and clean field names.
// Run: node_modules/.bin/playwright test tests/reporting-suite.spec.js --reporter=line
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const BASE_URL = "http://127.0.0.1:4440/reporting-suite/index.html";
const OUT_DIR = path.join(__dirname, "..", "test-results", "reporting-suite");
const suiteData = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "release", "reporting-suite", "test-data.json"), "utf8"));

test("Reporting Suite local app: 8 pages, filters, login view and 5-minute refresh", async ({ page }) => {
  test.setTimeout(120000);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const errors = [];
  const externalRequests = [];
  page.on("pageerror", error => errors.push(String(error)));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1" || url.hostname === "localhost" || ["data:", "blob:", "about:"].includes(url.protocol)) {
      return route.continue();
    }
    externalRequests.push(url.href);
    return route.abort();
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("kpi-overview-sales")).toContainText("$1,951,008");
  await expect(page.getByTestId("kpi-overview-logged-in")).toContainText("124");
  await expect(page.getByTestId("auto-refresh-label")).toHaveText("Auto-refresh every 5 min");
  await expect(page.locator("#dataAsOfChip")).toHaveText("Data as of 2026-07-29");
  await expect(page.locator("#countdown")).toHaveText(/^0[0-5]:\d{2}$/);
  await expect(page.locator("body")).not.toContainText("cr714_");

  const pages = [
    ["actions", "Action Tracker base"],
    ["sales", "12-month sales tracking"],
    ["calls", "Call detail"],
    ["logins", "Logged in today"],
    ["logistics", "Logistics and leads"],
    ["workforce", "Workforce"],
    ["sources", "Source catalog"]
  ];
  for (const [id, text] of pages) {
    await page.locator(`#nav button[data-page="${id}"]`).click();
    await expect(page.locator(`section[data-page-panel="${id}"]`)).toBeVisible();
    await expect(page.locator(`#nav button[data-page="${id}"]`)).toHaveAttribute("aria-current", "page");
    await expect(page.locator(`section[data-page-panel="${id}"]`)).toContainText(text);
  }

  // Actions page: action-count cards and the corrected login-hours-era cycle time.
  await page.locator('#nav button[data-page="actions"]').click();
  await expect(page.locator("section[data-page-panel='actions']")).toContainText("3.1 days");
  await expect(page.getByTestId("kpi-actions-assigned")).toContainText("158");
  await expect(page.getByTestId("kpi-actions-emails")).toContainText("77");
  await expect(page.getByTestId("kpi-actions-notes")).toContainText("81");
  await expect(page.getByTestId("kpi-actions-completed")).toContainText("80");
  await expect(page.getByTestId("kpi-actions-audit-coverage")).toContainText("72.8%");
  await expect(page.getByTestId("kpi-actions-finish-coverage")).toContainText("93.0%");
  await expect(page.getByTestId("kpi-actions-avg-days")).toContainText("3.1 days");
  await expect(page.getByTestId("kpi-actions-upcoming")).toContainText("48");
  await expect(page.locator("#actionsScorecard")).toContainText("Follow Up");
  await expect(page.locator("#actionsScorecard")).toContainText("45");

  // Sales page: per-account/rep/action/status detail and filters.
  await page.locator('#nav button[data-page="sales"]').click();
  await expect(page.locator("section[data-page-panel='sales']")).toContainText("Sales by item group");
  const salesRows = await page.locator("#salesDetailTable tbody tr").count();
  expect(salesRows).toBeGreaterThan(0);
  await expect(page.getByTestId("sales-total")).toContainText("$1,951,008");
  const repValue = await page.locator("#salesRep option").nth(1).getAttribute("value");
  await page.getByTestId("sales-rep").selectOption(repValue);
  await expect(page.getByTestId("sales-total")).not.toContainText("$1,951,008");
  await expect(page.locator("#salesItemCard")).toContainText("Filtered sales");
  await page.getByTestId("sales-reset").click();
  await expect(page.getByTestId("sales-total")).toContainText("$1,951,008");
  const monthValue = await page.locator("#salesMonth option").nth(1).getAttribute("value");
  await page.getByTestId("sales-month").selectOption(monthValue);
  await expect(page.getByTestId("sales-total")).not.toContainText("$1,951,008");
  await expect(page.getByTestId("sales-total")).toContainText(monthValue);
  await page.getByTestId("sales-reset").click();
  await expect(page.getByTestId("sales-total")).toContainText("$1,951,008");
  await page.screenshot({ path: path.join(OUT_DIR, "sales-page.png"), fullPage: false });

  // Calls page filters: totals must match the active direction and result filters.
  await page.locator('#nav button[data-page="calls"]').click();
  await expect(page.getByTestId("calls-total")).toContainText("803,453");
  await page.getByTestId("calls-direction").selectOption("Outbound");
  await expect(page.getByTestId("calls-total")).not.toContainText("803,453");
  const outboundTotal = await page.getByTestId("calls-total").locator(".k-value").innerText();
  const outboundKpi = await page.getByTestId("calls-outbound").locator(".k-value").innerText();
  expect(outboundTotal).toBe(outboundKpi);
  expect(await page.getByTestId("calls-inbound").locator(".k-value").innerText()).toBe("0");
  await page.getByTestId("calls-reset").click();
  await expect(page.getByTestId("calls-total")).toContainText("803,453");
  const callRepOptions = await page.locator("#callsRep option").count();
  const allCallReps = [...new Set(suiteData.calls.detail.map(r => r.rep))];
  expect(callRepOptions).toBe(allCallReps.length + 1);
  await page.getByTestId("calls-result").selectOption("Missed");
  await expect(page.getByTestId("calls-total")).not.toContainText("803,453");
  await expect(page.getByTestId("calls-established").locator(".k-value")).toHaveText("0");
  const missedByRep = new Map();
  const allByRep = new Map();
  for (const row of suiteData.calls.detail) {
    allByRep.set(row.rep, (allByRep.get(row.rep) || 0) + row.calls);
    if (row.result === "Missed") missedByRep.set(row.rep, (missedByRep.get(row.rep) || 0) + row.calls);
  }
  const globalTop20 = new Set([...allByRep.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20).map(([rep]) => rep));
  const missedRanked = [...missedByRep.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const missedOutsideTop20 = missedRanked.find(([rep]) => !globalTop20.has(rep));
  expect(missedOutsideTop20).toBeTruthy();
  await expect(page.locator("#callsRepTable tbody")).toContainText(missedOutsideTop20[0]);
  await expect(page.locator("#callsRepTable tbody")).toContainText(missedRanked[0][0]);
  const topMissedRep = missedRanked[0][0];
  await expect(page.locator("#callsRepTable tbody tr").first()).toContainText(topMissedRep);
  await page.getByTestId("calls-rep").selectOption(topMissedRep);
  await expect(page.locator("#callsRepTable tbody tr")).toHaveCount(1);
  await expect(page.locator("#callsRepTable tbody tr").first()).toContainText(topMissedRep);
  await page.getByTestId("calls-reset").click();
  await expect(page.getByTestId("calls-total")).toContainText("803,453");

  // Login/Logout: latest day table, search, and top agents.
  await page.locator('#nav button[data-page="logins"]').click();
  await expect(page.getByTestId("login-today-count")).toHaveText("124");
  await expect(page.locator("section[data-page-panel='logins']")).toContainText("9.22");
  await expect(page.locator("section[data-page-panel='logins']")).toContainText("8.99");
  await expect(page.locator("#loginTable tbody tr")).toHaveCount(124);
  await page.getByTestId("login-search").fill("zzzz-no-agent");
  await expect(page.locator("#loginTable tbody tr")).toHaveCount(1);
  await expect(page.locator("#loginTable tbody")).toContainText("No agents match");
  await page.getByTestId("login-search").fill("");
  await expect(page.locator("#loginTable tbody tr")).toHaveCount(124);
  await page.screenshot({ path: path.join(OUT_DIR, "login-page.png"), fullPage: false });

  // Workforce tabs, including MVGO totals.
  await page.locator('#nav button[data-page="workforce"]').click();
  for (const tab of ["timeoff", "approvals", "reviews", "mvgo", "prospecting"]) {
    await page.locator(`.subtab[data-tab="${tab}"]`).click();
    await expect(page.locator(`[data-tab-panel="${tab}"]`)).toBeVisible();
  }
  await page.locator('.subtab[data-tab="mvgo"]').click();
  await expect(page.getByTestId("kpi-mvgo-requests")).toContainText("5,000");
  await expect(page.getByTestId("kpi-mvgo-reps")).toContainText("134");
  await expect(page.getByTestId("kpi-mvgo-notes")).toContainText("4,958");
  await expect(page.getByTestId("kpi-mvgo-actions")).toContainText("3,674");
  await expect(page.getByTestId("kpi-mvgo-categories")).toContainText("4,958");
  await expect(page.getByTestId("kpi-mvgo-pricing")).toContainText("2,170");
  await page.locator('.subtab[data-tab="timeoff"]').click();
  await expect(page.locator('[data-tab-panel="timeoff"]')).toContainText("Time Off Requests");

  // Sources: catalog rows and clean field names.
  await page.locator('#nav button[data-page="sources"]').click();
  await expect(page.locator("#sourcesTable tbody tr")).toHaveCount(17);
  await expect(page.locator("#reportCatalogTable tbody tr")).toHaveCount(108);
  await expect(page.locator("#reportCatalogTable tbody")).toContainText("AccountNum");
  await expect(page.locator("#reportCatalogTable tbody")).toContainText("Time in Email");
  await expect(page.locator("section[data-page-panel='sources']")).toContainText("Garage and Avaya catalog");
  await expect(page.locator("section[data-page-panel='sources']")).toContainText("Field names are normalized");
  await expect(page.locator("body")).not.toContainText("cr714_");

  // Manual refresh updates the timestamp and keeps the page on Sources.
  await page.getByTestId("refresh-now").click();
  await expect(page.locator("#lastUpdated")).toContainText("Refreshed");
  await expect(page.locator("section[data-page-panel='sources']")).toBeVisible();

  await page.locator('#nav button[data-page="overview"]').click();
  await page.screenshot({ path: path.join(OUT_DIR, "overview-page.png"), fullPage: false });

  expect(externalRequests).toEqual([]);
  expect(errors).toEqual([]);
  fs.writeFileSync(
    path.join(OUT_DIR, "playwright-result.json"),
    JSON.stringify({ url: BASE_URL, pagesVisited: pages.length + 5, externalRequests, errors, salesRows }, null, 2)
  );
});

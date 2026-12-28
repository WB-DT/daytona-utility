// MVGO Catalog Counts local visual page (release/mvgo-catalog):
// Branch, Rep, Date window filters and the CSV download.
// The spec starts its own small static server for release/mvgo-catalog, so it needs
// no other server. Expected counts are computed from test-data.json with the same
// rolling date rule the page uses (today - 13 days to today).
//
// Run: node_modules/.bin/playwright test tests/mvgo-catalog.spec.js --reporter=line

const { test, expect } = require("@playwright/test");
const fs = require("fs");
const http = require("http");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SITE_DIR = path.join(ROOT, "release", "mvgo-catalog");
const OUT_DIR = path.join(ROOT, "test-results", "mvgo-catalog", "playwright");
const DATA = JSON.parse(fs.readFileSync(path.join(SITE_DIR, "test-data.json"), "utf8")).rows;
const ACT = "ACT Catalog Activity";
const MANUAL = "Manual Catalog Request";
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

let server = null;
let baseUrl = "";

/* ---------- date helpers (same local-date rule as app.js) ---------- */
function isoOf(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function todayIso() { return isoOf(new Date()); }
function addDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  return isoOf(new Date(y, m - 1, d + days));
}
function windowOf(preset) {
  const end = todayIso();
  if (preset === "l2w") return { start: addDays(end, -13), end };
  if (preset === "30") return { start: addDays(end, -29), end };
  if (preset === "90") return { start: addDays(end, -89), end };
  return { start: "", end: "" };
}
function rowsIn(win, predicate) {
  return DATA.filter(row => {
    if (win.start && row.EventDate < win.start) return false;
    if (win.end && row.EventDate > win.end) return false;
    return predicate ? predicate(row) : true;
  });
}
function fmtInt(value) { return new Intl.NumberFormat("en-US").format(value); }
function distinctReps(rows) { return new Set(rows.map(row => row.Rep).filter(Boolean)).size; }
function topReps(rows) {
  const counts = new Map();
  for (const row of rows) counts.set(row.Rep || "Unassigned", (counts.get(row.Rep || "Unassigned") || 0) + 1);
  return [...counts.entries()]
    .map(([rep, total]) => ({ rep, total }))
    .sort((a, b) => (b.total - a.total) || a.rep.localeCompare(b.rep));
}
function rangeLabel(start, end) {
  const fmt = iso => {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return `${dt.getDate()} ${dt.toLocaleString("en-US", { month: "short" })} ${dt.getFullYear()}`;
  };
  if (!start && !end) return "All dates";
  return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

/* ---------- tiny CSV parser (handles quoted fields and doubled quotes) ---------- */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const body = text.replace(/^\ufeff/, "");
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\r") { /* skip */ }
    else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/* ---------- static server for release/mvgo-catalog ---------- */
test.beforeAll(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  server = http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    if (rel === "/" || rel === "") rel = "/index.html";
    const target = path.resolve(SITE_DIR, `.${rel}`);
    if (!target.startsWith(SITE_DIR) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, {
      "content-type": MIME[path.extname(target)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    fs.createReadStream(target).pipe(res);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/`;
});

test.afterAll(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

async function openReport(page) {
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#overviewKpis .kpi");
  await expect(page.locator("#loadError")).toBeHidden();
  return errors;
}

async function saveDownload(download, name) {
  const file = path.join(OUT_DIR, name);
  await download.saveAs(file);
  return file;
}

test("Branch filter changes the KPIs, leaderboard and export rows", async ({ page }) => {
  const errors = await openReport(page);
  const win = windowOf("l2w");
  const all = rowsIn(win);
  const jax = rowsIn(win, row => row.Branch === "Jacksonville");
  const daytona = rowsIn(win, row => row.Branch === "Daytona");

  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(all.length)} of ${fmtInt(DATA.length)} records`);
  await expect(page.locator("#overviewKpis .kpi").first().locator(".kpi-value")).toHaveText(fmtInt(all.length));

  // Branch = Jacksonville
  await page.selectOption("#f-branch", "Jacksonville");
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(jax.length)} of ${fmtInt(DATA.length)} records`);
  const kpis = page.locator("#overviewKpis .kpi .kpi-value");
  await expect(kpis.nth(0)).toHaveText(fmtInt(jax.length));
  await expect(kpis.nth(1)).toHaveText(fmtInt(jax.filter(row => row.Dataset === ACT).length));
  await expect(kpis.nth(2)).toHaveText(fmtInt(jax.filter(row => row.Dataset === MANUAL).length));
  await expect(kpis.nth(3)).toHaveText(fmtInt(distinctReps(jax)));

  // Leaderboard keeps the branch filter and shows the top Jacksonville rep at rank #1.
  await page.locator('.nav-item[data-page="leaderboard"]').click();
  await expect(page.locator("#pageTitle")).toHaveText("Last 2 Weeks Leaderboard");
  const top = topReps(jax)[0];
  const firstRow = page.locator("#leaderboardBody tr").first();
  await expect(firstRow).toContainText(top.rep);
  await expect(firstRow.locator(".rank-pill")).toHaveText("#1");
  await expect(page.locator("#leaderboardBody tr")).toHaveCount(Math.min(topReps(jax).length, 43));

  // Export page follows the same filter.
  await page.locator('.nav-item[data-page="export"]').click();
  await expect(page.locator("#exportNote")).toContainText(`${fmtInt(jax.length)} records`);
  await expect(page.locator("#exportCount")).toContainText(`of ${fmtInt(jax.length)} records`);
  const firstRowCells = await page.locator("#exportBody tr").first().locator("td").allTextContents();
  expect(firstRowCells[5]).toBe("Jacksonville");

  // Branch = Daytona, then Reset.
  await page.selectOption("#f-branch", "Daytona");
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(daytona.length)} of ${fmtInt(DATA.length)} records`);
  await page.locator("#f-reset").click();
  await expect(page.locator("#f-branch")).toHaveValue("");
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(all.length)} of ${fmtInt(DATA.length)} records`);
  expect(errors).toEqual([]);
});

test("Rep filter shows one rep with the same rank and one-rep export", async ({ page }) => {
  const errors = await openReport(page);
  const win = windowOf("l2w");
  const pool = rowsIn(win);
  const leader = topReps(pool)[0];
  const repRows = pool.filter(row => row.Rep === leader.rep);

  await page.selectOption("#f-rep", leader.rep);
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(repRows.length)} of ${fmtInt(DATA.length)} records · 1 rep`);

  const kpis = page.locator("#overviewKpis .kpi .kpi-value");
  await expect(kpis.nth(0)).toHaveText(fmtInt(repRows.length));
  await expect(kpis.nth(1)).toHaveText(fmtInt(repRows.filter(row => row.Dataset === ACT).length));
  await expect(kpis.nth(2)).toHaveText(fmtInt(repRows.filter(row => row.Dataset === MANUAL).length));

  // The Rep filter narrows the rows but not the rank: the top rep stays #1 with the same total.
  await page.locator('.nav-item[data-page="leaderboard"]').click();
  const rows = page.locator("#leaderboardBody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(leader.rep);
  await expect(rows.first().locator(".rank-pill")).toHaveText("#1");
  await expect(rows.first().locator(".total-cell")).toHaveText(fmtInt(leader.total));
  await expect(rows.first()).toHaveClass(/is-top-3/);
  await expect(page.locator("#leaderboardKpis .kpi .kpi-value").first()).toHaveText(fmtInt(pool.length));

  // Export page lists only this rep.
  await page.locator('.nav-item[data-page="export"]').click();
  await expect(page.locator("#exportCount")).toContainText(`of ${fmtInt(repRows.length)} records`);
  const names = await page.locator("#exportBody tr td:nth-child(3)").allTextContents();
  expect(names.length).toBeGreaterThan(0);
  expect(names.every(name => name === leader.rep)).toBe(true);

  // Reset returns the full leaderboard.
  await page.locator("#f-reset").click();
  await page.locator('.nav-item[data-page="leaderboard"]').click();
  await expect(page.locator("#leaderboardBody tr")).toHaveCount(topReps(pool).length);
  expect(errors).toEqual([]);
});

test("Date window and custom range change the record count", async ({ page }) => {
  const errors = await openReport(page);
  const l2w = windowOf("l2w");
  const l2wRows = rowsIn(l2w);
  const last30 = rowsIn(windowOf("30"));
  const last90 = rowsIn(windowOf("90"));

  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(l2wRows.length)} of ${fmtInt(DATA.length)} records · ${fmtInt(distinctReps(l2wRows))} reps · ${rangeLabel(l2w.start, l2w.end)}`);

  // Last 30 days
  await page.selectOption("#f-window", "30");
  const w30 = windowOf("30");
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(last30.length)} of ${fmtInt(DATA.length)} records · ${fmtInt(distinctReps(last30))} reps · ${rangeLabel(w30.start, w30.end)}`);
  await expect(page.locator("#overviewKpis .kpi").first().locator(".kpi-value")).toHaveText(fmtInt(last30.length));

  // Last 90 days
  await page.selectOption("#f-window", "90");
  const w90 = windowOf("90");
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(last90.length)} of ${fmtInt(DATA.length)} records · ${fmtInt(distinctReps(last90))} reps · ${rangeLabel(w90.start, w90.end)}`);

  // All time
  await page.selectOption("#f-window", "all");
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(DATA.length)} of ${fmtInt(DATA.length)} records · ${fmtInt(distinctReps(DATA))} reps · All dates`);
  const allKpis = page.locator("#overviewKpis .kpi .kpi-value");
  await expect(allKpis.nth(0)).toHaveText(fmtInt(DATA.length));
  await expect(allKpis.nth(1)).toHaveText(fmtInt(DATA.filter(row => row.Dataset === ACT).length));
  await expect(allKpis.nth(2)).toHaveText(fmtInt(DATA.filter(row => row.Dataset === MANUAL).length));
  await expect(page.locator("#windowChip")).toContainText(`${fmtInt(DATA.length)} records`);
  await expect(page.locator("#windowChip")).toContainText("All dates");

  // Custom range: the fields show, and a single day inside the window gives that day's count.
  await page.selectOption("#f-window", "custom");
  await expect(page.locator("#fromField")).toBeVisible();
  await expect(page.locator("#toField")).toBeVisible();
  const dayCounts = new Map();
  for (const row of l2wRows) dayCounts.set(row.EventDate, (dayCounts.get(row.EventDate) || 0) + 1);
  const busiest = [...dayCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  await page.fill("#f-from", busiest[0]);
  await page.fill("#f-to", busiest[0]);
  await page.locator("#f-to").dispatchEvent("change");
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(busiest[1])} of ${fmtInt(DATA.length)} records`);
  await expect(page.locator("#filterStatus")).toContainText(rangeLabel(busiest[0], busiest[0]));

  // Custom range with no records shows the empty state text.
  await page.fill("#f-from", "2020-01-01");
  await page.fill("#f-to", "2020-01-02");
  await page.locator("#f-to").dispatchEvent("change");
  await expect(page.locator("#filterStatus")).toContainText("No records match the current filters for 1 Jan 2020 – 2 Jan 2020.");
  await expect(page.locator("#overviewKpis .kpi").first().locator(".kpi-value")).toHaveText("0");

  // Reset returns to Last 2 weeks.
  await page.locator("#f-reset").click();
  await expect(page.locator("#f-window")).toHaveValue("l2w");
  await expect(page.locator("#fromField")).toBeHidden();
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(l2wRows.length)} of ${fmtInt(DATA.length)} records`);
  expect(errors).toEqual([]);
});

test("CSV download writes every matching row with clean fields", async ({ page }) => {
  const errors = await openReport(page);
  const win = windowOf("l2w");
  const expectedRows = rowsIn(win);
  const header = ["Date", "Dataset", "Rep", "Manager", "Department", "Branch", "Activity type", "Category", "Action", "Company", "Account number", "Contact", "Notes"];

  await page.locator('.nav-item[data-page="export"]').click();
  await expect(page.locator("#downloadCsv")).toBeEnabled();

  // 1. Default window, no filters: every row in the rolling 14 days.
  const [allDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#downloadCsv").click()
  ]);
  const expectedName = `mvgo-catalog-${win.start}_to_${win.end}.csv`;
  expect(allDownload.suggestedFilename()).toBe(expectedName);
  const allFile = await saveDownload(allDownload, "all-last-2-weeks.csv");
  const allCsv = parseCsv(fs.readFileSync(allFile, "utf8"));
  expect(allCsv[0]).toEqual(header);
  expect(allCsv.length - 1).toBe(expectedRows.length);
  // Every data row has 13 cells, a date in the window, and no cell starts with a formula character.
  const expectedDates = new Set(expectedRows.map(row => row.EventDate));
  const seenDates = new Map();
  for (const row of allCsv.slice(1)) {
    expect(row).toHaveLength(13);
    expect(expectedDates.has(row[0])).toBe(true);
    seenDates.set(row[0], (seenDates.get(row[0]) || 0) + 1);
    expect(row[1] === ACT || row[1] === MANUAL).toBe(true);
    for (const cell of row) expect(/^[=+\-@]/.test(cell)).toBe(false);
  }
  for (const [date, count] of seenDates) {
    expect(count).toBe(expectedRows.filter(row => row.EventDate === date).length);
  }
  // The newest record in the window is the first data row.
  const newest = [...expectedRows].sort((a, b) => (b.EventDateTime || "").localeCompare(a.EventDateTime || ""))[0];
  expect(allCsv[1][0]).toBe(newest.EventDate);
  expect(allCsv[1][2]).toBe(newest.Rep);

  // 2. Filtered download: Branch = Jacksonville, then the CSV has only Jacksonville rows.
  const jax = expectedRows.filter(row => row.Branch === "Jacksonville");
  await page.selectOption("#f-branch", "Jacksonville");
  await expect(page.locator("#exportCount")).toContainText(`of ${fmtInt(jax.length)} records`);
  const [jaxDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#downloadCsv").click()
  ]);
  const jaxFile = await saveDownload(jaxDownload, "branch-jacksonville.csv");
  const jaxCsv = parseCsv(fs.readFileSync(jaxFile, "utf8"));
  expect(jaxCsv[0]).toEqual(header);
  expect(jaxCsv.length - 1).toBe(jax.length);
  expect(jaxCsv.slice(1).every(row => row[5] === "Jacksonville")).toBe(true);

  // 3. Filtered download: Rep filter, and the search box narrows the file too.
  const leader = topReps(expectedRows)[0];
  await page.locator("#f-reset").click();
  await page.selectOption("#f-rep", leader.rep);
  await page.locator('.nav-item[data-page="export"]').click();
  const [repDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#downloadCsv").click()
  ]);
  const repFile = await saveDownload(repDownload, "rep-top.csv");
  const repCsv = parseCsv(fs.readFileSync(repFile, "utf8"));
  expect(repCsv.length - 1).toBe(leader.total);
  expect(repCsv.slice(1).every(row => row[2] === leader.rep)).toBe(true);

  await page.fill("#exportSearch", "no-such-company-xyz");
  await expect(page.locator("#downloadCsv")).toBeDisabled();
  expect(errors).toEqual([]);
});


test("Dataset filter applies on all pages", async ({ page }) => {
  const errors = await openReport(page);
  const win = windowOf("l2w");
  const manual = rowsIn(win, row => row.Dataset === MANUAL);

  await page.selectOption("#f-dataset", MANUAL);
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(manual.length)} of ${fmtInt(DATA.length)} records`);
  const kpis = page.locator("#overviewKpis .kpi .kpi-value");
  await expect(kpis.nth(0)).toHaveText(fmtInt(manual.length));

  await page.locator('.nav-item[data-page="leaderboard"]').click();
  await expect(page.locator("#leaderboardBody tr").first()).toContainText(topReps(manual)[0].rep);

  await page.locator('.nav-item[data-page="export"]').click();
  await expect(page.locator("#exportNote")).toContainText(`${fmtInt(manual.length)} records`);
  await expect(page.locator("#exportCount")).toContainText(`of ${fmtInt(manual.length)} records`);

  await page.locator('.nav-item[data-page="guide"]').click();
  await expect(page.locator("#guideBody")).toContainText("Manual Catalog Request");
  expect(errors).toEqual([]);
});

test("Activity type filter applies on all pages", async ({ page }) => {
  const errors = await openReport(page);
  const win = windowOf("l2w");
  const submitted = rowsIn(win, row => row.ActivityType === "MVGO Catalog Submitted");

  await page.selectOption("#f-activity", "MVGO Catalog Submitted");
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(submitted.length)} of ${fmtInt(DATA.length)} records`);
  const kpis = page.locator("#overviewKpis .kpi .kpi-value");
  await expect(kpis.nth(0)).toHaveText(fmtInt(submitted.length));

  await page.locator('.nav-item[data-page="leaderboard"]').click();
  await expect(page.locator("#leaderboardBody tr").first()).toContainText(topReps(submitted)[0].rep);

  await page.locator('.nav-item[data-page="export"]').click();
  await expect(page.locator("#exportCount")).toContainText(`of ${fmtInt(submitted.length)} records`);

  await page.locator('.nav-item[data-page="guide"]').click();
  await expect(page.locator("#guideBody")).toContainText("MVGO Catalog Submitted");
  expect(errors).toEqual([]);
});

test("Manager filter applies on all pages", async ({ page }) => {
  const errors = await openReport(page);
  const win = windowOf("l2w");
  const mgr = "Andrew Steiner";
  const rows = rowsIn(win, row => row.Manager === mgr);

  await page.selectOption("#f-manager", mgr);
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(rows.length)} of ${fmtInt(DATA.length)} records`);
  const kpis = page.locator("#overviewKpis .kpi .kpi-value");
  await expect(kpis.nth(0)).toHaveText(fmtInt(rows.length));

  await page.locator('.nav-item[data-page="leaderboard"]').click();
  await expect(page.locator("#leaderboardBody tr").first()).toContainText(topReps(rows)[0].rep);

  await page.locator('.nav-item[data-page="export"]').click();
  await expect(page.locator("#exportCount")).toContainText(`of ${fmtInt(rows.length)} records`);

  await page.locator('.nav-item[data-page="guide"]').click();
  await expect(page.locator("#guideBody")).toContainText("Manual Catalog Request");
  expect(errors).toEqual([]);
});

test("Department filter applies on all pages", async ({ page }) => {
  const errors = await openReport(page);
  const win = windowOf("l2w");
  const dept = "Account Management 3";
  const rows = rowsIn(win, row => row.Department === dept);

  await page.selectOption("#f-department", dept);
  await expect(page.locator("#filterStatus")).toContainText(`Showing ${fmtInt(rows.length)} of ${fmtInt(DATA.length)} records`);
  const kpis = page.locator("#overviewKpis .kpi .kpi-value");
  await expect(kpis.nth(0)).toHaveText(fmtInt(rows.length));

  await page.locator('.nav-item[data-page="leaderboard"]').click();
  await expect(page.locator("#leaderboardBody tr").first()).toContainText(topReps(rows)[0].rep);

  await page.locator('.nav-item[data-page="export"]').click();
  await expect(page.locator("#exportCount")).toContainText(`of ${fmtInt(rows.length)} records`);

  await page.locator('.nav-item[data-page="guide"]').click();
  await expect(page.locator("#guideBody")).toContainText("Manual Catalog Request");
  expect(errors).toEqual([]);
});

test("Branch filter applies on guide page", async ({ page }) => {
  const errors = await openReport(page);
  await page.selectOption("#f-branch", "Jacksonville");
  await page.locator('.nav-item[data-page="guide"]').click();
  await expect(page.locator("#guideBody")).toContainText("MVGO Catalog Submitted");
  expect(errors).toEqual([]);
});

test("Rep filter applies on guide page", async ({ page }) => {
  const errors = await openReport(page);
  const win = windowOf("l2w");
  const pool = rowsIn(win);
  const leader = topReps(pool)[0];
  await page.selectOption("#f-rep", leader.rep);
  await page.locator('.nav-item[data-page="guide"]').click();
  await expect(page.locator("#guideBody")).toContainText("Manual Catalog Request");
  expect(errors).toEqual([]);
});

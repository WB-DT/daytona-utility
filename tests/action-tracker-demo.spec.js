// Action Tracker local Power BI demo: guided tour through all 7 pages with
// page explanations, KPI assertions and screenshots for the demo report.
// Run: node_modules/.bin/playwright test tests/action-tracker-demo.spec.js --reporter=line

const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const BASE_URL = "http://127.0.0.1:4440/action-tracker/index.html?demo=1";
const OUT_DIR = path.join(__dirname, "..", "test-results", "action-tracker", "demo");

const STEPS = [
  {
    id: "summary",
    panel: "page-summary",
    title: "Executive Summary",
    explanation: "Headline health of ACT actions: 158 tracked actions, 72.8% audit coverage, 93.0% finish coverage, 3.1 days average start-to-finish, and 48 upcoming actions with 58.3% audit coverage. Filter by department, SR manager, manager, rep or activity type.",
    screenshot: "01-executive-summary.png",
    asserts: [
      ["kpi-total-actions", "158"],
      ["kpi-action-emails", "77"],
      ["kpi-action-notes", "81"],
      ["kpi-action-completed", "80"],
      ["kpi-action-in-progress", "42"],
      ["kpi-action-pending", "25"],
      ["kpi-audit-coverage", "72.8%"],
      ["kpi-finish-coverage", "93.0%"],
      ["kpi-avg-days", "3.1 d"],
      ["kpi-upcoming-actions", "48"],
      ["kpi-upcoming-coverage", "58.3%"]
    ]
  },
  {
    id: "audit",
    panel: "page-audit",
    title: "Audit vs Fact",
    explanation: "Reconciles 263 Dataverse Audit Log rows to the Fact Table: 115 actions have at least one audit row, 7 audit rows have no matching fact record, the audit match rate is 97.3%, and 43 fact actions have no audit row.",
    screenshot: "02-audit-vs-fact.png",
    asserts: [
      ["kpi-audit-rows", "263"],
      ["kpi-audited-actions", "115"],
      ["kpi-audit-missing", "7"],
      ["kpi-audit-match-rate", "97.3%"]
    ]
  },
  {
    id: "lifecycle",
    panel: "page-lifecycle",
    title: "Action Lifecycle",
    explanation: "Follows each action from first audit event to finish. Shows 387 audit field-change events across 122 actions with action changes, 147 actions with a finish value, and 3.1 days average from first to last audit row.",
    screenshot: "03-action-lifecycle.png",
    asserts: [
      ["kpi-change-events", "387"],
      ["kpi-finish-value", "147"]
    ]
  },
  {
    id: "reps",
    panel: "page-reps",
    title: "Rep Performance",
    explanation: "Compares all 8 active reps on volume, audit coverage, finish coverage, cycle time and upcoming workload. The average is 19.8 actions per rep; sort or search the scorecard for one-to-ones.",
    screenshot: "04-rep-performance.png",
    asserts: [
      ["kpi-active-reps", "8"],
      ["kpi-avg-actions-rep", "19.8"]
    ]
  },
  {
    id: "org",
    panel: "page-org",
    title: "Org Rollup",
    explanation: "Rolls the same measures up by Department, Manager and SR Manager so leaders can see which team trails the rest on audit coverage, finish coverage and cycle time, then open Rep Performance for the people behind the gap.",
    screenshot: "05-org-rollup.png",
    asserts: []
  },
  {
    id: "upcoming",
    panel: "page-upcoming",
    title: "Upcoming 3 Months",
    explanation: "Forward view from the upcoming 3 Month Only Fact Table (Dec 2026 to Feb 2027): 48 actions, 28 with an audit row, 20 without, 58.3% audit coverage, and 30.4% of all fact actions.",
    screenshot: "06-upcoming-3-months.png",
    asserts: [
      ["kpi-upcoming-total", "48"],
      ["kpi-upcoming-with-audit", "28"],
      ["kpi-upcoming-without-audit", "20"],
      ["kpi-upcoming-audit-coverage", "58.3%"]
    ]
  },
  {
    id: "guide",
    panel: "page-guide",
    title: "How to Use",
    explanation: "Handover guide: what each page answers, exact metric definitions, model tables (ACT_Facts, ACT_Audits_Prepared, ACT_Audit_Changes, ACT_Facts_3Month_Only, ACT_Org_Hierarchy) and refresh steps.",
    screenshot: "07-how-to-use.png",
    asserts: []
  }
];

test("Action Tracker local Power BI demo: guided tour of all 7 pages", async ({ page }) => {
  test.setTimeout(120000);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("kpi-total-actions")).toHaveText("158");
  await expect(page.getByTestId("kpi-action-emails")).toHaveText("77");
  await expect(page.getByTestId("kpi-action-notes")).toHaveText("81");
  await expect(page.getByTestId("kpi-action-completed")).toHaveText("80");
  await expect(page.getByTestId("kpi-action-in-progress")).toHaveText("42");
  await expect(page.getByTestId("kpi-action-pending")).toHaveText("25");

  // Action, Action Tag and Effective Action filters narrow the action-count cards together.
  await page.locator("#f-action").selectOption("Follow Up");
  await expect(page.getByTestId("kpi-total-actions")).toHaveText("45");
  await expect(page.getByTestId("kpi-action-emails")).toHaveText("24");
  await expect(page.getByTestId("kpi-action-notes")).toHaveText("21");
  await expect(page.getByTestId("kpi-action-completed")).toHaveText("23");
  await expect(page.getByTestId("kpi-action-in-progress")).toHaveText("15");
  await expect(page.getByTestId("kpi-action-pending")).toHaveText("4");
  await expect(page.locator("#filterStatus")).toHaveText("45 assigned · Follow Up");
  await page.locator("#resetFilters").click();
  await expect(page.getByTestId("kpi-total-actions")).toHaveText("158");
  await expect(page.locator("#filterStatus")).toHaveText("All data · 158 assigned");

  await page.locator("#f-tag").selectOption("Follow-up");
  await expect(page.getByTestId("kpi-total-actions")).toHaveText("30");
  await expect(page.getByTestId("kpi-action-emails")).toHaveText("17");
  await expect(page.getByTestId("kpi-action-notes")).toHaveText("13");
  await expect(page.getByTestId("kpi-action-completed")).toHaveText("17");
  await expect(page.getByTestId("kpi-action-in-progress")).toHaveText("9");
  await expect(page.getByTestId("kpi-action-pending")).toHaveText("4");
  await expect(page.locator("#filterStatus")).toHaveText("30 assigned · Follow-up");
  await page.locator("#resetFilters").click();

  await page.locator("#f-effective").selectOption("Completed");
  await expect(page.getByTestId("kpi-total-actions")).toHaveText("80");
  await expect(page.getByTestId("kpi-action-emails")).toHaveText("41");
  await expect(page.getByTestId("kpi-action-notes")).toHaveText("39");
  await expect(page.getByTestId("kpi-action-completed")).toHaveText("80");
  await expect(page.getByTestId("kpi-action-in-progress")).toHaveText("0");
  await expect(page.getByTestId("kpi-action-pending")).toHaveText("0");
  await expect(page.locator("#filterStatus")).toHaveText("80 assigned · Completed");
  await page.locator("#resetFilters").click();
  await expect(page.getByTestId("kpi-total-actions")).toHaveText("158");
  await expect(page.getByTestId("kpi-action-emails")).toHaveText("77");
  await expect(page.getByTestId("kpi-action-notes")).toHaveText("81");
  await expect(page.getByTestId("kpi-action-completed")).toHaveText("80");
  await expect(page.getByTestId("kpi-action-in-progress")).toHaveText("42");
  await expect(page.getByTestId("kpi-action-pending")).toHaveText("25");

  await page.getByTestId("tour-start").click();
  await expect(page.getByTestId("tour-bar")).toBeVisible();

  const transcript = [];

  for (let index = 0; index < STEPS.length; index += 1) {
    const step = STEPS[index];
    await expect(page.locator(`section[data-page-panel="${step.id}"]`)).toBeVisible();
    await expect(page.locator(`button.nav-item[data-page="${step.id}"]`)).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#tourStep")).toHaveText(`Page ${index + 1} of ${STEPS.length}`);
    await expect(page.locator("#tourTitle")).toHaveText(step.title);

    for (const [testId, expected] of step.asserts) {
      await expect(page.getByTestId(testId)).toHaveText(expected);
    }

    const tourText = await page.locator("#tourText").innerText();
    await page.screenshot({ path: path.join(OUT_DIR, step.screenshot), fullPage: false });

    transcript.push({
      page: index + 1,
      id: step.id,
      title: step.title,
      explanation: step.explanation,
      tourBarText: tourText,
      checks: step.asserts.map(([testId, expected]) => ({ testId, expected, passed: true })),
      screenshot: step.screenshot
    });

    if (index < STEPS.length - 1) {
      await page.getByTestId("tour-next").click();
    } else {
      await page.getByTestId("tour-next").click();
      await expect(page.getByTestId("tour-bar")).toBeHidden();
    }
  }

  expect(errors).toEqual([]);

  fs.writeFileSync(
    path.join(OUT_DIR, "demo-result.json"),
    JSON.stringify({ url: BASE_URL, pagesVisited: transcript.length, errors, transcript }, null, 2)
  );
});

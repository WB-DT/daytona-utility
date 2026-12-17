// Workforce app regression coverage for the 2026-12-16 merge and fixes:
// statecode/termed filtering, filter and search focus, calendar views and navigation,
// day/month make-ups, modal focus and labels, Sync guard, Night Shift Manager Time Off rows
// and manual entry, EML export, and 320/390 px overflow. All Dataverse and Graph calls are stubbed.

const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const {
  buildWorkforceFixture,
  openWorkforce,
  startWorkforceServer,
  stubSession,
  stubWorkforceNetwork,
  addDays,
} = require("./helpers/workforce-session");

let server;
let baseUrl;

test.beforeAll(async () => {
  server = await startWorkforceServer();
  baseUrl = server.url;
});

test.afterAll(async () => {
  if (server) await server.close();
});

async function openCalendar(page) {
  await page.locator('#nav [data-tab="calendar"]').click();
  await expect(page.locator(".week-board")).toBeVisible();
}

async function waitForSync(page, network) {
  await page.waitForFunction(() => {
    const status = document.getElementById("syncStatus");
    const cover = document.getElementById("syncCover");
    return status?.dataset.state === "success"
      && !document.body.classList.contains("syncing")
      && !cover?.classList.contains("show");
  }, null, { timeout: 15000 });
}

function timeOffRequestCount(network) {
  return network.requests.filter((item) => item.entity === "cr714_timeoff_2s").length;
}

async function triggerFullRefresh(page, network) {
  const before = timeOffRequestCount(network);
  await page.locator("#syncBtn").click({ modifiers: ["Shift"] });
  await expect.poll(() => timeOffRequestCount(network), { timeout: 5000, message: "full refresh requests Time Off rows" }).toBeGreaterThan(before);
}

async function triggerSync(page, network) {
  // A fast stubbed sync can finish before the button's short disabled state is seen.
  // Wait for the new Time Off request to start, then for the sync to finish.
  const before = timeOffRequestCount(network);
  await page.locator("#syncBtn").click();
  await expect.poll(() => timeOffRequestCount(network), { timeout: 5000, message: "Sync requests Time Off rows" }).toBeGreaterThan(before);
  await waitForSync(page, network);
}

test("1. active roster hides inactive and termed employees and keeps search focus", async ({ page }) => {
  const { errors } = await openWorkforce(page, baseUrl);

  await expect(page.locator("#view")).toContainText("Avery Stone");
  await expect(page.locator("#view")).toContainText("Blair Chen");
  await expect(page.locator("#view")).not.toContainText("Casey Ghost");
  await expect(page.locator("#view")).not.toContainText("Dana Former");

  await page.locator('[data-ms-toggle="repName"]').click();
  const repMenu = page.locator('.ms-menu[data-ms-menu="repName"]');
  await expect(repMenu).toHaveClass(/open/);
  const repOptions = await repMenu.locator(".ms-opt span").allTextContents();
  expect(repOptions).toEqual(expect.arrayContaining(["Avery Stone", "Blair Chen", "Morgan Reed"]));
  expect(repOptions).not.toContain("Casey Ghost");
  expect(repOptions).not.toContain("Dana Former");
  await page.keyboard.press("Escape");

  const search = page.locator("#fQ");
  await search.focus();
  await search.fill("Avery");
  await page.waitForTimeout(400);
  await expect(search).toHaveValue("Avery");
  const searchFocus = await page.evaluate(() => document.activeElement?.id === "fQ");
  expect(searchFocus, "search keeps focus after its debounced render").toBe(true);
  await expect(page.locator("#view")).toContainText("Avery Stone");
  await expect(page.locator("#view")).not.toContainText("Blair Chen");

  await search.fill("");
  await page.waitForTimeout(400);

  await page.locator('[data-ms-toggle="dept"]').click();
  const deptSearch = page.locator('[data-ms-search="dept"]');
  await expect(deptSearch).toBeFocused();
  await deptSearch.fill("Oper");
  const visibleOptions = await page.locator('.ms-menu[data-ms-menu="dept"] .ms-opt:not(.ms-opt-hidden) span').allTextContents();
  expect(visibleOptions).toEqual(["Operations"]);
  await page.locator('[data-ms-cb="dept"][value="Operations"]').check();
  await expect(page.locator('.ms-menu[data-ms-menu="dept"]')).toHaveClass(/open/);
  const filterFocus = await page.evaluate(() => ({
    field: document.activeElement?.dataset?.msCb || "",
    value: document.activeElement?.value || "",
    checked: document.activeElement?.checked || false,
  }));
  expect(filterFocus, "checked filter option keeps focus after re-render").toEqual({ field: "dept", value: "Operations", checked: true });
  await expect(page.locator("#view")).toContainText("Avery Stone");
  await expect(page.locator("#view")).not.toContainText("Blair Chen");
  await page.keyboard.press("Escape");
  await expect(page.locator('.ms-menu[data-ms-menu="dept"]')).not.toHaveClass(/open/);
  await expect(page.locator("#view")).not.toContainText("Blair Chen");
  expect(errors).toEqual([]);
});

test("2. calendar shows make-ups in month and day views and navigates dates", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const { errors } = await openWorkforce(page, baseUrl, fixture);
  await openCalendar(page);

  const header = page.locator(".cal-head h2");
  const currentHeader = (await header.textContent()).trim();
  expect(currentHeader.length).toBeGreaterThan(0);

  await page.locator("#calNext").click();
  await expect(header).not.toHaveText(currentHeader);
  const nextWeekCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.nextWeek}"]`);
  await expect(nextWeekCol).toContainText("Avery Stone");
  await expect(nextWeekCol).toContainText("PTO");
  await page.locator("#calToday").click();
  await expect(header).toHaveText(currentHeader);
  await page.locator("#calPrev").click();
  await expect(header).not.toHaveText(currentHeader);
  await page.locator("#calToday").click();
  await expect(header).toHaveText(currentHeader);

  await page.locator("#fPreset").selectOption("month");
  await expect(page.locator(".cal-grid")).toBeVisible();
  const [anchorYear, anchorMonth] = fixture.today.split("-").map(Number);
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthStartLabel = (year, monthIndex) => {
    const date = new Date(year, monthIndex, 1);
    return `${monthNames[date.getMonth()]} 1, ${date.getFullYear()}`;
  };
  await expect(header).toContainText(monthStartLabel(anchorYear, anchorMonth - 1));
  const monthHeader = (await header.textContent()).trim();
  await page.locator("#calNext").click();
  await expect(header).toContainText(monthStartLabel(anchorYear, anchorMonth));
  await page.locator("#calPrev").click();
  await expect(header).toHaveText(monthHeader);
  await page.locator("#calToday").click();
  await expect(header).toHaveText(monthHeader);
  const todayCell = page.locator(`.cal-cell[data-day="${fixture.today}"]`);
  await expect(todayCell).toContainText("MU");

  await todayCell.click();
  const dayModal = page.locator("#modalHost .modal");
  await expect(dayModal).toBeVisible();
  await expect(dayModal).toContainText("Blair Chen");
  await expect(dayModal).toContainText(/make-up/i);
  await page.keyboard.press("Escape");
  await expect(dayModal).toHaveCount(0);

  await page.locator("#fPreset").selectOption("day");
  const dayBlock = page.locator(".day-block");
  await expect(dayBlock).toBeVisible();
  await expect(dayBlock).toContainText("Blair Chen");
  await expect(dayBlock).toContainText("Scheduled:");
  await expect(dayBlock).toContainText("Owed:");
  await expect(dayBlock).toContainText("1 make-ups");
  expect(errors).toEqual([]);
});

test("3. record modal traps focus, labels its fields, and returns focus on Escape", async ({ page }) => {
  const { errors } = await openWorkforce(page, baseUrl);
  await openCalendar(page);

  const trigger = page.locator('.cal-card[data-rec]').filter({ hasText: "Avery Stone" }).first();
  await expect(trigger).toBeVisible();
  const triggerId = await trigger.getAttribute("data-rec");
  await trigger.focus();
  await page.keyboard.press("Enter");

  const modal = page.locator('#modalHost .modal[role="dialog"]');
  await expect(modal).toBeVisible();
  await expect(modal).toHaveAttribute("aria-modal", "true");
  const label = await modal.getAttribute("aria-label");
  expect(label && label.trim().length > 0).toBe(true);
  const fields = await page.evaluate(() => ["mEmp", "mDate", "mDateTo", "mType"].every((id) => Boolean(document.querySelector(`#modalHost label[for="${id}"]`))));
  expect(fields, "modal fields have visible labels").toBe(true);
  await expect(page.locator("#mEmp")).toBeFocused();

  for (let step = 0; step < 18; step += 1) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => Boolean(document.activeElement?.closest("#modalHost .modal")));
    expect(inside, `focus stays inside modal after Tab ${step + 1}`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  const returned = await page.evaluate(() => ({
    id: document.activeElement?.getAttribute("data-rec") || "",
    cls: document.activeElement?.className || "",
  }));
  expect(returned.id).toBe(triggerId);
  expect(returned.cls).toContain("cal-card");
  expect(errors).toEqual([]);
});

test("4. Sync blocks a second pull while a slow sync is running and then recovers", async ({ page }) => {
  const { errors, network } = await openWorkforce(page, baseUrl);
  const mainTimeOffCount = () => network.requests.filter((item) => item.entity === "cr714_timeoff_2s").length;
  const before = mainTimeOffCount();

  network.syncDelayMs = 700;
  await page.locator("#syncBtn").click();
  await expect(page.locator("#syncBtn")).toBeDisabled();
  await page.waitForFunction(() => document.getElementById("syncStatus")?.dataset.state === "syncing");
  await page.evaluate(() => {
    const button = document.getElementById("syncBtn");
    button.disabled = false;
    button.click();
  });
  await expect(page.locator("#toast")).toContainText("A sync is already in progress.");
  await page.waitForTimeout(150);
  expect(mainTimeOffCount(), "second click does not start another pull").toBe(before + 1);

  network.syncDelayMs = 0;
  await waitForSync(page, network);
  await expect(page.locator("#syncBtn")).toBeEnabled();
  expect(mainTimeOffCount()).toBe(before + 1);
  expect(errors).toEqual([]);
});

test("5. Night Shift Manager coverage comes only from the Time Off log", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const { errors, network } = await openWorkforce(page, baseUrl, fixture);
  await openCalendar(page);

  const retiredRequests = () => network.requests.filter((item) => item.entity === "cr714_night_shift_schedules");
  const todayCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.calendarDay}"]`);
  await expect(todayCol).toContainText("Riley Night");
  await expect(todayCol).toContainText("Night Mgr");
  await expect(page.locator(".week-board")).not.toContainText("Jordan Vale");
  expect(retiredRequests(), "sync does not read the retired Night Shift Schedule dataset").toHaveLength(0);

  const nightRow = fixture.timeRows.find((row) => row.cr714_id === "M-NIGHT-1005");
  nightRow.cr714_startdate = `${fixture.nextWeek}T08:00:00Z`;
  nightRow.cr714_enddate = `${fixture.nextWeek}T08:00:00Z`;
  await triggerSync(page, network);

  await expect(todayCol).not.toContainText("Riley Night");
  await page.locator("#calNext").click();
  const nextCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.nextWeek}"]`);
  await expect(nextCol).toContainText("Riley Night");
  await expect(nextCol).toContainText("Night Mgr");
  await expect(page.locator(".col-day-body").filter({ hasText: "Riley Night" })).toHaveCount(1);

  await triggerFullRefresh(page, network);
  await waitForSync(page, network);
  await expect(page.locator("#toast")).toContainText("Initial history synced");
  await expect(nextCol).toContainText("Riley Night");
  expect(retiredRequests()).toHaveLength(0);
  expect(errors).toEqual([]);
});

test("6. manual Night Shift Manager entries save and update only in the Time Off log", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const { errors, network } = await openWorkforce(page, baseUrl, fixture);
  await openCalendar(page);

  await page.locator("#calAdd").click();
  const modal = page.locator("#modalHost .modal");
  await expect(modal).toBeVisible();
  await page.locator("#mEmp").selectOption("blair.chen@example.com");
  await page.locator("#mDate").fill(fixture.nextWeek);
  await page.locator("#mDateTo").fill(fixture.nextWeek);
  await page.locator("#mType").selectOption("Night Shift Manager");
  await expect(page.locator("#mHours")).toHaveValue("0");
  await page.locator("#mSave").click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator("#toast")).toContainText("Record saved to Dataverse");

  const posts = network.patches.filter((item) => item.method === "POST");
  expect(posts).toHaveLength(1);
  expect(posts[0].url).toContain("/cr714_timeoff_2s");
  expect(posts[0].url).not.toContain("night_shift");
  const createdBody = JSON.parse(posts[0].body);
  expect(createdBody.cr714_leavetype).toBe("Night Shift Manager");
  expect(createdBody.cr714_name).toBe("Blair Chen");
  expect(createdBody.cr714_ptohoursrequested).toBe("0");

  await page.locator("#calNext").click();
  const nextCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.nextWeek}"]`);
  const createdCard = nextCol.locator(".cal-card.night-mgr-card").filter({ hasText: "Blair Chen" });
  await expect(createdCard).toBeVisible();

  await createdCard.focus();
  await page.keyboard.press("Enter");
  await expect(modal).toBeVisible();
  await page.locator("#mNotes").fill("Manual night coverage");
  await page.locator("#mSave").click();
  await expect(modal).toHaveCount(0);
  const editPatch = network.patches.find((item) => item.method === "PATCH" && item.url.includes("/cr714_timeoff_2s"));
  expect(editPatch, "editing a Night Shift Manager row patches the Time Off row").toBeTruthy();
  expect(JSON.parse(editPatch.body).cr714_requestnotes).toBe("Manual night coverage");
  expect(editPatch.url).not.toContain("night_shift");

  await createdCard.focus();
  await page.keyboard.press("Enter");
  await expect(modal).toBeVisible();
  const patchCountBeforeCancel = network.patches.filter((item) => item.method === "PATCH").length;
  await page.locator("#mDel").click();
  await expect(modal).toHaveCount(0);
  const cancelPatches = network.patches.filter((item) => item.method === "PATCH");
  expect(cancelPatches.length).toBeGreaterThan(patchCountBeforeCancel);
  const cancelPatch = cancelPatches[cancelPatches.length - 1];
  expect(cancelPatch.url).toContain("/cr714_timeoff_2s");
  expect(JSON.parse(cancelPatch.body).cr714_cancelledrequest).toBe("true");

  expect(network.patches.some((item) => /night_shift_schedule/i.test(item.url))).toBe(false);
  expect(network.requests.some((item) => item.entity === "cr714_night_shift_schedules")).toBe(false);
  expect(errors).toEqual([]);
});

test("6b. a full refresh keeps Night Shift Manager coverage from the Time Off log", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const { errors, network } = await openWorkforce(page, baseUrl, fixture);
  await openCalendar(page);
  const todayCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.calendarDay}"]`);
  await expect(todayCol).toContainText("Riley Night");
  await expect(todayCol).toContainText("Night Mgr");

  await triggerFullRefresh(page, network);
  await waitForSync(page, network);
  await expect(page.locator("#toast")).toContainText("Initial history synced");
  await expect(todayCol).toContainText("Riley Night");
  await expect(page.locator(".week-board")).not.toContainText("Jordan Vale");
  await page.locator('#nav [data-tab="dashboard"]').click();
  await expect(page.locator("#view")).not.toContainText("Jordan Vale");

  await page.reload({ waitUntil: "domcontentloaded" });
  await waitForSync(page, network);
  await expect(page.locator("#view .kpis")).toBeVisible();
  await openCalendar(page);
  const reloadedCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.calendarDay}"]`);
  await expect(reloadedCol).toContainText("Riley Night");
  await expect(reloadedCol).toContainText("Night Mgr");
  expect(network.requests.filter((item) => item.entity === "cr714_night_shift_schedules")).toEqual([]);
  expect(errors).toEqual([]);
});

test("6c. a failed full refresh restores cached Night Shift Manager coverage", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const { errors, network } = await openWorkforce(page, baseUrl, fixture);
  await openCalendar(page);
  const todayCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.calendarDay}"]`);
  await expect(todayCol).toContainText("Riley Night");

  await page.evaluate(() => {
    window.recalculateAfterDedupe = () => {
      const target = (S.records || []).find((record) => record.type === "Night Shift Manager");
      if (target) target.date = "1999-01-01";
      throw new Error("forced post-fetch failure");
    };
  });
  await triggerFullRefresh(page, network);
  await page.waitForFunction(() => {
    const status = document.getElementById("syncStatus");
    const cover = document.getElementById("syncCover");
    return !document.getElementById("syncBtn").disabled
      && status?.dataset.state === "error"
      && !cover?.classList.contains("show");
  }, null, { timeout: 15000 });
  await expect(page.locator("#toast")).toContainText("Dataverse sync failed: forced post-fetch failure");
  await expect(todayCol).toContainText("Riley Night");

  await page.reload({ waitUntil: "domcontentloaded" });
  await waitForSync(page, network);
  await expect(page.locator("#view .kpis")).toBeVisible();
  await openCalendar(page);
  const reloadedCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.calendarDay}"]`);
  await expect(reloadedCol).toContainText("Riley Night");
  await expect(reloadedCol).toContainText("Night Mgr");
  expect(errors.filter((message) => !/forced post-fetch failure/.test(message))).toEqual([]);
});

test("6d. cached Night Shift Schedule rows and synthetic employees are purged and trigger a full Time Off refresh", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const { errors, network } = await openWorkforce(page, baseUrl, fixture);
  await openCalendar(page);

  await page.evaluate(async (day) => {
    const ghostEmail = "jordan.vale@example.com";
    S.records.push({
      rid: "NSM-legacy-1", dvId: "30000000-0000-4000-8000-000000000099", empId: ghostEmail,
      date: day, type: "Night Shift Manager", hours: 0, occurrence: 0,
      notes: "Night Shift Manager coverage", wfNotes: "Night Shift Manager coverage", mgrNotes: "",
      managerName: "Jordan Vale", managerEmail: ghostEmail, source: "night-shift-schedule", cancelled: false,
    });
    S.employees.push({
      id: ghostEmail, name: "Jordan Vale", email: ghostEmail, dept: "Management",
      title: "Night Shift Manager", status: "Active", shift: "Night",
    });
    S.settings.nightShiftDatasetUnavailable = false;
    S.settings.nightShiftDatasetRetired = true;
    await stateDbPut({ cacheDate: today(), savedAt: new Date().toISOString(), data: S });
  }, fixture.calendarDay);

  network.timeOffMode = "fail";
  const requestsBeforeReload = timeOffRequestCount(network);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const status = document.getElementById("syncStatus");
    const cover = document.getElementById("syncCover");
    return !document.getElementById("syncBtn").disabled
      && status?.dataset.state === "error"
      && !cover?.classList.contains("show");
  }, null, { timeout: 15000 });

  const state = await page.evaluate(() => ({
    legacyRecords: (S.records || []).filter((r) => /^NSM-/.test(String(r.rid || "")) || r.source === "night-shift-schedule").length,
    ghostEmployee: (S.employees || []).some((e) => e.id === "jordan.vale@example.com"),
    oldKeys: ["nightShiftDatasetUnavailable", "nightShiftDatasetRetired"].filter((key) => key in S.settings),
    pendingBackfill: S.settings.timeOffHistoryBackfillPending === true,
  }));
  expect(state.legacyRecords).toBe(0);
  expect(state.ghostEmployee).toBe(false);
  expect(state.oldKeys).toEqual([]);
  expect(state.pendingBackfill).toBe(true);

  const newRequests = network.requests.slice(requestsBeforeReload).filter((item) => item.entity === "cr714_timeoff_2s");
  expect(newRequests.length).toBeGreaterThan(0);
  expect(newRequests[0].filter).not.toContain("modifiedon ge");

  await page.locator('#nav [data-tab="dashboard"]').click();
  await expect(page.locator("#view .kpis")).toBeVisible();
  await openCalendar(page);
  const todayCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.calendarDay}"]`);
  await expect(todayCol).toContainText("Riley Night");
  await expect(todayCol).not.toContainText("Jordan Vale");
  await page.locator('#nav [data-tab="team"]').click();
  await expect(page.locator("#view")).not.toContainText("Jordan Vale");
  expect(network.requests.some((item) => item.entity === "cr714_night_shift_schedules")).toBe(false);

  network.timeOffMode = "ok";
  const requestsBeforeRecovery = timeOffRequestCount(network);
  await page.reload({ waitUntil: "domcontentloaded" });
  await waitForSync(page, network);
  const recoveryRequests = network.requests.slice(requestsBeforeRecovery).filter((item) => item.entity === "cr714_timeoff_2s");
  expect(recoveryRequests.length).toBeGreaterThan(0);
  expect(recoveryRequests[0].filter).not.toContain("modifiedon ge");
  const settingsCleared = await page.evaluate(() => S.settings.timeOffHistoryBackfillPending === undefined
    && !("nightShiftDatasetUnavailable" in S.settings)
    && !("nightShiftDatasetRetired" in S.settings));
  expect(settingsCleared).toBe(true);
  await openCalendar(page);
  const recoveredCol = page.locator(`.col-day-body[data-calendar-drop-date="${fixture.calendarDay}"]`);
  await expect(recoveredCol).toContainText("Riley Night");
  await expect(recoveredCol).not.toContainText("Jordan Vale");
  expect(errors.filter((message) => !/500|Temporary Time Off failure/.test(message))).toEqual([]);
});

test("7. the retired Night Shift Schedule page points to the Workforce calendar and loads no old schedule data", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const source = fs.readFileSync(path.join(__dirname, "..", "release", "daytona-utility-main", "NightShiftSchedule.html"), "utf8");
  expect(source).not.toMatch(/cr714_/i);
  expect(source).not.toMatch(/<script/i);
  expect(source).not.toMatch(/dynamics\.com|msal/i);

  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const externalRequests = [];
  page.on("request", (request) => {
    if (!request.url().startsWith(baseUrl)) externalRequests.push(request.url());
  });
  await page.goto(`${baseUrl}/NightShiftSchedule.html`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/retired/i);
  await expect(page.locator("main")).toContainText("Time Off");
  const link = page.getByRole("link", { name: /Workforce calendar/i });
  await expect(link).toHaveAttribute("href", "Workforce.html?tab=calendar");
  expect(externalRequests).toEqual([]);

  await stubSession(page);
  await stubWorkforceNetwork(page, baseUrl, fixture);
  await link.click();
  await expect(page).toHaveURL(`${baseUrl}/Workforce.html?tab=calendar`);
  await expect(page.locator('#nav [data-tab="calendar"]')).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".week-board")).toBeVisible();
  await expect(page.locator(".week-board")).toContainText("Riley Night");
  expect(errors).toEqual([]);
});

test("8. Attendance Email Export EML creates a multipart message with the entered fields", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const { errors } = await openWorkforce(page, baseUrl, fixture);
  await page.locator('#nav [data-tab="email"]').click();
  await expect(page.locator("#emailTo")).toBeVisible();
  const subject = `Daily attendance ${fixture.today}`;
  await page.locator("#emailTo").fill("manager@example.com");
  await page.locator("#emailSubject").fill(subject);

  const downloadPromise = page.waitForEvent("download");
  await page.locator("#emailDownload").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(`Attendance_Report_${fixture.today}.eml`);
  const downloadPath = await download.path();
  expect(downloadPath, "the .eml download completed").toBeTruthy();
  const eml = fs.readFileSync(downloadPath, "utf8");
  expect(eml).toContain("To: manager@example.com");
  expect(eml).toContain(`Subject: ${subject}`);
  expect(eml).toContain("MIME-Version: 1.0");
  expect(eml).toMatch(/Content-Type: multipart\/alternative; boundary="----Workforce\d+"/);
  expect(eml).toContain("Content-Type: text/plain; charset=UTF-8");
  expect(eml).toContain("Content-Type: text/html; charset=UTF-8");
  expect(eml.trim().endsWith("--")).toBe(true);
  expect(errors).toEqual([]);
});

test("9. dashboard, calendar, CSR tracker, and filter menus fit 390 and 320 px without horizontal page overflow", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const { errors } = await openWorkforce(page, baseUrl, fixture);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(100);
    const dashOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(dashOverflow, `dashboard overflow at ${width}px`).toBe(false);
    await page.locator('#nav [data-tab="calendar"]').click();
    await expect(page.locator(".week-board")).toBeVisible();
    const calOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(calOverflow, `calendar overflow at ${width}px`).toBe(false);
    await page.locator('#nav [data-tab="csrAttendance"]').click();
    await page.waitForTimeout(150);
    const csrOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(csrOverflow, `CSR tracker overflow at ${width}px`).toBe(false);
    await page.locator('#nav [data-tab="dashboard"]').click();
    await expect(page.locator("#view .kpis")).toBeVisible();
    await page.locator('[data-ms-toggle="dept"]').click();
    const menu = page.locator('.ms-menu[data-ms-menu="dept"]');
    await expect(menu).toHaveClass(/open/);
    const menuBox = await menu.boundingBox();
    expect(menuBox.x, `filter menu left at ${width}px`).toBeGreaterThanOrEqual(0);
    expect(menuBox.x + menuBox.width, `filter menu right at ${width}px`).toBeLessThanOrEqual(width + 1);
    const menuOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(menuOverflow, `filter menu overflow at ${width}px`).toBe(false);
    await page.keyboard.press("Escape");
  }

  await page.setViewportSize({ width: 320, height: 568 });
  await openCalendar(page);
  const trigger = page.locator('.cal-card[data-rec]').first();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const modal = page.locator("#modalHost .modal");
  await expect(modal).toBeVisible();
  const box = await modal.boundingBox();
  expect(box.width).toBeLessThanOrEqual(320);
  const modalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(modalOverflow, "modal overflow at 320px").toBe(false);
  expect(errors).toEqual([]);
});

test("10. keyboard tabs, calendar card activation, and Add record use the current anchor date", async ({ page }) => {
  const fixture = buildWorkforceFixture();
  const { errors } = await openWorkforce(page, baseUrl, fixture);
  const tabs = await page.locator("#nav [data-tab]").evaluateAll((nodes) => nodes.map((node) => node.dataset.tab));
  expect(tabs).toEqual(expect.arrayContaining(["dashboard", "calendar", "pending", "team", "csrAttendance", "email"]));

  await page.locator('#nav [data-tab="calendar"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".cal-head")).toBeVisible();
  const weekCard = page.locator(".week-board .cal-card[data-rec]").first();
  await weekCard.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('#modalHost .modal[role="dialog"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#modalHost .modal")).toHaveCount(0);
  await page.locator("#fPreset").selectOption("day");
  await expect(page.locator(".day-block")).toBeVisible();

  await page.locator("#fAnchor").fill(fixture.nextWeek);
  await page.waitForTimeout(100);
  await page.locator("#calAdd").click();
  await expect(page.locator('#modalHost .modal[role="dialog"]')).toBeVisible();
  await expect(page.locator("#mDate")).toHaveValue(fixture.nextWeek);
  await page.keyboard.press("Escape");
  await expect(page.locator("#modalHost .modal")).toHaveCount(0);
  expect(errors).toEqual([]);
});

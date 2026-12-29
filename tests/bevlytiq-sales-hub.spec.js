// BevLytiq Sales Hub: Dataverse connection regression coverage.
// Signs in with a fake MSAL session and stubs Dataverse from bevlytiq-sales-hub/mock-data*.json.
// No test touches the real tenant.

const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const H = require("./helpers/bevlytiq-session");

let server;
let baseUrl;

test.beforeAll(async () => {
  server = await H.startServer();
  baseUrl = server.url;
});
test.afterAll(async () => {
  if (server) await server.close();
});

// cr714_beveragelog shaped like the live table: the real request columns and no payload column.
function realLogRow(n, name, account, phone, rep, agreement, request, issue, extra = {}) {
  return Object.assign({
    cr714_beveragelogid: "c1000000-0000-4000-8000-" + String(n).padStart(12, "0"),
    cr714_name: name,
    cr714_accountname: account,
    cr714_contactphonenumber: phone,
    cr714_email: name.split(" ")[0].toLowerCase() + "@example.com",
    cr714_salesrepname: rep,
    cr714_agreementstatus: agreement,
    cr714_typeofrequests: request,
    cr714_fulldetaileddescriptionofissue: issue,
    cr714_etarequestnotes: null,
    cr714_equipmenttype: "",
    cr714_mostcommonitemnumbers: "",
    cr714_servicemachinetype: "",
    createdon: "2026-12-01T09:00:00Z",
    modifiedon: "2026-12-02T09:00:00Z",
    statecode: 0,
    statuscode: 1,
  }, extra);
}
function realLogFixture(rows) {
  const fixture = H.dealFixture();
  const t = fixture.tables.cr714_beveragelog;
  const col = (name, type, extra = {}) => Object.assign({ LogicalName: name, AttributeType: type, IsValidForCreate: true, IsValidForUpdate: true }, extra);
  t.attributes = [
    { LogicalName: "cr714_beveragelogid", AttributeType: "Uniqueidentifier", IsValidForCreate: false, IsValidForUpdate: false },
    col("cr714_name", "String", { MaxLength: 200 }),
    col("cr714_accountname", "String", { MaxLength: 250 }),
    col("cr714_contactphonenumber", "String", { MaxLength: 50 }),
    col("cr714_email", "String", { MaxLength: 100 }),
    col("cr714_salesrepname", "String", { MaxLength: 100 }),
    col("cr714_agreementstatus", "String", { MaxLength: 100 }),
    col("cr714_typeofrequests", "Memo", { MaxLength: 1045638 }),
    col("cr714_fulldetaileddescriptionofissue", "Memo", { MaxLength: 1045638 }),
    col("cr714_etarequestnotes", "Memo", { MaxLength: 4000 }),
    col("cr714_equipmenttype", "String", { MaxLength: 100 }),
    col("cr714_mostcommonitemnumbers", "Memo", { MaxLength: 4000 }),
    col("cr714_servicemachinetype", "String", { MaxLength: 100 }),
    col("createdon", "DateTime", { IsValidForCreate: false, IsValidForUpdate: false }),
    col("modifiedon", "DateTime", { IsValidForCreate: false, IsValidForUpdate: false }),
    col("statecode", "State", { IsValidForCreate: false, IsValidForUpdate: false }),
    col("statuscode", "Status", { IsValidForCreate: false, IsValidForUpdate: false }),
  ];
  t.rows = rows || [
    realLogRow(1, "Lindsey Griest", "Mighty Leo Productions, LLC", "310-365-3382", "Jordan Reyes", "Rental", "Service", "would like the filter changed out on the plumbed water unit"),
    realLogRow(2, "Tori Blackman", "Electrical Construction Trust Funds", "617-288-5999 Ext. 419", "Jordan Reyes", "Own", "Cancellation", "No issues, customer is cancelling the rental agreement."),
    realLogRow(3, "Katie Morey", "RXR", "212-430-2080", "Ben Johnston", "Rental", "Service", "water cooler is leaking on the third floor"),
    realLogRow(4, "Petra Zamora", "KRSD Preschool at New London", "603-526-9166", "Petra Zamora", "Rental", "Cancellation", "wants to cancel service for the coolers at this location"),
    realLogRow(5, "Omar Feld", "Ben Co", "401-555-0100", "Ben Johnston", "Rental", "ETA", "need an ETA for the new cooler install"),
  ];
  return fixture;
}

test("live: real cr714_beveragelog columns map to contact, phone, notes, agreement and request type", async ({ page }) => {
  const fixture = realLogFixture();
  const { errors } = await H.openApp(page, baseUrl, { fixture });
  await H.waitPill(page, "Dataverse live");
  await expect(page.locator("#d-main [data-warn='stage'], #d-main [data-warn='mode']")).toHaveCount(0);
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("2 deals shown");
  await page.locator("#d-main .seg").getByRole("button", { name: "List" }).click();
  const rows = page.locator("#d-main table.tbl tbody tr");
  await expect(rows).toHaveCount(2);
  const first = rows.filter({ hasText: "Mighty Leo Productions, LLC" });
  await expect(first).toContainText("Lindsey Griest");
  await expect(first).toContainText("Service");
  await expect(first).toContainText("Rental");
  const second = rows.filter({ hasText: "Electrical Construction Trust Funds" });
  await expect(second).toContainText("Tori Blackman");
  await expect(second).toContainText("Cancellation");
  await expect(second).toContainText("Sale");
  await first.click();
  await expect(page.locator("#d-main h1")).toHaveText("Mighty Leo Productions, LLC");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("Service");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("Rental, 12 months");
  await expect(page.locator("#d-main a[href='tel:3103653382']")).toContainText("310-365-3382");
  await expect(page.locator("#d-main")).toContainText("Lindsey Griest");
  await expect(page.locator("#d-main textarea[data-ed='notes']")).toHaveValue("would like the filter changed out on the plumbed water unit");
  await page.locator("#d-main .back").click();
  const typeSel = page.getByLabel("Deal type");
  await expect(typeSel.locator("option", { hasText: "Service" })).toHaveCount(1);
  await expect(typeSel.locator("option", { hasText: "Cancellation" })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("live: temporary rep filter shows rows for any rep in the log and returns to my rows", async ({ page }) => {
  const fixture = realLogFixture();
  const { errors } = await H.openApp(page, baseUrl, { fixture });
  await H.waitPill(page, "Dataverse live");
  const sel = page.locator("#desk #d-rep");
  await expect(sel).toBeVisible();
  await expect(sel).toHaveValue("");
  await expect(sel.locator("option:checked")).toHaveText("My rows");
  expect(await sel.locator("option").allTextContents()).toEqual(["My rows", "Ben Johnston (2)", "Jordan Reyes (2)", "Petra Zamora (1)"]);
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("2 deals shown");
  await sel.selectOption("benjohnston");
  await expect(page.locator("#d-main [data-warn='testrep']")).toContainText("Showing 2 beverage log rows for Ben Johnston");
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("2 deals shown");
  await page.locator("#d-main .seg").getByRole("button", { name: "List" }).click();
  await expect(page.locator("#d-main table.tbl")).toContainText("RXR");
  await expect(page.locator("#d-main table.tbl")).toContainText("Ben Co");
  await expect(page.locator("#d-main table.tbl")).not.toContainText("Mighty Leo Productions");
  await page.locator("#desk .dh .sync").click();
  const dlg = page.locator("#modal .dlg");
  await expect(dlg).toContainText("Temporary rep filter: showing rows for Ben Johnston.");
  await dlg.getByRole("button", { name: "Close" }).click();
  await page.locator("#d-main [data-warn='testrep']").getByRole("button", { name: "Show my rows" }).click();
  await expect(page.locator("#d-main [data-warn='testrep']")).toHaveCount(0);
  await expect(sel).toHaveValue("");
  await expect(page.locator("#d-main table.tbl")).toContainText("Mighty Leo Productions");
  await expect(page.locator("#d-main table.tbl")).not.toContainText("RXR");
  expect(errors).toEqual([]);
});

test("live: a manager sees All reps by default and can still narrow to one rep", async ({ page }) => {
  const fixture = realLogFixture();
  const { errors } = await H.openApp(page, baseUrl, { fixture, account: H.ACCOUNTS.dana });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  const sel = page.locator("#desk #d-rep");
  await expect(sel.locator("option:checked")).toHaveText("All reps");
  await sel.selectOption("petrazamora");
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("1 deal shown");
  await expect(page.locator("#d-main [data-warn='testrep']")).toContainText("Showing 1 beverage log row for Petra Zamora");
  await page.locator("#d-main [data-warn='testrep']").getByRole("button", { name: "Show all reps" }).click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  expect(errors).toEqual([]);
});

test("static: build tag, CSP, MSAL SRI and the three Power Query sources are wired", async () => {
  const html = fs.readFileSync(H.APP_FILE, "utf8");
  expect(html).toContain('<meta name="bevlytiq-build" content="1.0.0-dataverse-2026-12-18">');
  expect(html).toContain("Content-Security-Policy");
  expect(html).toContain("object-src 'none'");
  expect(html).toContain("base-uri 'self'");
  expect(html).toContain("frame-src https://login.microsoftonline.com");
  expect(html).toContain("connect-src 'self' https://org23279050.crm.dynamics.com https://login.microsoftonline.com https://alcdn.msauth.net");
  expect(html).toContain("https://alcdn.msauth.net/browser/2.14.2/js/msal-browser.min.js");
  expect(html).toContain('sha384-ggh+EF1aSqm+Y4yvv2n17KpurNcZTeYtUZUvhPziElsstmIEubyEB6AIVpKLuZgr');
  expect(html).toContain("afe649b6-9c70-4b1a-8592-78588284c8ee");
  expect(html).toContain("9a7c474b-f702-4ae4-a2f9-b72a1e117401");
  expect(html).toContain("const DV_ORG='https://org23279050.crm.dynamics.com';");
  expect(html).toContain("DV_ORG+'/user_impersonation'");
  expect(html).toContain("https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html");
  ["cr714_beveragelog", "cr714_employeeinformation1", "cr714_employeetable_crm_sync"].forEach((t) => expect(html).toContain(t));
  expect(html).not.toMatch(/client_secret|clientSecret|BEGIN PRIVATE KEY/i);
  expect(html).not.toContain("Jordan Reyes");
  expect(html).not.toContain("function sample(");
  expect(html).not.toContain("useSample");
  expect(html).not.toMatch(/sample data|Sample data|Demo data/i);
  expect((html.match(/<script\b/g) || []).length).toBe(1);
});

test("signed out: no sample data, the pill reads \"Not connected\" and opens sign-in from pill and Settings", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl, { signedOut: true });
  const pill = page.locator("#desk .dh .sync");
  await expect(pill).toHaveText("Not connected");
  await expect(pill).toHaveAttribute("aria-label", "Data connection: Not connected");
  await expect(pill).toHaveAttribute("title", /Not connected/);
  const banner = page.locator("#desk .banner");
  await expect(banner).toHaveCount(1);
  await expect(banner).toContainText("Not connected");
  await expect(banner.getByRole("button", { name: "Sign in to Dataverse" })).toBeVisible();
  await expect(page.locator("#desk .me")).toContainText("Not signed in");
  await expect(page.locator("#desk .me")).not.toContainText("Jordan Reyes");
  await page.locator("#desk .me").click();
  const sm = page.locator("#modal .dlg");
  await expect(sm.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(sm.getByRole("button", { name: "Sign in to Dataverse" })).toBeVisible();
  await expect(sm.getByRole("button", { name: /Restore sample data/ })).toHaveCount(0);
  await sm.getByRole("button", { name: "Close" }).click();
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("0 deals shown");
  await expect(page.locator("#d-main")).not.toContainText("Summit Ridge Engineering");
  await expect(page.locator("#d-main .oc")).toHaveCount(0);
  await expect(page.locator("#d-main")).toContainText("Drop a deal here");
  await page.locator("#desk .dh .sync").click();
  const dlg = page.locator("#modal .dlg");
  await expect(dlg.getByRole("heading", { name: "Data connection" })).toBeVisible();
  await expect(dlg).toContainText("cr714_beveragelog");
  await expect(dlg).toContainText("cr714_employeeinformation1");
  await expect(dlg).toContainText("cr714_employeetable_crm_sync");
  await expect(dlg).toContainText("Sign in to load live deals");
  await expect(dlg).not.toContainText(/sample data/i);
  await expect(dlg).toContainText("Sign-in origin");
  await expect(dlg.getByRole("button", { name: "Sign in to Dataverse" })).toBeVisible();
  await dlg.getByRole("button", { name: "Close" }).click();
  expect(errors).toEqual([]);
});

test("published origin: the full Pages app URL is the registered origin and shows no local-origin warning", async ({ page }) => {
  await H.stubMsal(page, { account: null });
  await H.stubNetwork(page, baseUrl, H.dealFixture());
  const published = "https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html";
  await page.route(published, (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: fs.readFileSync(H.APP_FILE, "utf8") }));
  await page.goto(published, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#desk .dh .sync")).toHaveText("Not connected");
  await page.locator("#desk .dh .sync").click();
  const dlg = page.locator("#modal .dlg");
  await expect(dlg.getByRole("heading", { name: "Data connection" })).toBeVisible();
  await expect(dlg).toContainText("Sign in to load live deals");
  await expect(dlg).not.toContainText(/sample data/i);
  await expect(dlg).not.toContainText("Sign-in origin");
  await dlg.getByRole("button", { name: "Close" }).click();
});

test("keyboard: Enter on the demo pill opens Data connection focused on Sign in; Escape returns focus to the pill", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl, { signedOut: true });
  const pill = page.locator("#desk .dh .sync");
  await pill.focus();
  await page.keyboard.press("Enter");
  const dlg = page.locator("#modal .dlg");
  await expect(dlg.getByRole("heading", { name: "Data connection" })).toBeVisible();
  const signBtn = dlg.getByRole("button", { name: "Sign in to Dataverse" });
  // The primary action gets focus on open: Sign in is reached with 0 Tab presses.
  await expect(signBtn).toBeFocused();
  // One Tab moves to Close inside the dialog; Shift+Tab returns to Sign in.
  await page.keyboard.press("Tab");
  await expect(dlg.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(signBtn).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#modal")).not.toHaveClass(/on/);
  await expect(pill).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(signBtn).toBeFocused();
  await page.keyboard.press("Enter");
  await H.waitPill(page, "Dataverse live");
  expect(await page.evaluate(() => window.__msalCalls.loginPopup)).toBe(1);
  expect(errors).toEqual([]);
});

test("keyboard: Tab stays inside an open dialog and wraps at both ends", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  const pill = page.locator("#desk .dh .sync");
  await pill.focus();
  await page.keyboard.press("Enter");
  const dlg = page.locator("#modal .dlg");
  await expect(dlg.getByRole("heading", { name: "Data connection" })).toBeVisible();
  const inDialog = () => page.evaluate(() => {
    const a = document.activeElement;
    const d = document.querySelector("#modal .dlg");
    return !!(a && d && d.contains(a));
  });
  const focusables = dlg.locator("button:not([disabled])");
  const n = await focusables.count();
  expect(n).toBeGreaterThan(1);
  await focusables.nth(n - 1).focus();
  await page.keyboard.press("Tab");
  await expect(focusables.first()).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(focusables.nth(n - 1)).toBeFocused();
  for (let i = 0; i < n * 3; i++) {
    await page.keyboard.press("Tab");
    expect(await inDialog()).toBe(true);
  }
  for (let i = 0; i < n * 3; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await inDialog()).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("#modal")).not.toHaveClass(/on/);
  await expect(pill).toBeFocused();
  // A dialog with inputs keeps its own fields and buttons in the Tab loop.
  await page.getByRole("button", { name: "New opportunity" }).click();
  const dlg2 = page.locator("#modal .dlg");
  await expect(dlg2.getByRole("heading", { name: "New opportunity" })).toBeVisible();
  const fields = dlg2.locator("input:not([type=checkbox]),select,textarea,button:not([disabled])");
  const n2 = await fields.count();
  await fields.nth(n2 - 1).focus();
  await page.keyboard.press("Tab");
  await expect(fields.first()).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(fields.nth(n2 - 1)).toBeFocused();
  for (let i = 0; i < n2 * 2; i++) {
    await page.keyboard.press("Tab");
    expect(await inDialog()).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("#modal")).not.toHaveClass(/on/);
  expect(errors).toEqual([]);
});

test("live: a rep auto-connects, sees only their rows, and native-only rows still load", async ({ page }) => {
  const { errors, network } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  await H.showClosed(page);
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("7 deals shown");
  await expect(page.locator("#desk .dh .flag.g")).toHaveText("Rep");
  await expect(page.locator("#desk .dh .seg[aria-label='Role']")).toHaveCount(0);
  await expect(page.locator("#d-main")).not.toContainText("Bayside Pediatric Group");
  expect(network.apiLog.every((x) => x.auth === "Bearer present")).toBe(true);
  expect(network.apiLog.some((x) => /EntityDefinitions\(LogicalName='cr714_beveragelog'\)/.test(x.path))).toBe(true);
  expect(network.apiLog.some((x) => /EntityDefinitions\(LogicalName='cr714_employeeinformation1'\)/.test(x.path))).toBe(true);
  expect(network.apiLog.some((x) => /EntityDefinitions\(LogicalName='cr714_employeetable_crm_sync'\)/.test(x.path))).toBe(true);

  await page.locator("#d-main .seg").getByRole("button", { name: "List" }).click();
  await expect(page.locator("#d-main table.tbl")).toContainText("Ridgeline Logistics");
  await page.locator("#d-main table.tbl tbody tr", { hasText: "Ridgeline Logistics" }).click();
  await expect(page.locator("#d-main h1")).toHaveText("Ridgeline Logistics");
  await expect(page.locator("#d-main")).toContainText("Driver lounge and dock office.");
  await page.getByRole("tab", { name: "Quote" }).click();
  await expect(page.locator("#d-main table.qt").first()).toContainText("Keurig K3500");
  await expect(page.locator("#d-main table.qt").first()).toContainText("Oasis Atlantis Cooler");

  await page.locator("#desk .dh .sync").click();
  const dlg = page.locator("#modal .dlg");
  await expect(dlg).toContainText("Signed in as Jordan Reyes");
  await expect(dlg).toContainText("Role: Rep");
  await expect(dlg).toContainText("Showing only rows assigned to you");
  await expect(dlg).toContainText("cr714_beveragelogs");
  await expect(dlg).toContainText("9 rows");
  await expect(dlg).toContainText("5 rows");
  await expect(dlg).toContainText("3 rows");
  await expect(dlg).toContainText("deal mode");
  await dlg.getByRole("button", { name: "Close" }).click();
  expect(errors).toEqual([]);
});

test("live: a supervisor flag alone gives the Manager role", async ({ page }) => {
  const fixture = H.dealFixture();
  const t = fixture.tables.cr714_employeeinformation1;
  const marcus = t.rows.find((r) => r.cr714_emailaddress === "marcus.bell@example.com");
  marcus.cr714_supervisorflag = true;
  const account = { name: "Marcus Bell", username: "marcus.bell@example.com", homeAccountId: "mock.marcus", localAccountId: "mock-marcus", tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401", environment: "login.windows.net" };
  const { errors } = await H.openApp(page, baseUrl, { fixture, account });
  await H.waitPill(page, "Dataverse live");
  await expect(page.locator("#desk .dh .flag.g")).toHaveText("Manager");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("7 deals shown");
  await H.showClosed(page);
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("9 deals shown");
  expect(errors).toEqual([]);
});

test("live: a manager sees every row and gets the Manager role from the employee table", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl, { account: H.ACCOUNTS.dana });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("7 deals shown");
  await H.showClosed(page);
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("9 deals shown");
  await expect(page.locator("#desk .dh .flag.g")).toHaveText("Manager");
  await expect(page.locator("#d-main")).toContainText("Bayside Pediatric Group");
  await page.locator("#desk .dh .sync").click();
  const dlg = page.locator("#modal .dlg");
  await expect(dlg).toContainText("Signed in as Dana Whitfield");
  await expect(dlg).toContainText("Role: Manager");
  await expect(dlg).toContainText("Showing all beverage log rows");
  await dlg.getByRole("button", { name: "Close" }).click();
  expect(errors).toEqual([]);
});

test("live: editing notes sends a PATCH with the payload and mapped native columns only", async ({ page }) => {
  const { errors, network } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Pinpoint Global Communications");
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await notes.fill("Updated from Playwright. Customer wants a second cooler.");
  await notes.blur();
  const w = await H.waitWrite(network, (x) => x.method === "PATCH" && x.entitySet === "cr714_beveragelogs");
  expect(w.id).toBe("b1000000-0000-4000-8000-000000000001");
  expect(w.url).toContain("cr714_beveragelogs(b1000000-0000-4000-8000-000000000001)");
  const pl = JSON.parse(w.body.cr714_payload);
  expect(pl.notes).toBe("Updated from Playwright. Customer wants a second cooler.");
  expect(pl.tasks.map((t) => t.title)).toContain("Confirm cooler placement with Renee");
  expect(w.body.cr714_notes).toBe("Updated from Playwright. Customer wants a second cooler.");
  expect(w.body.cr714_accountname).toBe("Pinpoint Global Communications");
  expect(w.body.cr714_repname).toBe("Jordan Reyes");
  expect(w.body.cr714_stage).toBe(100000001);
  expect(w.body.cr714_mode).toBe(100000000);
  expect(w.body.cr714_type).toBe(100000000);
  expect(w.body.cr714_termmonths).toBe(12);
  expect(w.body.cr714_equipment).toContain("Keurig K3500 x2");
  ["cr714_beveragelogid", "createdon", "modifiedon", "statecode", "statuscode", "cr714_secret_note", "cr714_locked"].forEach((k) => expect(w.body[k]).toBeUndefined());
  expect(errors).toEqual([]);
});

test("live: submitting a clean quote moves it to Sent for E-Sign and PATCHes the option set code", async ({ page }) => {
  const { errors, network } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Pinpoint Global Communications");
  await page.getByRole("button", { name: "Submit and send" }).click();
  const w = await H.waitWrite(network, (x) => x.method === "PATCH" && x.body.cr714_stage === 100000003);
  const pl = JSON.parse(w.body.cr714_payload);
  expect(pl.stage).toBe("Sent for E-Sign");
  expect(pl.history[pl.history.length - 1].text).toContain("sent for e-sign");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("E-Sign");
  await expect(page.locator("#d-main [data-outbox]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("live: a new opportunity is created with POST, then later saves PATCH the new record id", async ({ page }) => {
  const { errors, network } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await page.getByRole("button", { name: "New opportunity" }).click();
  await page.locator("#mx-acct").fill("Acme Test Co");
  await page.locator("#mx-ct").fill("Tina Tester");
  await page.locator("#mx-ph").fill("603-555-0199");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const post = await H.waitWrite(network, (x) => x.method === "POST" && x.entitySet === "cr714_beveragelogs");
  expect(post.url).toContain("/cr714_beveragelogs");
  expect(post.body.cr714_accountname).toBe("Acme Test Co");
  expect(post.body.cr714_contactname).toBe("Tina Tester");
  expect(post.body.cr714_repname).toBe("Jordan Reyes");
  expect(post.body.cr714_stage).toBe(100000001);
  const pl = JSON.parse(post.body.cr714_payload);
  expect(pl.id).toMatch(/^OPP-26-\d+$/);
  expect(pl.f.contactName).toBe("Tina Tester");
  expect(pl.f.branchManager).toBeUndefined();
  expect(pl.owner).toBe("Jordan Reyes");
  await expect(page.locator("#d-main h1")).toHaveText("Acme Test Co");

  await page.locator("#d-main .nx").getByRole("button", { name: "Add equipment" }).click();
  await page.locator('#modal [data-act="pick"][data-v="KEUK3500S"]').click();
  const patch = await H.waitWrite(network, (x) => x.method === "PATCH" && x.id === post.id);
  expect(patch.url).toContain(`cr714_beveragelogs(${post.id})`);
  const pl2 = JSON.parse(patch.body.cr714_payload);
  expect(pl2.equipment[0].sku).toBe("KEUK3500S");
  await expect(page.locator("#d-main [data-outbox]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("live: a rejected save waits in the outbox and Retry sends it again", async ({ page }) => {
  const { errors, network } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  network.writeFail = true;
  network.failMessage = "Simulated rejection for the outbox test";
  await H.openDeal(page, "Harborview Dental Partners");
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await notes.fill("Queued note while Dataverse rejects writes");
  await notes.blur();
  const banner = page.locator("#d-main [data-outbox]");
  await expect(banner).toBeVisible({ timeout: 10000 });
  await expect(banner).toContainText("1 save waiting");
  await expect(banner).toContainText("Simulated rejection for the outbox test");
  expect(network.writes.some((w) => !w.ok)).toBe(true);
  network.writeFail = false;
  await banner.getByRole("button", { name: "Retry" }).click();
  await expect(banner).toHaveCount(0, { timeout: 10000 });
  const ok = network.writes.find((w) => w.ok && w.method === "PATCH");
  expect(ok.id).toBe("b1000000-0000-4000-8000-000000000003");
  expect(JSON.parse(ok.body.cr714_payload).notes).toBe("Queued note while Dataverse rejects writes");
  expect(errors).toEqual([]);
});

test("log mode: activity rows group by account into history, follow-ups become tasks, and saves PATCH the latest row", async ({ page }) => {
  const { errors, network } = await H.openApp(page, baseUrl, { fixture: H.logFixture() });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("2 deals shown");
  await expect(page.locator("#d-main")).not.toContainText("Initech");
  await expect(page.locator("#d-main [data-warn='payload']")).toContainText("No app payload column");
  await H.openDeal(page, "Acme Spring Water Co");
  await expect(page.locator("#d-main")).toContainText("Spoke with Renee about K3500 pricing");
  await expect(page.locator("#d-main")).toContainText("Emailed revised quote");
  const taskRow = page.locator("#d-main .mv", { hasText: "Send revised quote" });
  await expect(taskRow).toContainText("Follow-up");
  await expect(taskRow.locator(".due")).toBeVisible();
  await page.locator("#desk .dh .sync").click();
  await expect(page.locator("#modal .dlg")).toContainText("log mode");
  await expect(page.locator("#modal .dlg")).toContainText("7 rows");
  await page.locator("#modal .dlg").getByRole("button", { name: "Close" }).click();
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await notes.fill("Group note from Playwright");
  await notes.blur();
  const w = await H.waitWrite(network, (x) => x.method === "PATCH");
  expect(w.id).toBe("c1000000-0000-4000-8000-000000000003");
  expect(w.body.cr714_accountname).toBe("Acme Spring Water Co");
  expect(w.body.cr714_stage).toBe(100000001);
  expect(w.body.cr714_secret_note).toBeUndefined();
  expect(w.body.cr714_notetext).toBeUndefined();
  await expect(page.locator("#d-main")).toContainText("Group note from Playwright");
  expect(errors).toEqual([]);
});

test("live: a missing sync table is a warning, not a failure", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl, { missing: ["cr714_employeetable_crm_sync"] });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  await H.showClosed(page);
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("7 deals shown");
  const warn = page.locator("#d-main [data-warn='sync']");
  await expect(warn).toContainText("cr714_employeetable_crm_sync");
  await expect(warn).toContainText("was not found in Dataverse");
  expect(errors).toEqual([]);
});

test("live: without metadata access the app falls back to candidate entity sets, follows nextLink, and saves payload only", async ({ page }) => {
  const { errors, network } = await H.openApp(page, baseUrl, { metadataDenied: true, paginate: true });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  await H.showClosed(page);
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("7 deals shown");
  await expect(page.locator("#d-main")).not.toContainText("Bayside Pediatric Group");
  expect(network.apiLog.some((x) => x.method === "GET" && x.path.includes("/cr714_beveragelogs") && x.path.includes("skiptoken"))).toBe(true);
  expect(network.apiLog.some((x) => x.method === "GET" && x.path.includes("/cr714_beveragelogs?$top=1"))).toBe(true);
  await H.openDeal(page, "NYC Health + Hospitals");
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await notes.fill("Metadata-less note");
  await notes.blur();
  const w = await H.waitWrite(network, (x) => x.method === "PATCH");
  expect(Object.keys(w.body)).toEqual(["cr714_payload"]);
  expect(JSON.parse(w.body.cr714_payload).notes).toBe("Metadata-less note");
  await page.locator("#desk .dh .sync").click();
  await expect(page.locator("#modal .dlg")).toContainText("cr714_beveragelogs");
  await page.locator("#modal .dlg").getByRole("button", { name: "Close" }).click();
  expect(errors).toEqual([]);
});

test("live: attribute metadata uses valid Dataverse queries and merges String MaxLength from the subtype cast", async ({ page }) => {
  const fixture = H.dealFixture();
  const t = fixture.tables.cr714_beveragelog;
  const payload = t.attributes.find((a) => a.LogicalName === "cr714_payload");
  payload.AttributeType = "String";
  payload.MaxLength = 200;
  const { errors, network } = await H.openApp(page, baseUrl, { fixture });
  await H.waitPill(page, "Dataverse live");
  await expect(page.locator("#d-main [data-warn='payload']")).toContainText("No app payload column");
  const attrCalls = network.apiLog.filter((x) => x.path.includes("/Attributes"));
  const baseCalls = attrCalls.filter((x) => /\/Attributes\?/.test(x.path));
  expect(baseCalls.length).toBeGreaterThan(0);
  baseCalls.forEach((x) => expect(x.path).not.toMatch(/MaxLength|OptionSet|Format|DateTimeBehavior/));
  expect(attrCalls.some((x) => x.path.includes("Microsoft.Dynamics.CRM.StringAttributeMetadata"))).toBe(true);
  expect(attrCalls.some((x) => x.path.includes("Microsoft.Dynamics.CRM.MemoAttributeMetadata"))).toBe(true);
  expect(attrCalls.some((x) => x.path.includes("Microsoft.Dynamics.CRM.PicklistAttributeMetadata"))).toBe(true);
  expect(errors).toEqual([]);
});

test("live: beverage log rows whose GUIDs share the last 12 digits stay separate deals", async ({ page }) => {
  const fixture = H.dealFixture();
  const rows = fixture.tables.cr714_beveragelog.rows;
  rows[0].cr714_beveragelogid = "3a74cf1f-05fb-f111-a2d0-7c1e527d4643";
  rows[1].cr714_beveragelogid = "7774cf1f-05fb-f111-a2d0-7c1e527d4643";
  const { errors } = await H.openApp(page, baseUrl, { fixture });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  await expect(page.locator("#d-main")).toContainText("Pinpoint Global Communications");
  await expect(page.locator("#d-main")).toContainText("NYC Health + Hospitals");
  expect(errors).toEqual([]);
});

test("overlay: a table without a payload column keeps notes, an edited price and a new task across reload", async ({ page }) => {
  const fixture = H.dealFixture();
  const t = fixture.tables.cr714_beveragelog;
  t.attributes = t.attributes.filter((a) => a.LogicalName !== "cr714_payload");
  t.rows.forEach((r) => { delete r.cr714_payload; });
  const { errors, network } = await H.openApp(page, baseUrl, { fixture });
  await H.waitPill(page, "Dataverse live");
  await expect(page.locator("#d-main [data-warn='payload']")).toContainText("overlay");
  await H.openDeal(page, "Pinpoint Global Communications");
  const okPatches = () => network.writes.filter((w) => w.method === "PATCH" && w.ok).length;
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await notes.fill("Overlay note survives reload");
  await notes.blur();
  await expect.poll(okPatches, { timeout: 10000 }).toBeGreaterThanOrEqual(1);
  await page.locator('#d-main [data-act="addTask"]').first().click();
  await page.locator("#mx-tt").fill("Overlay task A");
  await page.locator("#modal").getByRole("button", { name: "Add task" }).click();
  await expect.poll(okPatches, { timeout: 10000 }).toBeGreaterThanOrEqual(2);
  await page.getByRole("tab", { name: "Quote" }).click();
  const price = page.locator('#d-main table.qt input[data-ed$=".price"]').first();
  await price.fill("41");
  await price.blur();
  await expect.poll(okPatches, { timeout: 10000 }).toBeGreaterThanOrEqual(3);
  const lastBody = network.writes.filter((w) => w.method === "PATCH" && w.ok).pop().body;
  expect(lastBody.cr714_payload).toBeUndefined();
  expect(lastBody.cr714_notes).toBe("Overlay note survives reload");

  await page.reload({ waitUntil: "domcontentloaded" });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Pinpoint Global Communications");
  await expect(page.locator('#d-main textarea[data-ed="notes"]')).toHaveValue("Overlay note survives reload");
  await expect(page.locator("#d-main")).toContainText("Overlay task A");
  await page.getByRole("tab", { name: "Quote" }).click();
  await expect(page.locator('#d-main table.qt input[data-ed$=".price"]').first()).toHaveValue("41");
  expect(errors).toEqual([]);
});

test("overlay: log mode without a payload column keeps notes across reload", async ({ page }) => {
  const { errors, network } = await H.openApp(page, baseUrl, { fixture: H.logFixture() });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Acme Spring Water Co");
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await notes.fill("Log overlay note survives reload");
  await notes.blur();
  await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok);
  await page.reload({ waitUntil: "domcontentloaded" });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Acme Spring Water Co");
  await expect(page.locator('#d-main textarea[data-ed="notes"]')).toHaveValue("Log overlay note survives reload");
  expect(errors).toEqual([]);
});

test("unknown stage labels are mapped to the nearest app stage and listed in a note", async ({ page }) => {
  const fixture = H.dealFixture();
  const t = fixture.tables.cr714_beveragelog;
  const p1 = JSON.parse(t.rows[0].cr714_payload);
  p1.stage = "Quote in Progress";
  t.rows[0].cr714_payload = JSON.stringify(p1);
  const p2 = JSON.parse(t.rows[1].cr714_payload);
  p2.stage = "6 - Contract Sent";
  t.rows[1].cr714_payload = JSON.stringify(p2);
  const p3 = JSON.parse(t.rows[2].cr714_payload);
  p3.stage = "Stage 7 - On Hold";
  t.rows[2].cr714_payload = JSON.stringify(p3);
  const { errors } = await H.openApp(page, baseUrl, { fixture });
  await H.waitPill(page, "Dataverse live");
  const warn = page.locator("#d-main [data-warn='stage']");
  await expect(warn).toContainText("Stage 7 - On Hold");
  await expect(warn).toContainText("mapped to Lead");
  await expect(warn).not.toContainText("Quote in Progress");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  await H.openDeal(page, "Pinpoint Global Communications");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("Quoting");
  await H.openDeal(page, "NYC Health + Hospitals");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("E-Sign");
  expect(errors).toEqual([]);
});

test("sign out clears the live cache, the outbox and the overlay, and leaves no sample data", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await page.locator("#desk .dh .sync").click();
  await page.locator("#modal .dlg").getByRole("button", { name: "Sign out" }).click();
  await H.waitPill(page, "Not connected");
  const keys = await page.evaluate(() => [
    localStorage.getItem("bevlytiq-sales-hub-live-v1"),
    localStorage.getItem("bevlytiq-sales-hub-outbox-v1"),
    localStorage.getItem("bevlytiq-sales-hub-overlay-v1"),
    localStorage.getItem("bevlytiq-sales-hub-v1"),
  ]);
  expect(keys).toEqual([null, null, null, null]);
  expect(await page.evaluate(() => window.__msalCalls.logoutPopup)).toBe(1);
  await expect(page.locator("#desk .banner")).toContainText("Not connected");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("0 deals shown");
  await expect(page.locator("#d-main")).not.toContainText("Summit Ridge Engineering");
  await expect(page.locator("#d-main")).not.toContainText("Pinpoint Global Communications");
  expect(errors).toEqual([]);
});

test("stale copy: an expired session shows the last synced copy, queues an edit, and flushes it after sign-in", async ({ page }) => {
  const { errors, network } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  await page.evaluate(() => sessionStorage.setItem("__mockSilentFail", "1"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await H.waitPill(page, "Last synced copy");
  await expect(page.locator("#desk .banner").first()).toContainText("Last synced copy");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  await H.showClosed(page);
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("7 deals shown");
  await H.openDeal(page, "Pinpoint Global Communications");
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await notes.fill("Stale edit made offline");
  await notes.blur();
  const ob = page.locator("#d-main [data-outbox]");
  await expect(ob).toContainText("1 save waiting");
  expect(network.writes.length).toBe(0);
  await page.locator("#desk .banner").getByRole("button", { name: "Sign in again" }).click();
  await H.waitPill(page, "Dataverse live");
  const w = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok);
  expect(w.id).toBe("b1000000-0000-4000-8000-000000000001");
  expect(JSON.parse(w.body.cr714_payload).notes).toBe("Stale edit made offline");
  await expect(ob).toHaveCount(0, { timeout: 10000 });
  await expect(page.locator("#d-main")).toContainText("Stale edit made offline");
  expect(errors).toEqual([]);
});

test("a signed-in user who is not in the employee table still loads live rows with a scope note", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl, { account: H.ACCOUNTS.stranger });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("7 deals shown");
  await H.showClosed(page);
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("9 deals shown");
  const warn = page.locator("#d-main [data-warn='scope']");
  await expect(warn).toContainText("was not found in cr714_employeeinformation1");
  await expect(page.locator("#desk .dh .flag.g")).toHaveText("Rep");
  expect(errors).toEqual([]);
});

test("live: HTML in an account name is shown as text, not run", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  const payload = '<img src=x onerror="window.__xss=1">';
  await page.getByRole("button", { name: "New opportunity" }).click();
  await page.locator("#mx-acct").fill(payload);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.locator("#d-main h1")).toHaveText(payload);
  expect(await page.locator("#d-main h1 img").count()).toBe(0);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  expect(errors).toEqual([]);
});

test("mobile 390 px: signed-out banner, connection dialog, sign-in and pipeline fit without sideways scroll", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl, { signedOut: true, viewport: { width: 390, height: 844 } });
  const pill = page.locator("#mob .mtop .sync");
  await expect(pill).toBeVisible();
  await expect(pill).toHaveAttribute("aria-label", "Data connection: Not connected");
  await expect(pill).toHaveText("Not connected");
  const banner = page.locator("#mob .banner");
  await expect(banner).toHaveCount(1);
  await expect(banner).toContainText("Not connected");
  await expect(page.locator("#mob .mbody")).toContainText(/Good (morning|afternoon|evening)/);
  await expect(page.locator("#mob .mbody")).not.toContainText("Jordan");
  await expect(page.locator("#mob .mcard")).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await pill.click();
  const dlg = page.locator("#modal .dlg");
  await expect(dlg.getByRole("heading", { name: "Data connection" })).toBeVisible();
  await expect(dlg.getByRole("button", { name: "Sign in to Dataverse" })).toBeVisible();
  await dlg.getByRole("button", { name: "Sign in to Dataverse" }).click();
  await H.waitPill(page, "Dataverse live");
  await expect(page.locator("#mob .mbody")).toContainText(/Good (morning|afternoon|evening), Jordan/);
  await expect(page.locator("#mob .mbody")).not.toContainText(/sample data/i);
  // Command palette (Ctrl+K) on a phone has only a search input: focus still moves in.
  await pill.focus();
  await page.keyboard.press("Control+K");
  await expect(page.locator("#pal-q")).toBeFocused();
  await expect(page.locator("#pal-l button").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#modal")).not.toHaveClass(/on/);
  await expect(pill).toBeFocused();
  await page.locator("#mob nav.mtab").getByRole("button", { name: /Pipeline/ }).click();
  await expect(page.locator("#mob .mcard")).toHaveCount(5);
  const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow2).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test("axe smoke on the signed-out page: no serious or critical WCAG A/AA violations", async ({ page }) => {
  await H.openApp(page, baseUrl, { signedOut: true });
  const axeSource = fs.readFileSync(path.join(__dirname, "..", "node_modules", "axe-core", "axe.min.js"), "utf8");
  await page.addScriptTag({ content: axeSource });
  const result = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help }));
  });
  const bad = result.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad).toEqual([]);
});

test("keyboard: Enter in a single-line dialog field runs the primary action", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await page.getByRole("button", { name: "New opportunity" }).click();
  await page.locator("#mx-acct").fill("Enter Deal Co");
  await page.locator("#mx-acct").press("Enter");
  await expect(page.locator("#modal")).not.toHaveClass(/on/);
  await expect(page.locator("#d-main h1")).toHaveText("Enter Deal Co");
  await H.navButton(page, "Today").click();
  await page.locator("#d-main").getByRole("button", { name: "Add task" }).first().click();
  await page.locator("#mx-tt").fill("Enter task probe");
  await page.locator("#mx-tt").press("Enter");
  await expect(page.locator("#modal")).not.toHaveClass(/on/);
  await expect(page.locator("#d-main")).toContainText("Enter task probe");
  expect(errors).toEqual([]);
});

test("mobile: Add consumable clamps negative price and minimum to 0", async ({ page }) => {
  const { network } = await H.openApp(page, baseUrl, { viewport: { width: 390, height: 844 } });
  await H.waitPill(page, "Dataverse live");
  await page.locator("#mob nav.mtab").getByRole("button", { name: /Pipeline/ }).click();
  await page.locator("#mob .mcard", { hasText: "NYC Health + Hospitals" }).click();
  await page.locator('#mob [data-act="addPr"]').first().click();
  await page.locator("#mx-pd").fill("Neg probe");
  await page.locator("#mx-pu").fill("-5");
  await page.locator("#mx-pm").fill("-100");
  await page.locator("#modal .dlg").getByRole("button", { name: "Add", exact: true }).click();
  const w = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok && String(x.body.cr714_payload || "").includes("Neg probe"));
  const stored = JSON.parse(w.body.cr714_payload).pricing.find((p) => p.desc === "Neg probe");
  expect(stored).toBeTruthy();
  expect(stored.unitPrice).toBe(0);
  expect(stored.minMonthly).toBe(0);
  const row = page.locator("#mob .ml", { hasText: "Neg probe" });
  await expect(row).toContainText("$0.00 each");
  await expect(row).toContainText("$0.00/mo min");
});

test("mobile axe and headings: no serious violations, main landmark, one h1 per screen, ordered headings", async ({ page }) => {
  await H.openApp(page, baseUrl, { viewport: { width: 390, height: 844 } });
  await H.waitPill(page, "Dataverse live");
  const axeSource = fs.readFileSync(path.join(__dirname, "..", "node_modules", "axe-core", "axe.min.js"), "utf8");
  await page.addScriptTag({ content: axeSource });
  const audit = async () =>
    page.evaluate(async () => {
      const best = await window.axe.run(document, { runOnly: { type: "rule", values: ["label-content-name-mismatch", "heading-order", "landmark-one-main"] } });
      const wcag = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
      const heads = Array.from(document.querySelectorAll("#mob h1, #mob h2, #mob h3, #mob h4, #mob h5, #mob h6"))
        .filter((h) => h.getBoundingClientRect().height > 0)
        .map((h) => Number(h.getAttribute("aria-level") || h.tagName.slice(1)));
      return {
        best: best.violations.map((v) => v.id),
        wcag: wcag.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id),
        heads,
      };
    });
  await expect(page.locator("#mob .mtop .av")).toHaveAttribute("aria-label", "JR, Settings");
  let res = await audit();
  expect(res.best).toEqual([]);
  expect(res.wcag).toEqual([]);
  expect(res.heads.filter((n) => n === 1)).toHaveLength(1);
  expect(res.heads[0]).toBe(1);
  expect(res.heads).toEqual([...res.heads].sort((a, b) => a - b));
  await expect(page.locator("#mob main.mbody")).toHaveCount(1);
  await page.locator("#mob nav.mtab").getByRole("button", { name: /Pipeline/ }).click();
  await page.locator("#mob .mcard").first().click();
  res = await audit();
  expect(res.best).toEqual([]);
  expect(res.wcag).toEqual([]);
  expect(res.heads.filter((n) => n === 1)).toHaveLength(1);
  expect(res.heads[0]).toBe(1);
  expect(res.heads).toEqual([...res.heads].sort((a, b) => a - b));
});

test("desktop headings: each main screen has one h1 and no skipped heading level", async ({ page }) => {
  await H.openApp(page, baseUrl, { viewport: { width: 1440, height: 900 } });
  await H.waitPill(page, "Dataverse live");
  const axeSource = fs.readFileSync(path.join(__dirname, "..", "node_modules", "axe-core", "axe.min.js"), "utf8");
  await page.addScriptTag({ content: axeSource });
  for (const name of ["Today", "Pipeline", "Accounts", "Approvals", "Price book"]) {
    await H.navButton(page, name).click();
    const res = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: { type: "rule", values: ["heading-order"] } });
      const heads = Array.from(document.querySelectorAll("#desk h1, #desk h2, #desk h3, #desk h4, #desk h5, #desk h6"))
        .filter((h) => h.getBoundingClientRect().height > 0)
        .map((h) => Number(h.getAttribute("aria-level") || h.tagName.slice(1)));
      return { bad: r.violations.map((v) => v.id), heads };
    });
    expect(res.bad).toEqual([]);
    expect(res.heads.filter((n) => n === 1)).toHaveLength(1);
    expect(res.heads).toEqual([...res.heads].sort((a, b) => a - b));
  }
});

test("signed-out pill: desktop and phone show \"Not connected\", and the phone pill shows the live state", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl, { signedOut: true, viewport: { width: 1440, height: 900 } });
  const deskPill = page.locator("#desk .dh .sync");
  await expect(deskPill).toBeVisible();
  await expect(deskPill).toHaveText("Not connected");
  await expect(deskPill).toHaveAttribute("aria-label", "Data connection: Not connected");
  await expect(deskPill).toHaveAttribute("title", /Not connected/);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobPill = page.locator("#mob .mtop .sync");
  await expect(mobPill).toBeVisible();
  await expect(mobPill).toHaveText("Not connected");
  await expect(mobPill).toHaveAttribute("aria-label", "Data connection: Not connected");
  await mobPill.click();
  await page.locator("#modal .dlg").getByRole("button", { name: "Sign in to Dataverse" }).click();
  await expect(mobPill).toHaveText("Dataverse live");
  await expect(mobPill).toHaveAttribute("aria-label", "Data connection: Dataverse live");
  expect(errors).toEqual([]);
});

test("mobile touch targets: phone views and sheets are at least 44 x 44 px", async ({ page }) => {
  const measure = (root) =>
    page.evaluate((root) => {
      const out = [];
      for (const el of document.querySelectorAll(`${root} button, ${root} a[href], ${root} input, ${root} select, ${root} textarea`)) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.bottom <= 0 || r.top >= window.innerHeight) continue;
        const label = (el.getAttribute("aria-label") || el.textContent || el.id || "").trim().replace(/\s+/g, " ").slice(0, 40);
        out.push({ label, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 });
      }
      return out;
    }, root);
  const check = async (where, root) => {
    const items = await measure(root);
    expect(items.length, where).toBeGreaterThan(0);
    const small = items.filter((x) => x.w < 44 || x.h < 44);
    expect(small, `${where}: controls under 44 x 44 px: ${JSON.stringify(small)}`).toEqual([]);
    if (root === "#mob") {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${where}: sideways scroll`).toBeLessThanOrEqual(1);
    }
  };
  const { errors } = await H.openApp(page, baseUrl, { viewport: { width: 390, height: 844 } });
  await H.waitPill(page, "Dataverse live");
  await check("Today", "#mob");
  await page.locator('#mob .mtop .av[data-act="settings"]').click();
  await page.locator("#modal .dlg h2", { hasText: "Settings" }).waitFor();
  await check("Settings sheet", "#modal .dlg");
  await page.keyboard.press("Escape");
  await page.locator("#mob nav.mtab [data-act='quick']").click();
  await page.locator("#modal .dlg h2", { hasText: "Quick add" }).waitFor();
  await check("Quick add sheet", "#modal .dlg");
  await page.locator('#modal .dlg button[data-act="newOpp"]').click();
  await page.locator("#modal .dlg h2", { hasText: "New opportunity" }).waitFor();
  await check("New opportunity sheet", "#modal .dlg");
  const mxq = page.locator("#mx-q");
  const mxqBox = await mxq.boundingBox();
  expect(Math.round(mxqBox.width), "#mx-q is at least 44 px wide").toBeGreaterThanOrEqual(44);
  expect(Math.round(mxqBox.height), "#mx-q is at least 44 px high").toBeGreaterThanOrEqual(44);
  const mxqRow = await page.locator("#modal .dlg .chk").first().boundingBox();
  expect(Math.round(mxqRow.height), "checkbox label row is at least 44 px high").toBeGreaterThanOrEqual(44);
  await page.locator("#modal .dlg .chk").click();
  await expect(mxq).not.toBeChecked();
  await page.locator("#modal .dlg .chk").click();
  await expect(mxq).toBeChecked();
  await page.keyboard.press("Escape");
  await page.locator("#mob nav.mtab").getByRole("button", { name: /Pipeline/ }).click();
  await check("Pipeline", "#mob");
  await page.locator("#mob .mcard").first().click();
  await page.locator("#mob .mhero").waitFor();
  await check("Deal", "#mob");
  await page.locator("#mob .mq").getByRole("button", { name: /More/ }).click();
  await page.locator("#modal .dlg").waitFor();
  await check("Deal More sheet", "#modal .dlg");
  await page.locator('#modal .dlg button[data-act="lost"]').click();
  await page.locator("#modal .dlg h2", { hasText: "Mark as lost" }).waitFor();
  await check("Mark as lost sheet", "#modal .dlg");
  const mxlw = page.locator("#mx-lw");
  const mxlwBox = await mxlw.boundingBox();
  expect(Math.round(mxlwBox.width), "#mx-lw is at least 44 px wide").toBeGreaterThanOrEqual(44);
  expect(Math.round(mxlwBox.height), "#mx-lw is at least 44 px high").toBeGreaterThanOrEqual(44);
  const mxlwRow = await page.locator("#modal .dlg .chk").first().boundingBox();
  expect(Math.round(mxlwRow.height), "Mark as lost label row is at least 44 px high").toBeGreaterThanOrEqual(44);
  await page.locator("#modal .dlg .chk").click();
  await expect(mxlw).not.toBeChecked();
  await page.locator("#modal .dlg .chk").click();
  await expect(mxlw).toBeChecked();
  await page.keyboard.press("Escape");
  await page.locator("#mob .mq").getByRole("button", { name: /More/ }).click();
  await page.locator('#modal .dlg button[data-act="mdetails"]').click();
  await page.locator("#modal .dlg h2", { hasText: "Edit details" }).waitFor();
  await check("Edit details sheet", "#modal .dlg");
  await page.keyboard.press("Escape");
  await page.locator("#mob .mtop .mb").click();
  await page.locator("#mob nav.mtab").getByRole("button", { name: /Accounts/ }).click();
  await check("Accounts", "#mob");
  await page.locator("#mob .mcard").first().click();
  await page.locator("#mob .mtop .mb").waitFor();
  await check("Account detail", "#mob");
  await page.locator("#mob .mtop .mb").click();
  await page.locator("#mob nav.mtab").getByRole("button", { name: /Approvals/ }).click();
  await check("Approvals", "#mob");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator("#mob nav.mtab").getByRole("button", { name: /Pipeline/ }).click();
  await check("Pipeline 320", "#mob");
  await page.locator("#mob .mcard").first().click();
  await page.locator("#mob .mhero").waitFor();
  await check("Deal 320", "#mob");
  expect(errors).toEqual([]);
});

test("live: editing a deal never writes back unchanged new columns (Own, long issue, empty request type, raw items)", async ({ page }) => {
  const longIssue = "Detailed issue note for the customer. ".repeat(140) + "TAIL-ISSUE-MARKER";
  expect(longIssue.length).toBeGreaterThan(4000);
  const row = realLogRow(1, "Tori Blackman", "Mighty Leo Productions, LLC", "310-365-3382", "Jordan Reyes", "Own", "", longIssue, {
    cr714_mostcommonitemnumbers: "WBCRBPD1SHS;",
    cr714_equipmenttype: "Water Cooler",
    cr714_servicemachinetype: "Not Plumbed",
  });
  const { errors, network } = await H.openApp(page, baseUrl, { fixture: realLogFixture([row]) });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Mighty Leo Productions, LLC");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("Sale");

  // Unrelated edit: change the start date. None of the new mapped columns changed in the app.
  await page.getByRole("tab", { name: "Agreement" }).click();
  const start = page.locator('#d-main [data-ed="f.startDate"]');
  await start.fill("2027-01-15");
  await start.blur();
  const w1 = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok);
  expect(w1.id).toBe("c1000000-0000-4000-8000-000000000001");
  expect(w1.body.cr714_accountname).toBe("Mighty Leo Productions, LLC");
  expect(w1.body.cr714_salesrepname).toBe("Jordan Reyes");
  for (const k of ["cr714_agreementstatus", "cr714_fulldetaileddescriptionofissue", "cr714_typeofrequests", "cr714_mostcommonitemnumbers", "cr714_name", "cr714_contactphonenumber"]) {
    expect(w1.body[k], k + " must not be overwritten when unchanged").toBeUndefined();
  }

  // Explicit edit: new notes are written, the other new columns stay untouched.
  await page.getByRole("tab", { name: "Overview" }).click();
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await notes.fill("Edited note from Playwright");
  await notes.blur();
  const w2 = await H.waitWrite(network, (x) => x.method === "PATCH" && x.body.cr714_fulldetaileddescriptionofissue === "Edited note from Playwright");
  expect(w2.body.cr714_fulldetaileddescriptionofissue).toBe("Edited note from Playwright");
  for (const k of ["cr714_agreementstatus", "cr714_typeofrequests", "cr714_mostcommonitemnumbers"]) expect(w2.body[k], k).toBeUndefined();

  // Explicit mode change: only the agreement column is written; the raw item text stays.
  await page.getByRole("tab", { name: "Quote" }).click();
  await page.locator('#d-main .modes button[data-v="Rental"]').click();
  const w3 = await H.waitWrite(network, (x) => x.method === "PATCH" && x.body.cr714_agreementstatus === "Rental");
  expect(w3.body.cr714_agreementstatus).toBe("Rental");
  for (const k of ["cr714_typeofrequests", "cr714_mostcommonitemnumbers", "cr714_fulldetaileddescriptionofissue"]) expect(w3.body[k], k).toBeUndefined();
  expect(errors).toEqual([]);
});

test("live: equipment columns map to price-book lines so deals show MRR instead of $0", async ({ page }) => {
  const rows = [
    realLogRow(1, "Lindsey Griest", "Mighty Leo Productions, LLC", "310-365-3382", "Jordan Reyes", "Rental", "Service", "filter change", { cr714_mostcommonitemnumbers: "K1500 - KEUK1500S", cr714_equipmenttype: "Keurig", cr714_servicemachinetype: "Plumbed" }),
    realLogRow(2, "Tori Blackman", "Electrical Construction Trust Funds", "617-288-5999", "Jordan Reyes", "Rental", "Service", "cooler swap", { cr714_mostcommonitemnumbers: "Oasis™ Atlantis Water Cooler-- TPLBPO1SHS", cr714_equipmenttype: "Water Cooler/POU Cooler", cr714_servicemachinetype: "Not Plumbed" }),
    realLogRow(3, "Katie Morey", "RXR", "212-430-2080", "Jordan Reyes", "Rental", "Service", "leak", { cr714_mostcommonitemnumbers: "WBCRBPD1SHS;", cr714_equipmenttype: "Water Cooler", cr714_servicemachinetype: "Not Plumbed" }),
    realLogRow(4, "Petra Zamora", "KRSD Preschool at New London", "603-526-9166", "Jordan Reyes", "Rental", "Service", "POU issue", { cr714_mostcommonitemnumbers: "Oasis™ Artesian Point of Use Water Cooler- TPL504540C;", cr714_equipmenttype: "Water Cooler/POU Cooler", cr714_servicemachinetype: "Plumbed" }),
    realLogRow(5, "Omar Feld", "Ben Co", "401-555-0100", "Jordan Reyes", "Rental", "Service", "new brewer", { cr714_mostcommonitemnumbers: "Standard Newco Brewer (NEWCAK-/NEWCACE-)", cr714_equipmenttype: "Newco/BUNN Brewer", cr714_servicemachinetype: "Plumbed" }),
    realLogRow(6, "Tina Tester", "Own Corp", "401-555-0101", "Jordan Reyes", "Own", "New BSA", "new machine", { cr714_mostcommonitemnumbers: "K1500 - KEUK1500S", cr714_equipmenttype: "Keurig", cr714_servicemachinetype: "Not Plumbed" }),
    realLogRow(7, "Katie Morey", "Silver Lake Holdings", "212-430-2081", "Jordan Reyes", "Rental", "Service", "Keurig 3000", { cr714_mostcommonitemnumbers: "KEUK3000ses;", cr714_equipmenttype: "Keurig", cr714_servicemachinetype: "Plumbed" }),
    realLogRow(8, "Omar Feld", "Cedar Works", "401-555-0102", "Jordan Reyes", "Rental", "Service", "Keurig unknown model", { cr714_mostcommonitemnumbers: "WBCRB3000;", cr714_equipmenttype: "Keurig", cr714_servicemachinetype: "Not Plumbed" }),
    realLogRow(9, "Katie Morey", "Pour Over Cafe", "212-430-2082", "Jordan Reyes", "Rental", "Service", "pour over brewer", { cr714_mostcommonitemnumbers: "BREWER, POUR OVER", cr714_equipmenttype: "Pour Over", cr714_servicemachinetype: "Not Plumbed" }),
  ];
  const { errors } = await H.openApp(page, baseUrl, { fixture: realLogFixture(rows) });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  const cards = page.locator("#d-main .oc");
  await expect(cards).toHaveCount(9);
  await expect(cards.filter({ hasText: "Mighty Leo Productions, LLC" })).toContainText("$15/mo");
  await expect(cards.filter({ hasText: "Electrical Construction Trust Funds" })).toContainText("$12/mo");
  await expect(cards.filter({ hasText: "RXR" })).toContainText("$12/mo");
  await expect(cards.filter({ hasText: "KRSD Preschool at New London" })).toContainText("$40/mo");
  await expect(cards.filter({ hasText: "Silver Lake Holdings" })).toContainText("$35/mo");
  await expect(cards.filter({ hasText: "Cedar Works" })).toContainText("$15/mo");
  await expect(cards.filter({ hasText: "Ben Co" })).toContainText("$0/mo");
  await expect(cards.filter({ hasText: "Pour Over Cafe" })).toContainText("$0/mo");

  // Fallback from the equipment type picks the closest price-book cooler and fills the quote.
  await H.openDeal(page, "RXR");
  await page.getByRole("tab", { name: "Quote" }).click();
  await expect(page.locator("#d-main table.qt").first()).toContainText("Oasis Atlantis Cooler");
  await expect(page.locator("#d-main .rail .big")).toContainText("$12.00");

  await page.locator("#d-main .back").click();
  await H.openDeal(page, "Own Corp");
  await page.getByRole("tab", { name: "Quote" }).click();
  await expect(page.locator("#d-main table.qt").first()).toContainText("Keurig K1500");
  await expect(page.locator("#d-main .rail")).toContainText("Sale total");
  await expect(page.locator("#d-main .rail")).toContainText("$180.00");

  await page.locator("#d-main .back").click();
  await H.openDeal(page, "Ben Co");
  await page.getByRole("tab", { name: "Quote" }).click();
  await expect(page.locator("#d-main table.qt").first()).toContainText("No equipment yet.");
  expect(errors).toEqual([]);
});

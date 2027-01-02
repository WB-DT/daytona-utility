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
    cr714_customernumber: "C" + String(1000000 + n),
    cr714_servicefulladdressmustincludesuiteofficeandzipcode: "100 Main St, Springfield, IL 62704",
    cr714_servicedaysandhoursofoperation: "M-F 8:00 AM - 5:00 PM",
    cr714_contactphonenumber: phone,
    cr714_email: name.toLowerCase().replace(/\s+/g, ".") + "@wbmason.com",
    cr714_servicecontactsfirstandlastname: name,
    cr714_contactemailaddress: name.toLowerCase().replace(/\s+/g, ".") + "@example.com",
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
    col("cr714_customernumber", "String", { MaxLength: 50 }),
    col("cr714_servicefulladdressmustincludesuiteofficeandzipcode", "String", { MaxLength: 500 }),
    col("cr714_servicedaysandhoursofoperation", "String", { MaxLength: 500 }),
    col("cr714_contactphonenumber", "String", { MaxLength: 50 }),
    col("cr714_whatisyourphoneextension", "String", { MaxLength: 30 }),
    col("cr714_email", "String", { MaxLength: 100 }),
    col("cr714_servicecontactsfirstandlastname", "String", { MaxLength: 200 }),
    col("cr714_contactemailaddress", "String", { MaxLength: 200 }),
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

// Adds the recommended native workflow columns and the payload column to the live-shaped fixture.
function withDealColumns(rows) {
  const fixture = realLogFixture(rows);
  const t = fixture.tables.cr714_beveragelog;
  const col = (name, type, extra = {}) => Object.assign({ LogicalName: name, AttributeType: type, IsValidForCreate: true, IsValidForUpdate: true }, extra);
  t.attributes.push(
    col("cr714_stage", "String", { MaxLength: 100 }),
    col("cr714_stageat", "DateTime"),
    col("cr714_termmonths", "Integer"),
    col("cr714_payload", "Memo", { MaxLength: 1048576 }),
    col("cr714_executedat", "DateTime"),
    col("cr714_signername", "String", { MaxLength: 120 }),
    col("cr714_signertitle", "String", { MaxLength: 120 }),
    col("cr714_approvaldecision", "String", { MaxLength: 40 }),
    col("cr714_approvalby", "String", { MaxLength: 80 }),
    col("cr714_approvalat", "DateTime"),
    col("cr714_approvalnote", "String", { MaxLength: 500 }),
    col("cr714_lostreason", "String", { MaxLength: 100 }),
    col("cr714_lostcompetitor", "String", { MaxLength: 120 }),
    col("cr714_lostat", "DateTime"),
    col("cr714_lostnote", "String", { MaxLength: 500 })
  );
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
  await expect(page.locator("#d-main table.tbl thead")).toContainText("Request");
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
  await expect(page.locator("#d-main .wsh .meta")).toContainText("Request: Service");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("New");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("Rental, 12 months");
  await expect(page.locator("#d-main a[href='tel:3103653382']")).toContainText("310-365-3382");
  await expect(page.locator("#d-main")).toContainText("Lindsey Griest");
  await expect(page.locator("#d-main textarea[data-ed='notes']")).toHaveValue("would like the filter changed out on the plumbed water unit");
  await page.locator("#d-main .back").click();
  const typeSel = page.getByLabel("Deal type");
  expect(await typeSel.locator("option").allTextContents()).toEqual(["All types", "New", "Enhancement", "Win-Back"]);
  expect(errors).toEqual([]);
});

test("live: data connection dialog shows each table's role and the payload note only for the beverage log", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl, { fixture: realLogFixture() });
  await H.waitPill(page, "Dataverse live");
  await page.locator("#desk .dh .sync").click();
  const dlg = page.locator("#modal .dlg");
  await expect(page.locator("#modal")).toHaveAttribute("role", "dialog");
  await expect(page.locator("#modal")).toHaveAttribute("aria-label", "Data connection");
  const logRow = dlg.locator(".kv", { hasText: "cr714_beveragelog" });
  const rosterRow = dlg.locator(".kv", { hasText: "cr714_employeeinformation1" });
  const syncRow = dlg.locator(".kv", { hasText: "cr714_employeetable_crm_sync" });
  await expect(logRow).toContainText("5 rows, no payload column");
  await expect(logRow).toContainText("deal data, deal mode");
  await expect(rosterRow).toContainText("5 rows");
  await expect(rosterRow).not.toContainText("no payload column");
  await expect(rosterRow).toContainText("employee roster");
  await expect(syncRow).toContainText("3 rows");
  await expect(syncRow).not.toContainText("no payload column");
  await expect(syncRow).toContainText("CRM sync list");
  await expect(dlg).toContainText("Save to mapped native columns (no payload column in cr714_beveragelog).");
  expect(errors).toEqual([]);
});

test("live: Test rep selector shows the active rep and merges source name variants", async ({ page }) => {
  const rows = [
    realLogRow(1, "Katie Morey", "RXR", "212-430-2080", "Bella Sanatana", "Rental", "Service", "leak"),
    realLogRow(2, "Katie Morey", "RXR Two", "212-430-2081", "Bella Santana", "Rental", "Service", "leak"),
    realLogRow(3, "Omar Feld", "Ben Co", "401-555-0100", "Becky Puckedtt", "Rental", "Service", "new brewer"),
    realLogRow(4, "Omar Feld", "Ben Co Two", "401-555-0101", "Becky Puckett", "Rental", "Service", "new brewer"),
    realLogRow(5, "Tori Blackman", "Bella One", "617-288-5999", "Bella Landi", "Rental", "Service", "cooler"),
    realLogRow(6, "Tori Blackman", "Bella Two", "617-288-5998", "Bella Landi - Jonathan Shorrock", "Rental", "Service", "cooler"),
    realLogRow(7, "Lindsey Griest", "Mighty Leo Productions, LLC", "310-365-3382", "Jordan Reyes", "Rental", "Service", "filter change"),
  ];
  const { errors } = await H.openApp(page, baseUrl, { fixture: realLogFixture(rows), account: H.ACCOUNTS.dana });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  const sel = page.locator("#desk #d-rep");
  expect(await sel.locator("option").allTextContents()).toEqual(["All reps", "Becky Puckett (2)", "Bella Landi (2)", "Bella Santana (2)", "Jordan Reyes (1)"]);
  await sel.selectOption("bellasantana");
  await expect(sel).toHaveValue("bellasantana");
  await expect(sel.locator("option:checked")).toHaveText("Bella Santana (2)");
  await expect(page.locator("#d-main [data-warn='testrep']")).toContainText("Showing 2 beverage log rows for Bella Santana");
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("2 deals shown");
  await page.locator("#d-main [data-warn='testrep']").getByRole("button", { name: "Show all reps" }).click();
  await expect(sel).toHaveValue("");
  await expect(sel.locator("option:checked")).toHaveText("All reps");
  expect(errors).toEqual([]);
});

test("live: phone text with an extension keeps the first number in the call link and shows the extension once", async ({ page }) => {
  const rows = [
    realLogRow(1, "Tori Blackman", "Ext Co", "617-288-5999", "Jordan Reyes", "Rental", "Service", "filter change", { cr714_whatisyourphoneextension: "419" }),
    realLogRow(2, "Lindsey Griest", "Text Co", "Direct: 484-243-0147 - Office: 610-627-4945", "Jordan Reyes", "Rental", "Service", "leak"),
  ];
  const { errors } = await H.openApp(page, baseUrl, { fixture: realLogFixture(rows) });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Ext Co");
  const extLink = page.locator("#d-main .meta a[href^='tel:']").first();
  await expect(extLink).toHaveAttribute("href", "tel:6172885999");
  await expect(extLink).toHaveText("617-288-5999 x419");
  await page.locator("#d-main .back").click();
  await H.openDeal(page, "Text Co");
  const textLink = page.locator("#d-main .meta a[href^='tel:']").first();
  await expect(textLink).toHaveAttribute("href", "tel:4842430147");
  await expect(textLink).toContainText("Direct: 484-243-0147 - Office: 610-627-4945");
  expect(errors).toEqual([]);
});

test("live: contact card maps the customer contact and email and shows the W.B. Mason submitter separately", async ({ page }) => {
  const row = realLogRow(1, "Holly Evans", "Harkins Builders", "484-555-0147", "Jordan Reyes", "Rental", "Service", "filter change", {
    cr714_servicecontactsfirstandlastname: "Dawn Batzel",
    cr714_contactemailaddress: "dawn.batzel@harkins.example.com",
  });
  const { errors } = await H.openApp(page, baseUrl, { fixture: realLogFixture([row]) });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await page.locator("#d-main .seg").getByRole("button", { name: "List" }).click();
  const listRow = page.locator("#d-main table.tbl tbody tr").first();
  await expect(listRow).toContainText("Dawn Batzel");
  await expect(listRow).not.toContainText("Holly Evans");
  await listRow.click();
  const contactCard = page.locator("#d-main section.card", { has: page.getByRole("heading", { name: "Contact" }) });
  await expect(contactCard).toContainText("Dawn Batzel");
  await expect(contactCard.locator("a[href='mailto:dawn.batzel@harkins.example.com']")).toBeVisible();
  await expect(contactCard).toContainText("W.B. Mason submitter");
  await expect(contactCard).toContainText("Holly Evans");
  await expect(contactCard.locator("a[href='mailto:holly.evans@wbmason.com']")).toBeVisible();
  await page.getByRole("tab", { name: "Agreement" }).click();
  await expect(page.locator('#d-main [data-ed="f.contactName"]')).toHaveValue("Dawn Batzel");
  await expect(page.locator('#d-main [data-ed="f.email"]')).toHaveValue("dawn.batzel@harkins.example.com");

  // The phone Contact section shows the same customer contact and the submitter separately.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#mob nav.mtab").getByRole("button", { name: /Pipeline/ }).click();
  await page.locator("#mob .mcard").first().click();
  await page.locator("#mob .mhero").waitFor();
  const mobile = page.locator("#mob");
  await expect(mobile).toContainText("Dawn Batzel");
  await expect(mobile).toContainText("Requested by (W.B. Mason): Holly Evans, holly.evans@wbmason.com");
  expect(errors).toEqual([]);
});

test("live: contact edits save to the customer columns and leave the W.B. Mason submitter columns alone", async ({ page }) => {
  const row = realLogRow(1, "Holly Evans", "Harkins Builders", "484-555-0147", "Jordan Reyes", "Rental", "Service", "filter change", {
    cr714_servicecontactsfirstandlastname: "Dawn Batzel",
    cr714_contactemailaddress: "dawn.batzel@harkins.example.com",
  });
  const { errors, network } = await H.openApp(page, baseUrl, { fixture: realLogFixture([row]) });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Harkins Builders");
  await page.getByRole("tab", { name: "Agreement" }).click();
  const name = page.locator('#d-main [data-ed="f.contactName"]');
  await name.fill("Dawn Batzel-Smith");
  await name.blur();
  const w1 = await H.waitWrite(network, (x) => x.method === "PATCH" && x.body.cr714_servicecontactsfirstandlastname === "Dawn Batzel-Smith");
  expect(w1.id).toBe("c1000000-0000-4000-8000-000000000001");
  expect(w1.body.cr714_name).toBeUndefined();
  expect(w1.body.cr714_email).toBeUndefined();
  expect(w1.body.cr714_contactemailaddress).toBeUndefined();

  const email = page.locator('#d-main [data-ed="f.email"]');
  await email.fill("dawn.smith@harkins.example.com");
  await email.blur();
  const w2 = await H.waitWrite(network, (x) => x.method === "PATCH" && x.body.cr714_contactemailaddress === "dawn.smith@harkins.example.com");
  expect(w2.body.cr714_servicecontactsfirstandlastname).toBeUndefined();
  expect(w2.body.cr714_name).toBeUndefined();
  expect(w2.body.cr714_email).toBeUndefined();

  await page.getByRole("tab", { name: "Overview" }).click();
  const contactCard = page.locator("#d-main section.card", { has: page.getByRole("heading", { name: "Contact" }) });
  await expect(contactCard).toContainText("Dawn Batzel-Smith");
  await expect(contactCard.locator("a[href='mailto:dawn.smith@harkins.example.com']")).toBeVisible();
  await expect(contactCard).toContainText("W.B. Mason submitter");
  await expect(contactCard).toContainText("Holly Evans");
  expect(errors).toEqual([]);
});

test("live: customer number, service address and hours map to Account # and Agreement fields", async ({ page }) => {
  const row = realLogRow(1, "Holly Evans", "Harkins Builders", "484-555-0147", "Jordan Reyes", "Rental", "Service", "filter change", {
    cr714_customernumber: "C3314208",
    cr714_servicefulladdressmustincludesuiteofficeandzipcode: "100 West Main Street, Suite 300, Harkins Building, Springfield, IL 62704",
    cr714_servicedaysandhoursofoperation: "Mon-Fri 7:00 AM - 5:00 PM",
  });
  const { errors } = await H.openApp(page, baseUrl, { fixture: realLogFixture([row]) });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Harkins Builders");
  await page.getByRole("tab", { name: "Agreement" }).click();
  await expect(page.locator('#d-main [data-ed="f.accountNumber"]')).toHaveValue("C3314208");
  await expect(page.locator('#d-main [data-ed="f.shippingAddress"]')).toHaveValue("100 West Main Street, Suite 300, Harkins Building");
  await expect(page.locator('#d-main [data-ed="f.city"]')).toHaveValue("Springfield");
  await expect(page.locator('#d-main [data-ed="f.state"]')).toHaveValue("IL");
  await expect(page.locator('#d-main [data-ed="f.zip"]')).toHaveValue("62704");
  await expect(page.locator('#d-main [data-ed="f.hours"]')).toHaveValue("Mon-Fri 7:00 AM - 5:00 PM");
  const ready = page.locator("#d-main section.card", { has: page.getByRole("heading", { name: /Agreement readiness/ }) });
  await expect(ready).toContainText("Required and missing: Billing address");
  await expect(ready).not.toContainText("Shipping address");
  await expect(ready).not.toContainText("Hours");
  await H.navButton(page, "Accounts").click();
  await expect(page.locator("#d-main")).toContainText("C3314208");
  expect(errors).toEqual([]);
});

test("live: service address with a newline and a full state name still splits into city, state and zip", async ({ page }) => {
  const row = realLogRow(1, "Holly Evans", "Harkins Builders", "484-555-0147", "Jordan Reyes", "Rental", "Service", "filter change", {
    cr714_servicefulladdressmustincludesuiteofficeandzipcode: "77 Harbor Point Drive, Unit 4B\nBoston, Massachusetts 02110-1234",
  });
  const { errors } = await H.openApp(page, baseUrl, { fixture: realLogFixture([row]) });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Harkins Builders");
  await page.getByRole("tab", { name: "Agreement" }).click();
  await expect(page.locator('#d-main [data-ed="f.shippingAddress"]')).toHaveValue("77 Harbor Point Drive, Unit 4B");
  await expect(page.locator('#d-main [data-ed="f.city"]')).toHaveValue("Boston");
  await expect(page.locator('#d-main [data-ed="f.state"]')).toHaveValue("MA");
  await expect(page.locator('#d-main [data-ed="f.zip"]')).toHaveValue("02110-1234");
  expect(errors).toEqual([]);
});

test("live: account number and hours edits save to the live columns and stay write-safe", async ({ page }) => {
  const row = realLogRow(1, "Holly Evans", "Harkins Builders", "484-555-0147", "Jordan Reyes", "Rental", "Service", "filter change", {
    cr714_customernumber: "C3314208",
    cr714_servicefulladdressmustincludesuiteofficeandzipcode: "100 West Main Street, Suite 300, Springfield, IL 62704",
    cr714_servicedaysandhoursofoperation: "Mon-Fri 7:00 AM - 5:00 PM",
  });
  const { errors, network } = await H.openApp(page, baseUrl, { fixture: realLogFixture([row]) });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Harkins Builders");
  await page.getByRole("tab", { name: "Agreement" }).click();
  const acct = page.locator('#d-main [data-ed="f.accountNumber"]');
  await acct.fill("C9999999");
  await acct.blur();
  const w1 = await H.waitWrite(network, (x) => x.method === "PATCH" && x.body.cr714_customernumber === "C9999999");
  expect(w1.body.cr714_servicedaysandhoursofoperation).toBeUndefined();
  expect(w1.body.cr714_servicefulladdressmustincludesuiteofficeandzipcode).toBeUndefined();
  const hours = page.locator('#d-main [data-ed="f.hours"]');
  await hours.fill("24 hours");
  await hours.blur();
  const w2 = await H.waitWrite(network, (x) => x.method === "PATCH" && x.body.cr714_servicedaysandhoursofoperation === "24 hours");
  expect(w2.body.cr714_customernumber).toBeUndefined();
  expect(w2.body.cr714_servicefulladdressmustincludesuiteofficeandzipcode).toBeUndefined();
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
  for (const k of ["cr714_agreementstatus", "cr714_fulldetaileddescriptionofissue", "cr714_typeofrequests", "cr714_mostcommonitemnumbers", "cr714_name", "cr714_email", "cr714_servicecontactsfirstandlastname", "cr714_contactemailaddress", "cr714_customernumber", "cr714_servicedaysandhoursofoperation", "cr714_servicefulladdressmustincludesuiteofficeandzipcode", "cr714_contactphonenumber"]) {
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

test("live: native stage, term, approval, signer and lost columns are read when the payload is empty", async ({ page }) => {
  const won = realLogRow(1, "Tina Tester", "Won Co", "401-555-0101", "Jordan Reyes", "Rental", "Service", "installed", {
    cr714_stage: "Closed-Won", cr714_stageat: "2026-12-20T10:30", cr714_termmonths: 36, cr714_executedat: "2026-12-20T10:30",
    cr714_signername: "Jane Doe", cr714_signertitle: "CFO", cr714_approvaldecision: "Approved", cr714_approvalby: "Dana Whitfield (Manager)", cr714_approvalat: "2026-12-19T09:00", cr714_approvalnote: "ok",
    cr714_mostcommonitemnumbers: "K1500 - KEUK1500S", cr714_equipmenttype: "Keurig", cr714_servicemachinetype: "Plumbed",
  });
  const lost = realLogRow(2, "Omar Feld", "Lost Co", "401-555-0102", "Jordan Reyes", "Rental", "Service", "price too high", {
    cr714_stage: "Closed-Lost", cr714_lostreason: "Price", cr714_lostcompetitor: "Other Co", cr714_lostat: "2026-12-21T11:00", cr714_lostnote: "Too high",
  });
  const { errors } = await H.openApp(page, baseUrl, { fixture: withDealColumns([won, lost]) });
  await H.waitPill(page, "Dataverse live");
  await expect(page.locator("#d-main [data-warn='payload']")).toHaveCount(0);
  await H.navButton(page, "Pipeline").click();
  await H.showClosed(page);
  await H.openDeal(page, "Won Co");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("Won");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("36 months");
  await expect(page.locator("#d-main .nx")).toContainText("Signed by Jane Doe");
  await page.locator("#d-main .back").click();
  await H.navButton(page, "Approvals").click();
  await expect(page.locator("#d-main")).toContainText("Approved by Dana Whitfield (Manager)");
  await H.openDeal(page, "Lost Co");
  await expect(page.locator("#d-main .wsh .meta")).toContainText("Lost");
  await expect(page.locator("#d-main .nx")).toContainText("Lost: Price");
  await expect(page.locator("#d-main .nx")).toContainText("Went with Other Co.");
  await expect(page.locator("#d-main .nx")).toContainText("Too high");
  expect(errors).toEqual([]);
});

test("live: quote lines and tasks save in the payload column and native stage/term columns", async ({ page }) => {
  const row = realLogRow(1, "Tina Tester", "Native Deal Co", "401-555-0101", "Jordan Reyes", "Rental", "Service", "new brewer", { cr714_stage: "Lead" });
  const { errors, network } = await H.openApp(page, baseUrl, { fixture: withDealColumns([row]) });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Native Deal Co");
  await page.locator("#d-main .nx").getByRole("button", { name: "Start quote" }).click();
  const w0 = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok && x.body.cr714_stage === "Quoting");
  expect(w0.body.cr714_termmonths).toBe(12);
  expect(typeof w0.body.cr714_stageat).toBe("string");
  expect(w0.body.cr714_signername).toBeUndefined();
  expect(w0.body.cr714_approvaldecision).toBeUndefined();
  expect(w0.body.cr714_lostreason).toBeUndefined();
  expect(JSON.parse(w0.body.cr714_payload).stage).toBe("Quoting");
  await page.locator("#d-main .nx").getByRole("button", { name: "Add equipment" }).click();
  await page.locator('#modal [data-act="pick"][data-v="KEUK1500S"]').click();
  const w = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok && String(x.body.cr714_payload || "").includes("KEUK1500S"));
  const pl = JSON.parse(w.body.cr714_payload);
  expect(pl.equipment[0].sku).toBe("KEUK1500S");
  await page.locator("#d-main .wsact").getByRole("button", { name: "Add task" }).click();
  await page.locator("#mx-tt").fill("Call about quote");
  await page.locator("#modal").getByRole("button", { name: "Add task" }).click();
  const wt = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok && String(x.body.cr714_payload || "").includes("Call about quote"));
  const pl2 = JSON.parse(wt.body.cr714_payload);
  expect(pl2.tasks.map((t) => t.title)).toContain("Call about quote");
  expect(pl2.equipment[0].sku).toBe("KEUK1500S");
  const saved = network.entities.cr714_beveragelogs.find((r) => r.cr714_accountname === "Native Deal Co");
  expect(saved.cr714_stage).toBe("Quoting");
  expect(saved.cr714_termmonths).toBe(12);
  expect(saved.cr714_payload).toContain("Call about quote");

  await page.reload({ waitUntil: "domcontentloaded" });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Native Deal Co");
  await expect(page.locator("#d-main").getByText("Call about quote")).toBeVisible();
  await page.getByRole("tab", { name: "Quote" }).click();
  await expect(page.locator("#d-main table.qt").first()).toContainText("Keurig K1500");
  expect(await page.evaluate(() => localStorage.getItem("bevlytiq-sales-hub-overlay-v1"))).toBeNull();
  expect(errors).toEqual([]);
});

test("live: approval, signer and lost actions write native columns and clearing approval clears its columns", async ({ page }) => {
  const rows = [
    realLogRow(1, "Tina Tester", "Approve Co", "401-555-0101", "Jordan Reyes", "Rental", "Service", "new brewer", { cr714_stage: "Pending Approval", cr714_mostcommonitemnumbers: "K1500 - KEUK1500S", cr714_equipmenttype: "Keurig", cr714_servicemachinetype: "Plumbed" }),
    realLogRow(2, "Omar Feld", "Sign Co", "401-555-0102", "Jordan Reyes", "Rental", "Service", "new brewer", { cr714_stage: "Sent for E-Sign", cr714_mostcommonitemnumbers: "K1500 - KEUK1500S", cr714_equipmenttype: "Keurig", cr714_servicemachinetype: "Plumbed" }),
    realLogRow(3, "Katie Morey", "Lost Write Co", "401-555-0103", "Jordan Reyes", "Rental", "Service", "price too high", { cr714_stage: "Lead" }),
  ];
  const { errors, network } = await H.openApp(page, baseUrl, { fixture: withDealColumns(rows), account: H.ACCOUNTS.dana });
  await H.waitPill(page, "Dataverse live");
  await H.openDeal(page, "Approve Co");
  await page.locator("#d-main .nx").getByRole("button", { name: "Approve" }).click();
  const wa = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok && x.body.cr714_approvaldecision === "Approved");
  expect(wa.body.cr714_stage).toBe("Sent for E-Sign");
  expect(wa.body.cr714_approvalby).toBe("Dana Whitfield (Manager)");
  expect(typeof wa.body.cr714_approvalat).toBe("string");
  expect(JSON.parse(wa.body.cr714_payload).approval.decision).toBe("Approved");
  await page.getByRole("tab", { name: "Quote" }).click();
  const price = page.locator('#d-main input[data-ed$=".price"]').first();
  await price.fill("16.00");
  await price.blur();
  const wc = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok && x.body.cr714_stage === "Quoting" && x.body.cr714_approvaldecision === null);
  expect(wc.body.cr714_approvalby).toBeNull();
  expect(wc.body.cr714_approvalat).toBeNull();
  expect(wc.body.cr714_approvalnote).toBeUndefined();
  expect(JSON.parse(wc.body.cr714_payload).approval).toBeNull();

  await page.locator("#d-main .back").click();
  await H.openDeal(page, "Sign Co");
  await page.locator("#d-main .nx").getByRole("button", { name: "Mark as signed" }).click();
  await page.locator("#mx-sn").fill("Jane Doe");
  await page.locator("#mx-st").fill("CFO");
  await page.locator("#modal").getByRole("button", { name: "Close as won" }).click();
  const ws = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok && x.body.cr714_stage === "Closed-Won");
  expect(ws.body.cr714_signername).toBe("Jane Doe");
  expect(ws.body.cr714_signertitle).toBe("CFO");
  expect(typeof ws.body.cr714_executedat).toBe("string");
  const pl = JSON.parse(ws.body.cr714_payload);
  expect(pl.signer).toEqual({ name: "Jane Doe", title: "CFO" });
  expect(typeof pl.executedAt).toBe("string");

  await page.locator("#d-main .back").click();
  await H.openDeal(page, "Lost Write Co");
  await page.locator("#d-main .wsact").getByRole("button", { name: "Mark lost" }).click();
  await page.locator("#mx-lr").selectOption("Price");
  await page.locator("#mx-lc").selectOption("Primo Water");
  await page.locator("#mx-ln").fill("Too high");
  await page.locator("#modal").getByRole("button", { name: "Mark lost" }).click();
  const wl = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok && x.body.cr714_lostreason === "Price");
  expect(wl.body.cr714_stage).toBe("Closed-Lost");
  expect(wl.body.cr714_lostcompetitor).toBe("Primo Water");
  expect(typeof wl.body.cr714_lostat).toBe("string");
  expect(wl.body.cr714_lostnote).toBe("Too high");
  const pll = JSON.parse(wl.body.cr714_payload);
  expect(pll.lost.reason).toBe("Price");
  expect(pll.lost.competitor).toBe("Primo Water");
  expect(errors).toEqual([]);
});

test("live: Own/Sale deals show their sale total in the pipeline list and cards instead of $0/mo", async ({ page }) => {
  const rows = [
    realLogRow(1, "Tina Tester", "Own Corp", "401-555-0101", "Jordan Reyes", "Own", "New BSA", "new machine", { cr714_mostcommonitemnumbers: "K1500 - KEUK1500S", cr714_equipmenttype: "Keurig", cr714_servicemachinetype: "Not Plumbed" }),
    realLogRow(2, "Lindsey Griest", "Rent Corp", "310-365-3382", "Jordan Reyes", "Rental", "Service", "filter change", { cr714_mostcommonitemnumbers: "K1500 - KEUK1500S", cr714_equipmenttype: "Keurig", cr714_servicemachinetype: "Plumbed" }),
  ];
  const { errors } = await H.openApp(page, baseUrl, { fixture: realLogFixture(rows) });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  const cards = page.locator("#d-main .oc");
  await expect(cards).toHaveCount(2);
  const ownCard = cards.filter({ hasText: "Own Corp" });
  await expect(ownCard).toContainText("$180");
  await expect(ownCard).not.toContainText("$0/mo");
  const rentCard = cards.filter({ hasText: "Rent Corp" });
  await expect(rentCard).toContainText("$15/mo");
  await expect(page.locator('#d-board .colm[data-stage="Lead"] .colh')).toContainText("$15/mo, $180 sale");

  await page.locator("#d-main .seg").getByRole("button", { name: "List" }).click();
  await expect(page.locator("#d-main table.tbl thead")).toContainText("Est. MRR / Sale");
  const ownRow = page.locator("#d-main table.tbl tbody tr", { hasText: "Own Corp" });
  await expect(ownRow.locator("td.num").first()).toHaveText("$180.00");
  await expect(ownRow).not.toContainText("$0.00");
  await ownRow.click();
  await expect(page.locator("#d-main h1")).toHaveText("Own Corp");
  await expect(page.locator("#d-main .rail")).toContainText("sale total");
  await expect(page.locator("#d-main .rail")).not.toContainText("/mo est.");
  await page.locator("#d-main .back").click();
  const rentRow = page.locator("#d-main table.tbl tbody tr", { hasText: "Rent Corp" });
  await expect(rentRow.locator("td.num").first()).toHaveText("$15.00");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#mob nav.mtab").getByRole("button", { name: /Pipeline/ }).click();
  const ownMobile = page.locator("#mob .mcard", { hasText: "Own Corp" });
  await expect(ownMobile).toContainText("$180");
  await expect(ownMobile).not.toContainText("$0/mo");
  await ownMobile.click();
  await page.locator("#mob .mhero").waitFor();
  await expect(page.locator("#mob .mhero")).toContainText("sale total");
  await expect(page.locator("#mob .mhero")).not.toContainText("/mo est.");
  await page.locator("#mob .mb").click();
  const rentMobile = page.locator("#mob .mcard", { hasText: "Rent Corp" });
  await expect(rentMobile).toContainText("$15/mo");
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

test("loading screen shows on the first live load, saves rows in IndexedDB, and later refreshes incrementally", async ({ page }) => {
  const fixture = realLogFixture([
    realLogRow(1, "Holly Evans", "Harkins Builders", "484-555-0147", "Jordan Reyes", "Rental", "Service", "filter change"),
    realLogRow(2, "Dana Batzel", "RXR", "212-430-2080", "Jordan Reyes", "Rental", "ETA", "need ETA"),
  ]);
  const { errors, network } = await H.openApp(page, baseUrl, { fixture, delayLogMs: 350 });
  await expect(page.locator("#load-screen")).toBeVisible();
  await expect(page.locator("#load-screen")).toContainText("BevLytiq Sales Hub");
  await expect(page.locator("#load-title")).not.toBeEmpty();
  await H.waitPill(page, "Dataverse live");
  await expect(page.locator("#load-screen")).toBeHidden();

  const readCache = () =>
    page.evaluate(async () => {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open("bevlytiq-sales-hub-cache");
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const getAll = (store) =>
        new Promise((res, rej) => {
          const tx = db.transaction(store, "readonly");
          const r = tx.objectStore(store).getAll();
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
      const kv = await getAll("kv");
      const rowKeys = await new Promise((res, rej) => {
        const tx = db.transaction("rows", "readonly");
        const r = tx.objectStore("rows").getAllKeys();
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      db.close();
      return {
        keys: kv.map((x) => x.key),
        rowCount: rowKeys.filter((k) => String(k).includes("|cr714_beveragelog|")).length,
        meta: kv.find((x) => x.key === "table:mock.jordan:cr714_beveragelog"),
        view: kv.find((x) => x.key === "view:mock.jordan"),
      };
    });
  const first = await readCache();
  expect(first.keys).toEqual(expect.arrayContaining(["table:mock.jordan:cr714_beveragelog", "view:mock.jordan", "lastsync:mock.jordan"]));
  expect(first.rowCount).toBe(2);
  expect(first.meta.complete).toBe(true);
  expect(first.meta.canIncremental).toBe(true);
  expect(first.view.allOpps.length).toBe(2);

  const rows = network.entities.cr714_beveragelogs;
  rows[0].cr714_accountname = "Harkins Builders Updated";
  rows[0].modifiedon = "2026-12-29T10:00:00Z";
  rows.push(realLogRow(3, "Katie Morey", "RXR North", "212-430-2081", "Jordan Reyes", "Rental", "Service", "new leak"));
  network.apiLog.length = 0;
  await page.reload({ waitUntil: "domcontentloaded" });
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("3 deals shown");
  await page.locator("#d-main .seg").getByRole("button", { name: "List" }).click();
  await expect(page.locator("#d-main table.tbl")).toContainText("Harkins Builders Updated");
  await expect(page.locator("#d-main table.tbl")).toContainText("RXR North");

  const logGets = network.apiLog.filter((x) => x.method === "GET" && x.path.includes("/cr714_beveragelogs") && !x.path.includes("("));
  expect(logGets.length).toBeGreaterThan(0);
  expect(decodeURIComponent(logGets[0].path)).toContain("$filter=modifiedon gt");
  expect(decodeURIComponent(logGets[0].path)).toContain("modifiedon asc");
  const second = await readCache();
  expect(second.rowCount).toBe(3);
  expect(second.view.allOpps.length).toBe(3);
  expect(errors).toEqual([]);
});

test("saved IndexedDB copy opens as the last synced copy when the silent refresh fails", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await page.evaluate(() => localStorage.removeItem("bevlytiq-sales-hub-live-v1"));
  await page.evaluate(() => sessionStorage.setItem("__mockSilentFail", "1"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await H.waitPill(page, "Last synced copy");
  await H.navButton(page, "Pipeline").click();
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("5 deals shown");
  await expect(page.locator("#desk .banner").first()).toContainText("Last synced copy");
  expect(errors).toEqual([]);
});

test("large workspace: an offline edit survives an offline reload and stays queued", async ({ page }) => {
  const rows = [];
  for (let n = 1; n <= 2501; n++) {
    rows.push(realLogRow(n, "Holly Evans", n === 1 ? "Harkins Unique Account" : "Account " + n, "484-555-0147", "Jordan Reyes", "Rental", "Service", "filter change"));
  }
  const fixture = realLogFixture(rows);
  const { errors, network } = await H.openApp(page, baseUrl, { fixture });
  await H.waitPill(page, "Dataverse live");
  expect(await page.evaluate(() => localStorage.getItem("bevlytiq-sales-hub-live-v1"))).toBeNull();

  await page.evaluate(() => sessionStorage.setItem("__mockSilentFail", "1"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await H.waitPill(page, "Last synced copy");
  const openUniqueDeal = async () => {
    await H.navButton(page, "Pipeline").click();
    await page.locator("#d-main .seg").getByRole("button", { name: "List" }).click();
    await page.locator("#d-pq").fill("Harkins Unique Account");
    await page.locator("#d-main table.tbl tbody tr", { hasText: "Harkins Unique Account" }).first().click();
    await page.locator("#d-main h1", { hasText: "Harkins Unique Account" }).waitFor({ timeout: 10000 });
  };

  await openUniqueDeal();
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await expect(notes).toHaveValue("filter change");
  await notes.fill("Offline large workspace edit survives");
  await notes.blur();
  await expect(page.locator("#d-main [data-outbox]")).toContainText("1 save waiting");
  expect(network.writes.length).toBe(0);

  await page.reload({ waitUntil: "domcontentloaded" });
  await H.waitPill(page, "Last synced copy");
  await expect(page.locator("#d-main [data-outbox]")).toContainText("1 save waiting");
  await openUniqueDeal();
  await expect(page.locator('#d-main textarea[data-ed="notes"]')).toHaveValue("Offline large workspace edit survives");
  const pending = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open("bevlytiq-sales-hub-cache");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const kv = await new Promise((res, rej) => {
      const tx = db.transaction("kv", "readonly");
      const r = tx.objectStore("kv").getAll();
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return kv.filter((x) => String(x.key || "").startsWith("edit:mock.jordan:")).map((x) => x.opp && x.opp.notes);
  });
  expect(pending).toEqual(["Offline large workspace edit survives"]);
  expect(errors).toEqual([]);
});

test("pipeline board search: empty filter results say No deals match, not Drop a deal here", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await H.navButton(page, "Pipeline").click();
  await page.locator("#d-pq").fill("zzzz-no-deal");
  await expect(page.locator("#d-main .pg .ph .sub")).toHaveText("0 deals shown");
  const empties = page.locator("#d-board .colm .empty");
  await expect(empties).toHaveCount(4);
  for (const text of await empties.allTextContents()) expect(text.trim()).toBe("No deals match");
  await expect(page.locator("#d-board")).not.toContainText("Drop a deal here");
  expect(errors).toEqual([]);
});

test("import dialog: Enter on the file input does not run Merge", async ({ page }) => {
  const { errors } = await H.openApp(page, baseUrl);
  await H.waitPill(page, "Dataverse live");
  await page.locator("#desk .side").getByRole("button", { name: "Import data" }).click();
  await expect(page.locator("#modal")).toHaveClass(/on/);
  await page.locator("#mx-if").dispatchEvent("keydown", { key: "Enter" });
  await page.waitForTimeout(150);
  await expect(page.locator("#toast")).not.toContainText("Choose a file or paste the JSON first");
  await expect(page.locator("#modal")).toHaveClass(/on/);
  expect(errors).toEqual([]);
});

test("large workspace: an online no-payload edit survives an offline reload through the saved overlay", async ({ page }) => {
  const rows = [];
  for (let n = 1; n <= 2501; n++) {
    rows.push(realLogRow(n, "Holly Evans", n === 1 ? "Harkins Overlay Account" : "Account " + n, "484-555-0147", "Jordan Reyes", "Rental", "Service", "filter change"));
  }
  const fixture = realLogFixture(rows);
  const { errors, network } = await H.openApp(page, baseUrl, { fixture });
  await H.waitPill(page, "Dataverse live");
  expect(await page.evaluate(() => localStorage.getItem("bevlytiq-sales-hub-live-v1"))).toBeNull();
  const openUniqueDeal = async () => {
    await H.navButton(page, "Pipeline").click();
    await page.locator("#d-main .seg").getByRole("button", { name: "List" }).click();
    await page.locator("#d-pq").fill("Harkins Overlay Account");
    await page.locator("#d-main table.tbl tbody tr", { hasText: "Harkins Overlay Account" }).first().click();
    await page.locator("#d-main h1", { hasText: "Harkins Overlay Account" }).waitFor({ timeout: 10000 });
  };
  await openUniqueDeal();
  const notes = page.locator('#d-main textarea[data-ed="notes"]');
  await notes.fill("Online edit kept in the saved overlay");
  await notes.blur();
  const w = await H.waitWrite(network, (x) => x.method === "PATCH" && x.ok && String(x.body.cr714_fulldetaileddescriptionofissue || "").includes("Online edit kept"));
  expect(w.body.cr714_payload).toBeUndefined();
  await expect(page.locator("#d-main [data-outbox]")).toHaveCount(0);

  await page.evaluate(() => sessionStorage.setItem("__mockSilentFail", "1"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await H.waitPill(page, "Last synced copy");
  await openUniqueDeal();
  await expect(page.locator('#d-main textarea[data-ed="notes"]')).toHaveValue("Online edit kept in the saved overlay");
  expect(errors).toEqual([]);
});

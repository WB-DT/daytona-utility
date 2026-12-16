// ACT Manager Console: fixture-backed queue, scoped activity, note save, notification toast and 390 px.
const { test, expect } = require("@playwright/test");

const BASE = process.env.MANAGER_URL || "http://127.0.0.1:4431/Managers%20Console.html";

const ROSTER = [
  {
    cr714_employeeinformation1id: "11111111-1111-1111-1111-111111111111",
    cr714_employeename: "Alex Rivera",
    cr714_primaryemail: "alex@company.com",
    "cr714_managerassigned@OData.Community.Display.V1.FormattedValue": "Test Manager",
    "cr714_supervisors@OData.Community.Display.V1.FormattedValue": "Test Manager",
    statecode: 0,
  },
  {
    cr714_employeeinformation1id: "22222222-2222-2222-2222-222222222222",
    cr714_employeename: "Blair Chen",
    cr714_primaryemail: "blair@company.com",
    "cr714_managerassigned@OData.Community.Display.V1.FormattedValue": "Test Manager",
    statecode: 0,
  },
  {
    cr714_employeeinformation1id: "33333333-3333-3333-3333-333333333333",
    cr714_employeename: "Casey Doyle",
    cr714_primaryemail: "casey@company.com",
    "cr714_managerassigned@OData.Community.Display.V1.FormattedValue": "Other Manager",
    statecode: 0,
  },
];

const MASONVILLE_AM = [
  { cr714_accountnum: "1001", cr714_accountname: "Northwind Supply", cr714_rep: "Alex Rivera", cr714_action: "Follow up", statecode: 0 },
  { cr714_accountnum: "1002", cr714_accountname: "Harbor Logistics", cr714_rep: "Alex Rivera", cr714_action: "Help requested", statecode: 0 },
  { cr714_accountnum: "1003", cr714_accountname: "Cedar Cafe", cr714_rep: "Blair Chen", cr714_action: "Follow up", statecode: 0 },
  { cr714_accountnum: "9999", cr714_accountname: "Outside Scope Co", cr714_rep: "Other Rep", cr714_action: "Follow up", statecode: 0 },
];

const activity = (o) => ({
  "@odata.etag": 'W/"etag-1"',
  cr714_activitytype: "Call",
  cr714_effectiveaction: "Follow up",
  cr714_actionmessage: "",
  cr714_notetext: "",
  cr714_managernotes: "",
  cr714_sourcetype: "Call",
  ...o,
});

const ACTIVITIES = [
  activity({
    cr714_dt_act_fctblid: "aaaaaaaa-0000-0000-0000-000000000001",
    cr714_accountnumber: "1001",
    cr714_companyname: "Northwind Supply",
    cr714_activitydate: "2026-11-30T10:00:00Z",
    cr714_notetext: "Spoke with the buyer about reorder timing.",
    cr714_repfromnote: "Alex Rivera",
    cr714_accountrep: "Alex Rivera",
  }),
  activity({
    "@odata.etag": 'W/"etag-1002"',
    cr714_dt_act_fctblid: "aaaaaaaa-0000-0000-0000-000000000002",
    cr714_accountnumber: "1002",
    cr714_companyname: "Harbor Logistics",
    cr714_activitydate: "2026-11-29T09:00:00Z",
    cr714_activitytype: "Help Request",
    cr714_notetext: "[Help Request] Need pricing guidance.",
    cr714_repfromnote: "Alex Rivera",
    cr714_accountrep: "Alex Rivera",
  }),
  activity({
    cr714_dt_act_fctblid: "aaaaaaaa-0000-0000-0000-000000000003",
    cr714_accountnumber: "1003",
    cr714_companyname: "Cedar Cafe",
    cr714_activitydate: "2026-11-20T09:00:00Z",
    cr714_notetext: "Left voicemail with the owner.",
    cr714_repfromnote: "Blair Chen",
    cr714_accountrep: "Blair Chen",
  }),
  activity({
    cr714_dt_act_fctblid: "aaaaaaaa-0000-0000-0000-000000000004",
    cr714_accountnumber: "9999",
    cr714_companyname: "Outside Scope Co",
    cr714_activitydate: "2026-11-28T09:00:00Z",
    cr714_repfromnote: "Other Rep",
    cr714_accountrep: "Other Rep",
  }),
];

const NOTIFICATION = {
  cr714_actnotificationid: "bbbbbbbb-0000-0000-0000-000000000001",
  cr714_title: "Help requested for 1002",
  cr714_message: "Alex asked for guidance on pricing.",
  cr714_accountnumber: "1002",
  cr714_recipientemail: "manager@company.com",
  cr714_status: 100000000,
  createdon: "2026-11-30T12:00:00Z",
};

const json = (route, status, body) =>
  route.fulfill({
    status,
    contentType: "application/json; charset=utf-8",
    body: body === undefined ? "" : JSON.stringify(body),
  });

async function stubConsole(page, requests, options = {}) {
  const activityRows = ACTIVITIES.map((row) => ({ ...row }));
  const activityRequests = {};
  const failedActivityAccounts = new Set();
  await page.addInitScript(() => {
    window.msal = {
      PublicClientApplication: function () {
        this.handleRedirectPromise = function () { return Promise.resolve(null); };
        this.getActiveAccount = function () { return null; };
        this.getAllAccounts = function () { return []; };
        this.setActiveAccount = function () {};
        this.acquireTokenSilent = function () { return Promise.resolve({ accessToken: "test-token" }); };
        this.acquireTokenPopup = function () { return Promise.resolve({ accessToken: "test-token" }); };
        this.loginPopup = function () { return Promise.resolve({ account: { name: "Test Manager", username: "manager@company.com", homeAccountId: "home-1" } }); };
      },
    };
  });
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith(new URL(BASE).origin) || url.startsWith("http://127.0.0.1:4431")) return route.continue();
    if (url.includes("msal-browser")) {
      return route.fulfill({
        contentType: "text/javascript",
        body: `window.msal={PublicClientApplication:function(){this.handleRedirectPromise=function(){return Promise.resolve(null)};this.getActiveAccount=function(){return null};this.getAllAccounts=function(){return []};this.setActiveAccount=function(){};this.acquireTokenSilent=function(){return Promise.resolve({accessToken:'test-token'})};this.acquireTokenPopup=function(){return this.acquireTokenSilent()};this.loginPopup=function(){return Promise.resolve({account:{name:'Test Manager',username:'manager@company.com',homeAccountId:'home-1'}})};}};`,
      });
    }
    if (url.includes("org23279050.crm.dynamics.com")) {
      const request = route.request();
      const method = request.method();
      requests.push({ url, method, headers: request.headers(), body: request.postData() });
      if (method === "GET") {
        if (url.includes("cr714_employeeinformation1s")) return json(route, 200, { value: ROSTER });
        if (url.includes("cr714_actnotifications")) return json(route, 200, { value: [NOTIFICATION] });
        if (url.includes("cr714_accountmanagementdatasets")) {
          const match = decodeURIComponent(url).match(/cr714_accountnum eq '([^']+)'/);
          return json(route, 200, { value: match ? MASONVILLE_AM.filter((a) => a.cr714_accountnum === match[1]) : MASONVILLE_AM });
        }
        if (url.includes("cr714_dt_act_fctbls")) {
          const match = decodeURIComponent(url).match(/cr714_accountnumber eq '([^']+)'/);
          const account = match ? match[1] : "";
          activityRequests[account] = (activityRequests[account] || 0) + 1;
          if (options.failActivityOnceFor === account && !failedActivityAccounts.has(account)) {
            failedActivityAccounts.add(account);
            return json(route, 500, { error: { message: "Activity service unavailable." } });
          }
          const filtered = match ? activityRows.filter((a) => a.cr714_accountnumber === match[1]) : activityRows;
          const snapshot = JSON.parse(JSON.stringify(filtered));
          const delay = options.activityDelay
            ? options.activityDelay(account, activityRequests[account])
            : (account === options.delayActivityNumber ? (options.delayMs || 900) : 0);
          if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
          return json(route, 200, { value: snapshot });
        }
        return json(route, 200, { value: [] });
      }
      if (method === "POST") return json(route, 201, { ...JSON.parse(request.postData() || "{}"), cr714_actnotificationid: "cccccccc-0000-0000-0000-000000000001" });
      if (method === "PATCH") {
        const body = JSON.parse(request.postData() || "{}");
        if (url.includes("cr714_dt_act_fctbls")) {
          const id = decodeURIComponent((url.match(/cr714_dt_act_fctbls\(([^)]+)\)/i) || [])[1] || "");
          const row = activityRows.find((item) => item.cr714_dt_act_fctblid === id);
          if (row) Object.assign(row, body);
        }
        if (options.saveDelayMs) await new Promise((resolve) => setTimeout(resolve, options.saveDelayMs));
        return json(route, 204, { ...body, cr714_actnotificationid: "dddddddd-0000-0000-0000-000000000001" });
      }
      return route.abort();
    }
    return route.abort();
  });
}

test.describe("ACT Manager Console", () => {
  test("loads scoped accounts, opens a deep link, saves a manager note and fits 390 px", async ({ page }) => {
    const errors = [];
    const requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    await stubConsole(page, requests);

    await page.goto(`${BASE}#account=1002`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll(".account-item").length === 3, null, { timeout: 20000 });
    await expect(page.locator("#accountName")).toHaveText("Harbor Logistics");
    await expect(page.locator("#activityCount")).toHaveText("1");
    await expect(page.locator("#activityList")).toContainText("Need pricing guidance");

    await page.click(".account-info-summary");
    await expect(page.locator("#accountInfo .info-row").first()).toBeVisible();
    await expect(page.locator("#accountInfo")).toContainText("Harbor Logistics");
    await expect(page.locator("#accountInfo")).not.toContainText("Northwind Supply");

    await page.fill("#searchInput", "1003");
    await expect(page.locator(".account-item")).toHaveCount(1);
    await expect(page.locator(".account-item strong")).toHaveText("Cedar Cafe");
    await page.fill("#searchInput", "");
    await expect(page.locator(".account-item")).toHaveCount(3);

    await page.fill("#managerMessage", "Offer the volume tier and confirm by Friday.");
    await page.click("#saveBtn");
    await expect(page.locator(".toast.success")).toBeVisible({ timeout: 10000 });
    const patch = requests.find((r) => r.method === "PATCH" && r.url.includes("cr714_dt_act_fctbls"));
    expect(patch, "timeline PATCH").toBeTruthy();
    expect(patch.headers["if-match"]).toBe('W/"etag-1002"');
    expect(patch.body).toContain("cr714_managernotes");
    await expect(page.locator("#activityList")).toContainText("Offer the volume tier");
    await expect(page.locator("#managerMessage")).toHaveValue("");

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("#accountView")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > 390);
    expect(overflow, "390 px horizontal overflow").toBe(false);
    expect(errors).toEqual([]);
  });

  test("shows a notification toast with Open and Dismiss, then opens the related account", async ({ page }) => {
    const errors = [];
    const requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await stubConsole(page, requests);

    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll(".account-item").length === 3, null, { timeout: 20000 });
    const toast = page.locator("#toastRegion .toast").first();
    await expect(toast).toContainText("Help requested for 1002");
    await expect(toast.getByRole("button", { name: "Open account" })).toBeVisible();
    await expect(toast.getByRole("button", { name: "Dismiss" })).toBeVisible();
    await expect(page.locator("#helpModal")).toHaveCount(0);

    await page.click("#notificationsBtn");
    await expect(page.locator("#notificationDrawer")).toBeVisible();
    await expect(page.locator("#notificationList")).toContainText("Alex asked for guidance");
    await page.click("[data-notification-open]");
    await expect(page.locator("#accountName")).toHaveText("Harbor Logistics", { timeout: 10000 });
    const markRead = requests.find((r) => r.method === "PATCH" && r.url.includes("cr714_actnotifications"));
    expect(markRead, "notification mark-read PATCH").toBeTruthy();
    expect(errors).toEqual([]);
  });

  test("keeps the latest account history when switching accounts during a slow load", async ({ page }) => {
    const errors = [];
    const requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await stubConsole(page, requests, { delayActivityNumber: "1001", delayMs: 900 });

    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll(".account-item").length === 3, null, { timeout: 20000 });

    await page.click('[data-account="1001"]');
    await page.waitForTimeout(100);
    await page.click('[data-account="1002"]');
    await expect(page.locator("#accountName")).toHaveText("Harbor Logistics");
    await expect(page.locator("#activityCount")).toHaveText("1");
    await expect(page.locator("#activityList")).toContainText("Need pricing guidance");

    await page.waitForTimeout(1100);
    await expect(page.locator("#accountName")).toHaveText("Harbor Logistics");
    await expect(page.locator("#activityCount")).toHaveText("1");
    await expect(page.locator("#activityList")).toContainText("Need pricing guidance");
    await expect(page.locator("#activityList")).not.toContainText("Spoke with the buyer");
    expect(errors).toEqual([]);
  });

  test("shows an error toast after an activity request fails and reloads on the next selection", async ({ page }) => {
    const pageErrors = [];
    const requests = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await stubConsole(page, requests, { failActivityOnceFor: "1002" });
    const activityGets = (account) => requests.filter((r) =>
      r.method === "GET" &&
      r.url.includes("cr714_dt_act_fctbls") &&
      decodeURIComponent(r.url).includes(`cr714_accountnumber eq '${account}'`)
    ).length;

    await page.goto(`${BASE}#account=1002`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll(".account-item").length === 3, null, { timeout: 20000 });
    const errorToast = page.locator("#toastRegion .toast.error");
    await expect(errorToast).toBeVisible({ timeout: 10000 });
    await expect(errorToast).toContainText("Could not load activity");
    await expect(page.locator("#activityList")).not.toContainText("Need pricing guidance");
    await expect.poll(() => activityGets("1002")).toBe(1);

    await page.evaluate(() => document.querySelector('[data-account="1001"]').click());
    await expect(page.locator("#activityList")).toContainText("Spoke with the buyer", { timeout: 10000 });
    await page.evaluate(() => document.querySelector('[data-account="1002"]').click());
    await expect(page.locator("#activityList")).toContainText("Need pricing guidance", { timeout: 10000 });
    await expect.poll(() => activityGets("1002")).toBe(2);
    expect(pageErrors).toEqual([]);
  });

  test("a hover prefetch from before a save does not refill the cache with stale activities", async ({ page }) => {
    const pageErrors = [];
    const requests = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await stubConsole(page, requests, {
      activityDelay: (account, call) => (account === "1001" && call === 2 ? 900 : 0),
    });
    const activityGets = (account) => requests.filter((r) =>
      r.method === "GET" &&
      r.url.includes("cr714_dt_act_fctbls") &&
      decodeURIComponent(r.url).includes(`cr714_accountnumber eq '${account}'`)
    ).length;
    const clickAccount = (account) => page.evaluate((value) => document.querySelector(`[data-account="${value}"]`).click(), account);

    await page.goto(`${BASE}#account=1001`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll(".account-item").length === 3, null, { timeout: 20000 });
    await expect(page.locator("#activityList")).toContainText("Spoke with the buyer", { timeout: 10000 });
    await expect.poll(() => activityGets("1001")).toBe(1);

    await page.fill("#managerMessage", "First note.");
    await page.click("#saveBtn");
    await expect(page.locator("#formStatus")).toHaveText("Issue updated successfully.");
    await expect(page.locator("#activityList")).toContainText("First note.");

    await page.hover('[data-account="1001"]');
    await expect.poll(() => activityGets("1001"), { timeout: 5000 }).toBe(2);

    await page.fill("#managerMessage", "Second note.");
    await page.click("#saveBtn");
    await expect(page.locator("#formStatus")).toHaveText("Issue updated successfully.");
    await expect(page.locator("#activityList")).toContainText("Second note.");

    await page.waitForTimeout(1100);
    await clickAccount("1002");
    await expect(page.locator("#accountName")).toHaveText("Harbor Logistics");
    await clickAccount("1001");
    await expect(page.locator("#accountName")).toHaveText("Northwind Supply");
    await expect(page.locator("#activityList")).toContainText("Second note.", { timeout: 10000 });
    await expect(page.locator("#activityList")).not.toContainText("First note.");
    await expect.poll(() => activityGets("1001")).toBe(3);
    expect(pageErrors).toEqual([]);
  });

  test("a completed save does not overwrite the panel after switching accounts", async ({ page }) => {
    const pageErrors = [];
    const requests = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await stubConsole(page, requests, { saveDelayMs: 800 });
    const clickAccount = (account) => page.evaluate((value) => document.querySelector(`[data-account="${value}"]`).click(), account);

    await page.goto(`${BASE}#account=1001`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll(".account-item").length === 3, null, { timeout: 20000 });
    await expect(page.locator("#activityList")).toContainText("Spoke with the buyer", { timeout: 10000 });

    await page.fill("#managerMessage", "Slow save note.");
    await page.click("#saveBtn");
    await expect.poll(() => requests.filter((r) => r.method === "PATCH" && r.url.includes("cr714_dt_act_fctbls")).length).toBe(1);
    await clickAccount("1002");
    await expect(page.locator("#accountName")).toHaveText("Harbor Logistics");
    await expect(page.locator("#activityList")).toContainText("Need pricing guidance", { timeout: 10000 });
    await page.fill("#managerMessage", "Draft for Harbor.");
    await expect(page.locator(".toast.success")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("#accountName")).toHaveText("Harbor Logistics");
    await expect(page.locator("#activityList")).toContainText("Need pricing guidance");
    await expect(page.locator("#activityList")).not.toContainText("Slow save note.");
    await expect(page.locator("#managerMessage")).toHaveValue("Draft for Harbor.");
    expect(pageErrors).toEqual([]);
  });
});

// Shared setup for Workforce Playwright specs: fake MSAL session, local fixture data,
// and no outside network calls. The app is served from a local static server.

const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { expect } = require("@playwright/test");

const DATAVERSE_HOST = "org23279050.crm.dynamics.com";
const ADMIN_ACCOUNT = {
  name: "Emery Dunbar",
  username: "emery.dunbar@example.com",
  homeAccountId: "mock.workforce",
  localAccountId: "mock-workforce",
  tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401",
  environment: "login.windows.net",
};

function pad2(value) { return String(value).padStart(2, "0"); }
function isoDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
function parseIso(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}
function addDays(value, days) {
  const date = parseIso(value);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}
function atTime(date, time = "08:00:00") { return `${date}T${time}Z`; }
function isWeekend(value) {
  const day = parseIso(value).getDay();
  return day === 0 || day === 6;
}
function previousWeekday(value) {
  let date = value;
  while (isWeekend(date)) date = addDays(date, -1);
  return date;
}
function nextWeekBoardDate(value) {
  // The app week board shows Monday to Friday. Pick the Wednesday of the week
  // that the "Next" button shows, so the date is always on the board.
  return addDays(value, 10 - parseIso(value).getDay());
}
function boardWeekday(value) {
  // The app drops weekend request dates and its week board shows Monday to
  // Friday. On a weekend, use the nearest weekday in the open week board.
  const day = parseIso(value).getDay();
  if (day === 6) return addDays(value, -1);
  if (day === 0) return addDays(value, 1);
  return value;
}

function buildWorkforceFixture() {
  const today = isoDate(new Date());
  const calendarDay = boardWeekday(today);
  const yesterday = addDays(today, -1);
  const nextWeek = nextWeekBoardDate(today);
  // The app drops weekend request dates. Use the last weekday on or before
  // today - 12 so the make-up request always has a record and make-up shift.
  const missedDate = previousWeekday(addDays(today, -12));
  const [year, month, day] = today.split("-");
  const makeupLine = `${Number(month)}/${Number(day)}/${year} - 09:00 AM - 11:00 AM - 02:00 - [Scheduled]`;

  const employees = [
    {
      cr714_employeeinformation1id: "10000000-0000-4000-8000-000000000001",
      cr714_employeename: "Avery Stone",
      cr714_emailaddress: "avery.stone@example.com",
      cr714_department: "Operations",
      cr714_title: "Representative",
      cr714_supervisors: "Alex Morgan",
      cr714_managerassigned: "Alex Morgan",
      cr714_location: "Daytona",
      cr714_status: "Active",
      statecode: 0,
      cr714_loopnumber: "1001",
    },
    {
      cr714_employeeinformation1id: "10000000-0000-4000-8000-000000000002",
      cr714_employeename: "Blair Chen",
      cr714_emailaddress: "blair.chen@example.com",
      cr714_department: "Fulfillment",
      cr714_title: "Representative",
      cr714_supervisors: "Alex Morgan",
      cr714_managerassigned: "Alex Morgan",
      cr714_location: "Daytona",
      cr714_status: "Active",
      statecode: 0,
      cr714_loopnumber: "1002",
    },
    {
      cr714_employeeinformation1id: "10000000-0000-4000-8000-000000000003",
      cr714_employeename: "Morgan Reed",
      cr714_emailaddress: "morgan.reed@example.com",
      cr714_department: "Operations",
      cr714_title: "Representative",
      cr714_supervisors: "Alex Morgan",
      cr714_managerassigned: "Alex Morgan",
      cr714_location: "Daytona",
      cr714_status: "Active",
      statecode: 0,
      cr714_loopnumber: "1003",
    },
    {
      cr714_employeeinformation1id: "10000000-0000-4000-8000-000000000004",
      cr714_employeename: "Casey Ghost",
      cr714_emailaddress: "casey.ghost@example.com",
      cr714_department: "Operations",
      cr714_title: "Representative",
      cr714_location: "Daytona",
      cr714_status: "",
      statecode: 1,
      cr714_loopnumber: "1004",
    },
    {
      cr714_employeeinformation1id: "10000000-0000-4000-8000-000000000005",
      cr714_employeename: "Dana Former",
      cr714_emailaddress: "dana.former@example.com",
      cr714_department: "Operations",
      cr714_title: "Representative",
      cr714_location: "Daytona",
      cr714_status: "",
      "cr714_status@OData.Community.Display.V1.FormattedValue": "Terminated",
      cr714_lastdayofemployment: yesterday,
      statecode: 0,
      cr714_loopnumber: "1005",
    },
  ];

  const timeRows = [
    {
      cr714_timeoff_2id: "20000000-0000-4000-8000-000000000001",
      cr714_id: "A-PTO-1001",
      cr714_name: "Avery Stone",
      cr714_email: "avery.stone@example.com",
      cr714_department: "Operations",
      cr714_leavetype: "PTO",
      cr714_startdate: atTime(calendarDay),
      cr714_enddate: atTime(calendarDay),
      cr714_managerapproval: "Approved",
      cr714_occurrence: "0",
      cr714_ptohoursrequested: "8",
      cr714_requestnotes: "Family day",
      cr714_csrattendancetracker: "A-PTO-1001|Approved|PTO|8",
      createdon: atTime(today, "07:10:00"),
      modifiedon: atTime(today, "07:10:00"),
      cr714_completiontime: atTime(today, "07:05:00"),
    },
    {
      cr714_timeoff_2id: "20000000-0000-4000-8000-000000000002",
      cr714_id: "A-CO-1002",
      cr714_name: "Morgan Reed",
      cr714_email: "morgan.reed@example.com",
      cr714_department: "Operations",
      cr714_leavetype: "Call Out",
      cr714_startdate: atTime(calendarDay),
      cr714_enddate: atTime(calendarDay),
      cr714_managerapproval: "Approved",
      cr714_occurrence: "1",
      cr714_requestnotes: "Sick call",
      cr714_csrattendancetracker: "A-CO-1002|Approved|Call Out|8",
      createdon: atTime(today, "07:20:00"),
      modifiedon: atTime(today, "07:20:00"),
      cr714_completiontime: atTime(today, "07:15:00"),
    },
    {
      cr714_timeoff_2id: "20000000-0000-4000-8000-000000000003",
      cr714_id: "A-PTO-1003",
      cr714_name: "Avery Stone",
      cr714_email: "avery.stone@example.com",
      cr714_department: "Operations",
      cr714_leavetype: "PTO",
      cr714_startdate: atTime(nextWeek),
      cr714_enddate: atTime(nextWeek),
      cr714_managerapproval: "Approved",
      cr714_occurrence: "0",
      cr714_ptohoursrequested: "8",
      cr714_requestnotes: "Next week PTO",
      cr714_csrattendancetracker: "A-PTO-1003|Approved|PTO|8",
      createdon: atTime(today, "07:30:00"),
      modifiedon: atTime(today, "07:30:00"),
      cr714_completiontime: atTime(today, "07:25:00"),
    },
    {
      cr714_timeoff_2id: "20000000-0000-4000-8000-000000000004",
      cr714_id: "M-MU-1004",
      cr714_name: "Blair Chen",
      cr714_email: "blair.chen@example.com",
      cr714_department: "Fulfillment",
      cr714_leavetype: "Make up Time",
      cr714_startdate: atTime(missedDate),
      cr714_enddate: atTime(missedDate),
      cr714_managerapproval: "Approved",
      cr714_occurrence: "0",
      cr714_requestnotes: makeupLine,
      cr714_makeuptime: makeupLine,
      cr714_csrattendancetracker: "M-MU-1004|Approved|Make up Time|2",
      createdon: atTime(missedDate, "08:30:00"),
      modifiedon: atTime(today, "08:00:00"),
      cr714_completiontime: atTime(missedDate, "08:00:00"),
    },
    {
      cr714_timeoff_2id: "20000000-0000-4000-8000-000000000005",
      cr714_id: "M-NIGHT-1005",
      cr714_name: "Riley Night",
      cr714_email: "riley.night@example.com",
      cr714_department: "Management",
      cr714_leavetype: "Night Shift Manager",
      cr714_startdate: atTime(calendarDay),
      cr714_enddate: atTime(calendarDay),
      cr714_managerapproval: "Approved",
      cr714_occurrence: "0",
      cr714_requestnotes: "Night manager coverage from the Time Off log",
      cr714_csrattendancetracker: "M-NIGHT-1005|Approved|Night Shift Manager|8",
      createdon: atTime(today, "06:40:00"),
      modifiedon: atTime(today, "06:40:00"),
      cr714_completiontime: atTime(today, "06:35:00"),
    },
  ];

  // Retired Night Shift Schedule rows. Workforce must not request or show these.
  const scheduleRows = [
    {
      cr714_night_shift_scheduleid: "30000000-0000-4000-8000-000000000001",
      cr714_date: calendarDay,
      cr714_manageremail: "jordan.vale@example.com",
      cr714_manageronduty: "Jordan Vale",
    },
  ];

  return { today, calendarDay, yesterday, nextWeek, missedDate, makeupLine, employees, timeRows, scheduleRows };
}

async function startWorkforceServer() {
  const mod = await import(pathToFileURL(path.join(__dirname, "..", "..", "release", "daytona-utility-main", "tests", "server.mjs")).href);
  return mod.startServer(0);
}

async function stubSession(page, account = ADMIN_ACCOUNT) {
  await page.addInitScript((session) => {
    const noop = () => {};
    class PublicClientApplication {
      getAllAccounts() { return [session]; }
      getActiveAccount() { return session; }
      setActiveAccount() {}
      handleRedirectPromise() { return Promise.resolve({ account: session }); }
      acquireTokenSilent() { return Promise.resolve({ accessToken: "mock-token", account: session, expiresOn: new Date(Date.now() + 3600e3) }); }
      acquireTokenPopup() { return this.acquireTokenSilent(); }
      loginPopup() { return Promise.resolve({ account: session }); }
      loginRedirect() { return Promise.resolve(); }
      logoutPopup() { return Promise.resolve(); }
      addEventCallback() { return "mock"; }
      removeEventCallback() {}
      enableAccountStorageEvents() {}
      disableAccountStorageEvents() {}
      getLogger() { return { verbose: noop, info: noop, warning: noop, error: noop }; }
    }
    Object.defineProperty(window, "msal", {
      configurable: true,
      get: () => ({
        PublicClientApplication,
        EventType: {},
        LogLevel: {},
        BrowserCacheLocation: { LocalStorage: "localStorage" },
        InteractionRequiredAuthError: class extends Error {},
      }),
      set: () => {},
    });
  }, account);
}

async function stubWorkforceNetwork(page, baseUrl, fixture) {
  const baseOrigin = new URL(baseUrl).origin;
  const state = {
    scheduleRows: fixture.scheduleRows.map((row) => ({ ...row })),
    timeOffMode: "ok",
    syncDelayMs: 0,
    requests: [],
    patches: [],
  };

  const json = (route, status, body) => route.fulfill({
    status,
    contentType: "application/json; charset=utf-8",
    body: body === undefined ? "" : JSON.stringify(body),
  });

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === baseOrigin) return route.continue();

    if (url.hostname === DATAVERSE_HOST) {
      const method = request.method();
      if (method === "GET") {
        const entity = url.pathname.split("/").filter(Boolean).pop() || "";
        const filter = url.searchParams.get("$filter") || "";
        const mainRequest = !filter.includes("cr714_csrattendancetracker eq null");
        if (mainRequest) state.requests.push({ entity, filter, url: url.href });
        if (state.syncDelayMs > 0 && mainRequest) await new Promise((resolve) => setTimeout(resolve, state.syncDelayMs));
        if (entity === "cr714_employeeinformation1s") return json(route, 200, { value: fixture.employees });
        if (entity === "cr714_timeoff_2s") {
          if (!mainRequest) return json(route, 200, { value: [] });
          if (state.timeOffMode === "fail") return json(route, 500, { error: { message: "Temporary Time Off failure" } });
          return json(route, 200, { value: fixture.timeRows });
        }
        if (entity === "cr714_night_shift_schedules") {
          return json(route, 200, { value: state.scheduleRows });
        }
        return json(route, 200, { value: [] });
      }
      if (method === "PATCH" || method === "POST") {
        state.patches.push({ method, url: url.href, body: request.postData() });
        if (method === "POST") {
          const newId = `40000000-0000-4000-8000-${String(state.patches.length).padStart(12, "0")}`;
          return route.fulfill({ status: 204, headers: { "OData-EntityId": `${url.href}(${newId})`, "Access-Control-Expose-Headers": "OData-EntityId" }, body: "" });
        }
        return route.fulfill({ status: 204, body: "" });
      }
      if (method === "DELETE") {
        state.patches.push({ method, url: url.href, body: "" });
        return route.fulfill({ status: 204, body: "" });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    }

    if (url.hostname === "graph.microsoft.com") {
      return json(route, 200, { displayName: ADMIN_ACCOUNT.name, mail: ADMIN_ACCOUNT.username });
    }
    if (url.hostname.endsWith("login.microsoftonline.com")) return json(route, 200, {});
    if (url.hostname === "alcdn.msauth.net" || url.hostname.includes("cdnjs.cloudflare.com")) {
      return route.fulfill({ status: 200, contentType: "text/javascript; charset=utf-8", body: "" });
    }
    if (url.hostname.includes("sharepoint.com")) {
      return route.fulfill({ status: 200, contentType: "text/javascript; charset=utf-8", body: "" });
    }
    return route.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "" });
  });

  return state;
}

async function openWorkforce(page, baseUrl, fixture = buildWorkforceFixture()) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await stubSession(page);
  const network = await stubWorkforceNetwork(page, baseUrl, fixture);
  await page.goto(`${baseUrl}/Workforce.html`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const status = document.getElementById("syncStatus");
    const cover = document.getElementById("syncCover");
    return status?.dataset.state === "success"
      && !document.body.classList.contains("syncing")
      && !cover?.classList.contains("show")
      && Boolean(document.querySelector("#view .kpis"));
  }, null, { timeout: 30000 });
  await expect(page.locator("#view .kpis")).toBeVisible();
  return { errors, network, fixture };
}

module.exports = {
  ADMIN_ACCOUNT,
  addDays,
  buildWorkforceFixture,
  openWorkforce,
  startWorkforceServer,
  stubSession,
  stubWorkforceNetwork,
};

// Regression: ACT Cadence visibility follows both Cadence Rep (cr714_accountrep)
// and Retention Rep (cr714_retentionrep), even when other datasets belong to a
// different rep. Run: npx playwright test tests/act-cadence-visibility.spec.js --reporter=line

const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "mock-data.json"), "utf8"));
const PASSTHROUGH = [
  "127.0.0.1", "localhost", "wb-dt.github.io",
  "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "unpkg.com",
  "fonts.googleapis.com", "fonts.gstatic.com", "kit.fontawesome.com",
  "raw.githubusercontent.com",
];

let server;
let baseUrl;

test.beforeAll(async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, "..", "release", "daytona-utility-main", "tests", "server.mjs")).href);
  server = await mod.startServer(0);
  baseUrl = server.url;
});

test.afterAll(async () => {
  if (server) await server.close();
});

async function stubSession(page, rep) {
  await page.addInitScript((name) => {
    const account = {
      name, username: "test.rep@example.com",
      tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401",
      environment: "login.windows.net", homeAccountId: "mock.1", localAccountId: "mock-1",
    };
    const noop = () => {};
    class PublicClientApplication {
      getAllAccounts() { return [account]; }
      getActiveAccount() { return account; }
      setActiveAccount() {}
      handleRedirectPromise() { return Promise.resolve({ account }); }
      acquireTokenSilent() { return Promise.resolve({ accessToken: "mock-token", account, expiresOn: new Date(Date.now() + 3600e3) }); }
      acquireTokenPopup() { return this.acquireTokenSilent(); }
      loginPopup() { return Promise.resolve({ account }); }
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
        PublicClientApplication, EventType: {}, LogLevel: {},
        BrowserCacheLocation: { LocalStorage: "localStorage" },
        InteractionRequiredAuthError: class extends Error {},
      }),
      set: () => {},
    });
    try {
      const n = new Date(), p = (v) => String(v).padStart(2, "0");
      localStorage.setItem("act.auth.freshLoginDate.v1", `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`);
    } catch {}
  }, rep);
}

function tokenizeFilter(filter) {
  const tokens = [];
  let index = 0;
  while (index < filter.length) {
    const ch = filter[index];
    if (/\s/.test(ch)) { index += 1; continue; }
    if (ch === "(" || ch === ")") { tokens.push(ch); index += 1; continue; }
    if (ch === "'") {
      let value = "";
      let cursor = index + 1;
      while (cursor < filter.length) {
        if (filter[cursor] === "'") {
          if (filter[cursor + 1] === "'") { value += "'"; cursor += 2; continue; }
          break;
        }
        value += filter[cursor];
        cursor += 1;
      }
      tokens.push({ type: "string", value });
      index = cursor + 1;
      continue;
    }
    let cursor = index;
    while (cursor < filter.length && !/[\s()']/.test(filter[cursor])) cursor += 1;
    const word = filter.slice(index, cursor);
    index = cursor;
    const lower = word.toLowerCase();
    if (["and", "or", "eq", "ne", "gt", "ge", "lt", "le"].includes(lower)) tokens.push({ type: "op", value: lower });
    else if (/^-?\d+(?:\.\d+)?$/.test(word)) tokens.push({ type: "number", value: Number(word) });
    else if (lower === "null") tokens.push({ type: "null", value: null });
    else tokens.push({ type: "field", value: word });
  }
  return tokens;
}

function matchesFilter(row, rawFilter) {
  if (!rawFilter) return true;
  const tokens = tokenizeFilter(rawFilter);
  let position = 0;
  const peek = () => tokens[position];
  const parseComparison = () => {
    const fieldToken = tokens[position++];
    const operator = tokens[position++]?.value;
    const valueToken = tokens[position++];
    if (!fieldToken || fieldToken.type !== "field" || !operator || !valueToken) throw new Error("Unsupported filter: " + rawFilter);
    const field = fieldToken.value;
    const expected = valueToken.type === "null" ? null : valueToken.value;
    return (record) => {
      const actual = record ? record[field] : undefined;
      const actualText = String(actual ?? "").trim().toLowerCase();
      const expectedText = String(expected ?? "").trim().toLowerCase();
      if (operator === "eq") return expected === null ? (actual === null || actual === undefined || actual === "") : actualText === expectedText;
      if (operator === "ne") return expected === null ? !(actual === null || actual === undefined || actual === "") : actualText !== expectedText;
      const left = Number(actual), right = Number(expected);
      if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
      if (operator === "gt") return left > right;
      if (operator === "ge") return left >= right;
      if (operator === "lt") return left < right;
      if (operator === "le") return left <= right;
      return false;
    };
  };
  const parsePrimary = () => {
    if (peek() === "(") {
      position += 1;
      const expression = parseOr();
      if (peek() === ")") position += 1;
      return expression;
    }
    return parseComparison();
  };
  const parseAnd = () => {
    let left = parsePrimary();
    while (peek()?.type === "op" && peek().value === "and") {
      position += 1;
      const right = parsePrimary();
      const previous = left;
      left = (record) => previous(record) && right(record);
    }
    return left;
  };
  const parseOr = () => {
    let left = parseAnd();
    while (peek()?.type === "op" && peek().value === "or") {
      position += 1;
      const right = parseAnd();
      const previous = left;
      left = (record) => previous(record) || right(record);
    }
    return left;
  };
  const expression = parseOr();
  if (position !== tokens.length) throw new Error("Unsupported filter: " + rawFilter);
  return expression(row);
}

function buildData() {
  const am = structuredClone(fixture.cr714_accountmanagementdatasets.value[0]);
  am.cr714_accountnum = "C-CAD-1";
  am.cr714_accountname = "Cadence Case Co";
  am.cr714_rep = "Account Manager";
  am.cr714_action = "Call";
  am.cr714_actionmessage = "AM message";
  am.cr714_accountmanagementnotes = "AM note";
  am.cr714_managernotes = "";
  am.cr714_followup = "";
  am.cr714_actionemailsent = null;

  const cad = structuredClone(fixture.cr714_cadencedatasets.value[0]);
  cad.cr714_accountnum = "C-CAD-1";
  cad.cr714_company = "Cadence Case Co";
  cad.cr714_accountrep = "Cadence Rep";
  cad.cr714_retentionrep = "Retention Rep";
  cad.cr714_action = "Email";
  cad.cr714_actionmessage = "Cadence message";
  cad.cr714_qbnotes = "Cadence note";
  cad.cr714_managernotes = "";
  cad.cr714_followup = "";
  cad.cr714_actionemailsent = null;

  const employee = structuredClone(fixture.cr714_employeeinformation1s.value[0]);
  return {
    cr714_accountmanagementdatasets: { value: [am] },
    cr714_cadencedatasets: { value: [cad] },
    cr714_prospectingdatasets: { value: [] },
    cr714_louisebrowndatasets: { value: [] },
    cr714_leads_2s: { value: [] },
    cr714_employeeinformation1s: { value: [employee] },
    cr714_dt_act_fctbls: { value: [] },
  };
}

async function stubNetwork(page, data, rep, options = {}) {
  const cadenceRequests = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const host = url.hostname;
    if (host.endsWith("crm.dynamics.com")) {
      const name = url.pathname.split("/").find((part) => part.startsWith("cr714_"));
      const filter = url.searchParams.get("$filter") || "";
      const select = url.searchParams.get("$select") || "";
      if (name === "cr714_cadencedatasets") {
        cadenceRequests.push({ filter, select, url: url.href });
        if (options.rejectAccountRep && (filter.includes("cr714_accountrep") || select.includes("cr714_accountrep"))) {
          return route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "0x80060888", message: "Could not find a property named 'cr714_accountrep' on type 'Microsoft.Dynamics.CRM.cr714_cadencedataset'." } }),
          });
        }
      }
      if (name === "cr714_employeeinformation1s") {
        if (filter.includes("cr714_employeename")) {
          const employee = { ...data.cr714_employeeinformation1s.value[0], cr714_employeename: rep };
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [employee] }) });
        }
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
      }
      const entity = name && data[name];
      if (entity) {
        let rows = (entity.value || []).filter((row) => matchesFilter(row, filter));
        if (options.rejectAccountRep && name === "cr714_cadencedatasets") {
          rows = rows.map((row) => {
            const copy = { ...row };
            delete copy.cr714_accountrep;
            return copy;
          });
        }
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: rows }) });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
    }
    if (host === "graph.microsoft.com") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ displayName: rep, mail: "test.rep@example.com" }) });
    if (host.endsWith("login.microsoftonline.com")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    if (PASSTHROUGH.includes(host)) return route.continue();
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  return cadenceRequests;
}

async function openCadenceAct(page, { rep, data, options = {}, expectedTotal = 1 }) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await stubSession(page, rep);
  const cadenceRequests = await stubNetwork(page, data, rep, options);
  await page.goto(`${baseUrl}/ACTPrerelease.html`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction((expected) => (document.getElementById("stat-total")?.textContent || "").trim() === String(expected), expectedTotal, { timeout: 45000 });
  await expect(page.locator("#record-gallery-list > div.gallery-item").first()).toBeVisible();
  const ack = page.getByRole("button", { name: /Acknowledge/i });
  if (await ack.isVisible().catch(() => false)) await ack.click();
  await expect.poll(() => page.evaluate(() => window.currentFilteredList?.length || 0)).toBe(expectedTotal);
  return { errors, cadenceRequests };
}

async function summaries(page) {
  return page.evaluate(() => (window.currentFilteredList || []).map((record) => ({
    id: record.cr714_id,
    rep: record.cr714_rep,
    repSource: record.rep_source,
    sources: (record.sources || []).map((source) => source.type),
  })));
}

test("1. Cadence rep sees a Cadence record when other datasets belong to another rep", async ({ page }) => {
  const { errors, cadenceRequests } = await openCadenceAct(page, { rep: "Cadence Rep", data: buildData() });

  expect(cadenceRequests.length).toBeGreaterThan(0);
  expect(cadenceRequests[0].filter).toContain("cr714_accountrep eq 'Cadence Rep'");
  expect(cadenceRequests[0].filter).toContain("cr714_retentionrep eq 'Cadence Rep'");
  expect(cadenceRequests[0].select).toContain("cr714_accountrep");
  expect(cadenceRequests[0].select).toContain("cr714_retentionrep");

  expect(await summaries(page)).toEqual([{ id: "C-CAD-1", rep: "Cadence Rep", repSource: "Cadence Rep", sources: ["Cadence"] }]);
  await expect(page.locator("#record-gallery-list > div.gallery-item").first()).toContainText("C-CAD-1");
  expect(errors).toEqual([]);
});

test("2. Retention rep still sees a Cadence record assigned to a different Cadence rep", async ({ page }) => {
  const { errors } = await openCadenceAct(page, { rep: "Retention Rep", data: buildData() });

  expect(await summaries(page)).toEqual([{ id: "C-CAD-1", rep: "Cadence Rep", repSource: "Cadence Rep", sources: ["Cadence"] }]);
  expect(errors).toEqual([]);
});

test("3. Cadence rep names with an apostrophe are escaped in the OData filter", async ({ page }) => {
  const data = buildData();
  data.cr714_cadencedatasets.value[0].cr714_accountrep = "O'Brien Rep";
  data.cr714_cadencedatasets.value[0].cr714_retentionrep = "Someone Else";
  const { errors, cadenceRequests } = await openCadenceAct(page, { rep: "O'Brien Rep", data });

  expect(cadenceRequests[0].filter).toContain("cr714_accountrep eq 'O''Brien Rep'");
  expect(cadenceRequests[0].filter).not.toContain("cr714_accountrep eq 'O'Brien Rep'");
  expect(await summaries(page)).toEqual([{ id: "C-CAD-1", rep: "O'Brien Rep", repSource: "Cadence Rep", sources: ["Cadence"] }]);
  expect(errors).toEqual([]);
});

test("4. Cadence query adapts when the schema has no cr714_accountrep column", async ({ page }) => {
  const { errors, cadenceRequests } = await openCadenceAct(page, {
    rep: "Retention Rep",
    data: buildData(),
    options: { rejectAccountRep: true },
  });

  expect(cadenceRequests.length).toBeGreaterThanOrEqual(2);
  expect(cadenceRequests[0].filter).toContain("cr714_accountrep");
  const last = cadenceRequests[cadenceRequests.length - 1];
  expect(last.filter).not.toContain("cr714_accountrep");
  expect(last.filter).toContain("cr714_retentionrep eq 'Retention Rep'");
  expect(last.select).not.toContain("cr714_accountrep");
  expect(last.select).toContain("cr714_retentionrep");
  expect(await summaries(page)).toEqual([{ id: "C-CAD-1", rep: "Retention Rep", repSource: "Retention Rep", sources: ["Cadence"] }]);
  expect(errors).toEqual([]);
});

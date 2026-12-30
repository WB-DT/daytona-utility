// Shared setup for the BevLytiq Sales Hub specs: fake MSAL session, fake Dataverse
// from bevlytiq-sales-hub/mock-data*.json, and no outside network calls.
// Nothing here touches a real tenant.

const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = path.join(__dirname, "..", "..");
const FIXTURE_DIR = path.join(ROOT, "bevlytiq-sales-hub");
const DV_HOST = "org23279050.crm.dynamics.com";
const APP_FILE = path.join(ROOT, "release", "daytona-utility-main", "BevLytiq_Sales_Hub.html");

const ACCOUNTS = {
  jordan: { name: "Jordan Reyes", username: "jordan.reyes@example.com", homeAccountId: "mock.jordan", localAccountId: "mock-jordan", tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401", environment: "login.windows.net" },
  dana: { name: "Dana Whitfield", username: "dana.whitfield@example.com", homeAccountId: "mock.dana", localAccountId: "mock-dana", tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401", environment: "login.windows.net" },
  casey: { name: "Casey Nolan", username: "casey.nolan@example.com", homeAccountId: "mock.casey", localAccountId: "mock-casey", tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401", environment: "login.windows.net" },
  stranger: { name: "Alex Stranger", username: "alex.stranger@example.com", homeAccountId: "mock.stranger", localAccountId: "mock-stranger", tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401", environment: "login.windows.net" },
};

function loadFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, name), "utf8"));
}
const dealFixture = () => loadFixture("mock-data.json");
const logFixture = () => loadFixture("mock-data-logmode.json");

async function startServer() {
  const mod = await import(pathToFileURL(path.join(ROOT, "release", "daytona-utility-main", "tests", "server.mjs")).href);
  return mod.startServer(0);
}

// opts.account: account object or null (starts signed out)
// opts.silentFails: acquireTokenSilent rejects until loginPopup runs
async function stubMsal(page, opts = {}) {
  await page.addInitScript((cfg) => {
    const sessionKey = "__mockSignedOut";
    const failKey = "__mockSilentFail";
    let cur = sessionStorage.getItem(sessionKey) === "1" ? null : cfg.account;
    let silentFails = cfg.silentFails || sessionStorage.getItem(failKey) === "1";
    const calls = { loginPopup: 0, logoutPopup: 0, acquireTokenSilent: 0, acquireTokenPopup: 0 };
    window.__msalCalls = calls;
    const token = () => ({ accessToken: "mock-token", account: cur, expiresOn: Date.now() + 3600e3, idToken: "mock-id" });
    const noop = () => {};
    class PublicClientApplication {
      getAllAccounts() { return cur ? [cur] : []; }
      getActiveAccount() { return cur; }
      setActiveAccount() {}
      handleRedirectPromise() { return Promise.resolve(null); }
      acquireTokenSilent() {
        calls.acquireTokenSilent++;
        if (!cur) return Promise.reject(Object.assign(new Error("No signed-in Microsoft account is available."), { name: "InteractionRequiredAuthError" }));
        if (silentFails) return Promise.reject(new Error("Failed to fetch"));
        return Promise.resolve(token());
      }
      acquireTokenPopup() { calls.acquireTokenPopup++; if (!cur) return Promise.reject(new Error("Sign-in required")); return Promise.resolve(token()); }
      loginPopup() {
        calls.loginPopup++;
        cur = cfg.account || cfg.loginAccount;
        silentFails = false;
        try { sessionStorage.removeItem(sessionKey); sessionStorage.removeItem(failKey); } catch (e) {}
        return Promise.resolve({ account: cur, accessToken: "mock-token" });
      }
      loginRedirect() { return Promise.resolve(); }
      logoutPopup() {
        calls.logoutPopup++;
        cur = null;
        try { sessionStorage.setItem(sessionKey, "1"); } catch (e) {}
        return Promise.resolve();
      }
      clearCache() { try { localStorage.clear(); } catch (e) {} }
      addEventCallback() { return "mock"; }
      removeEventCallback() {}
      enableAccountStorageEvents() {}
      disableAccountStorageEvents() {}
      getLogger() { return { verbose: noop, info: noop, warning: noop, error: noop }; }
    }
    Object.defineProperty(window, "msal", {
      configurable: true,
      get: () => ({ PublicClientApplication, EventType: {}, LogLevel: {}, BrowserCacheLocation: { LocalStorage: "localStorage" }, InteractionRequiredAuthError: class extends Error {} }),
      set: () => {},
    });
  }, { account: opts.account || null, loginAccount: opts.loginAccount || null, silentFails: !!opts.silentFails });
}

// opts.missing: logical names that answer 404; opts.metadataDenied: EntityDefinitions answer 403;
// opts.paginate: first page returns half the rows and an @odata.nextLink;
// opts.writeFail: PATCH/POST answer state.failStatus until cleared.
async function stubNetwork(page, baseUrl, fixture, opts = {}) {
  const baseOrigin = new URL(baseUrl).origin;
  const state = {
    entities: {},
    writes: [],
    apiLog: [],
    missing: new Set(opts.missing || []),
    metadataDenied: !!opts.metadataDenied,
    paginate: !!opts.paginate,
    writeFail: !!opts.writeFail,
    failStatus: opts.failStatus || 400,
    failMessage: opts.failMessage || "Simulated Dataverse rejection",
    delayLogMs: opts.delayLogMs || 0,
    nextId: 1,
  };
  Object.keys(fixture.tables).forEach((logical) => {
    const t = fixture.tables[logical];
    state.entities[t.entitySet] = t.rows.map((r) => JSON.parse(JSON.stringify(r)));
  });
  const json = (route, status, body) => route.fulfill({ status, contentType: "application/json; charset=utf-8", body: body === undefined ? "" : JSON.stringify(body) });

  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    if (url.origin === baseOrigin) return route.continue();

    if (url.hostname === DV_HOST) {
      const auth = req.headers()["authorization"] || "";
      state.apiLog.push({ method, path: url.pathname + url.search, auth: auth ? "Bearer present" : "none" });
      if (auth !== "Bearer mock-token") return json(route, 401, { error: { code: "0x80040216", message: "Unauthorized" } });
      const p = decodeURIComponent(url.pathname);
      const tableFor = (logical) => Object.keys(fixture.tables).map((k) => fixture.tables[k]).find((t) => t.logical === logical);
      const selectError = (select, allowed, typeName) => {
        if (!select) return "";
        const bad = select.split(",").map((s) => s.trim()).filter(Boolean).find((s) => !allowed.includes(s));
        return bad ? `Could not find a property named '${bad}' on type '${typeName}'.` : "";
      };
      let m = p.match(/\/EntityDefinitions\(LogicalName='([^']+)'\)\/Attributes$/);
      if (m) {
        const t = tableFor(m[1]);
        if (!t || state.missing.has(m[1])) return json(route, 404, { error: { message: "Table not found: " + m[1] } });
        if (state.metadataDenied) return json(route, 403, { error: { message: "Forbidden" } });
        const err = selectError(url.searchParams.get("$select"), ["LogicalName", "AttributeType", "IsValidForCreate", "IsValidForUpdate", "IsSecured"], "Microsoft.Dynamics.CRM.AttributeMetadata");
        if (err) return json(route, 400, { error: { code: "0x80060888", message: err } });
        return json(route, 200, { value: t.attributes });
      }
      m = p.match(/\/EntityDefinitions\(LogicalName='([^']+)'\)\/Attributes\/Microsoft\.Dynamics\.CRM\.(String|Memo|Picklist)AttributeMetadata$/);
      if (m) {
        const t = tableFor(m[1]);
        if (!t || state.missing.has(m[1])) return json(route, 404, { error: { message: "Table not found: " + m[1] } });
        if (state.metadataDenied) return json(route, 403, { error: { message: "Forbidden" } });
        const kind = m[2];
        const allowed = kind === "Picklist" ? ["LogicalName", "OptionSet", "AttributeType"] : ["LogicalName", "MaxLength", "AttributeType"];
        const err = selectError(url.searchParams.get("$select"), allowed, "Microsoft.Dynamics.CRM." + kind + "AttributeMetadata");
        if (err) return json(route, 400, { error: { code: "0x80060888", message: err } });
        const list = t.attributes.filter((a) => String(a.AttributeType || "").toLowerCase() === kind.toLowerCase());
        return json(route, 200, { value: list.map((a) => (kind === "Picklist" ? { LogicalName: a.LogicalName, AttributeType: a.AttributeType, OptionSet: a.OptionSet } : { LogicalName: a.LogicalName, AttributeType: a.AttributeType, MaxLength: a.MaxLength })) });
      }
      m = p.match(/\/EntityDefinitions\(LogicalName='([^']+)'\)$/);
      if (m) {
        const t = tableFor(m[1]);
        if (!t || state.missing.has(m[1])) return json(route, 404, { error: { message: "Table not found: " + m[1] } });
        if (state.metadataDenied) return json(route, 403, { error: { message: "Forbidden" } });
        return json(route, 200, { LogicalName: t.logical, EntitySetName: t.entitySet, PrimaryIdAttribute: t.idAttr, PrimaryNameAttribute: t.nameAttr });
      }
      const base = "/api/data/v9.2/";
      if (p.startsWith(base)) {
        const rest = p.slice(base.length);
        const mm = rest.match(/^([A-Za-z0-9_]+)(?:\(([^)]+)\))?$/);
        if (!mm) return json(route, 400, { error: { message: "Bad path " + p } });
        const es = mm[1];
        const rid = mm[2] ? mm[2].replace(/[{}']/g, "") : null;
        const logical = Object.keys(fixture.tables).find((k) => fixture.tables[k].entitySet === es);
        if (!logical) return json(route, 404, { error: { message: "Entity set not found: " + es } });
        const t = fixture.tables[logical];
        if (state.missing.has(logical)) return json(route, 404, { error: { message: "Table not found" } });
        const rows = state.entities[es];
        if (method === "GET") {
          if (rid) {
            const row = rows.find((r) => r[t.idAttr] === rid);
            return row ? json(route, 200, row) : json(route, 404, { error: { message: "Record not found" } });
          }
          if (state.delayLogMs && logical === "cr714_beveragelog") await new Promise((r) => setTimeout(r, state.delayLogMs));
          if (state.paginate) {
            const half = Math.ceil(rows.length / 2);
            if (!url.searchParams.get("$skiptoken")) return json(route, 200, { value: rows.slice(0, half), "@odata.nextLink": `https://${DV_HOST}/api/data/v9.2/${es}?$skiptoken=2` });
            return json(route, 200, { value: rows.slice(half) });
          }
          return json(route, 200, { value: rows });
        }
        if (method === "PATCH") {
          const body = JSON.parse(req.postData() || "{}");
          const entry = { method, entitySet: es, id: rid, url: url.href, body, ok: !state.writeFail };
          state.writes.push(entry);
          if (state.writeFail) return json(route, state.failStatus, { error: { code: "0x80040203", message: state.failMessage } });
          if (!rid) return json(route, 400, { error: { message: "PATCH needs a record id" } });
          const row = rows.find((r) => r[t.idAttr] === rid);
          if (!row) return json(route, 404, { error: { message: "Record not found" } });
          Object.assign(row, body);
          return route.fulfill({ status: 204, body: "" });
        }
        if (method === "POST") {
          const body = JSON.parse(req.postData() || "{}");
          const newId = `a0000000-0000-4000-8000-${String(state.nextId++).padStart(12, "0")}`;
          state.writes.push({ method, entitySet: es, id: newId, url: url.href, body, ok: !state.writeFail });
          if (state.writeFail) return json(route, state.failStatus, { error: { code: "0x80040203", message: state.failMessage } });
          rows.push(Object.assign({ [t.idAttr]: newId }, body));
          return route.fulfill({ status: 204, headers: { "OData-EntityId": `${url.href}(${newId})`, "Access-Control-Expose-Headers": "OData-EntityId" }, body: "" });
        }
        return json(route, 405, { error: { message: "Method not allowed" } });
      }
      return json(route, 404, { error: { message: "Unhandled Dataverse path " + p } });
    }
    if (url.hostname === "fonts.googleapis.com") return route.fulfill({ status: 200, contentType: "text/css", body: "" });
    if (url.hostname === "alcdn.msauth.net") return route.fulfill({ status: 200, contentType: "text/javascript", body: "" });
    if (url.hostname === "fonts.gstatic.com") return route.fulfill({ status: 204, body: "" });
    return route.fulfill({ status: 200, contentType: "text/plain", body: "" });
  });
  return state;
}

// Open the app. opts: {fixture, account (default jordan), signedOut, silentFails, ...network opts, viewport}
async function openApp(page, baseUrl, opts = {}) {
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  const fixture = opts.fixture || dealFixture();
  const account = opts.signedOut ? null : (opts.account || ACCOUNTS.jordan);
  await stubMsal(page, { account, loginAccount: opts.loginAccount || ACCOUNTS.jordan, silentFails: !!opts.silentFails });
  const network = await stubNetwork(page, baseUrl, fixture, opts);
  if (opts.viewport) await page.setViewportSize(opts.viewport);
  await page.goto(`${baseUrl}/BevLytiq_Sales_Hub.html`, { waitUntil: "domcontentloaded" });
  return { errors, network, fixture };
}

async function waitPill(page, text) {
  await page.waitForFunction((want) => {
    const el = Array.from(document.querySelectorAll(".sync")).find((x) => x.offsetParent !== null);
    return !!el && el.textContent.includes(want);
  }, text, { timeout: 20000 });
}
async function waitWrite(network, predicate, timeout = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const hit = network.writes.find(predicate);
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("No matching Dataverse write within " + timeout + " ms. Writes: " + JSON.stringify(network.writes.map((w) => ({ method: w.method, id: w.id, ok: w.ok }))));
}
const navButton = (page, name) => page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: new RegExp(name, "i") });
const pipelineCount = async (page) => (await page.locator("#d-main .pg .ph .sub").innerText()).trim();
async function showClosed(page) {
  const sw = page.locator("#d-main .tools").getByRole("switch", { name: "Show won and lost" });
  if ((await sw.getAttribute("aria-checked")) !== "true") await sw.click();
}
async function openDeal(page, accountName) {
  await navButton(page, "Pipeline").click();
  const listBtn = page.locator("#d-main .seg").getByRole("button", { name: "List" });
  await listBtn.click();
  await page.locator("#d-main table.tbl tbody tr", { hasText: accountName }).first().click();
  await page.locator("#d-main h1", { hasText: accountName }).waitFor({ timeout: 10000 });
}

module.exports = { APP_FILE, FIXTURE_DIR, DV_HOST, ACCOUNTS, dealFixture, logFixture, startServer, stubMsal, stubNetwork, openApp, waitPill, waitWrite, navButton, pipelineCount, showClosed, openDeal };

// Shared fixture for the ACT measurement tools: session stub, network routes and CWV observers.
// Used by tools/perf_round.mjs and tools/cwv_probe.mjs.

import fs from "node:fs";

export const fixture = JSON.parse(fs.readFileSync("mock-data.json", "utf8"));
export const REP = fixture.meta.rep;

const ALLOW = [
  "127.0.0.1", "localhost", "wb-dt.github.io", "cdnjs.cloudflare.com", "cdn.jsdelivr.net",
  "fonts.googleapis.com", "fonts.gstatic.com", "unpkg.com", "kit.fontawesome.com", "raw.githubusercontent.com",
];

// Runs in the page. Always install, also for the login screen (SHELL=1).
export const observersScript = () => {
  window.__lcp = 0;
  window.__long = [];
  window.__tasks = [];
  window.__shifts = [];
  window.__events = [];
  const name = (node) => (node ? `${node.nodeName.toLowerCase()}${node.id ? "#" + node.id : ""}${node.className && typeof node.className === "string" ? "." + node.className.split(/\s+/).slice(0, 2).join(".") : ""}` : "?");
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__lcp = Math.max(window.__lcp, entry.startTime);
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__long.push(Math.round(entry.duration));
        window.__tasks.push({
          start: Math.round(entry.startTime),
          duration: Math.round(entry.duration),
          attribution: (entry.attribution || []).map((a) => `${a.containerType || ""} ${a.containerName || ""} ${a.containerSrc || ""}`.trim()),
        });
      }
    }).observe({ type: "longtask", buffered: true });
    // CLS: shifts without a recent input. Keep the sources so a shift can be named.
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.hadRecentInput) continue;
        window.__shifts.push({
          t: Math.round(entry.startTime),
          value: Math.round(entry.value * 1000) / 1000,
          sources: (entry.sources || []).map((s) => ({
            node: name(s.node),
            from: s.previousRect ? [Math.round(s.previousRect.x), Math.round(s.previousRect.y), Math.round(s.previousRect.width), Math.round(s.previousRect.height)] : null,
            to: s.currentRect ? [Math.round(s.currentRect.x), Math.round(s.currentRect.y), Math.round(s.currentRect.width), Math.round(s.currentRect.height)] : null,
          })),
        });
      }
    }).observe({ type: "layout-shift", buffered: true });
    // INP: every interaction, with its name, so the slowest one can be named.
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.interactionId) continue;
        window.__events.push({ name: entry.name, t: Math.round(entry.startTime), ms: Math.round(entry.duration), id: entry.interactionId });
      }
    }).observe({ type: "event", durationThreshold: 16, buffered: true });
  } catch {}
};

// Runs in the page. Skip it with SHELL=1 to measure the real login screen.
export const sessionScript = (rep) => {
  const account = {
    name: rep, username: "test.rep@example.com",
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
      BrowserCacheLocation: { LocalStorage: "localStorage", SessionStorage: "sessionStorage" },
      InteractionRequiredAuthError: class extends Error {},
    }),
    set: () => {},
  });
  try {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    localStorage.setItem("act.auth.freshLoginDate.v1", `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
  } catch {}
};

// Stub Dataverse, Graph and login; let the app and its CDNs through.
export async function installRoutes(page, { empty = false } = {}) {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    const host = url.hostname;
    if (host.endsWith("crm.dynamics.com")) {
      const set = url.pathname.split("/").find((p) => p.startsWith("cr714_"));
      if (set && fixture[set]) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(empty ? { value: [] } : fixture[set]) });
      if (/\/mss_salescalls$/i.test(url.pathname) && route.request().method() === "POST") {
        const activityId = "9f1d2c3b-4a5e-4f60-8b71-2c3d4e5f6a7b";
        let body = {};
        try { body = route.request().postDataJSON(); } catch (_) {}
        return route.fulfill({
          status: 201,
          contentType: "application/json",
          headers: { "OData-EntityId": `https://wbmasonco.crm.dynamics.com/api/data/v9.2/mss_salescalls(${activityId})` },
          body: JSON.stringify({ activityid: activityId, description: body?.description || "" })
        });
      }
      if (/systemusers/i.test(url.pathname)) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [{ systemuserid: "11111111-1111-1111-1111-111111111111", fullname: REP, internalemailaddress: "test.rep@example.com" }] }) });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
    }
    if (host === "graph.microsoft.com") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ displayName: REP, mail: "test.rep@example.com" }) });
    if (host.endsWith("login.microsoftonline.com")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    if (ALLOW.includes(host)) return route.continue();
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
}

// Quick look at why the fixture view never reaches 41 records.

import fs from "node:fs";
import { chromium } from "playwright";

const TARGET = process.argv[2] || "http://127.0.0.1:4411/ACTPrerelease.perf-baseline.html";
const fixture = JSON.parse(fs.readFileSync("mock-data.json", "utf8"));
const REP = fixture.meta.rep;
const ALLOW = ["127.0.0.1", "wb-dt.github.io", "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com", "unpkg.com", "kit.fontawesome.com", "raw.githubusercontent.com"];

const browser = await chromium.launch();
const page = await browser.newPage();
const log = [];
page.on("console", (m) => log.push(`console.${m.type()}: ${m.text().slice(0, 160)}`));
page.on("pageerror", (e) => log.push(`pageerror: ${e.message.slice(0, 200)}`));

await page.addInitScript((rep) => {
  const account = { name: rep, username: "test.rep@example.com", tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401", environment: "login.windows.net", homeAccountId: "mock.1", localAccountId: "mock-1" };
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
  Object.defineProperty(window, "msal", { configurable: true, get: () => ({ PublicClientApplication, EventType: {}, LogLevel: {}, BrowserCacheLocation: { LocalStorage: "localStorage" }, InteractionRequiredAuthError: class extends Error {} }), set: () => {} });
  const n = new Date(), p = (v) => String(v).padStart(2, "0");
  localStorage.setItem("act.auth.freshLoginDate.v1", `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`);
}, REP);

await page.route("**/*", async (route) => {
  const parsed = new URL(route.request().url());
  const host = parsed.hostname;
  if (host.endsWith("crm.dynamics.com")) {
    const name = parsed.pathname.split("/").find((part) => part.startsWith("cr714_"));
    if (name && fixture[name]) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fixture[name]) });
    if (/systemusers/i.test(parsed.pathname)) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [{ systemuserid: "11111111-1111-1111-1111-111111111111", fullname: REP, internalemailaddress: "test.rep@example.com" }] }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
  }
  if (host === "graph.microsoft.com") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ displayName: REP, mail: "test.rep@example.com" }) });
  if (host.endsWith("login.microsoftonline.com")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  if (ALLOW.includes(host)) return route.continue();
  return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
});

await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(8000);
const state = await page.evaluate(() => ({
  total: document.getElementById("stat-total")?.textContent,
  login: getComputedStyle(document.getElementById("login-container")).display,
  list: (document.getElementById("record-gallery-list")?.innerText || "").slice(0, 120),
  hasMsal: typeof window.msal,
  build: document.querySelector('meta[name="act-build"]')?.content,
}));
console.log(JSON.stringify(state, null, 2));
console.log(log.slice(0, 14).join("\n"));
await browser.close();

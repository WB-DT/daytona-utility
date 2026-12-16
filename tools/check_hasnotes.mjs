// Reproduce the Has Notes and No Notes filters on ACT with the fixture.
// Read-only. Prints the base count, both filter counts and the clear-button state.

import fs from "node:fs";
import { chromium } from "playwright";

const TARGET = process.env.TARGET || "https://WB-DT.github.io/daytona-utility/ACTPrerelease.html";
const fixture = JSON.parse(fs.readFileSync("mock-data.json", "utf8"));
const REP = fixture.meta.rep;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await context.newPage();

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
  try {
    const n = new Date(), p = (v) => String(v).padStart(2, "0");
    localStorage.setItem("act.auth.freshLoginDate.v1", `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`);
  } catch {}
}, REP);

await page.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  const host = url.hostname;
  if (host.endsWith("crm.dynamics.com")) {
    const name = url.pathname.split("/").find((p) => p.startsWith("cr714_"));
    if (name && fixture[name]) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fixture[name]) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
  }
  if (host === "graph.microsoft.com") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ displayName: REP, mail: "test.rep@example.com" }) });
  if (host.endsWith("login.microsoftonline.com")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  if (["wb-dt.github.io", "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com", "unpkg.com", "kit.fontawesome.com", "raw.githubusercontent.com"].includes(host)) return route.continue();
  return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
});

await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => document.getElementById("stat-total")?.textContent.trim() === "41", { timeout: 45000 });
try { await page.getByRole("button", { name: /Acknowledge/i }).click({ timeout: 4000 }); } catch {}
await page.waitForTimeout(1200);

const state = () => page.evaluate(() => ({
  cards: document.querySelectorAll("#record-gallery-list > div").length,
  header: (document.body.innerText.match(/Account List \([^)]*\)/) || ["?"])[0],
  clear: (() => { const e = document.getElementById("clear-filters-btn"); return e ? getComputedStyle(e).display : "missing"; })(),
  hasNotes: document.getElementById("filter-hasnotes")?.checked ?? null,
  noNotes: document.getElementById("filter-nonotes")?.checked ?? null,
  filtered: (() => { try { return window.currentFilteredList?.length ?? null; } catch { return null; } })(),
}));

const tick = async (id) => {
  // Click the visible label, then confirm the box state and fire change.
  const box = page.locator(`#${id}`);
  const label = page.locator(`label:has(#${id})`);
  if (await label.count()) await label.first().click({ force: true }).catch(() => {});
  if (!(await box.isChecked())) await box.check({ force: true }).catch(() => {});
  await box.dispatchEvent("change");
  await page.waitForTimeout(1200);
};
const untick = async (id) => {
  const box = page.locator(`#${id}`);
  await box.uncheck({ force: true }).catch(() => {});
  await box.dispatchEvent("change");
  await page.waitForTimeout(1200);
};

const out = {};
out.base = await state();

await tick("filter-nonotes");
out.noNotes = await state();
await untick("filter-nonotes");

await tick("filter-hasnotes");
out.hasNotes = await state();
await untick("filter-hasnotes");

out.afterReset = await state();

// What the app thinks each card has, from its own data if it is global.
out.appState = await page.evaluate(() => {
  try {
    const names = Object.keys(window).filter((k) => /record|filter/i.test(k)).slice(0, 12);
    return { globals: names };
  } catch { return { globals: [] }; }
});

console.log(JSON.stringify(out, null, 2));
await browser.close();

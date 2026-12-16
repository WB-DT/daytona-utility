// Shared setup for ACT specs: fake MSAL session, fixture data, no real sign-in.
// Every other host is blocked, so a test cannot write real data.

const fs = require("node:fs");
const path = require("node:path");
const { expect } = require("@playwright/test");

const APP_URL = process.env.APP_URL || "http://127.0.0.1:4431/ACTPrerelease.html";
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "mock-data.json"), "utf8"));
const REP = fixture.meta.rep;

const PASSTHROUGH = [
  "127.0.0.1", "localhost", "wb-dt.github.io",
  "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "unpkg.com",
  "fonts.googleapis.com", "fonts.gstatic.com", "kit.fontawesome.com",
  "raw.githubusercontent.com",
];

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

async function stubNetwork(page, data, rep) {
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const host = url.hostname;
    if (host.endsWith("crm.dynamics.com")) {
      const name = url.pathname.split("/").find((p) => p.startsWith("cr714_"));
      if (name && data[name]) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data[name]) });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
    }
    if (host === "graph.microsoft.com") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ displayName: rep, mail: "test.rep@example.com" }) });
    if (host.endsWith("login.microsoftonline.com")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    if (PASSTHROUGH.includes(host)) return route.continue();
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
}

// Open the app on the fixture and wait for the list to be ready.
async function openAct(page, { url = APP_URL, dismiss = true } = {}) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await stubSession(page, REP);
  await stubNetwork(page, fixture, REP);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", { timeout: 45000 });
  await expect(page.locator("#record-gallery-list > div").first()).toBeVisible();
  if (dismiss) {
    const ack = page.getByRole("button", { name: /Acknowledge/i });
    if (await ack.isVisible().catch(() => false)) await ack.click();
  }
  return { errors };
}

// Each account card is a div with the app's own .gallery-item class; the list also holds a spacer div.
const cards = (page) => page.locator("#record-gallery-list > div.gallery-item");

// The header reads "Account List (30 of 41 visible)". Return the second number.
async function visibleCount(page) {
  const text = await page.locator("#gallery-visible-count").innerText().catch(() => "");
  const m = text.match(/of\s+(\d+)\s+visible/i);
  return m ? Number(m[1]) : NaN;
}

module.exports = { APP_URL, fixture, REP, openAct, cards, visibleCount, stubSession, stubNetwork };

// Load ACTPrerelease.html with a fake session and the fixture in place of Dataverse.
// Prints the record count, the first gallery rows and any console errors.

import fs from "node:fs";
import { chromium } from "playwright";

const fixture = JSON.parse(fs.readFileSync("mock-data.json", "utf8"));
const REP = fixture.meta.rep;
const OUT = "test-results/proof";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await context.newPage();

const blockedHosts = [];
const logs = [];
page.on("console", (msg) => {
  if (msg.type() === "error" || msg.type() === "warning") logs.push(`${msg.type()}: ${msg.text()}`);
});
page.on("pageerror", (err) => logs.push(`pageerror: ${err.message}`));

await page.addInitScript((rep) => {
  const account = {
    name: rep,
    username: "test.rep@example.com",
    tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401",
    environment: "login.windows.net",
    homeAccountId: "mock.1",
    localAccountId: "mock-1",
  };
  const noop = () => {};
  class PublicClientApplication {
    constructor() {
      this._account = account;
    }
    getAllAccounts() {
      return [account];
    }
    getActiveAccount() {
      return account;
    }
    setActiveAccount() {}
    handleRedirectPromise() {
      return Promise.resolve({ account });
    }
    acquireTokenSilent() {
      return Promise.resolve({
        accessToken: "mock-token",
        account,
        expiresOn: new Date(Date.now() + 3600e3),
      });
    }
    acquireTokenPopup() {
      return this.acquireTokenSilent();
    }
    loginPopup() {
      return Promise.resolve({ account });
    }
    loginRedirect() {
      return Promise.resolve();
    }
    logoutPopup() {
      return Promise.resolve();
    }
    addEventCallback() {
      return "mock-callback";
    }
    removeEventCallback() {}
    enableAccountStorageEvents() {}
    disableAccountStorageEvents() {}
    getLogger() {
      return { verbose: noop, info: noop, warning: noop, error: noop };
    }
  }
  const stub = {
    PublicClientApplication,
    EventType: {},
    LogLevel: {},
    BrowserCacheLocation: { LocalStorage: "localStorage", SessionStorage: "sessionStorage" },
    InteractionRequiredAuthError: class extends Error {},
  };
  Object.defineProperty(window, "msal", { configurable: true, get: () => stub, set: () => {} });

  // The live build asks for a fresh sign-in once per day. Mark today as fresh.
  try {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    localStorage.setItem(
      "act.auth.freshLoginDate.v1",
      `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    );
  } catch {}
}, REP);

const dataset = (name) => fixture[name] ?? { value: [] };
const found = [];

await page.route("**/*", async (route) => {
  const url = route.request().url();
  const parsed = new URL(url);
  const host = parsed.hostname;

  if (host.endsWith("crm.dynamics.com")) {
    const parts = parsed.pathname.split("/").filter(Boolean);
    let name = parts.find((part) => part.startsWith("cr714_"));
    if (name && fixture[name]) {
      if (!found.includes(name)) found.push(name);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(dataset(name)) });
    }
    if (/systemusers/i.test(parsed.pathname)) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          value: [{
            systemuserid: "11111111-1111-1111-1111-111111111111",
            fullname: REP,
            internalemailaddress: "test.rep@example.com",
          }],
        }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
  }

  if (host === "graph.microsoft.com") {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ displayName: REP, mail: "test.rep@example.com", userPrincipalName: "test.rep@example.com" }),
    });
  }

  if (host.endsWith("login.microsoftonline.com")) {
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  }

  const allowed = [
    "wb-dt.github.io",
    "cdnjs.cloudflare.com",
    "cdn.jsdelivr.net",
    "fonts.googleapis.com",
    "fonts.gstatic.com",
    "unpkg.com",
    "kit.fontawesome.com",
    "raw.githubusercontent.com",
  ];
  if (allowed.includes(host)) return route.continue();

  // No other host: keep the run read-only and offline from real services.
  if (!blockedHosts.includes(host)) blockedHosts.push(host);
  return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
});

const target = "https://WB-DT.github.io/daytona-utility/ACTPrerelease.html";
await page.goto(target, { waitUntil: "domcontentloaded", timeout: 60000 });

let total = "none";
try {
  await page.waitForFunction(() => {
    const el = document.getElementById("stat-total");
    return el && el.textContent.trim() === "41";
  }, { timeout: 45000 });
  total = await page.textContent("#stat-total");
} catch {
  total = await page.evaluate(() => document.getElementById("stat-total")?.textContent?.trim() ?? "none");
}

const state = await page.evaluate(() => ({
  loginVisible: (() => {
    const el = document.getElementById("login-container");
    return !!el && getComputedStyle(el).display !== "none";
  })(),
  appVisible: (() => {
    const el = document.getElementById("main-app-container");
    return !!el && getComputedStyle(el).display !== "none";
  })(),
  records: (() => {
    try {
      return window.eval("allRecords.length");
    } catch {
      return -1;
    }
  })(),
  galleryRows: document.querySelectorAll("#record-gallery-list [data-record-id]").length,
  cards: [...document.querySelectorAll("#record-gallery-list > *")].slice(0, 6).map((el) => el.innerText.replace(/\s+/g, " ").trim().slice(0, 120)),
}));

// Close the intro notice and wait for the loader, so the gallery is clean.
try {
  await page.getByRole("button", { name: /Acknowledge/i }).click({ timeout: 5000 });
} catch {}
await page.waitForFunction(() => {
  const el = document.getElementById("global-loader");
  return !el || getComputedStyle(el).display === "none" || el.style.opacity === "0";
}, { timeout: 20000 }).catch(() => {});
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/gallery.png`, fullPage: false });

// Open the first visible card and capture the detail panel.
let detail = "not opened";
try {
  const card = page.locator("#record-gallery-list [onclick], #record-gallery-list .gallery-card, #record-gallery-list > div").first();
  await card.click({ timeout: 5000 });
  await page.waitForTimeout(1200);
  detail = (await page.evaluate(() => {
    const panel = document.getElementById("history-column") || document.body;
    return panel.innerText.replace(/\s+/g, " ").slice(0, 400);
  }));
  await page.screenshot({ path: `${OUT}/detail.png`, fullPage: false });
} catch (error) {
  detail = `click failed: ${error.message.slice(0, 120)}`;
}
console.log("detail panel:", detail);
const body = (await page.evaluate(() => document.body.innerText)).replace(/\n{3,}/g, "\n\n").slice(0, 1600);

console.log("target:", target);
console.log("rep:", REP);
console.log("datasets served:", found);
console.log("other hosts blocked:", blockedHosts);
console.log("stat-total:", total);
console.log("state:", JSON.stringify(state, null, 2));
console.log("console problems:", logs.slice(0, 12));
console.log("visible text:\n", body);

await browser.close();

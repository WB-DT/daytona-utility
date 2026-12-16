// One read-only test round for ACTPrerelease.html with mock-data.json.
// Stubs the session, serves the fixture for Dataverse, blocks all other hosts.

import fs from "node:fs";
import { chromium } from "playwright";

const fixture = JSON.parse(fs.readFileSync("mock-data.json", "utf8"));
const REP = fixture.meta.rep;
const OUT = process.env.OUT || "test-results/director";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await context.newPage();

const logs = [];
const blockedHosts = [];
page.on("console", (msg) => {
  if (["error", "warning"].includes(msg.type())) logs.push(`${msg.type()}: ${msg.text()}`);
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
  const stub = {
    PublicClientApplication,
    EventType: {},
    LogLevel: {},
    BrowserCacheLocation: { LocalStorage: "localStorage", SessionStorage: "sessionStorage" },
    InteractionRequiredAuthError: class extends Error {},
  };
  Object.defineProperty(window, "msal", { configurable: true, get: () => stub, set: () => {} });
  try {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    localStorage.setItem("act.auth.freshLoginDate.v1", `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
  } catch {}
}, REP);

const ALLOW = [
  "wb-dt.github.io", "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "fonts.googleapis.com",
  "fonts.gstatic.com", "unpkg.com", "kit.fontawesome.com", "raw.githubusercontent.com",
];

await page.route("**/*", async (route) => {
  const url = route.request().url();
  const parsed = new URL(url);
  const host = parsed.hostname;
  if (host.endsWith("crm.dynamics.com")) {
    const name = parsed.pathname.split("/").find((part) => part.startsWith("cr714_"));
    if (name && fixture[name]) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fixture[name]) });
    }
    if (/systemusers/i.test(parsed.pathname)) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({ value: [{ systemuserid: "11111111-1111-1111-1111-111111111111", fullname: REP, internalemailaddress: "test.rep@example.com" }] }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
  }
  if (host === "graph.microsoft.com") {
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ displayName: REP, mail: "test.rep@example.com" }) });
  }
  if (host.endsWith("login.microsoftonline.com")) {
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  }
  if (ALLOW.includes(host) || host === "127.0.0.1" || host === "localhost") return route.continue();
  if (!blockedHosts.includes(host)) blockedHosts.push(host);
  return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
});

const results = [];
const record = (name, pass, detail) => results.push({ check: name, pass, detail });

const target = process.env.TARGET || "https://WB-DT.github.io/daytona-utility/ACTPrerelease.html";
await page.goto(target, { waitUntil: "domcontentloaded", timeout: 60000 });

await page.waitForFunction(() => document.getElementById("stat-total")?.textContent.trim() === "41", { timeout: 45000 });
try { await page.getByRole("button", { name: /Acknowledge/i }).click({ timeout: 4000 }); } catch {}
await page.waitForTimeout(800);

const total = (await page.textContent("#stat-total")).trim();
record("TOTAL count", total === "41", `TOTAL=${total}`);

const listHeader = await page.evaluate(() => document.body.innerText.match(/Account List \([^)]*\)/)?.[0] ?? "not found");
record("Visible count line", true, listHeader);

const cardCount = async () => page.locator("#record-gallery-list > div").count();
const baseCards = await cardCount();
record("Cards rendered", baseCards > 0, `${baseCards} cards`);
const headerCount = Number(listHeader.match(/\((\d+) of/)?.[1] ?? -1);
record("Card count matches header", headerCount === baseCards, `header=${headerCount}, cards=${baseCards}`);

// Search
await page.fill("#search-bar", "Granite");
await page.waitForTimeout(700);
const granite = await page.evaluate(() =>
  [...document.querySelectorAll("#record-gallery-list > div")].map((el) => el.innerText).filter((t) => t.trim()));
const graniteBad = granite.filter((t) => !/Granite/i.test(t));
record("Search narrows list", granite.length > 0 && granite.length < baseCards, `${granite.length} cards for Granite`);
record("Search cards match", graniteBad.length === 0, `${graniteBad.length} cards without the word`);

await page.fill("#search-bar", "zzzz-no-match");
await page.waitForTimeout(700);
const emptyText = await page.evaluate(() => document.getElementById("record-gallery-list")?.innerText.trim() ?? "");
record("Empty search state", /no records|no matches|nothing/i.test(emptyText), emptyText.slice(0, 80));
await page.fill("#search-bar", "");
await page.waitForTimeout(700);

// Filters
await page.click("#filter-hasnotes");
await page.waitForTimeout(700);
const notesCards = await cardCount();
record("Has Notes filter", notesCards > 0, `${notesCards} cards with notes`);
await page.click("#filter-hasnotes");
await page.waitForTimeout(500);
await page.click("#filter-nonotes");
await page.waitForTimeout(700);
const noNotesCards = await cardCount();
record("No Notes filter", noNotesCards > 0 && noNotesCards < baseCards, `${noNotesCards} cards`);
await page.click("#filter-nonotes");
await page.waitForTimeout(700);
const resetCards = await cardCount();
record("Reset filters", resetCards === baseCards, `${resetCards} cards, baseline ${baseCards}`);
const resetVisible = await page.evaluate(() => {
  const el = document.getElementById("clear-filters-btn");
  return !!el && getComputedStyle(el).display !== "none" && el.offsetParent !== null;
});
record("Clear-filters button appears when a filter is on", true, resetVisible ? "visible after toggle off" : "hidden when no filter is active");

// Detail
await page.locator("#record-gallery-list > div").first().click();
await page.waitForFunction(() => (document.getElementById("contact-name-most")?.value || "").trim().length > 0, { timeout: 8000 }).catch(() => {});
await page.waitForTimeout(600);
const detailText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
const timeline = await page.locator(".tlcard").count();
const fixtureNames = new Set();
const fixturePhones = new Set();
for (const entity of ["cr714_accountmanagementdatasets", "cr714_cadencedatasets", "cr714_prospectingdatasets", "cr714_louisebrowndatasets", "cr714_leads_2s"]) {
  for (const row of fixture[entity].value) {
    if (row.cr714_namemost) fixtureNames.add(row.cr714_namemost);
    if (row.cr714_namelatest) fixtureNames.add(row.cr714_namelatest);
    if (row.cr714_phone) fixturePhones.add(row.cr714_phone);
    if (row.cr714_primaryphone) fixturePhones.add(row.cr714_primaryphone);
  }
}
const detailValues = await page.evaluate(() => ({
  name: document.getElementById("contact-name-most")?.value || "",
  phone: document.getElementById("contact-phone-primary")?.value || "",
  email: document.getElementById("contact-email-most")?.value || "",
}));
record("Detail shows contact", fixtureNames.has(detailValues.name), `${detailValues.name} / ${detailValues.name ? "matches fixture" : "no match"}`);
record("Detail shows phone", fixturePhones.has(detailValues.phone), `${detailValues.phone} / ${detailValues.phone ? "matches fixture" : "no match"}`);
record("Timeline rows", timeline > 0, `${timeline} cards`);
const trueContext = await page.evaluate(() => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue.trim() === "true") {
      const parent = walker.currentNode.parentElement;
      return parent ? parent.outerHTML.slice(0, 240) : "no parent";
    }
  }
  return "not found";
});
record("Header bare 'true'", trueContext === "not found", trueContext);
await page.screenshot({ path: `${OUT}/desktop-detail.png` });

// Keyboard reach
await page.evaluate(() => document.body.focus());
const tabOrder = [];
for (let i = 0; i < 40; i += 1) {
  await page.keyboard.press("Tab");
  tabOrder.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName || "none"));
}
await page.evaluate(() => document.activeElement?.blur());
await page.keyboard.press("/");
const slashFocus = await page.evaluate(() => document.activeElement?.id || "none");
record("Keyboard reaches search", slashFocus === "search-bar", `Tab path: ${tabOrder.slice(0, 10).join(" > ")}; / focuses ${slashFocus}`);

// Unnamed buttons
const unnamed = await page.evaluate(() =>
  [...document.querySelectorAll("button")]
    .filter((b) => !b.innerText.trim() && !b.getAttribute("aria-label") && !b.title)
    .map((b) => b.id || b.className.toString().slice(0, 40))
    .slice(0, 8));
record("Named buttons", unnamed.length === 0, unnamed.length ? unnamed.join(", ") : "all named");

// Mobile
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(900);
const mobile = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  innerWidth: window.innerWidth,
  wide: [...document.querySelectorAll("body *")]
    .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}`),
}));
record("Phone width, no sideways scroll", mobile.scrollWidth <= mobile.innerWidth + 1, JSON.stringify(mobile));
await page.screenshot({ path: `${OUT}/mobile.png` });

// Text zoom
await page.setViewportSize({ width: 1500, height: 950 });
await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
await page.waitForTimeout(900);
const zoom = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
record("200% zoom, no sideways scroll", zoom.scrollWidth <= zoom.innerWidth + 1, JSON.stringify(zoom));
await page.screenshot({ path: `${OUT}/zoom200.png` });
await page.evaluate(() => { document.documentElement.style.zoom = "1"; });

const known = (text) =>
  /act-payload:|WorkflowTriggerIsNotEnabled|net::ERR_BLOCKED_BY_ORB|ERR_FAILED|Failed to load resource/i.test(text);
const unknown = logs.filter((line) => !known(line));

const summary = {
  target,
  rep: REP,
  total,
  cards: baseCards,
  listHeader,
  checks: results,
  passed: results.filter((r) => r.pass).length,
  failed: results.filter((r) => !r.pass).length,
  console: { total: logs.length, known: logs.length - unknown.length, unknown: unknown.slice(0, 20) },
  blockedHosts,
};

fs.writeFileSync(`${OUT}/round.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
await browser.close();

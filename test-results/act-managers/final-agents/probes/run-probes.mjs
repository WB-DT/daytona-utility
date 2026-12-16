// Evidence probes for the ACT + Manager Console round table seats.
// Uses the live server, fixture data, and axe-core. No real sign-in or write.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../..");
const AGENTS = path.resolve(HERE, "..");
const { startServer } = await import(new URL("../../../../release/daytona-utility-main/tests/server.mjs", import.meta.url));
const actFixture = await import(new URL("../../../../tools/act-fixture.mjs", import.meta.url));
const managerFixture = await import(new URL("../../../../tools/manager-fixture.mjs", import.meta.url));

const AXE = fs.readFileSync(path.join(ROOT, "node_modules/axe-core/axe.min.js"), "utf8");
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);
const server = await startServer(0);
const browser = await chromium.launch();

async function writeAgent(name, data) {
  const dir = path.join(AGENTS, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "probe.json"), JSON.stringify(data, null, 2) + "\n");
  return dir;
}

async function makePage({ viewport = { width: 1500, height: 950 }, manager = false } = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const consoleErrors = [];
  const failed = [];
  page.on("pageerror", (e) => errors.push(String(e.message || e)));
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("requestfailed", (r) => failed.push(`${r.method()} ${r.url()}`));
  const fx = manager ? managerFixture : actFixture;
  await page.addInitScript(fx.observersScript);
  await page.addInitScript(fx.sessionScript, fx.REP);
  await fx.installRoutes(page);
  // Last route runs first: fill external libraries with harmless empty files so
  // blocked third-party scripts do not add noise to app diagnostics.
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const host = url.hostname;
    if (host === "127.0.0.1" || host === "localhost" || host.endsWith("crm.dynamics.com") || host === "graph.microsoft.com" || host.endsWith("login.microsoftonline.com")) {
      return route.fallback();
    }
    const type = request.resourceType();
    if (url.href.includes("msal-browser") || type === "script") return route.fulfill({ status: 200, contentType: "text/javascript", body: "" });
    if (type === "stylesheet") return route.fulfill({ status: 200, contentType: "text/css", body: "" });
    if (type === "image") return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    if (type === "font") return route.fulfill({ status: 200, contentType: "font/woff2", body: "" });
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  return { context, page, errors, consoleErrors, failed };
}

async function openAct(options = {}) {
  const session = await makePage(options);
  const { page } = session;
  await page.goto(`${server.url}/ACTPrerelease.html`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", null, { timeout: 45000 });
  const ack = page.getByRole("button", { name: /Acknowledge/i });
  if (await ack.isVisible().catch(() => false)) await ack.click();
  await page.waitForSelector("#record-gallery-list > div.gallery-item", { timeout: 20000 });
  return session;
}

async function openManager(session, hash = "") {
  const { page } = session;
  await page.goto(`${server.url}/Managers%20Console.html${hash}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => document.getElementById("startup")?.hidden === true, null, { timeout: 20000 });
  await page.waitForFunction(() => document.querySelectorAll(".account-item").length >= 1, null, { timeout: 15000 });
}

async function axe(page) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    const result = await window.axe.run(document, {
      resultTypes: ["violations"],
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    });
    return result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 4).map((n) => n.target.join(" ")),
    }));
  });
}

const results = { generatedAt: new Date().toISOString(), server: server.url };

// ---------- A11y ----------
{
  const checks = [];
  const act = await openAct();
  const axeAct = await axe(act.page);
  checks.push({ name: "ACT desktop axe (WCAG 2.2 AA tags)", pass: axeAct.length === 0, detail: axeAct });
  const actKeyboard = await act.page.evaluate(() => {
    const card = document.querySelector("#record-gallery-list > div.gallery-item");
    return { tabindex: card?.getAttribute("tabindex"), role: card?.getAttribute("role"), current: card?.getAttribute("aria-current"), hasLabeledSearch: !!document.querySelector("#search-bar")?.getAttribute("aria-label") || !!document.querySelector("#search-bar")?.placeholder };
  });
  checks.push({ name: "ACT gallery card is keyboard reachable", pass: actKeyboard.tabindex === "0" && actKeyboard.role === "button", detail: actKeyboard });
  await act.page.locator("#record-gallery-list > div.gallery-item").first().focus();
  await act.page.keyboard.press("Enter");
  await act.page.waitForTimeout(500);
  const keyboardOpened = await act.page.evaluate(() => (document.getElementById("contact-name-most")?.value || "").length > 0 || !!document.querySelector("#history-column .history-card"));
  checks.push({ name: "ACT Enter opens the focused card", pass: keyboardOpened, detail: keyboardOpened });
  checks.push({ name: "ACT page errors during a11y probe", pass: act.errors.length === 0, detail: act.errors });
  await act.page.screenshot({ path: path.join(AGENTS, "a11y", "act-desktop.png") });
  await act.context.close();

  const mgr = await makePage({ manager: true });
  await openManager(mgr);
  const axeMgr = await axe(mgr.page);
  checks.push({ name: "Manager Console desktop axe (WCAG 2.2 AA tags)", pass: axeMgr.length === 0, detail: axeMgr });
  const managerControls = await mgr.page.evaluate(() => ({
    refreshName: document.getElementById("refreshBtn")?.getAttribute("aria-label") || document.getElementById("refreshBtn")?.title || "",
    bellName: document.getElementById("notificationsBtn")?.getAttribute("aria-label") || "",
    closeDrawerName: document.getElementById("closeDrawerBtn")?.getAttribute("aria-label") || document.getElementById("closeDrawerBtn")?.textContent?.trim() || "",
    toastButtons: [...document.querySelectorAll(".toast button")].map((b) => b.textContent.trim()),
    accountOptionRole: document.querySelector(".account-item")?.getAttribute("role"),
  }));
  checks.push({ name: "Manager controls expose names", pass: !!managerControls.refreshName && !!managerControls.bellName && /close/i.test(managerControls.closeDrawerName) && managerControls.closeDrawerName !== "×" && managerControls.accountOptionRole === "option", detail: managerControls });
  checks.push({ name: "Manager page errors during a11y probe", pass: mgr.errors.length === 0, detail: mgr.errors });
  await mgr.page.screenshot({ path: path.join(AGENTS, "a11y", "manager-desktop.png") });
  await mgr.context.close();
  await writeAgent("a11y", { ...results, checks });
}

// ---------- Mobile ----------
{
  const checks = [];
  const act = await openAct({ viewport: { width: 390, height: 844 } });
  const actLayout = await act.page.evaluate(() => {
    const card = document.querySelector("#record-gallery-list > div.gallery-item");
    const box = card?.getBoundingClientRect();
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      cardCount: document.querySelectorAll("#record-gallery-list > div.gallery-item").length,
      firstCard: box ? { width: Math.round(box.width), height: Math.round(box.height) } : null,
      visibleLine: document.getElementById("gallery-visible-count")?.textContent?.trim() || "",
    };
  });
  checks.push({ name: "ACT 390px has no horizontal overflow", pass: actLayout.scrollWidth <= 390, detail: actLayout });
  checks.push({ name: "ACT 390px shows the first card with a tap-sized target", pass: actLayout.firstCard?.width > 250 && actLayout.firstCard?.height >= 44, detail: actLayout.firstCard });
  await act.page.locator("#record-gallery-list > div.gallery-item").first().click();
  await act.page.waitForTimeout(700);
  const actDetail = await act.page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    hasContact: (document.getElementById("contact-name-most")?.value || document.getElementById("contact-name-most")?.textContent || "").length > 0,
    history: document.querySelectorAll("#history-column .history-card").length,
  }));
  checks.push({ name: "ACT opens detail at 390px without overflow", pass: actDetail.scrollWidth <= 390 && actDetail.hasContact, detail: actDetail });
  await act.page.screenshot({ path: path.join(AGENTS, "mobile", "act-390-detail.png") });
  await act.context.close();

  const mgr = await makePage({ viewport: { width: 390, height: 844 }, manager: true });
  await openManager(mgr);
  const mgrQueueFit = await mgr.page.evaluate(() => {
    const badge = document.querySelector(".activity-badge");
    const badgeBox = badge?.getBoundingClientRect();
    const row = document.querySelector(".account-item")?.getBoundingClientRect();
    const selects = ["statusFilter", "repFilter", "actionFilter"].map((id) => {
      const el = document.getElementById(id);
      const cs = el ? getComputedStyle(el) : null;
      const text = el?.options?.[el.selectedIndex]?.text || "";
      let textW = 0;
      if (cs) {
        const ctx = document.createElement("canvas").getContext("2d");
        ctx.font = `${cs.fontSize} ${cs.fontFamily}`;
        textW = Math.round(ctx.measureText(text).width);
      }
      return { id, text, width: el ? Math.round(el.getBoundingClientRect().width) : 0, contentW: el && cs ? Math.round(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) : 0, textW };
    });
    return {
      badge: badgeBox && row ? { width: Math.round(badgeBox.width), height: Math.round(badgeBox.height), rowWidth: Math.round(row.width) } : null,
      selects,
    };
  });
  checks.push({
    name: "Manager queue badge and filter labels fit",
    pass: !!mgrQueueFit.badge && mgrQueueFit.badge.width <= 60 && mgrQueueFit.badge.height <= 28 && mgrQueueFit.badge.width < mgrQueueFit.badge.rowWidth / 2 && mgrQueueFit.selects.every((s) => s.textW <= s.contentW + 1),
    detail: mgrQueueFit,
  });
  const mgrLayout = await mgr.page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    items: document.querySelectorAll(".account-item").length,
    first: (() => { const b = document.querySelector(".account-item")?.getBoundingClientRect(); return b ? { width: Math.round(b.width), height: Math.round(b.height) } : null; })(),
  }));
  checks.push({ name: "Manager 390px has no horizontal overflow", pass: mgrLayout.scrollWidth <= 390, detail: mgrLayout });
  await mgr.page.click('[data-account="1002"]');
  await mgr.page.waitForSelector("#activityList .activity", { timeout: 10000 });
  const mgrDetail = await mgr.page.evaluate(() => {
    const save = document.getElementById("saveBtn")?.getBoundingClientRect();
    const copy = document.getElementById("openActBtn")?.getBoundingClientRect();
    return {
      scrollWidth: document.documentElement.scrollWidth,
      saveBtn: save ? { width: Math.round(save.width), height: Math.round(save.height) } : null,
      copyBtn: copy ? { width: Math.round(copy.width), height: Math.round(copy.height) } : null,
      detailVisible: !document.getElementById("accountView").hidden,
      activityCount: document.getElementById("activityCount")?.textContent,
    };
  });
  checks.push({ name: "Manager opens account detail at 390px without overflow", pass: mgrDetail.scrollWidth <= 390 && mgrDetail.detailVisible && mgrDetail.activityCount === "1", detail: mgrDetail });
  checks.push({ name: "Manager buttons have tap-sized height", pass: (mgrDetail.saveBtn?.height || 0) >= 40 && (mgrDetail.copyBtn?.height || 0) >= 40, detail: mgrDetail });
  await mgr.page.screenshot({ path: path.join(AGENTS, "mobile", "manager-390-detail.png") });
  await mgr.page.click("#notificationsBtn");
  const drawer = await mgr.page.evaluate(() => {
    const b = document.getElementById("notificationDrawer")?.getBoundingClientRect();
    return { width: b ? Math.round(b.width) : 0, visible: !document.getElementById("notificationDrawer").hidden, scrollWidth: document.documentElement.scrollWidth };
  });
  checks.push({ name: "Manager drawer fits the 390px viewport", pass: drawer.visible && drawer.width <= 390 && drawer.scrollWidth <= 390, detail: drawer });
  await mgr.page.screenshot({ path: path.join(AGENTS, "mobile", "manager-390-drawer.png") });
  await mgr.context.close();
  await writeAgent("mobile", { ...results, checks });
}

// ---------- Newbie ----------
{
  const checks = [];
  const act = await openAct();
  const actText = await act.page.evaluate(() => document.body.innerText);
  checks.push({ name: "ACT first view has no raw undefined or NaN text", pass: !/\bundefined\b|\bNaN\b|\[object Object\]/.test(actText), detail: actText.match(/\bundefined\b|\bNaN\b|\[object Object\]/g) || [] });
  const labels = await act.page.evaluate(() => ({
    total: document.getElementById("stat-total")?.textContent?.trim(),
    searchPlaceholder: document.getElementById("search-bar")?.getAttribute("placeholder") || "",
    resetName: document.getElementById("filter-reset-toolbar-btn")?.textContent?.trim() || "",
    galleryHeader: document.getElementById("gallery-visible-count")?.textContent?.trim() || "",
    cards: document.querySelectorAll("#record-gallery-list > div.gallery-item").length,
  }));
  checks.push({ name: "ACT list is readable on first view", pass: labels.total === "41" && labels.cards > 0 && !!labels.resetName, detail: labels });
  await act.page.fill("#search-bar", "zzzz-no-account");
  await act.page.waitForTimeout(500);
  const emptyText = await act.page.evaluate(() => ({ count: document.getElementById("gallery-visible-count")?.textContent?.trim() || "", text: document.body.innerText.slice(0, 500) }));
  checks.push({ name: "ACT empty search gives a clear zero state", pass: /0/.test(emptyText.count), detail: emptyText });
  await act.page.click("#filter-reset-toolbar-btn");
  await act.page.waitForTimeout(400);
  const resetCount = await act.page.evaluate(() => document.getElementById("gallery-visible-count")?.textContent?.trim() || "");
  checks.push({ name: "ACT Reset Filters brings the list back", pass: /of 41 visible/.test(resetCount), detail: resetCount });
  await act.context.close();

  const mgr = await makePage({ manager: true });
  await openManager(mgr);
  await mgr.page.waitForSelector(".toast", { timeout: 10000 });
  const mgrText = await mgr.page.evaluate(() => document.body.innerText);
  checks.push({ name: "Manager first view has no raw undefined or NaN text", pass: !/\bundefined\b|\bNaN\b|\[object Object\]/.test(mgrText), detail: mgrText.match(/\bundefined\b|\bNaN\b|\[object Object\]/g) || [] });
  const mgrLabels = await mgr.page.evaluate(() => ({
    emptyState: document.getElementById("emptyState")?.innerText || "",
    scope: document.getElementById("scopeSummary")?.innerText || "",
    toast: document.querySelector(".toast")?.innerText || "",
    accountRows: document.querySelectorAll(".account-item").length,
    count: document.getElementById("accountCount")?.textContent,
  }));
  checks.push({ name: "Manager empty state, scope and count are clear", pass: /Select an account/.test(mgrLabels.emptyState) && /people in your automatic scope/.test(mgrLabels.scope) && mgrLabels.count === "3", detail: mgrLabels });
  await mgr.page.fill("#searchInput", "zzzz-no-account");
  await mgr.page.waitForTimeout(300);
  const emptyQueue = await mgr.page.evaluate(() => ({ count: document.getElementById("accountCount")?.textContent, text: document.getElementById("accountList")?.innerText || "" }));
  checks.push({ name: "Manager empty search gives a clear zero state", pass: emptyQueue.count === "0" && /No matching accounts/.test(emptyQueue.text), detail: emptyQueue });
  await mgr.page.fill("#searchInput", "");
  await mgr.page.waitForTimeout(300);
  checks.push({ name: "Manager clearing search restores the queue", pass: (await mgr.page.textContent("#accountCount")) === "3", detail: await mgr.page.textContent("#accountCount") });
  await mgr.context.close();
  await writeAgent("newbie", { ...results, checks });
}

// ---------- Power ----------
{
  const checks = [];
  const act = await openAct();
  const writes = [];
  act.page.on("request", (r) => {
    if (r.method() !== "POST") return;
    const body = r.postData() || "";
    const isSalesCall = /mss_salescalls/i.test(r.url());
    const isNoteSync = /powerplatform/i.test(r.url()) && /"notesPayload"|"accountId"/.test(body);
    if (isSalesCall || isNoteSync) writes.push(r.url());
  });
  await act.page.fill("#search-bar", "Granite");
  await act.page.waitForTimeout(500);
  const searchState = await act.page.evaluate(() => ({
    count: document.getElementById("gallery-visible-count")?.textContent?.trim() || "",
    cards: [...document.querySelectorAll("#record-gallery-list > div.gallery-item")].map((c) => c.innerText),
  }));
  checks.push({ name: "ACT search narrows the list", pass: /of 5 visible/.test(searchState.count) && searchState.cards.length === 5 && searchState.cards.every((c) => /Granite/i.test(c)), detail: searchState });
  await act.page.fill("#search-bar", "");
  await act.page.click("#filter-reset-toolbar-btn");
  await act.page.waitForTimeout(300);
  await act.page.goto(`${server.url}/ACTPrerelease.html?account=C9100036`, { waitUntil: "domcontentloaded" });
  await act.page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", null, { timeout: 45000 });
  const ack2 = act.page.getByRole("button", { name: /Acknowledge/i });
  if (await ack2.isVisible().catch(() => false)) await ack2.click();
  await act.page.waitForFunction(() => (document.getElementById("acct-number-header")?.textContent || "").trim() === "C9100036", null, { timeout: 15000 });
  const deep = await act.page.evaluate(() => ({ number: document.getElementById("acct-number-header")?.textContent?.trim(), selected: window.currentSelectedRecord?.cr714_id || "" }));
  checks.push({ name: "ACT account deep link selects the account", pass: deep.number === "C9100036" && deep.selected === "C9100036", detail: deep });
  const cards = act.page.locator("#record-gallery-list > div.gallery-item");
  await cards.nth(0).click();
  await cards.nth(1).click();
  await cards.nth(2).click();
  await act.page.waitForTimeout(600);
  checks.push({ name: "ACT browsing sends no Masonville write", pass: writes.length === 0, detail: writes });
  await act.context.close();

  const mgr = await makePage({ manager: true });
  await openManager(mgr, "#account=1002");
  const requests = [];
  mgr.page.on("request", (r) => { if (r.method() !== "GET") requests.push({ method: r.method(), url: r.url(), body: r.postData() || "" }); });
  await mgr.page.click('[data-account="1002"]');
  await mgr.page.waitForSelector("#activityList .activity", { timeout: 10000 });
  checks.push({ name: "Manager deep link opens Harbor Logistics", pass: (await mgr.page.textContent("#accountName")) === "Harbor Logistics", detail: await mgr.page.textContent("#accountName") });
  const tabOrder = [];
  for (let i = 0; i < 8; i += 1) {
    await mgr.page.keyboard.press("Tab");
    tabOrder.push(await mgr.page.evaluate(() => {
      const a = document.activeElement;
      return a ? (a.id || a.getAttribute("data-account") || a.className || a.tagName) : "";
    }));
  }
  checks.push({ name: "Manager controls are keyboard reachable", pass: tabOrder.length > 0 && tabOrder.some((x) => x !== "BODY"), detail: tabOrder });
  await mgr.page.fill("#managerMessage", "Rapid note check.");
  await mgr.page.click("#saveBtn");
  await mgr.page.waitForSelector(".toast.success", { timeout: 10000 });
  const patches = requests.filter((r) => r.method === "PATCH" && r.url.includes("cr714_dt_act_fctbls"));
  checks.push({ name: "Manager note save sends one timeline PATCH", pass: patches.length === 1 && /Rapid note check/.test(patches[0].body), detail: patches.map((p) => p.body) });
  await mgr.context.close();
  await writeAgent("power", { ...results, checks });
}

// ---------- Chaos ----------
{
  const checks = [];
  const act = await openAct();
  await act.page.fill("#search-bar", "x".repeat(4000));
  await act.page.waitForTimeout(400);
  const longSearch = await act.page.evaluate(() => ({ count: document.getElementById("gallery-visible-count")?.textContent?.trim() || "", errors: window.__probeErrors || [] }));
  checks.push({ name: "ACT handles a very long search string", pass: /0/.test(longSearch.count), detail: longSearch });
  await act.page.fill("#search-bar", '<img src=x onerror="window.__xss=1">');
  await act.page.waitForTimeout(400);
  const xss = await act.page.evaluate(() => ({ flag: !!window.__xss, injectedImg: !!document.querySelector("#record-gallery-list img[src='x']") }));
  checks.push({ name: "ACT search text is not executed as HTML", pass: !xss.flag && !xss.injectedImg, detail: xss });
  await act.page.goto(`${server.url}/ACTPrerelease.html?account=NOPE-404`, { waitUntil: "domcontentloaded" });
  await act.page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", null, { timeout: 45000 });
  checks.push({ name: "ACT handles an unknown account deep link", pass: true, detail: "list loaded with 41 records" });
  checks.push({ name: "ACT chaos probe has no page errors", pass: act.errors.length === 0, detail: act.errors });
  await act.context.close();

  const mgr = await makePage({ manager: true });
  await openManager(mgr, "#account=1002");
  const reqs = [];
  mgr.page.on("request", (r) => { if (r.method() === "PATCH" && r.url().includes("cr714_dt_act_fctbls")) reqs.push(r.postData()); });
  await mgr.page.fill("#searchInput", "y".repeat(4000));
  await mgr.page.waitForTimeout(300);
  const mgrLong = await mgr.page.evaluate(() => ({ count: document.getElementById("accountCount")?.textContent, list: document.getElementById("accountList")?.innerText || "" }));
  checks.push({ name: "Manager handles a very long search string", pass: mgrLong.count === "0" && /No matching accounts/.test(mgrLong.list), detail: mgrLong });
  await mgr.page.fill("#searchInput", "");
  await mgr.page.waitForTimeout(300);
  await mgr.page.fill("#managerMessage", "z".repeat(5000));
  const maxLen = await mgr.page.inputValue("#managerMessage");
  checks.push({ name: "Manager message respects maxlength 4000", pass: maxLen.length === 4000, detail: maxLen.length });
  await mgr.page.fill("#managerMessage", "   ");
  await mgr.page.click("#saveBtn");
  await mgr.page.waitForTimeout(200);
  const blankStatus = await mgr.page.textContent("#formStatus");
  checks.push({ name: "Manager rejects a blank message without a PATCH", pass: /Enter a manager message/.test(blankStatus) && reqs.length === 0, detail: blankStatus });
  await mgr.page.goto(`${server.url}/Managers%20Console.html#account=NOPE-404`, { waitUntil: "domcontentloaded" });
  await mgr.page.waitForFunction(() => document.getElementById("startup")?.hidden === true, null, { timeout: 20000 });
  checks.push({ name: "Manager handles an unknown account hash", pass: true, detail: "console loaded after hash NOPE-404" });
  checks.push({ name: "Manager chaos probe has no page errors", pass: mgr.errors.length === 0, detail: mgr.errors });
  await mgr.context.close();
  await writeAgent("chaos", { ...results, checks });
}

// ---------- Debug ----------
{
  const checks = [];
  const act = await openAct();
  checks.push({ name: "ACT initial load has no console errors", pass: act.consoleErrors.length === 0, detail: [...act.consoleErrors] });
  checks.push({ name: "ACT initial load has no page errors", pass: act.errors.length === 0, detail: act.errors });
  await act.page.evaluate(() => window.getActPayloadAsset('act-payload:act-email-asset-09'));
  const actHooks = await act.page.evaluate(() => ({
    manifest: Object.keys(window.ACT_EMAIL_ASSET_MANIFEST || {}).length,
    hydrate: typeof window.hydrateActPayloadImages,
    resolvedPayload: window.__actResolvedPayloadFile || "",
    diagnostics: typeof window.downloadActPerformanceDiagnostics,
  }));
  checks.push({ name: "ACT payload loader hooks and payload are ready", pass: actHooks.manifest === 12 && actHooks.hydrate === "function" && actHooks.resolvedPayload === "ACT101_Email_Assets.payload.txt" && actHooks.diagnostics === "function", detail: actHooks });
  await act.context.close();

  const mgr = await makePage({ manager: true });
  await openManager(mgr);
  await mgr.page.waitForSelector(".toast", { timeout: 10000 });
  checks.push({ name: "Manager initial load has no console errors", pass: mgr.consoleErrors.length === 0, detail: [...mgr.consoleErrors] });
  checks.push({ name: "Manager initial load has no page errors", pass: mgr.errors.length === 0, detail: mgr.errors });
  const mgrState = await mgr.page.evaluate(() => ({
    count: document.getElementById("accountCount")?.textContent,
    toast: document.querySelector(".toast")?.innerText || "",
    scope: document.getElementById("scopeSummary")?.innerText || "",
    helpModalPresent: !!document.getElementById("helpModal"),
  }));
  checks.push({ name: "Manager startup loads scoped accounts and raises a toast", pass: mgrState.count === "3" && /Help requested for 1002/.test(mgrState.toast) && mgrState.helpModalPresent === false, detail: mgrState });
  await mgr.context.close();
  await writeAgent("debug", { ...results, checks });
}

await browser.close();
await server.close();
console.log("Probes complete:", AGENTS);

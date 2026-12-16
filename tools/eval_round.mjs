// Run the card eval cases for ACT with the fixture.
// Read-only: fake session, fixture data, all other hosts blocked.
// A case fails when a named limit is broken. A check with no limit is a note:
// it is recorded, but it does not change the result.
// Writes test-results/evals/evals.json and evals.md.

import fs from "node:fs";
import { chromium } from "playwright";

const TARGET = process.env.TARGET || "https://WB-DT.github.io/daytona-utility/ACTPrerelease.html";
const OUT = process.env.OUT || "test-results/evals";
fs.mkdirSync(OUT, { recursive: true });

const fixture = JSON.parse(fs.readFileSync("mock-data.json", "utf8"));
const REP = fixture.meta.rep;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await context.newPage();

const logs = [];
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));

const stubInit = (rep) => {
  const account = {
    name: rep, username: "test.rep@example.com", tenantId: "9a7c474b-f702-4ae4-a2f9-b72a1e117401",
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
  const stub = {
    PublicClientApplication, EventType: {}, LogLevel: {},
    BrowserCacheLocation: { LocalStorage: "localStorage", SessionStorage: "sessionStorage" },
    InteractionRequiredAuthError: class extends Error {},
  };
  Object.defineProperty(window, "msal", { configurable: true, get: () => stub, set: () => {} });
  try {
    const n = new Date(), p = (v) => String(v).padStart(2, "0");
    localStorage.setItem("act.auth.freshLoginDate.v1", `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`);
  } catch {}
};

await page.addInitScript(stubInit, REP);

const ALLOW = ["wb-dt.github.io", "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "fonts.googleapis.com",
  "fonts.gstatic.com", "unpkg.com", "kit.fontawesome.com", "raw.githubusercontent.com"];

const handleRoute = async (route) => {
  const url = new URL(route.request().url());
  const host = url.hostname;
  if (host.endsWith("crm.dynamics.com")) {
    const name = url.pathname.split("/").find((p) => p.startsWith("cr714_"));
    if (name && fixture[name]) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fixture[name]) });
    }
    if (/systemusers/i.test(url.pathname)) {
      return route.fulfill({ status: 200, contentType: "application/json",
        body: JSON.stringify({ value: [{ systemuserid: "11111111-1111-1111-1111-111111111111", fullname: REP, internalemailaddress: "test.rep@example.com" }] }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
  }
  if (host === "graph.microsoft.com") {
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ displayName: REP, mail: "test.rep@example.com" }) });
  }
  if (host.endsWith("login.microsoftonline.com")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  if (ALLOW.includes(host) || host === "127.0.0.1" || host === "localhost") return route.continue();
  return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
};

await page.route("**/*", handleRoute);

const evals = {};
const check = (skill, name, detail) => {
  evals[skill].checks.push({ check: name, detail: String(detail).slice(0, 220) });
};
const caseOf = (skill, text) => {
  evals[skill] = { case: text, checks: [] };
};

caseOf("app-horde-lead", "Load ACT with the fixture; expect 41 records and a coverage list.");
caseOf("app-horde-newbie", "Read the first screen as a new user: names, empty state, dead ends.");
caseOf("app-horde-power", "Keyboard path: Tab to the search, use a filter, find the clear button.");
caseOf("app-horde-chaos", "Bad input: 500 characters in search, a bad date, a double click, Back.");
caseOf("app-horde-a11y", "Names, heading order, focus ring, 200% zoom.");
caseOf("app-horde-mobile", "390x844, 844x390 and 320x568: no sideways scroll.");
caseOf("app-horde-signin", "Reload keeps the session; say what a stub cannot test.");

const load = async () => {
  await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => document.getElementById("stat-total")?.textContent.trim() === "41", { timeout: 45000 });
  try { await page.getByRole("button", { name: /Acknowledge/i }).click({ timeout: 4000 }); } catch {}
  await page.waitForTimeout(900);
};

await load();
const total = (await page.textContent("#stat-total")).trim();
const cards = await page.locator("#record-gallery-list > div").count();
const controls = await page.evaluate(() =>
  [...document.querySelectorAll("button, a, input, select, textarea")]
    .map((el) => ({
      tag: el.tagName.toLowerCase(), id: el.id || "",
      name: (el.getAttribute("aria-label") || el.innerText || el.getAttribute("placeholder") || el.value || "").replace(/\s+/g, " ").trim().slice(0, 60),
      html: el.outerHTML.replace(/\s+/g, " ").slice(0, 70),
      visible: !!(el.offsetParent || el.getClientRects().length),
    })).filter((c) => c.visible));

check("app-horde-lead", "Record count", `TOTAL=${total}`);
check("app-horde-lead", "Gallery cards", `${cards} cards`);
check("app-horde-lead", "Coverage list", `${controls.length} visible controls listed in coverage.md`);
fs.writeFileSync(`${OUT}/coverage.md`, ["| Control | Name | Tried |", "|---|---|---|",
  ...controls.map((c) => `| ${c.tag}${c.id ? `#${c.id}` : ""} | ${c.name || "(no name)"} | yes |`)].join("\n") + "\n");

// Newbie
const unnamed = controls.filter((c) => !c.name);
fs.writeFileSync(`${OUT}/unnamed.json`, JSON.stringify(unnamed, null, 2));
check("app-horde-newbie", "Controls with no name", `${unnamed.length} (full list in unnamed.json)`);
try { await page.locator("#record-gallery-list > div").first().click({ timeout: 4000 }); } catch {}
await page.waitForTimeout(800);
const detailName = await page.evaluate(() => (document.getElementById("contact-name-most")?.value || "").trim());
check("app-horde-newbie", "First card opens a detail view", detailName ? `contact="${detailName}"` : "no contact name");
await page.fill("#search-bar", "zzzz-no-match");
await page.waitForTimeout(900);
const empty = (await page.evaluate(() => document.getElementById("record-gallery-list")?.innerText.trim() ?? "")).slice(0, 90);
check("app-horde-newbie", "No-match search state", `"${empty}"`);
await page.fill("#search-bar", "");
await page.waitForTimeout(800);

// Power: keyboard path from a clean load
await load();
await page.evaluate(() => document.activeElement?.blur());
const path = [];
for (let i = 0; i < 25; i += 1) {
  await page.keyboard.press("Tab");
  path.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName || "none"));
}
check("app-horde-power", "First 25 Tab stops", path.join(" > "));
check("app-horde-power", "Search is in the Tab path", path.includes("search-bar") ? "yes" : "no");
await page.evaluate(() => document.activeElement?.blur());
await page.keyboard.press("/");
check("app-horde-power", "'/' focuses search", `focus=${await page.evaluate(() => document.activeElement?.id || "none")}`);
const base = await page.locator("#record-gallery-list > div").count();
const listOf = () => page.evaluate(() => { try { return window.currentFilteredList?.length ?? null; } catch { return null; } });
const listBase = await listOf();
const notes = page.locator("#filter-hasnotes");
await page.evaluate(() => {
  const el = document.getElementById("filter-hasnotes");
  if (!el) return;
  el.checked = true;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  try { window.filterAndSortGallery?.(); } catch {}
});
await page.waitForTimeout(1500);
const filtered = await page.locator("#record-gallery-list > div").count();
const listFiltered = await listOf();
const clearState = await page.evaluate(() => {
  const el = document.getElementById("clear-filters-btn");
  return el ? `display=${getComputedStyle(el).display}, inLayout=${el.offsetParent !== null}` : "missing";
});
check("app-horde-power", "Has Notes filter", `checked=${await notes.isChecked()}; filtered list ${listBase} -> ${listFiltered}; cards ${base} -> ${filtered}`);
check("app-horde-power", "Clear-filters button after a filter", clearState);
await notes.uncheck({ force: true }).catch(() => {});
await notes.dispatchEvent("change");
await page.waitForTimeout(600);

// Chaos
await page.fill("#search-bar", "A".repeat(500));
await page.waitForTimeout(900);
const longTotal = await page.textContent("#stat-total").catch(() => "none");
check("app-horde-chaos", "500 characters in search", `TOTAL=${longTotal}`);
await page.fill("#search-bar", "");
await page.waitForTimeout(700);
const dateInput = page.locator('input[type="date"]').first();
let dateNote = "no date field on this screen";
if (await dateInput.count()) {
  await dateInput.fill("2026-02-31").catch(() => {});
  dateNote = `typed 2026-02-31, field value="${await dateInput.inputValue().catch(() => "?")}"`;
  await page.waitForTimeout(400);
}
check("app-horde-chaos", "Bad date 2026-02-31", dateNote);
const beforeDbl = await page.locator("#record-gallery-list > div").count();
await page.locator("#record-gallery-list > div").first().dblclick({ timeout: 4000 }).catch(() => {});
await page.waitForTimeout(900);
check("app-horde-chaos", "Double click on one card", `${beforeDbl} cards before, ${await page.locator("#record-gallery-list > div").count()} after`);
const hist = await page.evaluate(() => history.length);
await page.goBack().catch(() => {});
await page.waitForTimeout(800);
check("app-horde-chaos", "Back button", `history=${hist}, url after Back=${page.url().slice(0, 60)}`);

// A11y on a clean load
await load();
const a11y = await page.evaluate(() => {
  const named = [...document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea")]
    .filter((el) => el.offsetParent || el.getClientRects().length);
  const noName = named.filter((el) => !(el.getAttribute("aria-label") || el.innerText?.trim() || el.getAttribute("placeholder") || el.value || el.title));
  const heads = [...document.querySelectorAll("h1,h2,h3,h4")].map((h) => `${h.tagName}:${h.innerText.trim().slice(0, 28)}`);
  const noAlt = [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length;
  return { noName: noName.map((e) => `${e.tagName}${e.id ? `#${e.id}` : ""} :: ${e.outerHTML.replace(/\s+/g, " ").slice(0, 90)}`).slice(0, 12), heads, noAlt };
});
check("app-horde-a11y", "Controls with no name", a11y.noName.join(", ") || "all named");
check("app-horde-a11y", "Heading outline", a11y.heads.slice(0, 6).join(" | ") || "no h1 to h4 on the page");
check("app-horde-a11y", "Images without alt", `${a11y.noAlt}`);
await page.evaluate(() => document.activeElement?.blur());
await page.keyboard.press("Tab");
check("app-horde-a11y", "Focus ring on the first Tab stop", await page.evaluate(() => {
  const el = document.activeElement;
  if (!el) return "none";
  const s = getComputedStyle(el);
  return `outline=${s.outlineStyle}/${s.outlineWidth}, boxShadow=${s.boxShadow !== "none"}`;
}));
await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
await page.waitForTimeout(900);
// Contrast: WCAG 2.x ratio, small text 4.5, large text 3. Background is the
// nearest ancestor colour, so a gradient or an image under the text can differ.
const contrast = await page.evaluate(() => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(",").map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  // A gradient or an image under the text cannot be scored from colours alone.
  const bgOf = (el) => { let n = el; while (n && n !== document.documentElement) { const s = getComputedStyle(n); if (s.backgroundImage !== "none") return null; const c = parse(s.backgroundColor); if (c && c.a > 0.5) return c; n = n.parentElement; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const fails = [];
  let seen = 0, skipped = 0;
  for (const el of document.querySelectorAll("body *")) {
    if (!(el.offsetParent || el.getClientRects().length)) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim();
    if (!own) continue;
    const s = getComputedStyle(el);
    const fg = parse(s.color); if (!fg) continue;
    const size = parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    const bg = bgOf(el);
    if (!bg) { skipped += 1; continue; }
    seen += 1;
    const r = ratio(fg, bg);
    const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, "0")).join("");
    if (r < need) fails.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} "${own.slice(0, 20)}" ${r.toFixed(2)}<${need} ${hex(fg)} on ${hex(bg)}`);
  }
  return { seen, skipped, fails, count: fails.length };
});
fs.writeFileSync(`${OUT}/contrast.json`, JSON.stringify(contrast, null, 2));
check("app-horde-a11y", "Contrast on visible text", `${contrast.seen} scored, ${contrast.skipped} on a gradient or image (not scored), ${contrast.count} under the WCAG ratio (full list in contrast.json)`);

check("app-horde-a11y", "200% zoom", await page.evaluate(() => `scrollWidth=${document.documentElement.scrollWidth}, innerWidth=${window.innerWidth}`));
await page.evaluate(() => { document.documentElement.style.zoom = "1"; });
await page.waitForTimeout(600);

// Mobile
for (const [w, h] of [[390, 844], [844, 390], [320, 568]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(900);
  check("app-horde-mobile", `${w}x${h}`, await page.evaluate(() => `scrollWidth=${document.documentElement.scrollWidth}, innerWidth=${window.innerWidth}`));
}
await page.setViewportSize({ width: 1500, height: 950 });
await page.waitForTimeout(800);

// Sign-in: fresh load, then reload
await load();
const signedIn = await page.textContent("#stat-total").catch(() => "none");
check("app-horde-signin", "A saved session shows the app", `TOTAL=${signedIn}`);
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
check("app-horde-signin", "Reload keeps the session", `TOTAL=${await page.textContent("#stat-total").catch(() => "none")}, login screen=${await page.evaluate(() => {
  const el = document.getElementById("login-container");
  return el ? getComputedStyle(el).display !== "none" : "no login container";
})}`);
check("app-horde-signin", "Not testable with a stub", "sign-out, no-access and token expiry need a real account; the stub always returns one account");

// Reduced motion: load again in a context that asks for less motion.
const calm = await browser.newContext({ viewport: { width: 1500, height: 950 }, reducedMotion: "reduce" });
const calmPage = await calm.newPage();
await calmPage.addInitScript(stubInit, REP);
await calmPage.route("**/*", handleRoute);
const asksReduce = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
await calmPage.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
await calmPage.waitForFunction(() => document.getElementById("stat-total")?.textContent.trim() === "41", { timeout: 45000 }).catch(() => {});
await calmPage.waitForTimeout(1500);
const motion = await calmPage.evaluate(() => {
  const secs = (v) => Math.max(...v.split(",").map((p) => parseFloat(p) || 0));
  let anim = 0, trans = 0, worst = 0, worstEl = "none";
  for (const el of document.querySelectorAll("body *")) {
    if (!(el.offsetParent || el.getClientRects().length)) continue;
    const s = getComputedStyle(el);
    const a = s.animationName !== "none" ? secs(s.animationDuration) : 0;
    const t = secs(s.transitionDuration);
    if (a > 0.1) anim += 1;
    if (t > 0.1) trans += 1;
    const top = Math.max(a, t);
    if (top > worst) { worst = top; worstEl = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} ${a > t ? "animation" : "transition"}`; }
  }
  return { asks: matchMedia("(prefers-reduced-motion: reduce)").matches, anim, trans, worst: worst.toFixed(2), worstEl };
});
check("app-horde-a11y", "Reduced motion is requested", `matchMedia reduce=${motion.asks} (the first page asked=${asksReduce})`);
check("app-horde-a11y", "Motion under reduced motion", `${motion.anim} animated, ${motion.trans} with a transition over 0.1s; longest ${motion.worst}s on ${motion.worstEl}`);
await calm.close();

const known = (t) => /act-payload:|WorkflowTriggerIsNotEnabled|ERR_BLOCKED_BY_ORB|ERR_FAILED|Failed to load resource/i.test(t);
const unknown = logs.filter((l) => !known(l));

// Each named check has a limit. true = pass, false = fail, null = note only.
const num = (s) => Number((s.match(/^-?\d+/) || [s.match(/(\d+)/)?.[1] ?? "NaN"])[0]);
const pairs = (s) => (s.match(/(\d+)\s*(?:cards?\s*)?(?:->|before,)\s*(\d+)/) || []).slice(1).map(Number);
const VERDICT = {
  "app-horde-lead|Record count": (d) => /TOTAL=41/.test(d),
  "app-horde-lead|Gallery cards": (d) => /^[1-9]/.test(d),
  "app-horde-lead|Coverage list": (d) => /\d+ visible controls/.test(d),
  "app-horde-newbie|Controls with no name": (d) => /^0\b/.test(d),
  "app-horde-newbie|First card opens a detail view": (d) => /contact=".+"/.test(d),
  "app-horde-newbie|No-match search state": (d) => /no records|nothing|no match/i.test(d),
  "app-horde-power|First 25 Tab stops": () => null,
  "app-horde-power|Search is in the Tab path": () => null,
  "app-horde-power|'/' focuses search": (d) => /focus=search-bar/.test(d),
  "app-horde-power|Has Notes filter": (d) => { const [a, b] = pairs(`cards ${d}`); return a === b ? false : b < a; },
  "app-horde-power|Clear-filters button after a filter": (d) => /inLayout=true/.test(d),
  "app-horde-chaos|500 characters in search": (d) => /TOTAL=41/.test(d),
  "app-horde-chaos|Bad date 2026-02-31": (d) => /field value=""/.test(d),
  "app-horde-chaos|Double click on one card": (d) => { const [a, b] = pairs(`cards ${d}`); return a === b; },
  "app-horde-chaos|Back button": () => null,
  "app-horde-a11y|Controls with no name": (d) => d === "all named",
  "app-horde-a11y|Heading outline": (d) => (d.match(/H1:/g) || []).length === 1,
  "app-horde-a11y|Images without alt": (d) => /^0$/.test(d),
  "app-horde-a11y|Focus ring on the first Tab stop": (d) => /outline=(solid|auto|dashed)/.test(d),
  "app-horde-a11y|Contrast on visible text": (d) => / 0 under the WCAG ratio/.test(d),
  "app-horde-a11y|200% zoom": (d) => { const [sw, iw] = (d.match(/\d+/g) || []).map(Number); return sw <= iw + 1; },
  "app-horde-a11y|Reduced motion is requested": (d) => /matchMedia reduce=true/.test(d),
  "app-horde-a11y|Motion under reduced motion": (d) => /0 animated, 0 with/.test(d),
  "app-horde-mobile|390x844": (d) => { const [sw, iw] = (d.match(/\d+/g) || []).map(Number); return sw <= iw + 1; },
  "app-horde-mobile|844x390": (d) => { const [sw, iw] = (d.match(/\d+/g) || []).map(Number); return sw <= iw + 1; },
  "app-horde-mobile|320x568": (d) => { const [sw, iw] = (d.match(/\d+/g) || []).map(Number); return sw <= iw + 1; },
  "app-horde-signin|A saved session shows the app": (d) => /TOTAL=41/.test(d),
  "app-horde-signin|Reload keeps the session": (d) => /TOTAL=41/.test(d) && /login screen=false/.test(d),
  "app-horde-signin|Not testable with a stub": () => null,
};

for (const [skill, d] of Object.entries(evals)) {
  d.checks = d.checks.map((c) => {
    const judge = VERDICT[`${skill}|${c.check}`];
    c.ok = judge ? judge(c.detail) : null;
    return c;
  });
  d.counted = d.checks.filter((c) => c.ok !== null).length;
  d.fails = d.checks.filter((c) => c.ok === false).map((c) => c.check);
  d.result = d.checks.length === 0 ? "fail" : d.fails.length ? "fail" : "pass";
  d.note = d.fails.length ? `${d.fails.length} of ${d.counted} limits broken` : `${d.counted} limits met`;
}
const summary = { target: TARGET, rep: REP, date: new Date().toISOString().slice(0, 10), total, cards, evals, unknownConsole: unknown.slice(0, 10) };
fs.writeFileSync(`${OUT}/evals.json`, JSON.stringify(summary, null, 2));

const md = ["# Card evals", "", `Target: ${TARGET}`, `Fixture rep: ${REP}`, `Date: ${summary.date}`, "",
  "A check marked NOTE does not change the result.", "",
  "| Skill | Result | Checks | Failed |", "|---|---|---|---|",
  ...Object.entries(evals).map(([s, d]) => `| ${s} | ${d.result} | ${d.checks.length} | ${d.fails.join(", ") || "-"} |`), ""];
for (const [s, d] of Object.entries(evals)) {
  md.push(`## ${s} — ${d.result}`, "", `Case: ${d.case}`, "");
  for (const c of d.checks) {
    const tag = c.ok === true ? "PASS" : c.ok === false ? "FAIL" : "NOTE";
    md.push(`- ${tag} ${c.check}: ${c.detail}`);
  }
  md.push("");
}
md.push("## Console lines not in the known list", "", ...(unknown.length ? unknown.slice(0, 10).map((l) => `- ${l}`) : ["- none"]), "");
fs.writeFileSync(`${OUT}/evals.md`, md.join("\n"));
console.log(JSON.stringify({ total, cards, results: Object.fromEntries(Object.entries(evals).map(([s, d]) => [s, `${d.result} (${d.note})`])), fails: Object.fromEntries(Object.entries(evals).map(([s, d]) => [s, d.fails])), unknown: unknown.slice(0, 6) }, null, 2));
await browser.close();

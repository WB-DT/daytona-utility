// Run axe-core inside the stubbed ACT page, so it audits the real signed-in view.
// Usage: node tools/axe_run.mjs [url]

import fs from "node:fs";
import { chromium } from "playwright";

const TARGET = process.argv[2] || process.env.TARGET || "http://127.0.0.1:4411/ACTPrerelease.html";
const OUT = "test-results/a11y";
fs.mkdirSync(OUT, { recursive: true });

const fixture = JSON.parse(fs.readFileSync("mock-data.json", "utf8"));
const REP = fixture.meta.rep;
const axeSource = fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8");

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
  if (["127.0.0.1", "localhost", "wb-dt.github.io", "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com", "unpkg.com", "kit.fontawesome.com", "raw.githubusercontent.com"].includes(host)) return route.continue();
  return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
});

await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
if (/ManagersConsole\.html/i.test(TARGET)) {
  await page.waitForFunction(() => /14/.test(document.getElementById("accountCount")?.textContent || ""), { timeout: 45000 });
} else {
  await page.waitForFunction(() => document.getElementById("stat-total")?.textContent.trim() === "41", { timeout: 45000 });
  try { await page.getByRole("button", { name: /Acknowledge/i }).click({ timeout: 4000 }); } catch {}
}
await page.waitForTimeout(1200);

await page.addScriptTag({ content: axeSource });
const results = await page.evaluate(async () => {
  const r = await window.axe.run(document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
  });
  return {
    url: location.href,
    passes: r.passes.length,
    violations: r.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help,
      nodes: v.nodes.slice(0, 5).map((n) => ({ target: n.target.join(" "), summary: n.failureSummary?.slice(0, 200) })),
      count: v.nodes.length,
    })),
    incomplete: r.incomplete.map((v) => ({ id: v.id, count: v.nodes.length })),
  };
});

const byImpact = (level) => results.violations.filter((v) => v.impact === level).length;
const summary = {
  tool: "axe-core",
  version: JSON.parse(fs.readFileSync("node_modules/axe-core/package.json", "utf8")).version,
  target: TARGET,
  date: new Date().toISOString().slice(0, 10),
  ...results,
  counts: {
    critical: byImpact("critical"),
    serious: byImpact("serious"),
    moderate: byImpact("moderate"),
    minor: byImpact("minor"),
  },
};
fs.writeFileSync(`${OUT}/axe.json`, JSON.stringify(summary, null, 2));

const md = [`# axe-core audit`, "", `Target: ${TARGET}`, `axe-core ${summary.version}`, `Date: ${summary.date}`, "",
  `Rules passed: ${summary.passes}. Violations: ${summary.violations.length} (critical ${summary.counts.critical}, serious ${summary.counts.serious}, moderate ${summary.counts.moderate}, minor ${summary.counts.minor}).`, ""];
for (const v of summary.violations) {
  md.push(`## ${v.id} — ${v.impact} (${v.count} nodes)`, "", v.help, "");
  for (const n of v.nodes) md.push(`- ${n.target}`, `  - ${n.summary}`);
  md.push("");
}
if (summary.incomplete.length) {
  md.push("## Needs a check by hand", "", ...summary.incomplete.map((i) => `- ${i.id}: ${i.count} nodes`), "");
}
fs.writeFileSync(`${OUT}/axe.md`, md.join("\n"));
console.log(JSON.stringify({ violations: summary.violations.length, counts: summary.counts, passes: summary.passes, ids: summary.violations.map((v) => v.id) }, null, 2));
await browser.close();

// Attribute layout shifts (CLS) and slow interactions (INP) to the elements that cause them.
// Usage: TARGET=http://127.0.0.1:4411/ACTPrerelease.html OUT=test-results/cwv [MODE=load|open|journey] [SHELL=1] node tools/cwv_probe.mjs

import fs from "node:fs";
import { chromium } from "playwright";
import { REP, observersScript, sessionScript, installRoutes } from "./act-fixture.mjs";

const OUT = process.env.OUT || "test-results/cwv";
const TARGET = process.env.TARGET || "http://127.0.0.1:4411/ACTPrerelease.html";
// MODE picks how far the run goes: load (no clicks), open (one record), journey (filter, search, 10 records).
// SHELL=1 skips the session stub, so the login screen is measured instead of the app.
const MODE = process.env.MODE || (process.env.JOURNEY ? "journey" : "open");
const SHELL = !!process.env.SHELL;
if (!["load", "open", "journey"].includes(MODE)) {
  console.error(`MODE must be load, open or journey. Got: ${MODE}`);
  process.exit(2);
}
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await context.newPage();
// The observers must run for the shell too, or the shell CLS is always 0.
await page.addInitScript(observersScript);
if (!SHELL) await page.addInitScript(sessionScript, REP);
await installRoutes(page);

await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
if (SHELL) {
  await page.waitForSelector("#login-container", { state: "visible", timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
} else {
  await page.waitForFunction(() => document.getElementById("stat-total")?.textContent.trim() === "41", { timeout: 45000 });
}
if (MODE !== "load" && !SHELL) {
  try { await page.getByRole("button", { name: /Acknowledge/i }).click({ timeout: 3000 }); } catch {}
}

if (MODE !== "load" && !SHELL) {
  // A real click, so Event Timing reports it. A scripted click has no interactionId.
  await page.locator("#record-gallery-list > div").first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => (document.getElementById("contact-name-most")?.value || "").length > 0, { timeout: 5000 }).catch(() => {});
}
// MODE=journey repeats the steps that tools/perf_round.mjs uses, to catch shifts after load.
// Every click is a real Playwright click, so Event Timing reports each one.
if (MODE === "journey") {
  const filter = page.locator("#filter-nonotes");
  await filter.click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  await filter.click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  const search = page.locator("#search-bar");
  if (await search.count()) {
    await search.fill("Granite");
    await page.waitForTimeout(300);
    await search.fill("");
    await page.waitForTimeout(300);
  }
  const cards = page.locator("#record-gallery-list > div");
  const count = await cards.count();
  for (let i = 0; i < 10 && i < count; i += 1) {
    await cards.nth(i).click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(120);
  }
}
await page.waitForTimeout(800);

const data = await page.evaluate(() => {
  const shifts = (window.__shifts || []).sort((a, b) => b.value - a.value);
  const events = (window.__events || []).sort((a, b) => b.ms - a.ms);
  return {
    cls: Math.round(shifts.reduce((n, s) => n + s.value, 0) * 1000) / 1000,
    shifts: shifts.slice(0, 10),
    events,
    inpMs: events.length ? events[0].ms : 0,
    inpName: events.length ? events[0].name : null,
  };
});

const result = { target: TARGET, mode: SHELL ? "shell" : MODE, ...data };
fs.writeFileSync(`${OUT}/cwv.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await browser.close();

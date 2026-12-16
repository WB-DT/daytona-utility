// Measure ACT load, DOM, heap and interactions. 3 cold runs, take the median.
// A: shell (login screen, real network). B: fixture (signed-in, stubbed).

import fs from "node:fs";
import { chromium } from "playwright";
import { REP, observersScript, sessionScript, installRoutes } from "./act-fixture.mjs";

const OUT = process.env.OUT || "test-results/perf";
fs.mkdirSync(OUT, { recursive: true });

// TARGET may point at a local build; default is the deployed page.
const TARGET = process.env.TARGET || "https://WB-DT.github.io/daytona-utility/ACTPrerelease.html";

const browser = await chromium.launch();

async function contextWithStubs() {
  const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  const page = await context.newPage();
  await page.addInitScript(observersScript);
  await page.addInitScript(sessionScript, REP);
  await installRoutes(page);
  return { context, page };
}

function median(values, digits = 1) {
  const list = values.filter((v) => typeof v === "number" && v >= 0).sort((a, b) => a - b);
  if (!list.length) return null;
  const factor = 10 ** digits;
  return Math.round(list[Math.floor(list.length / 2)] * factor) / factor;
}

// A -1 means the step did not finish. Say how often that happened instead of hiding it.
function failed(values) {
  return values.filter((v) => v === -1).length;
}

// Heap growth can be negative after a garbage collection, so do not drop it.
function medianSigned(values, digits = 1) {
  const list = values.filter((v) => typeof v === "number").sort((a, b) => a - b);
  if (!list.length) return null;
  const factor = 10 ** digits;
  return Math.round(list[Math.floor(list.length / 2)] * factor) / factor;
}

// One read of the vitals, so the three call sites cannot drift.
async function readVitals(page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0] || {};
    const paints = Object.fromEntries(performance.getEntriesByType("paint").map((p) => [p.name, p.startTime]));
    const shifts = window.__shifts || [];
    const events = window.__events || [];
    const slowest = events.slice().sort((a, b) => b.ms - a.ms)[0];
    return {
      ttfb: nav.responseStart, dcl: nav.domContentLoadedEventEnd, load: nav.loadEventEnd,
      fcp: paints["first-contentful-paint"], lcp: window.__lcp,
      dom: document.querySelectorAll("*").length, longTasks: window.__long || [],
      cls: Math.round(shifts.reduce((n, s) => n + s.value, 0) * 1000) / 1000,
      inpMs: slowest ? slowest.ms : 0,
      inpName: slowest ? slowest.name : null,
      shifts: shifts.slice().sort((a, b) => b.value - a.value).slice(0, 5),
    };
  });
}

async function heapAndNodes(page) {
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const { metrics } = await session.send("Performance.getMetrics");
  const map = Object.fromEntries(metrics.map((m) => [m.name, m.value]));
  await session.detach();
  return { heapMb: Math.round((map.JSHeapUsedSize / 1048576) * 10) / 10, nodes: map.Nodes };
}

async function measureShell() {
  const run = async () => {
    const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
    const page = await context.newPage();
    await page.addInitScript(observersScript);
    let transferred = 0;
    let requests = 0;
    page.on("response", async (response) => {
      requests += 1;
      try {
        transferred += (await response.body()).length;
      } catch {}
    });
    const started = Date.now();
    await page.goto(TARGET, { waitUntil: "load", timeout: 60000 });
    const wall = Date.now() - started;
    // Let the login screen settle before reading CLS.
    await page.waitForTimeout(1500);
    const data = await readVitals(page);
    const slow = await page.evaluate(() => performance.getEntriesByType("resource")
      .map((r) => ({ name: r.name.split("/").pop().slice(0, 60), ms: Math.round(r.duration), bytes: r.transferSize }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 8));
    const heap = await heapAndNodes(page);
    const loginVisible = await page.evaluate(() => {
      const el = document.getElementById("login-container");
      return !!el && getComputedStyle(el).display !== "none";
    });
    await context.close();
    return { ...data, wall, transferred, requests, ...heap, loginVisible };
  };
  const runs = [await run(), await run(), await run()];
  return {
    runs,
    median: {
      wall: median(runs.map((r) => r.wall)),
      ttfb: median(runs.map((r) => r.ttfb)),
      dcl: median(runs.map((r) => r.dcl)),
      load: median(runs.map((r) => r.load)),
      fcp: median(runs.map((r) => r.fcp)),
      lcp: median(runs.map((r) => r.lcp)),
      dom: median(runs.map((r) => r.dom)),
      cls: median(runs.map((r) => r.cls), 3),
      inpMs: median(runs.map((r) => r.inpMs)),
      heapMb: median(runs.map((r) => r.heapMb)),
      transferred: median(runs.map((r) => r.transferred)),
      requests: median(runs.map((r) => r.requests)),
      longTaskMax: Math.max(...runs.flatMap((r) => r.longTasks), 0),
      longTaskCount: Math.max(...runs.map((r) => r.longTasks.length)),
    },
  };
}

async function measureFixture() {
  const run = async () => {
    const { context, page } = await contextWithStubs();
    const started = Date.now();
    await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => document.getElementById("stat-total")?.textContent.trim() === "41", { timeout: 45000 });
    const ready = Date.now() - started;
    try { await page.getByRole("button", { name: /Acknowledge/i }).click({ timeout: 3000 }); } catch {}
    await page.waitForTimeout(700);

    const load = await readVitals(page);
    const before = await heapAndNodes(page);

    // A real click, so Event Timing reports it. A scripted click has no interactionId.
    const clicksBefore = await page.evaluate(() => (window.__events || []).filter((e) => e.name === "click").length);
    const openStart = Date.now();
    await page.locator("#record-gallery-list > div").first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForFunction(() => (document.getElementById("contact-name-most")?.value || "").length > 0, { timeout: 5000 }).catch(() => {});
    const openMs = Date.now() - openStart;
    // Wait for this click's entry, so the Acknowledge click cannot be read instead.
    await page.waitForFunction((n) => (window.__events || []).filter((e) => e.name === "click").length > n, clicksBefore, { timeout: 3000 }).catch(() => {});
    const openInp = await page.evaluate(() => {
      const clicks = (window.__events || []).filter((e) => e.name === "click");
      return clicks.length ? clicks[clicks.length - 1].ms : -1;
    });

    const filterMs = await page.evaluate(async () => {
      const chip = document.getElementById("filter-nonotes");
      if (!chip) return -1;
      const before = document.querySelectorAll("#record-gallery-list > div").length;
      const start = performance.now();
      chip.click();
      while (performance.now() - start < 5000) {
        const now = document.querySelectorAll("#record-gallery-list > div").length;
        if (now !== before) return performance.now() - start;
        await new Promise((r) => setTimeout(r, 16));
      }
      return -1;
    });
    await page.evaluate(() => document.getElementById("filter-nonotes")?.click());
    await page.waitForTimeout(400);

    const searchMs = await page.evaluate(async () => {
      const input = document.getElementById("search-bar");
      if (!input) return -1;
      const start = performance.now();
      input.value = "Granite";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      while (performance.now() - start < 5000) {
        const text = document.getElementById("record-gallery-list")?.innerText || "";
        if (/Granite/.test(text)) return performance.now() - start;
        await new Promise((r) => setTimeout(r, 16));
      }
      return -1;
    });

    // Clear the search with a real fill, so the card loop sees the full list, not the 5 Granite matches.
    await page.locator("#search-bar").fill("").catch(() => {});
    await page.waitForTimeout(300);
    // Ten screen changes, then heap again. Real clicks, so Event Timing reports each one.
    const cards = page.locator("#record-gallery-list > div");
    const cardCount = await cards.count();
    for (let i = 0; i < 10 && i < cardCount; i += 1) {
      await cards.nth(i).click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(120);
    }
    const after = await heapAndNodes(page);
    // CLS and the slowest interaction over the whole journey, not only the load.
    const end = await readVitals(page);

    await context.close();
    return {
      ...load, ready, openMs, openInp, filterMs, searchMs, before, after, end,
      heapGrowth: Math.round((after.heapMb - before.heapMb) * 10) / 10,
    };
  };
  const runs = [await run(), await run(), await run()];
  return {
    runs,
    median: {
      ready: median(runs.map((r) => r.ready)),
      dcl: median(runs.map((r) => r.dcl)),
      load: median(runs.map((r) => r.load)),
      fcp: median(runs.map((r) => r.fcp)),
      lcp: median(runs.map((r) => r.lcp)),
      dom: median(runs.map((r) => r.dom)),
      cls: median(runs.map((r) => r.cls), 3),
      inpMs: median(runs.map((r) => r.inpMs)),
      inpName: runs.map((r) => r.inpName).find(Boolean) || null,
      clsAfter: median(runs.map((r) => r.end.cls), 3),
      inpAfter: median(runs.map((r) => r.end.inpMs)),
      openMs: median(runs.map((r) => r.openMs)),
      openInp: median(runs.map((r) => r.openInp)),
      filterMs: median(runs.map((r) => r.filterMs)),
      searchMs: median(runs.map((r) => r.searchMs)),
      failed: { openMs: failed(runs.map((r) => r.openMs)), filterMs: failed(runs.map((r) => r.filterMs)), searchMs: failed(runs.map((r) => r.searchMs)) },
      heapMb: median(runs.map((r) => r.after.heapMb)),
      heapGrowth: medianSigned(runs.map((r) => r.heapGrowth)),
      longTaskMax: Math.max(...runs.flatMap((r) => r.longTasks), 0),
      longTaskCount: Math.max(...runs.map((r) => r.longTasks.length)),
    },
  };
}

const shell = await measureShell();
const app = await measureFixture();
const report = { target: TARGET, date: new Date().toISOString().slice(0, 10), shell, fixture: app };
fs.writeFileSync(`${OUT}/perf.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ shell: shell.median, fixture: app.median }, null, 2));
await browser.close();

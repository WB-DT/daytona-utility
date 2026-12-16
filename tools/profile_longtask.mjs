// Profile the fixture load and name the functions that take the CPU time.
// Uses the shared fixture from tools/act-fixture.mjs.
// Usage: TARGET=http://127.0.0.1:4411/ACTPrerelease.html OUT=test-results/profile [EMPTY=1] [CLICK=1] node tools/profile_longtask.mjs

import fs from "node:fs";
import { chromium } from "playwright";
import { REP, observersScript, sessionScript, installRoutes } from "./act-fixture.mjs";

const OUT = process.env.OUT || "test-results/profile";
const TARGET = process.env.TARGET || "https://WB-DT.github.io/daytona-utility/ACTPrerelease.html";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await context.newPage();
await page.addInitScript(observersScript);
await page.addInitScript(sessionScript, REP);
await installRoutes(page, { empty: !!process.env.EMPTY });

const cdp = await context.newCDPSession(page);

// CLICK=1 profiles one click on the first record instead of the page start.
const CLICK = !!process.env.CLICK;
let clickTiming = null;
await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
await cdp.send("Tracing.start", {
  categories: "devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline.frame",
  transferMode: "ReturnAsStream",
});
if (CLICK) {
  await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => document.getElementById("stat-total")?.textContent.trim() === "41", { timeout: 45000 });
  try { await page.getByRole("button", { name: /Acknowledge/i }).click({ timeout: 3000 }); } catch {}
  await page.waitForTimeout(500);
  // Event Timing entries exist only when an observer asks for them.
  await page.evaluate(() => {
    window.__clickEntries = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__clickEntries.push(entry);
    }).observe({ type: "event", durationThreshold: 16, buffered: true });
  });
  await cdp.send("Profiler.start");
  // A real click, so Event Timing reports it. A scripted click has no interactionId.
  await page.locator("#record-gallery-list > div").first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => (document.getElementById("contact-name-most")?.value || "").length > 0, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
  // The Event Timing entry is what INP uses: input delay + processing + presentation.
  clickTiming = await page.evaluate(() => {
    const entry = (window.__clickEntries || []).filter((e) => e.name === "click").pop();
    if (!entry) return null;
    return {
      duration: Math.round(entry.duration),
      inputDelay: Math.round(entry.processingStart - entry.startTime),
      processing: Math.round(entry.processingEnd - entry.processingStart),
      presentation: Math.round(entry.startTime + entry.duration - entry.processingEnd),
    };
  });
} else {
  await cdp.send("Profiler.start");
  await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(
    (want) => document.getElementById("stat-total")?.textContent.trim() === want,
    process.env.EMPTY ? "0" : "41",
    { timeout: 45000 }
  );
  await page.waitForTimeout(1500);
}
const { profile } = await cdp.send("Profiler.stop");
const tracingComplete = new Promise((resolve) => cdp.once("Tracing.tracingComplete", resolve));
await cdp.send("Tracing.end");
const { stream } = await tracingComplete;
let traceText = "";
for (;;) {
  const chunk = await cdp.send("IO.read", { handle: stream, size: 1 << 20 });
  traceText += chunk.data;
  if (chunk.eof) break;
}
await cdp.send("IO.close", { handle: stream });
fs.writeFileSync(`${OUT}/trace.json`, traceText);

// Samples are per node. Self time = time the sample sits on that node.
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const selfCount = new Map();
const deltas = profile.timeDeltas || [];
profile.samples?.forEach((id, i) => {
  const dt = (deltas[i] || 0) / 1000;
  selfCount.set(id, (selfCount.get(id) || 0) + dt);
});
const rows = [...selfCount.entries()]
  .map(([id, ms]) => {
    const node = byId.get(id);
    const f = node?.callFrame || {};
    const url = String(f.url || "").split("/").pop().slice(0, 60);
    return { fn: f.functionName || "(anonymous)", url, line: (f.lineNumber ?? -1) + 1, ms: Math.round(ms * 10) / 10 };
  })
  .sort((a, b) => b.ms - a.ms);

const byFunction = new Map();
for (const row of rows) {
  const key = `${row.fn} @ ${row.url}:${row.line}`;
  const cur = byFunction.get(key) || { ...row, ms: 0 };
  cur.ms = Math.round((cur.ms + row.ms) * 10) / 10;
  byFunction.set(key, cur);
}
const top = [...byFunction.values()].sort((a, b) => b.ms - a.ms).slice(0, 25);

const tasks = await page.evaluate(() => window.__tasks || []);
const total = rows.reduce((n, r) => n + r.ms, 0);

// What runs inside each long task, by name, from the trace.
const events = JSON.parse(traceText).traceEvents || [];
// One long task is one RunTask of 50 ms or more. Report what sits inside it.
const taskJobs = events
  .filter((e) => e.name === "RunTask" && e.ph === "X" && e.dur >= 50000)
  .map((task) => {
    const from = task.ts;
    const to = task.ts + task.dur;
    const inside = events
      .filter((e) => e !== task && e.ph === "X" && typeof e.dur === "number" && e.ts >= from && e.ts + e.dur <= to)
      .map((e) => ({ name: e.name, ms: Math.round(e.dur / 100) / 10, args: e.args }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 15);
    return { task: { start: Math.round(task.ts / 1000), duration: Math.round(task.dur / 1000) }, inside };
  })
// CLICK=1: the click event itself, and what runs inside it.
let clickJob = null;
if (CLICK) {
  // The record click is the last click in the trace: the Acknowledge click comes first.
  const click = events
    .filter((e) => e.name === "EventDispatch" && e.ph === "X" && e.args?.data?.type === "click")
    .sort((a, b) => a.ts - b.ts)
    .pop();
  if (click) {
    const inside = events
      .filter((e) => e !== click && e.ph === "X" && typeof e.dur === "number" && e.ts >= click.ts && e.ts + e.dur <= click.ts + click.dur)
      .map((e) => ({ name: e.name, ms: Math.round(e.dur / 100) / 10 }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 15);
    clickJob = { duration: Math.round(click.dur / 1000), inside };
  }
}
const result = { target: TARGET, profiledMs: Math.round(total), longTasks: taskJobs, click: clickJob, clickTiming, top };
fs.writeFileSync(`${OUT}/profile.json`, JSON.stringify(result, null, 2));

if (CLICK) {
  console.log("click timing (Event Timing, what INP uses):", JSON.stringify(clickTiming));
  console.log("click:", clickJob ? `${clickJob.duration} ms` : "not found in the trace");
  for (const item of clickJob?.inside || []) console.log(`  ${String(item.ms).padStart(7)} ms  ${item.name}`);
}
console.log("long tasks:", JSON.stringify(tasks));
for (const job of taskJobs) {
  console.log(`\ninside task at ${job.task.start} ms (${job.task.duration} ms):`);
  for (const item of job.inside) console.log(`  ${String(item.ms).padStart(7)} ms  ${item.name}`);
}
console.log(`\nself time captured: ${Math.round(total)} ms`);
console.log("\ntop functions by self time:");
for (const row of top) console.log(`${String(row.ms).padStart(7)} ms  ${row.fn}  ${row.url}:${row.line}`);
await browser.close();

// Profile the Acknowledge click: the work inside it, and whether it is the same event as the app reveal.
// Usage: TARGET=http://127.0.0.1:4411/ACTPrerelease.html OUT=test-results/profile-ack node tools/profile_ack.mjs

import fs from "node:fs";
import { chromium } from "playwright";
import { REP, observersScript, sessionScript, installRoutes } from "./act-fixture.mjs";

const OUT = process.env.OUT || "test-results/profile-ack";
const TARGET = process.env.TARGET || "http://127.0.0.1:4411/ACTPrerelease.html";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await context.newPage();
await page.addInitScript(observersScript);
await page.addInitScript(sessionScript, REP);
await installRoutes(page);

// Mark the app reveal, the loader hide and the modal hide, so the click can be placed against them.
await page.addInitScript(() => {
  window.__marks = [];
  const mark = (name) => window.__marks.push({ name, t: Math.round(performance.now()) });
  new MutationObserver(() => {
    const app = document.getElementById("main-app-container");
    if (app && app.style.display === "flex" && !window.__appShown) { window.__appShown = true; mark("app-container-flex"); }
    const loader = document.getElementById("global-loader");
    if (loader && loader.style.display === "none" && !window.__loaderHidden) { window.__loaderHidden = true; mark("loader-display-none"); }
    const modal = document.getElementById("new-intros-modal");
    if (modal && modal.style.display === "flex" && !window.__modalShown) { window.__modalShown = true; mark("modal-display-flex"); }
    if (modal && modal.style.display === "none" && window.__modalShown && !window.__modalHidden) { window.__modalHidden = true; mark("modal-display-none"); }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["style", "class"] });
});

await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => document.getElementById("stat-total")?.textContent.trim() === "41", { timeout: 45000 });
const ack = page.getByRole("button", { name: /Acknowledge/i });
await ack.waitFor({ state: "visible", timeout: 10000 });
await page.waitForTimeout(300);

// Event Timing entries exist only when an observer asks for them.
await page.evaluate(() => {
  window.__ackEntries = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) window.__ackEntries.push(entry);
  }).observe({ type: "event", durationThreshold: 16, buffered: true });
});

const cdp = await context.newCDPSession(page);
await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
await cdp.send("Tracing.start", {
  categories: "devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline.frame",
  transferMode: "ReturnAsStream",
});
await cdp.send("Profiler.start");
const before = await page.evaluate(() => ({ t: Math.round(performance.now()), shifts: window.__shifts.length, marks: window.__marks.slice() }));

await ack.click({ timeout: 5000 });
await page.waitForFunction(() => document.getElementById("new-intros-modal")?.style.display === "none", { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(700);

const after = await page.evaluate(() => ({
  t: Math.round(performance.now()),
  shifts: window.__shifts.slice(),
  marks: window.__marks.slice(),
  events: window.__events.slice(),
  ack: (window.__ackEntries || []).map((e) => ({
    name: e.name,
    start: Math.round(e.startTime),
    duration: Math.round(e.duration),
    inputDelay: Math.round(e.processingStart - e.startTime),
    processing: Math.round(e.processingEnd - e.processingStart),
    presentation: Math.round(e.startTime + e.duration - e.processingEnd),
    interactionId: e.interactionId,
  })),
}));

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

const events = JSON.parse(traceText).traceEvents || [];
// The Acknowledge click is the only click in this window.
const click = events
  .filter((e) => e.name === "EventDispatch" && e.ph === "X" && e.args?.data?.type === "click")
  .sort((a, b) => b.dur - a.dur)[0];
let clickJob = null;
if (click) {
  const inside = events
    .filter((e) => e !== click && e.ph === "X" && typeof e.dur === "number" && e.ts >= click.ts && e.ts + e.dur <= click.ts + click.dur)
    .map((e) => ({ name: e.name, ms: Math.round(e.dur / 100) / 10 }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 20);
  clickJob = { start: Math.round(click.ts / 1000), duration: Math.round(click.dur / 1000), inside };
}

// Long tasks that overlap the click window.
const tasks = click
  ? events
      .filter((e) => e.name === "RunTask" && e.ph === "X" && e.ts < click.ts + click.dur && e.ts + e.dur > click.ts)
      .map((e) => ({ start: Math.round(e.ts / 1000), duration: Math.round(e.dur / 1000) }))
  : [];

// Self time per function, only for samples inside the click window.
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const deltas = profile.timeDeltas || [];
let clock = profile.startTime || 0;
const self = new Map();
profile.samples?.forEach((id, i) => {
  const dt = (deltas[i] || 0) / 1000;
  const at = clock;
  clock += deltas[i] || 0;
  if (!click || at < click.ts || at > click.ts + click.dur) return;
  self.set(id, (self.get(id) || 0) + dt);
});
const top = [...self.entries()]
  .map(([id, ms]) => {
    const f = byId.get(id)?.callFrame || {};
    return { fn: f.functionName || "(anonymous)", url: String(f.url || "").split("/").pop().slice(0, 60), line: (f.lineNumber ?? -1) + 1, ms: Math.round(ms * 10) / 10 };
  })
  .sort((a, b) => b.ms - a.ms)
  .slice(0, 20);

const ackEntry = after.ack.filter((e) => e.name === "click").pop() || null;
const reveal = after.marks.find((m) => m.name === "app-container-flex") || null;
const loaderHide = after.marks.find((m) => m.name === "loader-display-none") || null;
const modalShow = after.marks.find((m) => m.name === "modal-display-flex") || null;
const modalHide = after.marks.find((m) => m.name === "modal-display-none") || null;
// The 0.408 shift is the app container reveal. Check that shift, not the largest one.
const shift0408 = after.shifts.find((s) => Math.abs(s.value - 0.408) < 0.01) || null;
const shift0408InsideClick = !!(ackEntry && shift0408 && shift0408.t >= ackEntry.start && shift0408.t <= ackEntry.start + ackEntry.duration);

// What runs after the click, by thread: the compositor tasks and the raster work.
const threadNames = new Map();
for (const e of events) if (e.ph === "M" && e.name === "thread_name") threadNames.set(e.tid, e.args?.name || String(e.tid));
const frameTasks = click
  ? events
      .filter((e) => e.name === "RunTask" && e.ph === "X" && e.ts >= click.ts && e.ts <= click.ts + 260000 && e.dur >= 20000)
      .map((e) => ({ thread: threadNames.get(e.tid) || String(e.tid), start: Math.round((e.ts - click.ts) / 1000), duration: Math.round(e.dur / 1000) }))
  : [];
const raster = click
  ? events.filter((e) => e.name === "RasterTask" && e.ph === "X" && e.ts >= click.ts && e.ts <= click.ts + 260000)
  : [];
const frameWork = { tasks: frameTasks, rasterTasks: raster.length, rasterMs: Math.round(raster.reduce((n, e) => n + (e.dur || 0), 0) / 1000) };

const result = {
  target: TARGET,
  ack: ackEntry,
  click: clickJob,
  tasks,
  marks: { reveal, loaderHide, modalShow, modalHide },
  shifts: after.shifts,
  shift0408,
  shift0408InsideClick,
  frameWork,
  top,
};
fs.writeFileSync(`${OUT}/profile.json`, JSON.stringify(result, null, 2));

console.log("Acknowledge click (Event Timing):", JSON.stringify(ackEntry));
console.log("click in trace:", clickJob ? `${clickJob.duration} ms` : "not found");
for (const item of clickJob?.inside || []) console.log(`  ${String(item.ms).padStart(7)} ms  ${item.name}`);
console.log("long tasks overlapping the click:", JSON.stringify(tasks));
console.log("marks:", JSON.stringify(result.marks));
console.log("shifts:", JSON.stringify(after.shifts));
console.log("0.408 shift:", JSON.stringify(shift0408), "inside the click:", shift0408InsideClick);
console.log("frame work:", JSON.stringify(frameWork));
console.log("top functions inside the click:");
for (const row of top) console.log(`${String(row.ms).padStart(7)} ms  ${row.fn}  ${row.url}:${row.line}`);
await browser.close();

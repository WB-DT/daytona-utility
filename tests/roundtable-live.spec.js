// Round-table live reporting and tracker graphics coverage.
// Runs against an isolated copy so the real project logs and tracker never change.

const { test, expect } = require("@playwright/test");
const { spawn, spawnSync } = require("node:child_process");
const { cpSync, mkdirSync, mkdtempSync, rmSync } = require("node:fs");
const { createServer } = require("node:net");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

const ROOT = resolve(__dirname, "..");
const AGENTS = [
  ["newbie", "Newbie"], ["power", "Power"], ["chaos", "Chaos"],
  ["a11y", "A11y"], ["mobile", "Mobile"], ["debug", "Debug"],
];

let tempRoot = "";
let server = null;
let base = "";

function freePort() {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolvePort(port));
    });
  });
}

async function waitForHealth(url, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/api/health`);
      if (response.ok) return;
    } catch {}
    await new Promise((resolveWait) => setTimeout(resolveWait, 80));
  }
  throw new Error("The round-table server did not start in time.");
}

test.beforeAll(async () => {
  tempRoot = mkdtempSync(join(tmpdir(), "roundtable-live-check-"));
  cpSync(join(ROOT, "agent-roundtable.html"), join(tempRoot, "agent-roundtable.html"));
  mkdirSync(join(tempRoot, "tools"), { recursive: true });
  for (const rel of ["agent-roundtable-server.mjs", "xlsx-export.mjs", "roundtable-tracker.mjs", "roundtable-media.mjs", "roundtable-log.mjs", "team-hub.mjs", "team-hub-conversations.mjs", "roundtable-fix-requests.mjs", "roundtable-workflows.mjs", "watch-fix-requests.mjs"]) {
    cpSync(join(ROOT, "tools", rel), join(tempRoot, "tools", rel));
  }
  cpSync(join(ROOT, "tools", "roundtable"), join(tempRoot, "tools", "roundtable"), { recursive: true });
  cpSync(join(ROOT, "test-results", "workforce"), join(tempRoot, "test-results", "workforce"), { recursive: true });

  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [join(tempRoot, "tools", "agent-roundtable-server.mjs"), "--port", String(port)], {
    cwd: tempRoot,
    stdio: ["ignore", "ignore", "pipe"],
  });
  server.stderr.on("data", () => {});
  await waitForHealth(base);
});

test.afterAll(async () => {
  if (server) {
    server.kill();
    server = null;
  }
  if (tempRoot) {
    try { rmSync(tempRoot, { recursive: true, force: true }); } catch {}
  }
});

test("all six agents report live updates and tracker graphics refresh automatically", async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(`${base}/agent-roundtable.html?app=workforce`, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".seat")).toHaveCount(6);
  await expect(page.locator('.horde-member[data-app="workforce"]')).toHaveCount(6);
  await expect(page.locator('.app-switch[data-app="workforce"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#live-label")).toContainText("Live · every 1.5 s");

  const runLog = (agent, text) => {
    const result = spawnSync(process.execPath, [
      join(tempRoot, "tools", "roundtable-log.mjs"),
      "--app", "workforce", "--agent", agent, "--kind", "progress", "--text", text,
    ], { cwd: tempRoot, encoding: "utf8" });
    expect(result.status, result.stderr || `roundtable-log failed for ${agent}`).toBe(0);
    expect(result.stdout).toContain(text);
  };

  for (const [agent, name] of AGENTS) {
    const text = `Live update from ${agent} at ${Date.now()}: checking Workforce focus and layout.`;
    runLog(agent, text);

    const seat = page.locator(`.seat[data-agent="${agent}"]`);
    const horde = page.locator(`.horde-member[data-app="workforce"][data-agent="${agent}"]`);
    const talkItem = page.locator(`.talk-item[data-agent="${agent}"]`).filter({ hasText: text }).first();
    const previousBubbleName = await page.locator("#bubble-name").textContent();

    await expect(talkItem, `${agent} live update appears in Table talk`).toBeVisible({ timeout: 8000 });
    const newButton = page.locator("#talk-new");
    await expect(newButton, `${agent} live update shows the new updates button`).toBeVisible({ timeout: 8000 });
    await expect(newButton).toHaveText("Show 1 new update");
    await expect(page.locator("#bubble-name"), "new update keeps the current bubble note").toHaveText(previousBubbleName || "", { timeout: 8000 });
    await newButton.click();
    await expect(page.locator("#bubble-name"), `${agent} name shows in speech bubble`).toHaveText(name, { timeout: 8000 });
    await expect(page.locator("#bubble-text")).toContainText(text);
    await expect(newButton).toBeHidden();
    await expect(seat, `${agent} seat shows live reporting`).toHaveClass(/is-live/);
    await expect(seat.locator(".seat-stat")).toContainText("live");
    await expect(seat).toHaveAttribute("title", new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    await expect(horde, `${agent} horde member shows live reporting`).toHaveClass(/is-live/);
    await expect(horde.locator(".horde-status")).toContainText("live update");
    await expect(horde).toHaveAttribute("title", new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }

  const stateResponse = await fetch(`${base}/api/state`);
  expect(stateResponse.ok).toBe(true);
  const state = await stateResponse.json();
  const workforce = state.apps.find((app) => app.id === "workforce");
  expect(workforce).toBeTruthy();
  for (const [agent] of AGENTS) {
    const row = workforce.agents.find((item) => item.id === agent);
    expect(row.latestLive, `${agent} latestLive is in state`).toBeTruthy();
    expect(row.latestLive.text).toContain(`Live update from ${agent}`);
  }
  const feedAgentCount = new Set(workforce.feed.map((item) => item.agent));
  for (const [agent] of AGENTS) expect(feedAgentCount.has(agent)).toBe(true);

  // A stale live update must clear both the seat badge and the horde badge on the next poll.
  const staleState = JSON.parse(JSON.stringify(state));
  const oldTs = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  staleState.apps.find((app) => app.id === "workforce").agents.forEach((agent) => {
    if (agent.latestLive) agent.latestLive.ts = oldTs;
  });
  await page.route("**/api/state*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(staleState) }));
  const newbieSeat = page.locator('.seat[data-agent="newbie"]');
  const newbieHorde = page.locator('.horde-member[data-app="workforce"][data-agent="newbie"]');
  await expect(newbieSeat, "stale seat live badge clears").not.toHaveClass(/is-live/, { timeout: 8000 });
  await expect(newbieHorde, "stale horde live badge clears").not.toHaveClass(/is-live/, { timeout: 8000 });
  await expect(newbieHorde.locator(".horde-status")).not.toContainText("live update");
  expect(await page.evaluate(() => window.RoundTable.liveUpdateFresh({ ts: new Date(Date.now() - 3 * 60 * 1000).toISOString() }))).toBe(true);
  expect(await page.evaluate(() => window.RoundTable.liveUpdateFresh({ ts: new Date(Date.now() - 15 * 60 * 1000).toISOString() }))).toBe(false);
  await page.unroute("**/api/state*");
  await expect(newbieSeat).toHaveClass(/is-live/, { timeout: 8000 });
  await expect(newbieHorde).toHaveClass(/is-live/, { timeout: 8000 });

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const todayLabel = now.toLocaleDateString([], { month: "short", day: "numeric" });
  const monthKey = today.slice(0, 7);

  const beforeKpi = await page.locator('.kpi-card[data-metric="checks"] .kpi-value').textContent();
  const postResponse = await fetch(`${base}/api/tracker`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      app: "workforce",
      date: today,
      entry: {
        work: 3,
        bugFixes: 2,
        aiIntegrations: 1,
        checks: 9,
        hoursSaved: 2,
        costSavings: 75,
        notes: "Playwright live graphics check",
      },
    }),
  });
  expect(postResponse.status).toBe(200);
  const postBody = await postResponse.json();
  expect(postBody.ok).toBe(true);
  const monthEntries = Object.entries(postBody.tracker.days).filter(([key]) => key.startsWith(monthKey)).map(([, entry]) => entry);
  const expectedChecks = Math.round(monthEntries.reduce((sum, entry) => sum + (Number(entry.checks) || 0), 0) * 100) / 100;
  const expectedSavings = Math.round(monthEntries.reduce((sum, entry) => sum + (Number(entry.costSavings) || 0), 0) * 100) / 100;

  await expect.poll(async () => {
    const value = await page.locator('.kpi-card[data-metric="checks"] .kpi-value').textContent();
    return Number(String(value || "").replace(/,/g, ""));
  }, { timeout: 8000, message: "Checks KPI updates from the tracker POST" }).toBe(expectedChecks);
  expect(await page.locator('.kpi-card[data-metric="checks"] .kpi-value').textContent()).not.toBe(beforeKpi);

  const savingsNote = page.locator("#chart-savings-note");
  await expect(savingsNote).toContainText(`$${expectedSavings.toLocaleString("en-US")} this month`, { timeout: 8000 });
  await expect(page.locator("#chart-savings svg.chart-svg")).toBeVisible();
  await expect(page.locator('#chart-savings svg rect.bar title').filter({ hasText: `${todayLabel}: $75 saved` })).toHaveCount(1);
  await expect(page.locator("#chart-activity svg.chart-svg")).toBeVisible();
  await expect(page.locator('#chart-activity svg rect.bar title').filter({ hasText: `${todayLabel} — Work items: 3` })).toHaveCount(1);
  await expect(page.locator("#chart-mix svg.mix-donut")).toBeVisible();
  await expect(page.locator("#tracker-tbody tr").filter({ hasText: "Playwright live graphics check" })).toHaveCount(1);
  await expect(page.locator("#live-label")).toContainText("Live · every 1.5 s");

  expect(errors).toEqual([]);
});

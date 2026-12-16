// Walk the ACT account process from start to finish on fixture data.
// Serves screenshots and a JSON result. No real record is read or written.
// Usage: node tools/circular_walkthrough.mjs  (app at http://127.0.0.1:4411/ACTPrerelease.html)

import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { REP, installRoutes, sessionScript } from "./act-fixture.mjs";

const URL = process.env.ACT_URL || "http://127.0.0.1:4411/ACTPrerelease.html";
const OUT = path.resolve("test-results/circular");
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await context.newPage();

const result = {
  url: URL,
  note: "All Microsoft hosts are stubbed. Send and Close do not reach a real service.",
  steps: [],
  writes: 0,
  pageErrors: [],
  consoleErrors: [],
};
const shot = async (name) => {
  await page.screenshot({ path: path.join(OUT, name) });
};

page.on("pageerror", (error) => result.pageErrors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") result.consoleErrors.push(message.text());
});
page.on("request", (request) => {
  if (request.method() === "POST" && /cr714_dt_act_fctbls/i.test(request.url())) result.writes += 1;
});

await page.addInitScript(sessionScript, REP);
await installRoutes(page);

async function step(title, work) {
  try {
    await work();
    result.steps.push({ title, ok: true });
  } catch (error) {
    result.steps.push({ title, ok: false, error: error.message });
    await shot(`fail-${String(result.steps.length).padStart(2, "0")}.png`);
  }
}

await step("1. load the list", async () => {
  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", { timeout: 45000 });
  const ack = page.getByRole("button", { name: /Acknowledge/i });
  if (await ack.isVisible().catch(() => false)) await ack.click();
  await page.waitForTimeout(500);
  await shot("01-list.png");
});

await step("2. show accounts with no notes", async () => {
  await page.locator("#filter-nonotes").check();
  await page.waitForFunction(() => (document.getElementById("gallery-visible-count")?.textContent || "").includes("of 4 visible"), { timeout: 15000 });
  await shot("02-no-notes.png");
});

await step("3. reset the filter", async () => {
  await page.locator("#filter-reset-toolbar-btn").click();
  await page.waitForFunction(() => (document.getElementById("gallery-visible-count")?.textContent || "").includes("of 41 visible"), { timeout: 15000 });
});

await step("4. search for Granite", async () => {
  await page.locator("#search-bar").fill("Granite");
  await page.waitForTimeout(700);
  await shot("03-search.png");
});

await step("5. open an account", async () => {
  await page.locator("#search-bar").fill("");
  await page.waitForTimeout(400);
  await page.locator("#record-gallery-list > div.gallery-item").first().click();
  await page.waitForFunction(() => (document.getElementById("contact-name-most")?.value || "").length > 0, { timeout: 20000 });
  await page.waitForTimeout(500);
  await shot("04-detail.png");
});

await step("6. save a phone-call note", async () => {
  await page.locator("#qb-notes-input").fill("Called about the circular. Asked for a quote by Friday.");
  await page.getByRole("button", { name: "Phone Call" }).click();
  const save = page.locator("#save-controls").getByRole("button", { name: /SAVE/i });
  await save.click();
  await page.locator(".toast").filter({ hasText: /Saved/i }).first().waitFor({ timeout: 15000 });
  await shot("05-note-saved.png");
});

// The fixture intercepts every Microsoft host. Send and Close go to the stub,
// never to Graph, Dataverse or a real mailbox. This is a test, not a real send.
await step("7. send the email (stub)", async () => {
  await page.evaluate(() => window.launchEmailLogic());
  await page.locator("#email-modal").waitFor({ state: "visible", timeout: 20000 });
  await page.waitForTimeout(3500);
  await shot("06-email.png");
  await page.locator("#email-modal .outlook-send-btn").click();
  await page.locator(".toast").filter({ hasText: /Email Sent/i }).first().waitFor({ timeout: 20000 });
  await page.locator("#email-modal").waitFor({ state: "hidden", timeout: 10000 });
  await page.waitForTimeout(700);
  await shot("07-email-sent.png");
});

await step("8. close the account (stub)", async () => {
  await page.locator("#close-button").click();
  await page.locator("#close-account-modal").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(300);
  await shot("08-close-dialog.png");
  await page.locator("#close-reason-input").fill("Test fixture close");
  await page.locator("#close-account-modal").getByRole("button", { name: "Close Account" }).click();
  await page.locator(".toast").filter({ hasText: /Account Closed Successfully/i }).first().waitFor({ timeout: 20000 });
  await page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "40", { timeout: 15000 });
  await page.waitForTimeout(500);
  await shot("09-account-closed.png");
});

result.passed = result.steps.filter((item) => item.ok).length;
result.failed = result.steps.filter((item) => !item.ok).length;
result.pageErrors = [...new Set(result.pageErrors)];
fs.writeFileSync(path.join(OUT, "walkthrough.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));

await context.close();
await browser.close();
if (result.failed) process.exitCode = 1;

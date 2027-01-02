// Capture a step-by-step guide and a captioned demo video from the running app.
// One clean screenshot per step, one full screenshot and one zoomed crop per section,
// plus guide/steps.json and guide/sections.json.
// Usage: [GUIDE=guide.json] [VIDEO=0] node tools/guide_deck.mjs

import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const SPEC_PATH = process.env.GUIDE || "guide.json";
const spec = JSON.parse(fs.readFileSync(SPEC_PATH, "utf8"));
const OUT = path.resolve(spec.out || "guide");
const FIXTURE = spec.fixture || "none";
const VIDEO = process.env.VIDEO !== "0";
const viewport = spec.viewport || { width: 1500, height: 950 };
const STEP_PAUSE = Number(process.env.STEP_PAUSE || spec.videoPause || 2600);
const SECTION_PAUSE = Number(process.env.SECTION_PAUSE || spec.sectionPause || 2200);
const THEME = spec.theme || {};
const ACCENT = `#${THEME.accent || "D92D20"}`;
const BG = `#${THEME.bg || "101418"}`;
const INK = `#${THEME.ink || "F5F7FA"}`;
const MUTED = `#${THEME.muted || "AAB6C4"}`;
const FONT = THEME.font || "Segoe UI";

for (const [i, step] of (spec.steps || []).entries()) {
  if (!step.title || !step.text) throw new Error(`Step ${i + 1} needs a title and text`);
}
if (!spec.steps?.length) throw new Error("The spec has no steps");
fs.mkdirSync(OUT, { recursive: true });
// Remove old captures so a shorter tour cannot leave stale images.
for (const name of fs.readdirSync(OUT)) {
  if (/^(?:step|section)-\d+(?:-zoom)?\.png$/.test(name)) fs.rmSync(path.join(OUT, name), { force: true });
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport,
  deviceScaleFactor: spec.deviceScaleFactor ?? 2,
  ...(VIDEO ? { recordVideo: { dir: OUT, size: viewport } } : {}),
});
const page = await context.newPage();
const video = VIDEO ? page.video() : null;

// The ACT and Manager Console fixtures give both apps real records.
if (FIXTURE === "act" || FIXTURE === "manager") {
  const fixtureModule = FIXTURE === "manager" ? "./manager-fixture.mjs" : "./act-fixture.mjs";
  const { REP, observersScript, sessionScript, installRoutes } = await import(fixtureModule);
  await page.addInitScript(observersScript);
  await page.addInitScript(sessionScript, REP);
  await installRoutes(page);
}

// The portal loads third-party SharePoint, MSAL and PDF.js scripts in the head. Keep the tour fast
// and deterministic by stubbing the two libraries the tour needs and dropping the rest.
if (spec.stubs === "portal") {
  const origin = new URL(spec.url).origin;
  const MSAL = `window.__GUIDE_SIGNED_IN__=false;window.__guideAccount={homeAccountId:'guide-home',localAccountId:'guide-local',username:'guide.manager@example.com',name:'Guide Manager',environment:'login.windows.net',tenantId:'guide-tenant',idTokenClaims:{}};(function(){var A=window.__guideAccount;function signed(){return window.__GUIDE_SIGNED_IN__}function account(){return signed()?A:null}function token(){return Promise.resolve({accessToken:'guide-token',account:A,expiresOn:Date.now()+3600000,idToken:'guide-id-token'})}function denied(){return Promise.reject(new Error('No signed-in Microsoft account is available.'))}window.msal={PublicClientApplication:function(){this.getAllAccounts=function(){return signed()?[A]:[]};this.getAccountByHomeId=function(){return account()};this.getAccountByLocalId=function(){return account()};this.getActiveAccount=function(){return account()};this.setActiveAccount=function(){};this.acquireTokenSilent=function(){return signed()?token():denied()};this.acquireTokenPopup=function(){return signed()?token():denied()};this.loginRedirect=function(){return signed()?token():denied()};this.loginPopup=function(){return signed()?token():denied()};this.logout=function(){return Promise.resolve()};this.logoutPopup=function(){return Promise.resolve()};this.handleRedirectPromise=function(){return Promise.resolve(null)};this.addEventCallback=function(){}},InteractionRequiredAuthError:function(){},BrowserAuthError:function(){}}})();`;
  const PDF = `window.pdfjsLib={GlobalWorkerOptions:{},getDocument:function(){return {promise:Promise.reject(new Error('PDF parsing is disabled in the guide.'))}}};`;
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(origin)) return route.continue();
    if (url.includes("msal-browser")) return route.fulfill({ status: 200, contentType: "text/javascript", body: MSAL });
    if (url.includes("pdf.min")) return route.fulfill({ status: 200, contentType: "text/javascript", body: PDF });
    return route.abort();
  });
}

await page.goto(spec.url, { waitUntil: "domcontentloaded", timeout: 60000 });
if (spec.ready) await page.waitForSelector(spec.ready, { timeout: 45000 });
if (FIXTURE === "act") {
  await page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", { timeout: 45000 });
}
if (spec.readyText) {
  await page.waitForFunction(
    ([sel, want]) => (document.querySelector(sel)?.textContent || "").includes(want),
    [spec.readyText.selector, spec.readyText.value],
    { timeout: 30000 }
  );
}

const pad = (n) => String(n).padStart(2, "0");
const pause = (ms) => page.waitForTimeout(ms);

async function outline(selector) {
  await page.evaluate(([sel, color]) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`Highlight target not found: ${sel}`);
    el.scrollIntoView({ block: "center", inline: "center" });
    el.style.outline = `3px solid ${color}`;
    el.style.outlineOffset = "3px";
    el.style.boxShadow = `inset 0 0 0 3px ${color}`;
  }, [selector, ACCENT]);
  await pause(180);
}

async function clearOutline(selector) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return;
    el.style.outline = "";
    el.style.outlineOffset = "";
    el.style.boxShadow = "";
  }, selector);
}

async function ensureGuideStyle() {
  await page.evaluate(([color, bg, ink, font]) => {
    let style = document.getElementById("__guide_style");
    if (!style) {
      style = document.createElement("style");
      style.id = "__guide_style";
      document.head.appendChild(style);
    }
    style.textContent = `
      #__guide_caption{position:fixed;left:22px;bottom:22px;z-index:2147483647;width:min(680px,calc(100vw - 44px));box-sizing:border-box;padding:17px 22px 18px 24px;border-left:7px solid ${color};border-radius:4px;background:${bg};color:${ink};box-shadow:0 18px 55px rgba(0,0,0,.58);font-family:"${font}",system-ui,sans-serif;pointer-events:none}
      #__guide_caption .g-eye{margin:0 0 5px;color:${color};font:700 11px/1.2 "Segoe UI",system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase}
      #__guide_caption h2{margin:0 0 6px;font-size:25px;line-height:1.15;letter-spacing:-.01em}
      #__guide_caption p{margin:0;color:${ink};opacity:.86;font-size:16px;line-height:1.45}
      #__guide_mark{position:fixed;z-index:2147483647;display:block;padding:6px 10px;border-radius:4px;background:${color};color:${bg};font:800 11px/1.2 "Segoe UI",system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;box-shadow:0 8px 22px rgba(0,0,0,.4);pointer-events:none;white-space:nowrap}
    `;
  }, [ACCENT, BG, INK, FONT]);
}

async function mark(selector, label) {
  await ensureGuideStyle();
  await page.evaluate(([sel, text, color, bg]) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`Mark target not found: ${sel}`);
    let box = document.getElementById("__guide_mark");
    if (!box) {
      box = document.createElement("div");
      box.id = "__guide_mark";
      document.body.appendChild(box);
    }
    const r = el.getBoundingClientRect();
    box.textContent = text;
    box.style.display = "block";
    box.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 190))}px`;
    box.style.top = `${r.top > 52 ? r.top - 34 : Math.min(window.innerHeight - 40, r.bottom + 8)}px`;
  }, [selector, label || "Look here", ACCENT, BG]);
}

async function clearMark() {
  await page.evaluate(() => {
    const box = document.getElementById("__guide_mark");
    if (box) box.style.display = "none";
  });
}

async function showCaption(eyebrow, title, text) {
  await ensureGuideStyle();
  await page.evaluate(([eye, head, body, color, bg, ink, font]) => {
    let box = document.getElementById("__guide_caption");
    if (!box) {
      box = document.createElement("div");
      box.id = "__guide_caption";
      document.body.appendChild(box);
    }
    box.textContent = "";
    const eyeEl = document.createElement("p");
    eyeEl.className = "g-eye";
    eyeEl.textContent = eye;
    const titleEl = document.createElement("h2");
    titleEl.textContent = head;
    const textEl = document.createElement("p");
    textEl.textContent = body;
    box.append(eyeEl, titleEl, textEl);
    box.style.borderLeftColor = color;
    box.style.background = bg;
    box.style.color = ink;
    box.style.fontFamily = `"${font}",system-ui,sans-serif`;
    box.style.display = "block";
  }, [eyebrow, title, text, ACCENT, BG, INK, FONT]);
}

async function hideCaption() {
  await page.evaluate(() => {
    const box = document.getElementById("__guide_caption");
    if (box) box.style.display = "none";
  });
}

function describeAction(action) {
  if (!action) return "";
  if (action.eval) return `run ${action.eval}`;
  if (action.select) return `select "${action.select.value}" in ${action.select.selector}`;
  if (action.click) return `click ${action.click}`;
  if (action.fill) return `fill ${action.fill.selector} with "${action.fill.value}"`;
  if (action.press) return `press ${action.press}`;
  if (action.waitFor) return `wait for ${action.waitFor}`;
  if (action.waitText) return `wait for "${action.waitText.value}" in ${action.waitText.selector}`;
  if (action.waitValue) return `wait for a value in ${action.waitValue.selector}`;
  return "";
}

async function runAction(action) {
  if (action.eval) await page.evaluate(action.eval);
  if (action.waitMs) await pause(action.waitMs);
  if (action.select) await page.locator(action.select.selector).selectOption(action.select.value);
  if (action.click) await page.locator(action.click).first().click({ timeout: 10000 });
  if (action.fill) await page.locator(action.fill.selector).fill(action.fill.value);
  if (action.press) await page.keyboard.press(action.press);
  if (action.waitFor) await page.waitForSelector(action.waitFor, { timeout: 15000 });
  if (action.waitText) {
    const { selector, value } = action.waitText;
    await page.waitForFunction(([sel, want]) => (document.querySelector(sel)?.textContent || "").includes(want), [selector, value], { timeout: 15000 });
  }
  if (action.waitValue) {
    const { selector } = action.waitValue;
    await page.waitForFunction((sel) => (document.querySelector(sel)?.value || "").length > 0, selector, { timeout: 15000 });
  }
}

// Sections: a full screenshot and a zoomed crop of one area, with a field list for the deck.
const sections = spec.sections || [];
const sectionResults = new Array(sections.length);
let sectionCount = 0;

async function captureSection(section, index) {
  const previousViewport = page.viewportSize();
  if (section.viewport) {
    await page.setViewportSize(section.viewport);
    await pause(500);
  }
  for (const action of section.open || []) await runAction(action);
  if (section.waitFor) await page.waitForSelector(section.waitFor, { timeout: 15000 });
  await pause(section.waitMs ?? 500);
  if (section.highlight) await outline(section.highlight);

  const n = ++sectionCount;
  const image = `section-${pad(n)}.png`;
  await page.screenshot({ path: path.join(OUT, image) });

  let zoom = null;
  const currentViewport = page.viewportSize() || viewport;
  const box = await page.locator(section.zoomSelector || section.selector).first().boundingBox().catch(() => null);
  if (box) {
    const margin = section.pad ?? 24;
    const x = Math.max(0, box.x - margin);
    const y = Math.max(0, box.y - margin);
    const width = Math.min(currentViewport.width - x, box.width + margin * 2);
    const height = Math.min(currentViewport.height - y, box.height + margin * 2);
    if (width > 40 && height > 40) {
      zoom = `section-${pad(n)}-zoom.png`;
      await page.screenshot({ path: path.join(OUT, zoom), clip: { x, y, width, height } });
    }
  }

  if (VIDEO) {
    await showCaption(`SECTION ${n} OF ${sections.length}`, section.title, section.text);
    await pause(SECTION_PAUSE);
    await hideCaption();
  }
  if (section.highlight) await clearOutline(section.highlight);
  if (section.close) await page.locator(section.close).first().click({ timeout: 10000 }).catch(() => {});
  if (section.viewport && previousViewport) await page.setViewportSize(previousViewport);
  sectionResults[index] = { n, title: section.title, text: section.text, fields: section.fields || [], image, zoom };
  console.log(`S${pad(n)} ${section.title} -> ${image}${zoom ? ` + ${zoom}` : ""}`);
}

try {
  // The modal sections come first, before the Acknowledge click.
  for (const [i, section] of sections.entries()) {
    if (section.before === "steps") await captureSection(section, i);
  }

  const ack = page.getByRole("button", { name: /Acknowledge/i });
  if (await ack.isVisible().catch(() => false)) await ack.click();
  await pause(500);

  if (VIDEO) {
    await showCaption("DETAILED GUIDE", spec.title, spec.subtitle || "");
    await pause(Math.max(STEP_PAUSE, 2600));
    await hideCaption();
  }

  const steps = [];
  let n = 0;
  for (const step of spec.steps) {
    n += 1;
    if (step.eval) await page.evaluate(step.eval);
    if (step.actions) for (const action of step.actions) await runAction(action);
    if (step.click) await page.locator(step.click).first().click();
    if (step.fill) await page.locator(step.fill.selector).fill(step.fill.value);
    if (step.press) await page.keyboard.press(step.press);
    if (step.waitFor) await page.waitForSelector(step.waitFor, { timeout: 15000 });
    if (step.waitText) {
      const { selector, value } = step.waitText;
      await page.waitForFunction(([sel, want]) => (document.querySelector(sel)?.textContent || "").includes(want), [selector, value], { timeout: 15000 });
    }
    if (step.waitValue) {
      const { selector } = step.waitValue;
      await page.waitForFunction((sel) => (document.querySelector(sel)?.value || "").length > 0, selector, { timeout: 15000 });
    }
    await pause(step.waitMs ?? 650);
    if (step.highlight) {
      await outline(step.highlight);
      await mark(step.highlight, step.label || "Look here");
    }

    const image = `step-${pad(n)}.png`;
    await page.screenshot({ path: path.join(OUT, image), fullPage: false });
    if (VIDEO) {
      await showCaption(`STEP ${n} OF ${spec.steps.length}`, step.title, step.text);
      await pause(STEP_PAUSE);
      await hideCaption();
    }
    if (step.after) for (const action of step.after) await runAction(action);
    if (step.highlight) {
      await clearMark();
      await clearOutline(step.highlight);
    }

    const action = [
      ...(step.actions || []).map(describeAction),
      step.click && `click ${step.click}`,
      step.fill && `fill ${step.fill.selector} with "${step.fill.value}"`,
      step.press && `press ${step.press}`,
      step.waitFor && `wait for ${step.waitFor}`,
      step.waitText && `wait for "${step.waitText.value}" in ${step.waitText.selector}`,
      step.waitValue && `wait for a value in ${step.waitValue.selector}`,
      step.highlight && `highlight ${step.highlight}`,
      ...(step.after || []).map((a) => `after: ${describeAction(a)}`),
    ].filter(Boolean).join("; ");
    steps.push({ n, title: step.title, text: step.text, image, action });
    console.log(`${pad(n)} ${step.title} -> ${image}`);
    for (const [i, section] of sections.entries()) {
      if (section.afterStep === n) await captureSection(section, i);
    }
  }

  // Reset the filters before the section tour, so the list shows the full set.
  if (spec.reset) {
    for (const action of spec.reset) await runAction(action);
    await pause(600);
  }

  for (const [i, section] of sections.entries()) {
    if (section.before !== "steps" && section.afterStep === undefined) await captureSection(section, i);
  }

  const meta = {
    app: spec.app,
    build: spec.build,
    title: spec.title,
    subtitle: spec.subtitle,
    headerTitle: spec.headerTitle,
    headerEyebrow: spec.headerEyebrow,
    closingTitle: spec.closingTitle,
    closingSubtitle: spec.closingSubtitle,
    closingRows: spec.closingRows,
    slug: spec.slug || "app",
    theme: spec.theme,
    steps,
  };
  fs.writeFileSync(path.join(OUT, "steps.json"), JSON.stringify(meta, null, 2));
  fs.writeFileSync(path.join(OUT, "sections.json"), JSON.stringify({ ...meta, sections: sectionResults.filter(Boolean) }, null, 2));

  await context.close();
  if (video) {
    const raw = await video.path();
    let target = path.join(OUT, "demo.webm");
    try {
      fs.renameSync(raw, target);
    } catch (_) {
      target = path.join(OUT, "demo-guide.webm");
      fs.renameSync(raw, target);
    }
    console.log(`video -> ${target} (${fs.statSync(target).size} bytes)`);
  }
  console.log(`\n${steps.length} steps and ${sectionResults.filter(Boolean).length} sections captured. Next: python tools/finish_guide.py ${path.join(OUT, "steps.json")}`);
} finally {
  await context.close().catch(() => {});
  await browser.close().catch(() => {});
}

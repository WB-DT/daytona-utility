// Shared read-only harness for the Performance Review Portal audit.
// Serves the repo clone on 127.0.0.1:4414 and reveals the workspace with the repo's
// own staging helper. It does not edit the app or write shared records.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = process.env.PR_REPO || fileURLToPath(new URL("../../release/daytona-utility-main", import.meta.url));
export const BASE = process.env.PR_BASE || "http://127.0.0.1:4414";
const RUNTIME_FILES = [
  ["index", "index.html"],
  ["copy", "PerformanceReviewPortal.html"],
  ["core", "performance-review-core.v524.js"],
  ["components", "performance-review-components.v524.js"],
  ["v525", "performance-review-v525.js"],
  ["css", "performance-review-portal.v524.css"],
  ["loader", "demo-review-loader.v527.js"]
];

export function buildSnapshot(repo = REPO) {
  return Object.fromEntries(RUNTIME_FILES.map(([key, name]) => {
    const bytes = readFileSync(`${repo}/${name}`);
    return [key, { bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }];
  }));
}

const staging = await import(pathToFileURL(`${REPO}/tests/staging.mjs`).href);
export const { activatePanel2, setValue, press, tableState, outboundState, setAvailabilityDays, rowLocator } = staging;

const MSAL_STUB = `window.msal={PublicClientApplication:function(){this.getAllAccounts=function(){return []};this.getAccountByHomeId=function(){return null};this.getAccountByLocalId=function(){return null};this.acquireTokenSilent=function(){return Promise.reject(new Error('No signed-in Microsoft account is available.'))};this.acquireTokenPopup=this.acquireTokenSilent;this.loginRedirect=this.acquireTokenSilent;this.loginPopup=this.acquireTokenSilent;this.logout=function(){return Promise.resolve()};this.logoutPopup=function(){return Promise.resolve()};this.handleRedirectPromise=function(){return Promise.resolve(null)};this.addEventCallback=function(){}} ,InteractionRequiredAuthError:function(){},BrowserAuthError:function(){}};`;
const PDF_STUB = `window.pdfjsLib={GlobalWorkerOptions:{},getDocument:function(){return {promise:Promise.reject(new Error('PDF parsing is disabled in the audit harness.'))}}};`;

export async function open(page) {
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE)) return route.continue();
    if (url.includes("msal-browser")) return route.fulfill({ status: 200, contentType: "text/javascript", body: MSAL_STUB });
    if (url.includes("pdf.min")) return route.fulfill({ status: 200, contentType: "text/javascript", body: PDF_STUB });
    return route.abort();
  });
  await staging.openPortal(page, BASE);
}

export async function scrollTo(page, selector) {
  await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(300);
}

export async function openPanel2(page) {
  await open(page);
  await page.evaluate(() => {
    const date = document.getElementById("review-date");
    if (date) {
      date.value = "2026-11-15";
      date.dispatchEvent(new Event("input", { bubbles: true }));
      date.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (typeof window.goToPanel2 === "function") window.goToPanel2();
  });
  await page.waitForTimeout(800);
  await staging.activatePanel2(page);
  await scrollTo(page, "#page2-sbs-grid");
}

export async function openSignedOut(page) {
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE)) return route.continue();
    if (url.includes("msal-browser")) return route.fulfill({ status: 200, contentType: "text/javascript", body: MSAL_STUB });
    if (url.includes("pdf.min")) return route.fulfill({ status: 200, contentType: "text/javascript", body: PDF_STUB });
    return route.abort();
  });
  await page.goto(`${BASE}/index.html?run=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(2500);
}

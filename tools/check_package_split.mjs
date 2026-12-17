// Check the ACTPrerelease GitHub upload package: inline payload loader, payload lookup,
// one hydrated email image, and the diagnostics export.
// Usage: node tools/check_package_split.mjs http://127.0.0.1:4412/ACTPrerelease.html <out dir>

import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const url = process.argv[2];
const outDir = process.argv[3] || "test-results/act-package-smoke";
if (!url) throw new Error("pass the page URL");
await fs.mkdir(outDir, { recursive: true });
const report = { url, checks: [], errors: [], hooks: {}, images: {}, diagnostics: null };

const browser = await chromium.launch();
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();
page.on("pageerror", (e) => report.errors.push(String(e.message || e).slice(0, 200)));
page.on("console", (m) => {
  if (m.type() === "error") report.consoleErrors = [...(report.consoleErrors || []), m.text().slice(0, 200)];
});

// Block outside hosts; keep the local server real so the package files load from disk.
await context.route("**/*", (route) => {
  const requestUrl = route.request().url();
  const host = new URL(requestUrl).hostname;
  if (host === "127.0.0.1" || host === "localhost") return route.continue();
  if (requestUrl.includes("msal-browser")) {
    return route.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: `window.msal={PublicClientApplication:function(){this.handleRedirectPromise=function(){return Promise.resolve(null)};this.getActiveAccount=function(){return null};this.getAllAccounts=function(){return []};this.setActiveAccount=function(){};this.acquireTokenSilent=function(){return Promise.resolve({accessToken:'test-token'})};this.acquireTokenPopup=function(){return this.acquireTokenSilent()};this.loginPopup=function(){return Promise.resolve({account:{name:'Test Manager',username:'manager@company.com',homeAccountId:'home-1'}})};}};`,
    });
  }
  return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
});

await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(1200);

const check = (name, pass, detail) => report.checks.push({ check: name, pass, detail });

const hooks = await page.evaluate(() => ({
  manifestAssets: Object.keys(window.ACT_EMAIL_ASSET_MANIFEST || {}).length,
  resolvedFile: window.__actResolvedPayloadFile || "",
  hydrate: typeof window.hydrateActPayloadImages,
  getAsset: typeof window.getActPayloadAsset,
  cached: typeof window.isActEmailAssetCached,
  collect: typeof window.collectActPerformanceDiagnostics,
  download: typeof window.downloadActPerformanceDiagnostics,
}));
report.hooks = hooks;
check("manifest has 12 assets", hooks.manifestAssets === 12, hooks.manifestAssets);
check(
  "inline loader hooks exist",
  hooks.hydrate === "function" && hooks.getAsset === "function" && hooks.cached === "function",
  hooks.hydrate
);

// Hydrate one real placeholder image from the packaged payload and read its decoded size.
const image = await page.evaluate(async () => {
  const img = document.createElement("img");
  img.setAttribute("data-act-payload-src", "act-payload:act-email-asset-09");
  img.style.cssText = "width:40px;height:40px";
  document.body.appendChild(img);
  window.hydrateActPayloadImages(img);
  for (let i = 0; i < 60 && img.naturalWidth === 0; i += 1) {
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    scheme: String(img.getAttribute("src")).slice(0, 22),
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    cached: window.isActEmailAssetCached("act-payload:act-email-asset-09"),
  };
});
report.images = image;
check("image src became a data URI", image.scheme.startsWith("data:image/"), image.scheme);
check("image decoded", image.naturalWidth > 0, `${image.naturalWidth}x${image.naturalHeight}`);
check("image cached", image.cached === true, image.cached);

const resolved = await page.evaluate(() => window.__actResolvedPayloadFile || "");
check("packaged payload file resolved", resolved === "ACT101_Email_Assets.payload.txt", resolved);

// Diagnostics export: let the click run, then read the file it writes.
const downloadPromise = page.waitForEvent("download", { timeout: 15000 }).catch(() => null);
const exportResult = await page.evaluate(() =>
  window.downloadActPerformanceDiagnostics().then(() => "resolved", (e) => "throw: " + (e && e.message))
);
const download = await downloadPromise;
report.exportResult = exportResult;
if (!download) {
  check("diagnostics export downloads a file", false, `no download event (call ${report.exportResult})`);
} else {
  const file = path.join(outDir, download.suggestedFilename());
  await download.saveAs(file);
  const data = JSON.parse(await fs.readFile(file, "utf8"));
  report.diagnostics = {
    file: download.suggestedFilename(),
    bytes: (await fs.stat(file)).size,
    build: data.build,
    keys: Object.keys(data),
    resolvedPayload: data.emailAssetPayload?.resolvedFile,
    domNodes: data.page?.domNodes,
  };
  check(
    "diagnostics export downloads a file",
    /^ACT_Diagnostics_.*\.json$/.test(download.suggestedFilename()),
    download.suggestedFilename()
  );
  check("diagnostics has the build id", data.build === "6.10.26-act44-cadence-visibility-1", data.build);
  check(
    "diagnostics reports the packaged payload file",
    data.emailAssetPayload?.resolvedFile === "ACT101_Email_Assets.payload.txt",
    data.emailAssetPayload?.resolvedFile
  );
}

report.passed = report.checks.filter((c) => c.pass).length;
report.failed = report.checks.filter((c) => !c.pass).length;
await fs.writeFile(path.join(outDir, "report.json"), JSON.stringify(report, null, 2));

for (const c of report.checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.check}: ${c.detail}`);
console.log(`page errors: ${report.errors.length}${report.errors.length ? " -> " + report.errors.join(" | ") : ""}`);
if (report.consoleErrors?.length) console.log(`console errors: ${report.consoleErrors.join(" | ")}`);
console.log(`total: ${report.passed} passed, ${report.failed} failed`);
await browser.close();
process.exit(report.failed ? 1 : 0);

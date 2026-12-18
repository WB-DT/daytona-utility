// Performance Review Portal: setup validation, review types, KPI grid, tools menu, drafts,
// demo review, mobile layout and light theme checks. Sign-in and PDF libraries are stubbed, so
// the tests never sign in or write live data.
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { test, expect } = require("@playwright/test");

const BASE = process.env.PR_BASE || "http://127.0.0.1:4414";
const PORTAL_DIR = path.join(__dirname, "..", "release", "daytona-utility-main");

const MSAL_STUB = `window.msal={PublicClientApplication:function(){this.getAllAccounts=function(){return []};this.getAccountByHomeId=function(){return null};this.getAccountByLocalId=function(){return null};this.acquireTokenSilent=function(){return Promise.reject(new Error('No signed-in Microsoft account is available.'))};this.acquireTokenPopup=this.acquireTokenSilent;this.loginRedirect=this.acquireTokenSilent;this.loginPopup=this.acquireTokenSilent;this.logout=function(){return Promise.resolve()};this.logoutPopup=function(){return Promise.resolve()};this.handleRedirectPromise=function(){return Promise.resolve(null)};this.addEventCallback=function(){}} ,InteractionRequiredAuthError:function(){},BrowserAuthError:function(){}};`;
const PDF_STUB = `window.pdfjsLib={GlobalWorkerOptions:{},getDocument:function(){return {promise:Promise.reject(new Error('PDF parsing is disabled in the test harness.'))}}};`;

let stagingPromise;
function staging() {
  if (!stagingPromise) {
    stagingPromise = import(pathToFileURL(path.join(PORTAL_DIR, "tests", "staging.mjs")).href);
  }
  return stagingPromise;
}

async function stubNetwork(page) {
  await page.addInitScript(() => {
    // Count the SavedReviewController startup restore timers and their async restore work.
    const tracker = { scheduled: 0, pending: 0 };
    window.__specRestoreTimers = tracker;
    const nativeSetTimeout = window.setTimeout.bind(window);
    window.setTimeout = function (fn, delay, ...args) {
      if (typeof fn === "function" && /restoreActive\(/.test(Function.prototype.toString.call(fn))) {
        tracker.scheduled += 1;
        tracker.pending += 1;
        return nativeSetTimeout(function (...callbackArgs) {
          let result;
          try {
            result = fn.apply(this, callbackArgs);
          } catch (error) {
            tracker.pending -= 1;
            throw error;
          }
          Promise.resolve(result).catch(() => {}).finally(() => { tracker.pending -= 1; });
          return result;
        }, delay, ...args);
      }
      return nativeSetTimeout(fn, delay, ...args);
    };
  });
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(BASE)) return route.continue();
    if (url.includes("msal-browser")) return route.fulfill({ status: 200, contentType: "text/javascript", body: MSAL_STUB });
    if (url.includes("pdf.min")) return route.fulfill({ status: 200, contentType: "text/javascript", body: PDF_STUB });
    return route.abort();
  });
}

function trackErrors(page, errors) {
  page.on("pageerror", (error) => {
    const message = String(error && error.message || error);
    if (!/No signed-in Microsoft account is available/.test(message)) errors.push(message);
  });
}

async function waitDocumentLoaded(page) {
  await page.waitForFunction(
    () => !!document.querySelector("#review-type") && typeof window.goToPanel2 === "function",
    null,
    { timeout: 60000 }
  );
  await page.waitForLoadState("load", { timeout: 60000 });
  await page.waitForFunction(
    () => document.readyState === "complete" && document.documentElement.dataset.startupState === "page1-ready-v156",
    null,
    { timeout: 30000 }
  );
  // Two page-1 startup handlers run on load timers. Let them finish before setup.
  await page.waitForTimeout(150);
  await page.waitForFunction(() => window.__productionFixesReadyV530 === true, null, { timeout: 15000 });
  // SavedReviewController runs restore passes 750 ms and 2500 ms after its IndexedDB setup, plus
  // one 250 ms after load when that listener is attached in time. The IndexedDB setup can finish
  // after load, so the load pass is optional. Wait until every scheduled pass has fired and its
  // async restore work has settled, so a late restore cannot overwrite values the test sets later.
  await page.waitForFunction(() => {
    const tracker = window.__specRestoreTimers;
    return Boolean(tracker && tracker.scheduled >= 2 && tracker.pending === 0);
  }, null, { timeout: 30000 });
}

async function gotoPortal(page) {
  await page.goto(`${BASE}/index.html?run=${Date.now()}`, { waitUntil: "commit", timeout: 60000 });
  await waitDocumentLoaded(page);
}

async function ensurePeriodAndDate(page) {
  await page.evaluate(() => {
    const period = document.getElementById("review-period");
    if (period && !period.value) {
      const option = [...period.options].find((o) => o.value);
      if (option) {
        period.value = option.value;
        period.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
    const date = document.getElementById("review-date");
    if (date && !date.value) {
      date.value = "2026-11-15";
      date.dispatchEvent(new Event("input", { bubbles: true }));
      date.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
}

async function revealAll(page) {
  // The portal's async sign-in check runs after DOMContentLoaded. Wait until it settles in its
  // signed-out state before opening the gate, so no late sign-in handler can hide the app again.
  await page.waitForFunction(() => {
    const state = window.connectionStatusState?.auth;
    const label = document.querySelector("#conn-auth .label");
    return state?.label === "Auth: Sign-in required" && /Sign-in required/.test(label?.textContent || "");
  }, null, { timeout: 30000 });
  await page.evaluate(() => {
    if (typeof window.setAuthGateActive === "function") window.setAuthGateActive(false);
    document.body.classList.remove("auth-gate-active", "archive-loader-active");
    document.querySelectorAll("[inert]").forEach((node) => node.removeAttribute("inert"));
    ["login-overlay", "login-screen", "signin-overlay", "panel1-lock-overlay"].forEach((id) => document.getElementById(id)?.remove());
    const app = document.getElementById("main-app");
    if (app) app.style.setProperty("display", "block", "important");
  });
}

async function revealPanel2(page) {
  await page.evaluate(() => {
    const revealNode = (node) => {
      if (!node || node.nodeType !== 1) return;
      node.removeAttribute("inert");
      if (node.getAttribute("aria-hidden") === "true") node.removeAttribute("aria-hidden");
      if (getComputedStyle(node).display === "none") node.style.setProperty("display", "block", "important");
    };
    const apply = () => {
      const active = document.documentElement.dataset.activeWorkflowPage;
      if (active && active !== "2") return;
      const panel = document.getElementById("panel-2");
      const grid = document.getElementById("page2-sbs-grid");
      if (!panel) return;
      if (grid && panel.contains(grid)) {
        let node = grid;
        while (node) { revealNode(node); if (node === panel) break; node = node.parentElement; }
      }
      let parent = panel;
      while (parent && parent !== document.documentElement) { revealNode(parent); parent = parent.parentElement; }
    };
    apply();
    if (window.__specPanel2Timer) return;
    window.__specPanel2Timer = setInterval(apply, 120);
    new MutationObserver(apply).observe(document.body, { attributes: true, subtree: true, attributeFilter: ["style", "inert", "aria-hidden", "class"] });
  });
  await page.waitForFunction(
    () => [...document.querySelectorAll("#page2-sbs-grid .sbs-current-value")].some((cell) => cell.getClientRects().length > 0),
    null,
    { timeout: 20000 }
  );
}

async function waitForPortalIdle(page, quietMs = 350, timeout = 10000) {
  const settled = await page.evaluate(([quiet, limit]) => new Promise((resolve) => {
    const started = performance.now();
    let lastRetryClick = 0;
    const onClick = (event) => {
      if (event.target?.closest?.("#btn-refresh-opportunities-last-month")) lastRetryClick = performance.now();
    };
    document.addEventListener("click", onClick, true);
    const finish = (ok) => {
      clearInterval(timer);
      document.removeEventListener("click", onClick, true);
      resolve(ok);
    };
    const timer = setInterval(() => {
      const now = performance.now();
      const button = document.getElementById("btn-refresh-opportunities-last-month");
      const busy = !!button && (button.disabled || button.classList.contains("is-spinning") || button.getAttribute("aria-busy") === "true");
      const sinceEntry = window.__specPanel2EntryAt ? now - window.__specPanel2EntryAt : Infinity;
      const clickQuiet = !lastRetryClick || now - lastRetryClick >= quiet;
      if (sinceEntry >= 500 + quiet && clickQuiet && !busy) return finish(true);
      if (now - started >= limit) return finish(false);
    }, 40);
  }), [quietMs, timeout]);
  if (!settled) throw new Error("Portal did not settle after Step 2 entry (Opportunities retry still running).");
}

async function openPanel2(page) {
  const s = await staging();
  await gotoPortal(page);
  await page.evaluate(s.SETUP);
  await revealAll(page);
  await ensurePeriodAndDate(page);
  await page.evaluate(() => {
    window.__specPanel2EntryAt = performance.now();
    window.goToPanel2();
  });
  await page.waitForFunction(() => document.querySelectorAll("tr[data-column-key]").length >= 5, null, { timeout: 45000 });
  await revealPanel2(page);
  await page.waitForFunction(() => window.__productionFixesReadyV530 === true, null, { timeout: 15000 });
  // Entering Step 2 schedules silent Opportunities retry clicks at 0, 120 and 500 ms. Those
  // clicks bubble to the Tools menu click-outside handler, so wait until the retries finish.
  await waitForPortalIdle(page);
}

async function clickControl(page, selector) {
  await page.evaluate((sel) => {
    const el = [...document.querySelectorAll(sel)].find((node) => node.getClientRects().length > 0) || document.querySelector(sel);
    if (!el) throw new Error("missing control: " + sel);
    el.click();
  }, selector);
}

test.describe("Performance Review Portal", () => {
  test("Panel 1 shows validation, focus and a future hire date message", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await gotoPortal(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await ensurePeriodAndDate(page);

    // Future hire date must not show "Invalid date".
    await page.evaluate(() => {
      const hire = document.getElementById("hire-date");
      hire.value = "2030-01-01";
      hire.dispatchEvent(new Event("input", { bubbles: true }));
      hire.dispatchEvent(new Event("change", { bubbles: true }));
      const manager = document.getElementById("manager-name");
      manager.value = "";
      manager.dispatchEvent(new Event("input", { bubbles: true }));
      manager.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => {
      const tenure = document.getElementById("tenure");
      return tenure ? tenure.value : "";
    }), { timeout: 5000 }).toContain("Future hire");

    // Next stays clickable and explains what is missing instead of going dead.
    expect(await page.locator("#btn-next-panel1").isDisabled()).toBe(false);
    await clickControl(page, "#btn-next-panel1");
    await expect.poll(() => page.evaluate(() => document.getElementById("manager-name").getAttribute("aria-invalid")), { timeout: 5000 }).toBe("true");
    expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe("manager-name");
    expect(await page.evaluate(() => document.getElementById("panel-2").classList.contains("active") || getComputedStyle(document.getElementById("panel-2")).display !== "none")).toBe(false);

    // Filling the manager moves on to Step 2.
    await page.evaluate(() => {
      const manager = document.getElementById("manager-name");
      manager.value = "Smoke, Manager";
      manager.dispatchEvent(new Event("input", { bubbles: true }));
      manager.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await clickControl(page, "#btn-next-panel1");
    await expect.poll(() => page.evaluate(() => document.querySelectorAll("tr[data-column-key]").length), { timeout: 20000 }).toBeGreaterThanOrEqual(5);
    expect(errors).toEqual([]);
  });

  test("Review type switches the Step 2 panel and EOQ wording", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await gotoPortal(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await ensurePeriodAndDate(page);

    const setType = async (value) => {
      await page.evaluate((val) => {
        const select = document.getElementById("review-type");
        select.value = val;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }, value);
    };

    // Annual review shows the extended panel and hides the end-of-month panel.
    await setType("annual");
    await page.evaluate(() => window.goToPanel2());
    await expect.poll(() => page.evaluate(() => {
      const ext = document.getElementById("extended-panel");
      const eom = document.getElementById("eom-panel");
      return {
        ext: getComputedStyle(ext).display !== "none",
        eom: getComputedStyle(eom).display !== "none",
      };
    }), { timeout: 10000 }).toEqual({ ext: true, eom: false });

    // EOQ uses quarterly wording and the end-of-month panel.
    await page.evaluate(() => {
      document.getElementById("panel-2").classList.remove("active");
      if (typeof window.goToPanel1 === "function") window.goToPanel1();
    });
    await setType("eoq");
    await page.evaluate(() => window.goToPanel2());
    await expect.poll(() => page.evaluate(() => {
      const label = document.getElementById("label-eom-overall-rating");
      const heads = [...document.querySelectorAll("#page2-sbs-grid thead th")].map((th) => th.textContent.trim());
      return {
        eom: getComputedStyle(document.getElementById("eom-panel")).display !== "none",
        label: label ? label.textContent : "",
        heads,
      };
    }), { timeout: 10000 }).toMatchObject({ eom: true, label: expect.stringContaining("Quarterly") });
    const heads = await page.evaluate(() => [...document.querySelectorAll("#page2-sbs-grid thead th")].map((th) => th.textContent.trim()));
    expect(heads.join(" ")).not.toMatch(/Last Month|This Month|Last Month's|This Month's/);
    expect(errors).toEqual([]);
  });

  test("Panel 2 ratings are named, persist and KPI values reject bad input", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    // Competency ratings live in the annual (extended) panel. Show it.
    await page.evaluate(() => {
      const select = document.getElementById("review-type");
      select.value = "annual";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.getElementById("extended-panel")).display !== "none"), { timeout: 8000 }).toBe(true);

    // All 11 competency selects have a unique rating name.
    const names = await page.evaluate(() => {
      const ids = ["r-accountability", "r-attendance", "r-commitment", "r-cooperation", "r-dependability", "r-growth", "r-initiative", "r-job-knowledge", "r-professionalism", "r-quantity", "r-technology"];
      return ids.map((id) => ({ id, label: document.getElementById(id)?.getAttribute("aria-label") || "" }));
    });
    names.forEach(({ id, label }) => {
      expect(label.toLowerCase(), id).toContain("rating");
      expect(label.length, id).toBeGreaterThan(8);
    });

    // Selecting a competency rating persists through the maintenance loop.
    const option = await page.evaluate(() => {
      const select = document.getElementById("r-accountability");
      return [...select.options].find((o) => o.value && /^E/.test(o.value))?.value || [...select.options].find((o) => o.value)?.value || "";
    });
    expect(option).not.toBe("");
    await page.locator("#r-accountability").selectOption(option);
    await page.waitForTimeout(1200);
    await expect.poll(() => page.inputValue("#r-accountability"), { timeout: 5000 }).toBe(option);

    // Valid KPI values stay, bad ones restore the last valid value with an error.
    const kpi = page.locator("#page2-sbs-grid .sbs-current-value:visible").first();
    await kpi.focus();
    await kpi.fill("92%");
    await kpi.blur();
    expect(await kpi.getAttribute("aria-invalid")).not.toBe("true");

    await kpi.focus();
    await kpi.fill("abc");
    await kpi.blur();
    await expect.poll(() => kpi.inputValue(), { timeout: 5000 }).toBe("92%");
    await expect.poll(() => kpi.getAttribute("aria-invalid"), { timeout: 5000 }).toBe("true");
    expect(await page.locator("#kpi-value-error-v528").isVisible()).toBe(true);
    expect(await page.locator("#kpi-value-error-v528").textContent()).toContain("KPI value:");

    // A negative value is also rejected.
    await kpi.focus();
    await kpi.fill("-5");
    await kpi.blur();
    await expect.poll(() => kpi.inputValue(), { timeout: 5000 }).toBe("92%");

    // A time value is accepted.
    await kpi.focus();
    await kpi.fill("1:42");
    await kpi.blur();
    expect(await kpi.inputValue()).toBe("1:42");
    expect(await kpi.getAttribute("aria-invalid")).not.toBe("true");

    // Every competency select accepts an option without page errors.
    for (const { id } of names) {
      const value = await page.evaluate((sel) => {
        const select = document.getElementById(sel);
        return [...select.options].find((o) => o.value)?.value || "";
      }, id);
      if (value) await page.locator(`#${id}`).selectOption(value);
    }
    expect(errors).toEqual([]);
  });

  test("Overall rating is required, preview refresh confirms and panel 3 controls work", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    // Empty overall rating blocks Step 3 and points at the field.
    await page.evaluate(() => { document.getElementById("eom-overall-rating").value = ""; });
    const stepState = () => page.evaluate(() => ({
      visible: getComputedStyle(document.getElementById("panel-3")).display !== "none" && document.getElementById("panel-3").getClientRects().length > 0,
      activePage: document.documentElement.dataset.activeWorkflowPage || "",
    }));
    const beforeBlock = await stepState();
    await clickControl(page, "#btn-next-panel2");
    await expect.poll(() => page.evaluate(() => document.getElementById("eom-overall-rating").getAttribute("aria-invalid")), { timeout: 5000 }).toBe("true");
    await expect.poll(() => page.evaluate(() => document.body.innerText.includes("Choose the Performance Rating")), { timeout: 5000 }).toBe(true);
    const afterBlock = await stepState();
    if (!beforeBlock.visible) expect(afterBlock.visible).toBe(false);
    expect(afterBlock.activePage).not.toBe("3");

    // Choose a rating and move to Step 3.
    const rating = await page.evaluate(() => {
      const select = document.getElementById("eom-overall-rating");
      return [...select.options].find((o) => o.value)?.value || "";
    });
    expect(rating).not.toBe("");
    await page.locator("#eom-overall-rating").selectOption(rating);
    await expect.poll(() => page.evaluate(() => {
      const el = document.getElementById("eom-overall-rating");
      return { value: el?.value || "", invalid: el?.getAttribute("aria-invalid") || "" };
    }), { timeout: 5000 }).toEqual({ value: rating, invalid: "" });
    await clickControl(page, "#btn-next-panel2");
    await expect.poll(() => page.evaluate(() => {
      const panel3 = document.getElementById("panel-3");
      return Boolean(panel3 && panel3.getClientRects().length > 0);
    }), { timeout: 15000 }).toBe(true);

    // Refresh preview gives visible feedback.
    await clickControl(page, "#btn-refresh-page3-preview");
    await expect.poll(() => page.evaluate(() => document.body.innerText.includes("Review preview refreshed.")), { timeout: 5000 }).toBe(true);

    // Page 3 shows the live review document, hides the old dashboard, and keeps the KPI editor usable.
    await expect.poll(() => page.evaluate(() => {
      const doc = document.getElementById("page3-actual-review-document");
      const host = document.querySelector("#page3-connected-kpi-host #page2-sbs-grid");
      return {
        pages: doc ? doc.querySelectorAll(".prd-sheet").length : 0,
        docVisible: Boolean(doc && doc.getClientRects().length > 0),
        docData: Boolean(doc && /Inbound|Outbound|Avery|Employee/.test(doc.innerText)),
        oldShellHidden: getComputedStyle(document.getElementById("page3-stable-shell")).display === "none",
        oldControlsHidden: getComputedStyle(document.getElementById("page3-report-controls")).display === "none",
        kpiHostVisible: Boolean(host && host.getClientRects().length > 0),
      };
    }), { timeout: 8000 }).toEqual({
      pages: 2,
      docVisible: true,
      docData: true,
      oldShellHidden: true,
      oldControlsHidden: true,
      kpiHostVisible: true,
    });

    // A KPI edit on Page 3 updates the live review document.
    const edited = await page.evaluate(async () => {
      const row = [...document.querySelectorAll("#page3-connected-kpi-host #page2-sbs-grid tr[data-column-key]")]
        .find((candidate) => (candidate.querySelector(".sbs-kpi-label-input")?.value || "").trim() && candidate.querySelector(".sbs-current-value"));
      if (!row) return false;
      const input = row.querySelector(".sbs-current-value");
      input.value = "777";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 300));
      return Boolean(document.querySelector("#page3-actual-review-document")?.innerText.includes("777"));
    });
    expect(edited).toBe(true);

    // Export button exists and is enabled.
    expect(await page.locator("#btn-export-review-docx").isEnabled()).toBe(true);

    // Back to Step 2 returns focus to the overall rating.
    await clickControl(page, "#btn-back-to-panel2");
    await expect.poll(() => page.evaluate(() => document.activeElement && document.activeElement.id), { timeout: 5000 }).toBe("eom-overall-rating");

    expect(errors).toEqual([]);
  });

  test("KPI aggregation toggles and manual rows add and remove", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    const mode = () => page.evaluate(() => {
      const button = document.getElementById("sbs-aggregation-mode");
      return { text: button.textContent.trim(), pressed: button.getAttribute("aria-pressed") };
    });
    const before = await mode();
    await clickControl(page, "#sbs-aggregation-mode");
    await expect.poll(async () => (await mode()).text, { timeout: 5000 }).not.toBe(before.text);
    const after = await mode();
    expect(after.pressed).not.toBe(before.pressed);
    expect(after.text).toMatch(/Use (Daily Averages|Monthly Totals)/);

    // Add a manual KPI row, name it, then remove it.
    const count = () => page.evaluate(() => document.querySelectorAll('#page2-sbs-grid tr[data-manual-kpi="true"]').length);
    const startCount = await count();
    await clickControl(page, "#sbs-add-manual-row");
    await expect.poll(count, { timeout: 8000 }).toBe(startCount + 1);

    const manualLabel = page.locator('#page2-sbs-grid tr[data-manual-kpi="true"] .sbs-kpi-label-input:visible').first();
    if (await manualLabel.count()) {
      await manualLabel.fill("Quality Score");
      await manualLabel.blur();
    }

    await page.evaluate(() => {
      const row = document.querySelector('#page2-sbs-grid tr[data-manual-kpi="true"]');
      row?.querySelector(".sbs-remove-row")?.click();
    });
    await expect.poll(count, { timeout: 8000 }).toBe(startCount);

    // Row remove buttons have unique names.
    const labels = await page.evaluate(() =>
      [...document.querySelectorAll("#page2-sbs-grid .sbs-remove-row")].map((button) => button.getAttribute("aria-label") || "")
    );
    expect(labels.length).toBeGreaterThan(0);
    labels.forEach((label) => expect(label).toMatch(/^Remove /));
    expect(new Set(labels).size).toBe(labels.length);
    expect(errors).toEqual([]);
  });

  test("Reset KPI rows keeps a manual KPI row", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    const baselineCount = () => page.evaluate(() =>
      document.querySelectorAll('#page2-sbs-grid tr[data-column-key]:not([data-manual-kpi="true"]):not([data-custom-kpi="true"])').length
    );
    const manualRows = () => page.evaluate(() =>
      [...document.querySelectorAll('#page2-sbs-grid tr[data-manual-kpi="true"]')].map((row) => ({
        label: row.querySelector(".sbs-kpi-label-input")?.value || "",
      }))
    );
    const startRows = await baselineCount();
    const startManual = await manualRows();
    expect(startRows).toBeGreaterThanOrEqual(5);

    // Add a manual KPI row and name it.
    await clickControl(page, "#sbs-add-manual-row");
    await expect.poll(async () => (await manualRows()).length, { timeout: 8000 }).toBe(startManual.length + 1);
    const manualLabel = page.locator('#page2-sbs-grid tr[data-manual-kpi="true"] .sbs-kpi-label-input:visible').first();
    await manualLabel.fill("Quality Score");
    await manualLabel.blur();
    await expect.poll(async () => (await manualRows()).map((row) => row.label), { timeout: 5000 }).toEqual(["Quality Score"]);

    // The grid is dirty, so Reset KPI rows asks for confirmation before it runs.
    const dialogs = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      dialog.accept();
    });
    await clickControl(page, "#sbs-restore-rows");
    await expect.poll(() => page.evaluate(() => {
      const box = document.getElementById("review-draft-toast-v525");
      return box ? { text: box.textContent, shown: box.classList.contains("show") } : null;
    }), { timeout: 15000 }).toEqual({ text: "KPI rows reset to the original parsed values.", shown: true });
    expect(dialogs.some((message) => /Reset will restore the original parsed KPI values/.test(message))).toBe(true);

    const expectManualKept = async () => {
      expect(await manualRows()).toEqual(startManual.concat([{ label: "Quality Score" }]));
      expect(await baselineCount()).toBe(startRows);
    };
    await expectManualKept();

    // The reset schedules late prune passes at 120, 500, 1200, 2400 and 3400 ms. Wait past the
    // last one so a late prune cannot remove the manual row after the first check.
    await page.waitForTimeout(3800);
    await expectManualKept();
    expect(await page.locator("#sbs-restore-rows").isEnabled()).toBe(true);
    expect(errors).toEqual([]);
  });

  test("Tools menu has a group role, named items and arrow key navigation", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    const info = await page.evaluate(() => {
      const tools = document.getElementById("v85-tools");
      const trigger = tools.querySelector(".v85-tools-button");
      const menu = tools.querySelector(".v85-tools-menu");
      const items = [...menu.querySelectorAll("button,a[href],select,input")].filter((el) => !el.disabled);
      return {
        role: menu.getAttribute("role"),
        menuLabel: menu.getAttribute("aria-label"),
        controls: trigger.getAttribute("aria-controls") === menu.id && !!menu.id,
        hasPopup: trigger.hasAttribute("aria-haspopup"),
        hidden: items.filter((el) => el.getAttribute("aria-hidden") === "true").length,
        nonTabbable: items.filter((el) => el.getAttribute("tabindex") === "-1").length,
        unnamed: items.filter((el) => !(el.getAttribute("aria-label") || el.textContent || "").trim()).map((el) => el.id || el.className),
        itemCount: items.length,
      };
    });
    expect(info.role).toBe("group");
    expect(info.menuLabel).toBe("Tools");
    expect(info.controls).toBe(true);
    expect(info.hasPopup).toBe(false);
    expect(info.hidden).toBe(0);
    expect(info.nonTabbable).toBe(0);
    expect(info.unnamed).toEqual([]);
    expect(info.itemCount).toBeGreaterThan(2);

    // Open with the trigger, then move with ArrowDown and Escape.
    await page.waitForFunction(() => {
      const trigger = document.querySelector("#v85-tools .v85-tools-button");
      return Boolean(trigger && trigger.getClientRects().length > 0);
    }, null, { timeout: 10000 });
    await clickControl(page, "#v85-tools .v85-tools-button");
    await expect.poll(() => page.evaluate(() => {
      const tools = document.getElementById("v85-tools");
      const menu = tools?.querySelector(".v85-tools-menu");
      if (!tools?.classList.contains("open") || !menu) return false;
      return [...menu.querySelectorAll("button,a[href],select,input")]
        .some((el) => !el.disabled && el.getClientRects().length > 0);
    }), { timeout: 5000 }).toBe(true);
    const firstFocus = await page.evaluate(() => {
      const menu = document.querySelector("#v85-tools .v85-tools-menu");
      const first = [...menu.querySelectorAll("button,a[href],select,input")].find((el) => !el.disabled && el.getClientRects().length);
      first?.focus();
      return { id: first?.id || "", label: first?.getAttribute("aria-label") || first?.textContent.trim() || "" };
    });
    expect(firstFocus.id || firstFocus.label).not.toBe("");
    await expect.poll(() => page.evaluate(() => {
      const menu = document.querySelector("#v85-tools .v85-tools-menu");
      return Boolean(menu && menu.contains(document.activeElement));
    }), { timeout: 5000 }).toBe(true);
    const firstId = await page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent?.trim() || "");
    await page.keyboard.press("ArrowDown");
    const secondId = await page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent?.trim() || "");
    expect(secondId).not.toBe(firstId);
    await expect.poll(() => page.evaluate(() => {
      const tools = document.getElementById("v85-tools");
      const menu = tools?.querySelector(".v85-tools-menu");
      return Boolean(tools?.classList.contains("open") && menu && menu.contains(document.activeElement));
    }), { timeout: 5000 }).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => page.evaluate(() => ({
      open: document.getElementById("v85-tools").classList.contains("open"),
      focus: document.activeElement && document.activeElement.classList.contains("v85-tools-button"),
    })), { timeout: 5000 }).toEqual({ open: false, focus: true });
    expect(errors).toEqual([]);
  });

  test("Drafts save, show a no-match message and clear on Start Over", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    // Save a draft and list it.
    await page.evaluate(() => window.ReviewDraftsV525.save());
    const keys = await page.evaluate(() => Object.keys(window.ReviewDraftsV525.list() || {}));
    expect(keys.length).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.getElementById("ux-save-state")?.textContent || "")).toMatch(/Changes held for this browser session|saved/i);
    expect(await page.evaluate(() => document.body.classList.contains("behavior-has-unsaved"))).toBe(false);

    // Open the drafts list and search for something that does not exist.
    await page.evaluate(() => window.ReviewDraftsV525.open(false));
    await expect.poll(() => page.locator("#ultra-draft-search").count(), { timeout: 5000 }).toBe(1);
    await page.locator("#ultra-draft-search").fill("zzzz-no-such-review");
    await expect.poll(() => page.evaluate(() => {
      const empty = document.getElementById("ultra-draft-no-match");
      return empty ? { hidden: empty.hidden, text: empty.textContent } : null;
    }), { timeout: 5000 }).toEqual({ hidden: false, text: "No saved reviews match this search." });
    await page.locator("#ultra-draft-search").fill("");
    expect(await page.evaluate(() => document.getElementById("ultra-draft-no-match").hidden)).toBe(true);

    // Start Over clears this employee's drafts after the confirm prompt and reload.
    page.once("dialog", (dialog) => dialog.accept());
    const reloaded = page.waitForEvent("load", { timeout: 20000 }).catch(() => null);
    await page.evaluate(() => {
      const button = document.getElementById("ultra-start-over");
      if (button) button.click();
      else window.startFreshReviewV52479();
    });
    await reloaded;
    await page.waitForFunction(() => typeof window.ReviewDraftsV525?.list === "function", null, { timeout: 30000 });
    await expect.poll(() => page.evaluate(() => Object.keys(window.ReviewDraftsV525.list() || {}).length), { timeout: 8000 }).toBe(0);
    expect(errors).toEqual([]);
  });

  test("Demo review loads full labels and aggregation repaints", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await page.goto(`${BASE}/PerformanceReviewPortal.html?run=${Date.now()}`, { waitUntil: "commit", timeout: 60000 });
    await waitDocumentLoaded(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await page.waitForFunction(() => typeof window.loadDemoReviewV527 === "function", null, { timeout: 30000 });
    await page.evaluate(() => window.loadDemoReviewV527());
    await page.waitForFunction(() => window.__demoReviewActive === true, null, { timeout: 30000 });

    // Connection labels show the full status and are not clipped.
    await page.evaluate(() => {
      window.setConnectionStatus?.("auth", "ok", "Auth: Connected 92/92", "Microsoft access is ready.");
      window.setConnectionStatus?.("pbi", "ok", "Metrics: Connected 106/106", "Dataverse access is ready.");
      window.setConnectionStatus?.("archive", "ok", "Archive: Found 83/83", "Archive ready.");
    });
    await page.waitForTimeout(300);
    const pills = await page.evaluate(() => [...document.querySelectorAll(".connection-pill")].map((pill) => {
      const label = pill.querySelector(".label");
      const style = label ? getComputedStyle(label) : null;
      return {
        label: label ? label.textContent.trim() : "",
        maxWidth: style ? style.maxWidth : "",
        overflow: style ? style.overflow : "",
        scroll: label ? label.scrollWidth : 0,
        client: label ? label.clientWidth : 0,
      };
    }));
    expect(pills.length).toBeGreaterThan(0);
    for (const full of ["Auth: Connected 92/92", "Metrics: Connected 106/106", "Archive: Found 83/83"]) {
      const pill = pills.find((item) => item.label === full);
      expect(pill, full).toBeTruthy();
      expect(pill.scroll, full).toBeLessThanOrEqual(pill.client + 1);
      expect(pill.maxWidth, full).toBe("none");
    }

    // The old custom attachment controls are gone.
    expect(await page.evaluate(() => document.querySelectorAll('[data-custom-attachment], #custom-attachments-section').length)).toBe(0);

    // Demo KPI aggregation toggle changes the mode and repaints values.
    const kpiSnapshot = () => page.evaluate(() => {
      const byKey = new Map();
      document.querySelectorAll("#page2-sbs-grid tr[data-column-key]").forEach((row) => {
        const key = row.dataset.columnKey;
        if (!byKey.has(key) || row.cells.length > byKey.get(key).cells.length) byKey.set(key, row);
      });
      const values = [...byKey.values()].map((row) => (row.querySelector(".sbs-current-value")?.value || "")).join("|");
      const button = document.getElementById("sbs-aggregation-mode");
      return { mode: button?.getAttribute("aria-pressed") || "", text: button?.textContent.trim() || "", values };
    });
    const before = await kpiSnapshot();
    await clickControl(page, "#sbs-aggregation-mode");
    await expect.poll(async () => (await kpiSnapshot()).mode, { timeout: 5000 }).not.toBe(before.mode);
    await page.waitForTimeout(400);
    const after = await kpiSnapshot();
    expect(after.text).not.toBe(before.text);
    expect(after.values).not.toBe(before.values);
    expect(errors).toEqual([]);
  });

  test("Mobile 390 and 320 fit the page and keep touch targets and the close button usable", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await openPanel2(page);
    await revealAll(page);

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${width}px horizontal overflow`).toBeLessThanOrEqual(1);
    }

    // Primary controls keep 44 px touch targets on the phone layout.
    const small = await page.evaluate(() => {
      const ids = ["#btn-next-panel2", "#sbs-add-manual-row", "#sbs-restore-rows", "#eom-overall-rating"];
      return ids.map((sel) => {
        const el = document.querySelector(sel);
        if (!el) return { sel, height: 0 };
        const rect = el.getBoundingClientRect();
        return { sel, height: Math.round(rect.height) };
      }).filter((item) => item.height < 43);
    });
    expect(small).toEqual([]);

    // The side-by-side viewer close button is visible at the bottom right and 44x44 when the viewer is open.
    const close = await page.evaluate(() => {
      const shell = document.querySelector(".review-workspace-shell-v52446");
      const button = document.querySelector(".workspace-viewer-close-v52468");
      if (!button) return { missing: true };
      shell?.classList.add("is-viewer-open");
      const style = getComputedStyle(button);
      const rect = button.getBoundingClientRect();
      return {
        missing: false,
        display: style.display,
        visibility: style.visibility,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        inViewport: rect.top >= 0 && rect.left >= 0 && rect.bottom <= window.innerHeight + 1 && rect.right <= window.innerWidth + 1,
      };
    });
    expect(close.missing).toBe(false);
    expect(close.display).not.toBe("none");
    expect(close.visibility).not.toBe("hidden");
    expect(close.width).toBeGreaterThanOrEqual(44);
    expect(close.height).toBeGreaterThanOrEqual(44);
    expect(close.inViewport).toBe(true);
    expect(errors).toEqual([]);
  });

  test("Light theme keeps key labels at readable contrast", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    await page.evaluate(() => {
      document.documentElement.classList.remove("dark", "blue-theme");
      document.body.classList.remove("dark");
      document.documentElement.removeAttribute("data-theme");
      try { localStorage.removeItem("theme"); } catch (_) {}
    });
    await page.waitForTimeout(500);

    const results = await page.evaluate(() => {
      const parse = (value) => {
        const match = String(value).match(/rgba?\(([^)]+)\)/);
        if (!match) return null;
        const parts = match[1].split(",").map((n) => parseFloat(n));
        return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
      };
      const lum = ({ r, g, b }) => {
        const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const blend = (top, bottom) => ({
        r: top.r * top.a + bottom.r * (1 - top.a),
        g: top.g * top.a + bottom.g * (1 - top.a),
        b: top.b * top.a + bottom.b * (1 - top.a),
        a: 1,
      });
      const background = (el) => {
        const layers = [];
        for (let node = el; node; node = node.parentElement) {
          const color = parse(getComputedStyle(node).backgroundColor);
          if (color && color.a > 0) { layers.push(color); if (color.a === 1) break; }
        }
        let base = { r: 255, g: 255, b: 255, a: 1 };
        for (let i = layers.length - 1; i >= 0; i -= 1) base = blend(layers[i], base);
        return base;
      };
      const contrast = (a, b) => {
        const l1 = lum(a), l2 = lum(b);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      };
      const selectors = [
        "#sp-history-summary-text",
        ".history-picker-title",
        "#panel-3 .ux-panel-intro span",
        "[data-ux-panel-status]",
        ".page3-section-head p",
        "#comparison-mode-native",
      ];
      return selectors.map((sel) => {
        const el = document.querySelector(sel);
        if (!el) return { sel, missing: true };
        const style = getComputedStyle(el);
        const fg = parse(style.color);
        const bg = background(el);
        const effective = fg && fg.a < 1 ? blend(fg, bg) : fg;
        return { sel, missing: false, ratio: effective ? Number(contrast(effective, bg).toFixed(2)) : 0, visible: el.getClientRects().length > 0 };
      });
    });

    for (const item of results) {
      expect(item.missing, item.sel).toBe(false);
      expect(item.ratio, item.sel).toBeGreaterThanOrEqual(4.5);
    }
    expect(errors).toEqual([]);
  });

  test("Page 3 print and DOCX export keep the review after the dashboard is hidden", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    const rating = await page.evaluate(() => {
      const select = document.getElementById("eom-overall-rating");
      return [...select.options].find((o) => o.value)?.value || "";
    });
    expect(rating).not.toBe("");
    await page.locator("#eom-overall-rating").selectOption(rating);
    await clickControl(page, "#btn-next-panel2");
    await expect.poll(() => page.evaluate(() => {
      const panel3 = document.getElementById("panel-3");
      return Boolean(panel3 && panel3.getClientRects().length > 0);
    }), { timeout: 15000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => {
      const doc = document.getElementById("page3-actual-review-document");
      return doc ? doc.querySelectorAll(".prd-sheet").length : 0;
    }), { timeout: 8000 }).toBe(2);

    // Edit a Page 3 KPI value so print and export must show live data.
    const edited = await page.evaluate(async () => {
      const row = [...document.querySelectorAll("#page3-connected-kpi-host #page2-sbs-grid tr[data-column-key]")]
        .find((candidate) => (candidate.querySelector(".sbs-kpi-label-input")?.value || "").trim() && candidate.querySelector(".sbs-current-value"));
      if (!row) return false;
      const input = row.querySelector(".sbs-current-value");
      input.value = "777";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 300));
      return Boolean(document.querySelector("#page3-actual-review-document")?.innerText.includes("777"));
    });
    expect(edited).toBe(true);

    // Print view shows the live review document, not the hidden old shell.
    await page.emulateMedia({ media: "print" });
    const printState = await page.evaluate(() => {
      const doc = document.getElementById("page3-actual-review-document");
      const shell = document.getElementById("page3-stable-shell");
      const panel3 = document.getElementById("panel-3");
      const main = document.getElementById("main-app");
      const sheet = doc?.querySelector(".prd-sheet");
      const text = doc?.innerText || "";
      return {
        docDisplay: doc ? getComputedStyle(doc).display : "missing",
        docWidth: sheet ? sheet.getBoundingClientRect().width : 0,
        shellDisplay: shell ? getComputedStyle(shell).display : "missing",
        panel3Display: panel3 ? getComputedStyle(panel3).display : "missing",
        mainDisplay: main ? getComputedStyle(main).display : "missing",
        hasReview: /Performance Review/i.test(text) && /Employee and review details/i.test(text),
        hasKpiValue: text.includes("777"),
      };
    });
    expect(printState.docDisplay).toBe("block");
    expect(printState.docWidth).toBeGreaterThan(200);
    expect(printState.shellDisplay).toBe("none");
    expect(printState.panel3Display).toBe("block");
    expect(printState.mainDisplay).toBe("block");
    expect(printState.hasReview).toBe(true);
    expect(printState.hasKpiValue).toBe(true);
    await page.emulateMedia({ media: "screen" });

    // The Page 3 print action builds a print document from live data.
    const printAction = await page.evaluate(async () => {
      const calls = [];
      window.print = () => { calls.push(Date.now()); };
      const ok = window.legacyPreparePrintPreviewRemoved("DRAFT");
      await new Promise((resolve) => setTimeout(resolve, 180));
      const root = document.getElementById("standalone-eom-print-root");
      const name = document.getElementById("employee-name");
      const employee = name ? (name.selectedOptions?.[0]?.textContent || name.value || "").trim() : "";
      const result = {
        ok,
        calls: calls.length,
        active: document.body.classList.contains("standalone-eom-print-active"),
        hasReview: /Performance Review/.test(root?.innerText || ""),
        hasEmployee: Boolean(employee) && (root?.innerText || "").includes(employee),
        textLength: (root?.innerText || "").length,
      };
      document.body.classList.remove("standalone-eom-print-active");
      if (root) { root.innerHTML = ""; root.setAttribute("aria-hidden", "true"); }
      return result;
    });
    expect(printAction.ok).toBe(true);
    expect(printAction.calls).toBe(1);
    expect(printAction.active).toBe(true);
    expect(printAction.hasReview).toBe(true);
    expect(printAction.hasEmployee).toBe(true);
    expect(printAction.textLength).toBeGreaterThan(300);

    // DOCX export still contains the review and the live KPI value.
    const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
    await clickControl(page, "#btn-export-review-docx");
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.docx$/i);
    await expect.poll(() => page.evaluate(() => window.__reviewDocxBlob instanceof Blob && window.__reviewDocxBlob.size > 0), { timeout: 30000 }).toBe(true);
    const docx = await page.evaluate(async () => {
      const blob = window.__reviewDocxBlob;
      if (!blob || !window.JSZip) return { text: "", size: 0 };
      const zip = await window.JSZip.loadAsync(blob);
      const file = zip.file("word/document.xml");
      const xml = file ? await file.async("string") : "";
      const text = xml.replace(/<[^>]+>/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
      return { text, size: blob.size };
    });
    expect(docx.size).toBeGreaterThan(0);
    expect(docx.text).toMatch(/PERFORMANCE ACTION PLAN/i);
    expect(docx.text).toMatch(/Employee Signature/i);
    expect(docx.text).toContain("777");
    expect(errors).toEqual([]);
  });

  test("Page 3 demo preview keeps Dataverse report tables and column selection visible", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await gotoPortal(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await page.waitForFunction(() => typeof window.loadDemoReviewV527 === "function", null, { timeout: 30000 });
    await page.evaluate(() => window.loadDemoReviewV527());
    await page.waitForFunction(() => window.__demoReviewActive === true, null, { timeout: 30000 });
    await page.evaluate(() => window.goToPanel2());
    await revealPanel2(page);
    await page.waitForFunction(() => document.querySelectorAll("#page2-sbs-grid tr[data-column-key]").length >= 5, null, { timeout: 20000 });
    await page.evaluate(() => {
      const select = document.getElementById("eom-overall-rating");
      if (select && !select.value) {
        const option = [...select.options].find((item) => item.value);
        if (option) {
          select.value = option.value;
          select.dispatchEvent(new Event("input", { bubbles: true }));
          select.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    });
    await clickControl(page, "#btn-next-panel2");
    await expect.poll(() => page.evaluate(() => Boolean(document.getElementById("panel-3")?.getClientRects().length)), { timeout: 15000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => document.querySelectorAll("#page3-actual-review-document .prd-sheet").length), { timeout: 8000 }).toBe(2);

    await page.evaluate(() => {
      const login = Array.from({ length: 6 }, (_, index) => ({
        cr714_reportdate: `2026-10-0${index + 1}T00:00:00Z`, cr714_agentname: "Smear, Test",
        cr714_logintime: "08:00", cr714_logouttime: "17:00", cr714_hoursworked: "08:00",
        cr714_shiftselection: "2nd", cr714_shortextshift: "Normal", cr714_breakselection: "10:00-10:15",
        cr714_managerassigned: "Manager", cr714_reportsto: "Manager", cr714_datayear: 2026, cr714_recordkey: `L${index}`
      }));
      const avaya = Array.from({ length: 6 }, (_, index) => ({
        cr714_reportdate: `2026-10-0${index + 1}T00:00:00Z`, cr714_agentname: "Smear, Test",
        cr714_acdcalls: 10 + index, cr714_acdtime: "01:00:00", cr714_auxtime: "00:30:00", cr714_availtime: "02:00:00",
        cr714_staffedtime: "08:00:00", cr714_extincalls: 5, cr714_extin: "00:20:00", cr714_extoutcalls: 4,
        cr714_extout: "00:15:00", cr714_timein0: "00:00:00", cr714_timeinbreak: "00:15:00", cr714_timeinlunch: "00:30:00",
        cr714_timeinpersonalmisc: "00:00:00", cr714_timeinemail: "00:05:00", cr714_timeintraining: "00:00:00",
        cr714_timeinprojectmeeting: "00:00:00", cr714_timeintechissues: "00:00:00", cr714_timeinoepaymentprocessing: "00:00:00",
        cr714_timeinprintingstamps: "00:00:00", cr714_ttt: "01:00:00", cr714_recordkey: `A${index}`
      }));
      const detail = { rawLoginRows: login, rawAvayaRows: avaya, loginRows: login, avayaRows: avaya };
      window.__latestDataverseDailyData = detail;
      window.dispatchEvent(new CustomEvent("dataverse-daily-data-loaded", { detail }));
      window.dispatchEvent(new CustomEvent("page3-rendered", { detail }));
    });
    await expect.poll(() => page.evaluate(() => document.querySelectorAll('[data-report-table="avaya"] thead th').length), { timeout: 5000 }).toBeGreaterThan(0);

    const visibility = await page.evaluate(() => {
      const shown = (selector) => {
        const el = document.querySelector(selector);
        if (!el) return false;
        const style = getComputedStyle(el);
        return style.display !== "none" && style.visibility !== "hidden" && el.getClientRects().length > 0;
      };
      return {
        demoActive: document.getElementById("panel-3")?.classList.contains("demo-review-active") === true,
        reports: shown("#page3-dataverse-reports-v224"),
        loginCard: shown("#page3-login-report-v224"),
        avayaCard: shown("#page3-avaya-report-v224"),
        avayaTools: shown("#page3-avaya-report-v224 .page3-table-tools"),
        loginRows: document.querySelectorAll('[data-report-table="login"] tbody tr').length,
        avayaRows: document.querySelectorAll('[data-report-table="avaya"] tbody tr').length,
      };
    });
    expect(visibility).toEqual({ demoActive: true, reports: true, loginCard: true, avayaCard: true, avayaTools: true, loginRows: 6, avayaRows: 6 });

    const accessibility = await page.evaluate(() => {
      const contrast = (fg, bg) => {
        const parse = (value) => (value.match(/[\d.]+/g) || []).map(Number).slice(0, 3);
        const lum = (rgb) => {
          const channels = rgb.map((value) => {
            const n = value / 255;
            return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
        };
        const a = lum(parse(fg));
        const b = lum(parse(bg));
        return Number(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2));
      };
      const root = document.documentElement;
      const original = root.className;
      const measure = (mode, dark, blue) => {
        root.classList.remove("dark", "blue-theme");
        if (dark) root.classList.add("dark");
        if (blue) root.classList.add("blue-theme");
        const badge = document.getElementById("p3-avaya-count");
        const style = getComputedStyle(badge);
        return { mode, fg: style.color, bg: style.backgroundColor, ratio: contrast(style.color, style.backgroundColor) };
      };
      const themes = [
        measure("light", false, false),
        measure("dark", true, false),
        measure("blue", false, true),
      ];
      root.className = original;
      const headings = [...document.querySelectorAll("#page3-dataverse-reports-v224 h3.report-card-title-v224")].map((h) => h.textContent.trim());
      const counts = ["p3-avaya-count", "p3-login-count"].map((id) => document.getElementById(id)?.textContent.trim());
      return { themes, headings, counts };
    });
    expect(accessibility.headings).toEqual(["Avaya Phone Activity Report", "Login / Logout Report"]);
    expect(accessibility.counts).toEqual(["6 rows", "6 rows"]);
    for (const theme of accessibility.themes) {
      expect(theme.ratio, `${theme.mode} ${theme.fg} on ${theme.bg}`).toBeGreaterThanOrEqual(4.5);
    }
    const liveNote = await page.evaluate(() => {
      const note = document.getElementById("page3-live-data-note");
      return { visible: Boolean(note && note.getClientRects().length > 0), text: (note?.innerText || "").replace(/\s+/g, " ").trim() };
    });
    expect(liveNote.visible).toBe(true);
    expect(liveNote.text).toContain("Live data");
    expect(liveNote.text).toContain("separate from the demo preview");

    await expect.poll(() => page.evaluate(() => {
      const details = document.querySelector("#page3-avaya-report-v224 details");
      const menu = document.querySelector('[data-column-menu="avaya"]');
      return { open: Boolean(details?.open), hidden: !menu || menu.getClientRects().length === 0 };
    }), { timeout: 5000 }).toEqual({ open: false, hidden: true });
    await page.locator("#page3-avaya-report-v224 .page3-table-tools details > summary").click();
    await expect.poll(() => page.evaluate(() => {
      const boxes = [...document.querySelectorAll('[data-column-menu="avaya"] input[type="checkbox"]')];
      return {
        count: boxes.length,
        visible: boxes.filter((el) => { const rect = el.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; }).length,
        checked: boxes.filter((el) => el.checked).length,
      };
    }), { timeout: 5000 }).toEqual({ count: 23, visible: 23, checked: 9 });
    await expect.poll(() => page.evaluate(() => {
      const box = document.querySelector('[data-column-menu="avaya"]');
      const cue = box?.querySelector(".column-scroll-cue-v225");
      const rect = cue?.getBoundingClientRect();
      return {
        text: cue?.textContent.trim() || "",
        visible: Boolean(cue && rect && rect.height > 0 && getComputedStyle(cue).visibility !== "hidden"),
      };
    }), { timeout: 5000 }).toMatchObject({ text: expect.stringContaining("Scroll for more columns"), visible: true });
    await page.evaluate(() => {
      const box = document.querySelector('[data-column-menu="avaya"]');
      box.scrollTop = box.scrollHeight;
      box.dispatchEvent(new Event("scroll"));
    });
    await expect.poll(() => page.evaluate(() => Boolean(document.querySelector('[data-column-menu="avaya"] .column-scroll-cue-v225')?.classList.contains("is-hidden"))), { timeout: 5000 }).toBe(true);
    await page.evaluate(() => {
      const box = document.querySelector('[data-column-menu="avaya"]');
      box.scrollTop = 0;
      box.dispatchEvent(new Event("scroll"));
    });

    const headerCount = await page.evaluate(() => document.querySelectorAll('[data-report-table="avaya"] thead th').length);
    const toggledValue = await page.evaluate(() => [...document.querySelectorAll('[data-column-menu="avaya"] input[type="checkbox"]')].find((el) => !el.checked)?.value || "");
    expect(toggledValue).not.toBe("");
    await page.locator(`[data-column-menu="avaya"] input[value="${toggledValue}"]`).click();
    await expect.poll(() => page.evaluate(() => document.querySelectorAll('[data-report-table="avaya"] thead th').length), { timeout: 5000 }).toBe(headerCount + 1);
    await expect.poll(() => page.evaluate((value) => ({
      checked: document.querySelector(`[data-column-menu="avaya"] input[value="${value}"]`)?.checked === true,
      focused: document.activeElement?.value === value,
    }), toggledValue), { timeout: 5000 }).toEqual({ checked: true, focused: true });

    await clickControl(page, "#btn-refresh-page3-preview");
    await expect.poll(() => page.evaluate((expectedHeaders) => {
      const reports = document.getElementById("page3-dataverse-reports-v224");
      const boxes = [...document.querySelectorAll('[data-column-menu="avaya"] input[type="checkbox"]')];
      return {
        reports: Boolean(reports && reports.getClientRects().length > 0 && getComputedStyle(reports).display !== "none"),
        visible: boxes.filter((el) => { const rect = el.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; }).length,
        checked: boxes.filter((el) => el.checked).length,
        headers: document.querySelectorAll('[data-report-table="avaya"] thead th').length === expectedHeaders,
      };
    }, headerCount + 1), { timeout: 5000 }).toEqual({ reports: true, visible: 23, checked: 10, headers: true });
    await page.evaluate(() => {
      const input = document.querySelector('[data-report-filter="avaya"]');
      input.value = "no-such-agent";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => ({
      body: document.querySelector('[data-report-table="avaya"]').tBodies[0].innerText.trim(),
      status: document.getElementById("p3-avaya-status")?.textContent,
    })), { timeout: 5000 }).toEqual({ body: "No matching rows found for the current filter.", status: "0 displayed of 6 Dataverse rows." });

    await page.evaluate(() => window.ReviewLifecycleController.reset("test-reset", true, false));
    await expect.poll(() => page.evaluate(() => {
      const table = document.querySelector('[data-report-table="avaya"]');
      const loginTable = document.querySelector('[data-report-table="login"]');
      const boxes = [...document.querySelectorAll('[data-column-menu="avaya"] input[type="checkbox"]')];
      return {
        avayaHeaders: table.querySelectorAll("thead th").length,
        loginHeaders: loginTable.querySelectorAll("thead th").length,
        checked: boxes.filter((el) => el.checked).length,
        visible: boxes.filter((el) => { const rect = el.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; }).length,
        staleAvaya: /Smear/.test(table.tBodies[0].innerText),
        staleLogin: /Smear/.test(loginTable.tBodies[0].innerText),
        avayaEmpty: table.tBodies[0].innerText.trim(),
        loginEmpty: loginTable.tBodies[0].innerText.trim(),
        avayaStatus: document.getElementById("p3-avaya-status")?.textContent,
        loginStatus: document.getElementById("p3-login-status")?.textContent,
        filter: document.querySelector('[data-report-filter="avaya"]')?.value,
      };
    }), { timeout: 5000 }).toEqual({
      avayaHeaders: 9, loginHeaders: 9, checked: 9, visible: 23,
      staleAvaya: false, staleLogin: false,
      avayaEmpty: "No rows loaded yet. Select an employee and review month to load rows.",
      loginEmpty: "No rows loaded yet. Select an employee and review month to load rows.",
      avayaStatus: "Select an employee and review month to load Avaya rows.",
      loginStatus: "Select an employee and review month to load Login / Logout rows.",
      filter: "",
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => {
      const summary = document.querySelector("#page3-avaya-report-v224 .page3-table-tools details > summary");
      const box = document.querySelector('[data-column-menu="avaya"] input[type="checkbox"]');
      const label = box?.closest("label");
      const summaryRect = summary?.getBoundingClientRect();
      const boxRect = box?.getBoundingClientRect();
      const labelRect = label?.getBoundingClientRect();
      return {
        summaryH: summaryRect ? Math.round(summaryRect.height) : 0,
        summaryW: summaryRect ? Math.round(summaryRect.width) : 0,
        boxW: boxRect ? Math.round(boxRect.width) : 0,
        boxH: boxRect ? Math.round(boxRect.height) : 0,
        labelH: labelRect ? Math.round(labelRect.height) : 0,
      };
    }), { timeout: 5000 }).toMatchObject({ summaryW: expect.any(Number) });
    const phone = await page.evaluate(() => {
      const summary = document.querySelector("#page3-avaya-report-v224 .page3-table-tools details > summary");
      const box = document.querySelector('[data-column-menu="avaya"] input[type="checkbox"]');
      const label = box?.closest("label");
      const summaryRect = summary?.getBoundingClientRect();
      const boxRect = box?.getBoundingClientRect();
      const labelRect = label?.getBoundingClientRect();
      return {
        summaryH: summaryRect ? Math.round(summaryRect.height) : 0,
        summaryW: summaryRect ? Math.round(summaryRect.width) : 0,
        boxW: boxRect ? Math.round(boxRect.width) : 0,
        boxH: boxRect ? Math.round(boxRect.height) : 0,
        labelH: labelRect ? Math.round(labelRect.height) : 0,
      };
    });
    expect(phone.summaryW).toBeGreaterThan(0);
    expect(phone.summaryH).toBeGreaterThanOrEqual(44);
    expect(phone.boxW).toBeGreaterThanOrEqual(16);
    expect(phone.boxW).toBeLessThanOrEqual(20);
    expect(phone.boxH).toBeGreaterThanOrEqual(16);
    expect(phone.boxH).toBeLessThanOrEqual(20);
    expect(phone.labelH).toBeGreaterThanOrEqual(44);
    await page.evaluate(() => {
      const detail = { rawLoginRows: [], rawAvayaRows: [], loginRows: [], avayaRows: [] };
      window.__latestDataverseDailyData = detail;
      window.dispatchEvent(new CustomEvent("dataverse-daily-data-loaded", { detail }));
    });
    await expect.poll(() => page.evaluate(() => ({
      avayaBody: document.querySelector('[data-report-table="avaya"]').tBodies[0].innerText.trim(),
      loginBody: document.querySelector('[data-report-table="login"]').tBodies[0].innerText.trim(),
      avayaStatus: document.getElementById("p3-avaya-status")?.textContent,
      loginStatus: document.getElementById("p3-login-status")?.textContent,
    })), { timeout: 5000 }).toEqual({
      avayaBody: "No rows found for the selected employee and review month.",
      loginBody: "No rows found for the selected employee and review month.",
      avayaStatus: "0 displayed of 0 Dataverse rows.",
      loginStatus: "0 displayed of 0 Dataverse rows.",
    });
    expect(errors).toEqual([]);
  });
});

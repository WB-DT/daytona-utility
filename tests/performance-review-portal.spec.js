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

  test("Panel 2 ratings are named, persist and KPI values accept any text", async ({ page }) => {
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

    // KPI value fields keep any numbers, symbols or custom department text.
    const kpi = page.locator("#page2-sbs-grid .sbs-current-value:visible").first();
    await kpi.focus();
    await kpi.fill("92%");
    await kpi.blur();
    expect(await kpi.getAttribute("aria-invalid")).not.toBe("true");

    for (const value of ["abc", "-5", "42/50", "A/B & <custom>", "1:42", "N/A", "£1,234.50 (>90%)"]) {
      await kpi.focus();
      await kpi.fill(value);
      await kpi.press("Tab");
      await expect.poll(() => kpi.inputValue(), { timeout: 5000 }).toBe(value);
      expect(await kpi.getAttribute("aria-invalid"), value).not.toBe("true");
      expect(await page.locator("#kpi-value-error-v528").isVisible(), value).toBe(false);
    }
    // The top Outbound/Inbound row has the monthly/daily aggregation logic. A typed slash value must
    // survive blur, change and an aggregation repaint instead of snapping back to the old number.
    const outboundCurrent = page.locator('#page2-sbs-grid tr[data-column-key^="outbound"] .sbs-current-value').first();
    await outboundCurrent.scrollIntoViewIfNeeded();
    await outboundCurrent.click();
    await outboundCurrent.press("Control+A");
    await page.keyboard.type("42/50");
    await outboundCurrent.press("Tab");
    await expect.poll(() => outboundCurrent.inputValue(), { timeout: 5000 }).toBe("42/50");
    await clickControl(page, "#sbs-aggregation-mode");
    await page.waitForTimeout(250);
    expect(await outboundCurrent.inputValue()).toBe("42/50");
    expect(await page.evaluate(() => [...document.querySelectorAll("#toast-container .toast, .toast.error")]
      .filter((t) => /KPI value was restored/i.test(t.textContent || "")).length)).toBe(0);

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

  test("This Month KPI values stay as typed when Dataverse auto-calculation refreshes", async ({ page }) => {
    test.setTimeout(60000);
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await gotoPortal(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await ensurePeriodAndDate(page);
    await page.evaluate(() => {
      window.__lastCellParseResult = null;
      window.__kpiFlowHelperRows = [];
      window.previousReviewSnapshot = { period: "October 2026", metrics: {
        "Inbound Calls": "45", "Outbound Calls": "120", "Average Talk Time": "04:12",
        "% Call Notes": "92%", "Call Notes Invoices": "7", "Availability Per Shift": "21 / 19 / 07:45",
        "AUX Accuracy Average": "95%", "Average Break - 30 Minutes": "00:30",
        "Average Lunch - 60 Minutes": "01:00", "Average Personal - 10 Minutes": "00:08",
      } };
      window.dispatchEvent(new CustomEvent("previous-review-parsed", { detail: {} }));
      window.__specPanel2EntryAt = performance.now();
      window.goToPanel2();
    });
    await page.waitForFunction(() => document.querySelectorAll("tr[data-column-key]").length >= 5, null, { timeout: 45000 });
    await revealPanel2(page);
    await page.waitForFunction(() => window.__productionFixesReadyV530 === true, null, { timeout: 15000 });
    await waitForPortalIdle(page);

    // Dataverse auto-calculation fills the untouched Inbound row.
    const loaded = await page.evaluate(async () => {
      window.__v496ResponseData = { period: "2026-11",
        avayaRows: [
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-05", cr714_extincalls: 60, cr714_extoutcalls: 12, cr714_acdcalls: 60, cr714_acdtime: "03:00:00", cr714_staffedtime: "08:00:00", cr714_timeinbreak: "00:30:00", cr714_timeinlunch: "01:00:00", cr714_timeinpersonalmisc: "00:10:00" },
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-06", cr714_extincalls: 58, cr714_extoutcalls: 10, cr714_acdcalls: 58, cr714_acdtime: "03:00:00", cr714_staffedtime: "08:00:00", cr714_timeinbreak: "00:30:00", cr714_timeinlunch: "01:00:00", cr714_timeinpersonalmisc: "00:10:00" },
        ],
        loginRows: [
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-05", cr714_hoursworked: "08:00:00" },
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-06", cr714_hoursworked: "08:00:00" },
        ] };
      const result = await window.loadPage2CurrentMonthV399("test-auto", true);
      return { applied: result.applied || [], inbound: document.querySelector('#page2-sbs-grid tr[data-column-key^="inbound"] .sbs-current-value')?.value || "" };
    });
    expect(loaded.applied).toContain("inbound");
    expect(loaded.inbound).not.toBe("");

    const inbound = page.locator('#page2-sbs-grid tr[data-column-key^="inbound"] .sbs-current-value').first();
    await inbound.scrollIntoViewIfNeeded();
    await inbound.click();
    await inbound.press("Control+A");
    await page.keyboard.type("12345", { delay: 30 });
    await inbound.press("Tab");
    await expect.poll(() => inbound.inputValue(), { timeout: 5000 }).toBe("12345");

    // Auto-calculation, mode refresh, persistence repaint and KPI row prep must not replace the typed value.
    await page.evaluate(async () => {
      await window.loadPage2CurrentMonthV399("test-reload", true);
      window.applyKpiModeV456("test-refresh");
      window.KpiRuntimeAuthorityV52422?.initialize?.("test-repaint");
      window.dispatchEvent(new Event("page3-rendered"));
      window.dispatchEvent(new Event("kpi-flow-data-ready"));
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    expect(await inbound.inputValue()).toBe("12345");
    const shape = await page.evaluate(() => {
      const row = [...document.querySelectorAll('#page2-sbs-grid tbody tr[data-column-key]')].find((r) => (r.dataset.columnKey || "").startsWith("inbound"));
      const input = row?.querySelector(".sbs-current-value");
      return { children: [...(row?.children || [])].map((c) => c.tagName), currentInputs: row ? row.querySelectorAll(".sbs-current-value").length : 0, value: input?.value || "", width: input?.getBoundingClientRect().width || 0 };
    });
    expect(shape.children.length).toBeGreaterThanOrEqual(5);
    expect(shape.children.every((tag) => tag === "TD")).toBe(true);
    expect(shape.currentInputs).toBe(1);
    expect(shape.value).toBe("12345");
    expect(shape.width).toBeGreaterThan(60);

    // Any typed text, including negative or long numeric strings, stays exactly as entered.
    for (const value of ["N/A - 42/50", "-1234567890", "1e12 > 1000000000"]) {
      await inbound.click();
      await inbound.press("Control+A");
      await page.keyboard.type(value, { delay: 15 });
      await inbound.press("Tab");
      await expect.poll(() => inbound.inputValue(), { timeout: 5000 }).toBe(value);
    }
    expect(await page.locator("#kpi-value-error-v528").isVisible().catch(() => false)).toBe(false);

    // A manager-typed value must also survive a full page refresh and later auto-calculation.
    await inbound.click();
    await inbound.press("Control+A");
    await page.keyboard.type("12345", { delay: 20 });
    await inbound.press("Tab");
    await expect.poll(() => inbound.inputValue(), { timeout: 5000 }).toBe("12345");
    await page.waitForTimeout(1700);
    const savedState = await page.evaluate(async () => {
      await window.SavedReviewController?.save?.("test-refresh");
      const drafts = Object.values(window.ReviewDraftsV525?.list?.() || {});
      const draft = drafts[0];
      const manager = window.__managerKpiEditAuthorityV52560?.values?.() || {};
      return {
        draftFlag: draft?.state?.kpis?.some((k) => /inbound/i.test(k.label) && k.currentManager === true) || false,
        draftManager: Object.entries(draft?.state?.managerKpiValues || {}).find(([k]) => k.includes("inbound"))?.[1] || "",
        savedManager: Object.entries(window.__activeSavedReview?.sideBySide?.managerValues || {}).find(([k]) => k.includes("inbound"))?.[1] || "",
        memory: Object.entries(manager).find(([k]) => k.includes("inbound"))?.[1] || "",
      };
    });
    expect(savedState).toEqual({ draftFlag: true, draftManager: "12345", savedManager: "12345", memory: "12345" });

    await page.evaluate(() => sessionStorage.clear());
    await page.reload({ waitUntil: "load" });
    await waitDocumentLoaded(page);
    await revealAll(page);
    await expect.poll(() => page.evaluate(() => /Resumed /.test(document.querySelector("#review-draft-toast-v525")?.textContent || "")), { timeout: 15000 }).toBe(true);
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      window.__lastCellParseResult = null;
      window.__kpiFlowHelperRows = [];
      window.previousReviewSnapshot = { period: "October 2026", metrics: {
        "Inbound Calls": "45", "Outbound Calls": "120", "Average Talk Time": "04:12",
        "% Call Notes": "92%", "Call Notes Invoices": "7", "Availability Per Shift": "21 / 19 / 07:45",
        "AUX Accuracy Average": "95%", "Average Break - 30 Minutes": "00:30",
        "Average Lunch - 60 Minutes": "01:00", "Average Personal - 10 Minutes": "00:08",
      } };
      window.dispatchEvent(new CustomEvent("previous-review-parsed", { detail: {} }));
      window.__v415KpiRenderer?.refresh?.();
    });
    await page.waitForFunction(() => {
      const input = document.querySelector('#page2-sbs-grid tr[data-column-key^="inbound"] .sbs-current-value');
      return Boolean(input && input.value === "12345" && window.isManagerKpiValueV52560?.(input));
    }, null, { timeout: 15000 });
    const afterRefresh = await page.evaluate(async () => {
      window.__v496ResponseData = { period: "2026-11",
        avayaRows: [
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-05", cr714_extincalls: 60, cr714_extoutcalls: 12, cr714_acdcalls: 60, cr714_acdtime: "03:00:00", cr714_staffedtime: "08:00:00", cr714_timeinbreak: "00:30:00", cr714_timeinlunch: "01:00:00", cr714_timeinpersonalmisc: "00:10:00" },
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-06", cr714_extincalls: 58, cr714_extoutcalls: 10, cr714_acdcalls: 58, cr714_acdtime: "03:00:00", cr714_staffedtime: "08:00:00", cr714_timeinbreak: "00:30:00", cr714_timeinlunch: "01:00:00", cr714_timeinpersonalmisc: "00:10:00" },
        ],
        loginRows: [
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-05", cr714_hoursworked: "08:00:00" },
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-06", cr714_hoursworked: "08:00:00" },
        ] };
      const loaded = await window.loadPage2CurrentMonthV399("test-after-refresh", true);
      window.applyKpiModeV456("test-after-refresh");
      window.KpiRuntimeAuthorityV52422?.initialize?.("test-after-refresh");
      window.dispatchEvent(new Event("page3-rendered"));
      window.dispatchEvent(new Event("kpi-flow-data-ready"));
      await new Promise((resolve) => setTimeout(resolve, 350));
      const input = document.querySelector('#page2-sbs-grid tr[data-column-key^="inbound"] .sbs-current-value');
      return { value: input?.value || "", manager: window.isManagerKpiValueV52560?.(input) === true, ok: loaded?.ok === true, reason: loaded?.reason || "", applied: loaded?.applied || [], calculatedInbound: loaded?.calculated?.values?.inbound || "" };
    });
    expect(afterRefresh).toMatchObject({ value: "12345", manager: true, ok: true, calculatedInbound: "59" });
    expect(afterRefresh.applied).not.toContain("inbound");
    expect(errors).toEqual([]);
  });

  test("Adjusted default KPI values persist across pages and in the DOCX", async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await gotoPortal(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await ensurePeriodAndDate(page);
    await page.evaluate(() => {
      window.__lastCellParseResult = null;
      window.__kpiFlowHelperRows = [];
      window.previousReviewSnapshot = { period: "October 2026", metrics: {
        "Inbound Calls": "45", "Outbound Calls": "120", "Average Talk Time": "04:12",
        "% Call Notes": "92%", "Call Notes Invoices": "7", "Availability Per Shift": "21 / 19 / 07:45",
        "AUX Accuracy Average": "95%", "Average Break - 30 Minutes": "00:30",
        "Average Lunch - 60 Minutes": "01:00", "Average Personal - 10 Minutes": "00:08",
      } };
      window.dispatchEvent(new CustomEvent("previous-review-parsed", { detail: {} }));
      window.__specPanel2EntryAt = performance.now();
      window.goToPanel2();
    });
    await page.waitForFunction(() => document.querySelectorAll("tr[data-column-key]").length >= 5, null, { timeout: 45000 });
    await revealPanel2(page);
    await page.waitForFunction(() => window.__productionFixesReadyV530 === true, null, { timeout: 15000 });
    await waitForPortalIdle(page);

    // Fill default KPI rows from Dataverse, then cache the same metrics the page-change
    // populator reads. This is the path that used to overwrite adjusted values.
    await page.evaluate(async () => {
      window.__v496ResponseData = { period: "2026-11",
        avayaRows: [
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-05", cr714_extincalls: 60, cr714_extoutcalls: 12, cr714_acdcalls: 60, cr714_acdtime: "03:00:00", cr714_staffedtime: "08:00:00", cr714_timeinbreak: "00:30:00", cr714_timeinlunch: "01:00:00", cr714_timeinpersonalmisc: "00:10:00" },
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-06", cr714_extincalls: 58, cr714_extoutcalls: 10, cr714_acdcalls: 58, cr714_acdtime: "03:00:00", cr714_staffedtime: "08:00:00", cr714_timeinbreak: "00:30:00", cr714_timeinlunch: "01:00:00", cr714_timeinpersonalmisc: "00:10:00" },
        ],
        loginRows: [
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-05", cr714_hoursworked: "08:00:00" },
          { cr714_agentname: "Avery Abbott", cr714_reportdate: "2026-11-06", cr714_hoursworked: "08:00:00" },
        ] };
      await window.loadPage2CurrentMonthV399("test-page-switch-auto", true);
      const metrics = { period: "2026-11", daysWorked: 2, daysPresent: 2, averageHours: 8, totalWorkingDays: 20,
        outboundCalls: 11, inboundCalls: 59, averageTalkTimeMinutes: "3:00", averageBreakMinutes: 0.5,
        averageLunchMinutes: 1, averagePersonalMinutes: 0.17, availabilityPercent: 100 };
      window.__latestPbiMetrics = metrics;
      window.currentMonthMetrics = metrics;
      window.pbiCache = Object.assign(window.pbiCache || {}, { period: "2026-11", metrics });
      window.__latestDataverseDailyData = Object.assign({}, window.__latestDataverseDailyData || {}, { period: "2026-11", metrics });
    });
    await page.waitForTimeout(700);

    const edit = async (selector, value) => {
      const field = page.locator(selector).first();
      await field.scrollIntoViewIfNeeded();
      await field.click();
      await field.press("Control+A");
      await page.keyboard.type(value, { delay: 20 });
      await field.press("Tab");
      await page.waitForTimeout(250);
    };
    await edit('#page2-sbs-grid tr[data-column-key^="inbound"] .sbs-current-value', "12345");
    await edit('#page2-sbs-grid tr[data-column-key^="outbound"] .sbs-current-value', "777");
    await edit('#page2-sbs-grid tr[data-column-key^="outbound"] .sbs-parsed-value-input', "888");
    await edit('#page2-sbs-grid tr[data-column-key^="average break"] .sbs-current-value', "00:45");
    await edit('#page2-sbs-grid tr[data-column-key^="average talk time"] .sbs-kpi-label-input', "Adjusted Talk Time");

    const values = () => page.evaluate(() => ({
      inbound: document.querySelector('#page2-sbs-grid tr[data-column-key^="inbound"] .sbs-current-value')?.value || "",
      outbound: document.querySelector('#page2-sbs-grid tr[data-column-key^="outbound"] .sbs-current-value')?.value || "",
      outboundPrevious: document.querySelector('#page2-sbs-grid tr[data-column-key^="outbound"] .sbs-parsed-value-input')?.value || "",
      breakValue: document.querySelector('#page2-sbs-grid tr[data-column-key^="average break"] .sbs-current-value')?.value || "",
      talkLabel: document.querySelector('#page2-sbs-grid tr[data-column-key^="average talk time"] .sbs-kpi-label-input')?.value || "",
    }));
    const expected = { inbound: "12345", outbound: "777", outboundPrevious: "888", breakValue: "00:45", talkLabel: "Adjusted Talk Time" };
    expect(await values()).toEqual(expected);

    await page.locator("#eom-overall-rating").selectOption("meets");
    await page.locator("#eom-attendance-rating").selectOption("meets");
    await page.waitForTimeout(200);
    await clickControl(page, "#btn-next-panel2");
    await expect.poll(() => page.evaluate(() => document.querySelectorAll("#page3-actual-review-document .prd-kpi-table").length), { timeout: 15000 }).toBe(1);
    await expect.poll(() => page.evaluate(() => document.getElementById("page3-actual-review-document")?.innerText || ""), { timeout: 15000 }).toContain("12345");
    expect(await values()).toEqual(expected);
    const step3Text = () => page.evaluate(() => document.getElementById("page3-actual-review-document")?.innerText.replace(/\s+/g, " ") || "");
    await expect.poll(step3Text, { timeout: 10000 }).toContain("12345");
    expect(await step3Text()).toContain("777");
    expect(await step3Text()).toContain("00:45");
    expect(await step3Text()).toContain("ADJUSTED TALK TIME");

    // Return to Step 2 and go forward again: the cached metrics must not overwrite the edits.
    await clickControl(page, "#btn-back-to-panel2");
    await page.waitForTimeout(900);
    expect(await values()).toEqual(expected);
    await clickControl(page, "#btn-next-panel2");
    await page.waitForTimeout(1200);
    expect(await values()).toEqual(expected);
    expect(await step3Text()).toContain("12345");
    expect(await step3Text()).toContain("777");

    // Word export uses the same adjusted default rows.
    const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
    await clickControl(page, "#btn-export-review-docx");
    await downloadPromise;
    await expect.poll(() => page.evaluate(() => window.__reviewDocxBlob instanceof Blob && window.__reviewDocxBlob.size > 0), { timeout: 30000 }).toBe(true);
    const docx = await page.evaluate(async () => {
      const blob = window.__reviewDocxBlob;
      const zip = await window.JSZip.loadAsync(blob);
      const file = zip.file("word/document.xml");
      const xml = file ? await file.async("string") : "";
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
      const tableText = (tbl) => [...tbl.getElementsByTagNameNS(ns, "t")].map((t) => t.textContent).join(" ").replace(/\s+/g, " ");
      const scorecard = [...doc.getElementsByTagNameNS(ns, "tbl")].map(tableText).find((text) => /last month -/i.test(text) && /this month -/i.test(text)) || "";
      return { scorecard };
    });
    expect(docx.scorecard).toContain("12345");
    expect(docx.scorecard).toContain("777");
    expect(docx.scorecard).toContain("888");
    expect(docx.scorecard).toContain("00:45");
    expect(docx.scorecard).toMatch(/ADJUSTED TALK TIME/i);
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
      pages: 1,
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

  test("Reset KPI rows restores parsed October values and keeps live values, labels and ratings", async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await gotoPortal(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await ensurePeriodAndDate(page);
    await page.evaluate(() => {
      const pairs = [
        { label: "Projects/Opps Assigned", value: "" },
        { label: "Projects/Opps Completed", value: "" },
        { label: "Oldest Project Date", value: "ME" },
        { label: "Accuracy/Revisions", value: "↑ 0" },
        { label: "Availability Per Shift\nTotal Working Days/Days Worked/ Occurrences for the month", value: "23/23/0" },
        { label: "AUX Issues for the Month", value: "" },
        { label: "Average Break - 30 Minutes", value: "→ 00:04" },
        { label: "Average Lunch - 60 Minutes", value: "→ 00:53" },
        { label: "Average Personal ≤ 10 Minutes", value: "↑ 00:00" }
      ].map((pair) => ({ ...pair, preserveBlank: true }));
      const selected = { heading: "This month - Oct 2026", page: 1, pairs };
      window.__kpiFlowHelperRows = [];
      window.previousReviewSnapshot = { fileName: "EOM_AnsleeLaRoche_Oct2026.docx", metrics: {} };
      window.__sideBySideLabelEdits?.clear?.();
      window.__sideBySidePreviousValueEdits?.clear?.();
      window.__sideBySideValueEdits?.clear?.();
      window.__sideBySideRatingEdits?.clear?.();
      window.__removedSideBySideKeys?.clear?.();
      window.__lastCellParseResult = { periods: [selected], selectedThisMonthTable: selected, selectedBottomTable: selected, selectedPage: 1, cells: pairs };
      window.dispatchEvent(new CustomEvent("previous-review-pdf-this-month", { detail: window.__lastCellParseResult }));
      window.__specPanel2EntryAt = performance.now();
      window.goToPanel2();
    });
    await page.waitForFunction(() => document.querySelectorAll("tr[data-column-key]").length >= 9, null, { timeout: 45000 });
    await revealPanel2(page);
    await page.waitForFunction(() => window.__productionFixesReadyV530 === true, null, { timeout: 15000 });
    await waitForPortalIdle(page);

    const before = await page.evaluate(() => {
      const rows = [...document.querySelectorAll("#page2-sbs-grid tbody tr[data-column-key]")];
      const rowFor = (pattern) => rows.find((row) => new RegExp(pattern, "i").test(row.querySelector(".sbs-kpi-label-input")?.value || ""));
      const setCurrent = (pattern, value) => {
        const input = rowFor(pattern)?.querySelector(".sbs-current-value");
        if (!input) return;
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      };
      setCurrent("Availability Per Shift", "21 / 18 / 8:46");
      setCurrent("Average Break", "1:28");
      setCurrent("Average Lunch", "50:58");
      setCurrent("Average Personal", "0:00");
      const availability = rowFor("Availability Per Shift");
      const previous = availability?.querySelector(".sbs-parsed-value-input");
      if (previous) {
        previous.value = "99 / 99 / 99";
        previous.dispatchEvent(new Event("input", { bubbles: true }));
        previous.dispatchEvent(new Event("change", { bubbles: true }));
      }
      const labels = rows.map((row) => row.querySelector(".sbs-kpi-label-input")?.value || "");
      if (availability) availability.dataset.testResetTarget = "availability";
      rowFor("Accuracy\\s*/\\s*Revisions")?.querySelector(".sbs-remove-row")?.click();
      return { rowCount: rows.length, labels };
    });
    expect(before.rowCount).toBe(9);
    const availabilityRow = page.locator('#page2-sbs-grid tbody tr[data-test-reset-target="availability"]');
    await availabilityRow.locator(".sbs-parsed-rating").selectOption("ME");
    await availabilityRow.locator(".sbs-current-rating").selectOption("EE");
    expect(await page.evaluate(() => {
      const row = document.querySelector('#page2-sbs-grid tbody tr[data-test-reset-target="availability"]');
      return {
        previous: row?.querySelector(".sbs-parsed-rating")?.value || "",
        current: row?.querySelector(".sbs-current-rating")?.value || ""
      };
    })).toEqual({ previous: "ME", current: "EE" });
    const labelsBefore = before.labels;

    page.once("dialog", (dialog) => dialog.accept());
    await clickControl(page, "#sbs-restore-rows");
    await expect.poll(() => page.evaluate(() => {
      const box = document.getElementById("review-draft-toast-v525");
      return box ? { text: box.textContent, shown: box.classList.contains("show") } : null;
    }), { timeout: 15000 }).toEqual({ text: "KPI rows reset to the original parsed values.", shown: true });
    await page.waitForTimeout(600);

    const after = await page.evaluate(() => {
      const rows = [...document.querySelectorAll("#page2-sbs-grid tbody tr[data-column-key]")];
      const info = rows.map((row) => ({
        key: row.dataset.columnKey || "",
        label: row.querySelector(".sbs-kpi-label-input")?.value || "",
        multiline: row.querySelector(".sbs-kpi-label-input")?.dataset.kpiMultilineLabel || "",
        previous: row.querySelector(".sbs-parsed-value-input")?.value || "",
        current: row.querySelector(".sbs-current-value")?.value || "",
        previousRating: row.querySelector(".sbs-parsed-rating")?.value || "",
        currentRating: row.querySelector(".sbs-current-rating")?.value || ""
      }));
      const byKey = Object.fromEntries(info.map((row) => [row.key, row]));
      return { info, byKey };
    });
    expect(after.info).toHaveLength(9);
    expect(after.info.map((row) => row.label).sort()).toEqual([...labelsBefore].sort());
    expect(after.byKey["availability per shift total working days days worked occurrences for the month"]).toMatchObject({
      previous: "23 / 23 / 0",
      current: "21 / 18 / 8:46",
      previousRating: "ME",
      currentRating: "EE"
    });
    expect(after.byKey["availability per shift total working days days worked occurrences for the month"].multiline).toMatch(/^Availability Per Shift\nTotal Working Days/);
    expect(after.byKey["average break 30 minutes"]).toMatchObject({ label: "Average Break - 30 Minutes", previous: "00:04", current: "1:28" });
    expect(after.byKey["average lunch 60 minutes"]).toMatchObject({ label: "Average Lunch - 60 Minutes", previous: "00:53", current: "50:58" });
    expect(after.byKey["average personal less than or equal to 10 minutes"]).toMatchObject({ previous: "00:00", current: "0:00" });
    expect(after.byKey["accuracy revisions"]).toMatchObject({ label: "Accuracy/ Revisions", previous: "0" });
    for (const key of ["projects opps assigned", "projects opps completed", "oldest project date", "aux issues for the month"]) {
      expect(after.byKey[key]?.previous || "").toBe("");
    }
    expect(JSON.stringify(after.info.map((row) => row.previous))).not.toContain("21 / 17 / 2");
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
        powerBiItems: items.filter((el) => /power\s*bi\s*metrics/i.test(el.getAttribute("aria-label") || el.textContent || "")).map((el) => el.id || el.textContent.trim()),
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
    expect(info.powerBiItems).toEqual([]);
    expect(await page.evaluate(() => Boolean(document.getElementById("btn-powerbi-metrics")))).toBe(false);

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

  test("Side-by-side close button sits inside the viewer panel header", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);
    await page.evaluate(async () => { await window.openReviewSideBySideV52447(2); });
    await page.waitForFunction(() => {
      const modal = document.getElementById("comparison-modal");
      return Boolean(modal && modal.getClientRects().length && modal.classList.contains("comparison-side-pane-v52446"));
    }, null, { timeout: 15000 });
    const state = await page.evaluate(() => {
      const modal = document.getElementById("comparison-modal");
      const header = document.getElementById("comparison-modal-header");
      const close = document.getElementById("comparison-modal-close-v419");
      if (!modal || !header || !close) return { missing: true };
      const m = modal.getBoundingClientRect();
      const r = close.getBoundingClientRect();
      const style = getComputedStyle(close);
      return {
        missing: false,
        inHeader: header.contains(close),
        inPanel: modal.contains(close),
        insidePanel: r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1,
        insideHeader: r.top >= header.getBoundingClientRect().top - 1 && r.bottom <= header.getBoundingClientRect().bottom + 1,
        display: style.display,
        visibility: style.visibility,
        floatingButtons: document.querySelectorAll(".workspace-viewer-close-v52468").length,
      };
    });
    expect(state).toMatchObject({
      missing: false,
      inHeader: true,
      inPanel: true,
      insidePanel: true,
      insideHeader: true,
      floatingButtons: 0,
    });
    expect(state.display).not.toBe("none");
    expect(state.visibility).not.toBe("hidden");

    await page.evaluate(() => document.getElementById("comparison-modal-close-v419").click());
    await expect.poll(() => page.evaluate(() => {
      const modal = document.getElementById("comparison-modal");
      return !modal || !modal.getClientRects().length || getComputedStyle(modal).display === "none";
    }), { timeout: 5000 }).toBe(true);
    expect(errors).toEqual([]);
  });

  test("Drafts save, show a no-match message and clear on Start Over", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);
    const saveButton = page.locator("#btn-save-draft-v525");
    await expect(saveButton).toContainText("Save Review to Continue");
    await expect(saveButton).toBeVisible();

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

    // The side-by-side viewer close button stays inside the panel header and has a 44x44 touch target.
    await page.evaluate(async () => { await window.openReviewSideBySideV52447(2); });
    await page.waitForFunction(() => {
      const modal = document.getElementById("comparison-modal");
      return Boolean(modal && modal.getClientRects().length && modal.classList.contains("comparison-side-pane-v52446"));
    }, null, { timeout: 15000 });
    const close = await page.evaluate(() => {
      const modal = document.getElementById("comparison-modal");
      const header = document.getElementById("comparison-modal-header");
      const button = document.getElementById("comparison-modal-close-v419");
      if (!modal || !header || !button) return { missing: true };
      const m = modal.getBoundingClientRect();
      const r = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      return {
        missing: false,
        display: style.display,
        visibility: style.visibility,
        inHeader: header.contains(button),
        inPanel: modal.contains(button),
        insidePanel: r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1,
        width: Math.round(r.width),
        height: Math.round(r.height),
        floatingButtons: document.querySelectorAll(".workspace-viewer-close-v52468").length,
      };
    });
    expect(close.missing).toBe(false);
    expect(close.display).not.toBe("none");
    expect(close.visibility).not.toBe("hidden");
    expect(close.inHeader).toBe(true);
    expect(close.inPanel).toBe(true);
    expect(close.insidePanel).toBe(true);
    expect(close.width).toBeGreaterThanOrEqual(44);
    expect(close.height).toBeGreaterThanOrEqual(44);
    expect(close.floatingButtons).toBe(0);
    await page.evaluate(() => document.getElementById("comparison-modal-close-v419").click());
    await expect.poll(() => page.evaluate(() => {
      const modal = document.getElementById("comparison-modal");
      return !modal || !modal.getClientRects().length || getComputedStyle(modal).display === "none";
    }), { timeout: 5000 }).toBe(true);

    // Saved reviews dialog buttons keep 44 px touch targets at 390 and 320.
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(200);
      await clickControl(page, "#btn-nav-drafts-v525");
      await expect.poll(() => page.evaluate(() => {
        const modal = document.getElementById("drafts-modal-v525");
        return Boolean(modal && modal.classList.contains("open") && modal.getClientRects().length);
      }), { timeout: 5000 }).toBe(true);
      const buttons = await page.evaluate(() => {
        const measure = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const rect = el.getBoundingClientRect();
          return { width: Math.round(rect.width), height: Math.round(rect.height) };
        };
        return { close: measure("#drafts-close-v525"), startNext: measure("#drafts-start-next-v525") };
      });
      expect(buttons.close, `${width}px close button`).not.toBeNull();
      expect(buttons.startNext, `${width}px Start next month button`).not.toBeNull();
      expect(buttons.close.height, `${width}px close button height`).toBeGreaterThanOrEqual(44);
      expect(buttons.startNext.height, `${width}px Start next month height`).toBeGreaterThanOrEqual(44);
      await clickControl(page, "#drafts-close-v525");
      await expect.poll(() => page.evaluate(() => {
        const modal = document.getElementById("drafts-modal-v525");
        return !modal || !modal.classList.contains("open") || !modal.getClientRects().length;
      }), { timeout: 5000 }).toBe(true);
    }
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

  test("Theme button switches only dark and light and shows the selected mode", async ({ page }) => {
    test.setTimeout(60000);
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    const buttons = page.locator("button.theme-toggle-btn");
    const clickThemeButton = async () => {
      if (!(await page.locator("button.theme-toggle-btn:visible").count())) {
        await page.locator(".v85-tools-button").click();
        await page.waitForTimeout(150);
      }
      await page.evaluate(() => {
        const list = [...document.querySelectorAll("button.theme-toggle-btn")];
        const target = list.find((b) => b.getClientRects().length) || list[0];
        if (!target) throw new Error("Missing theme button");
        target.click();
      });
    };
    await expect.poll(() => buttons.evaluateAll((list) => list.every((b) => /Theme: Dark/.test(b.textContent || "")))).toBe(true);
    await expect.poll(() => buttons.evaluateAll((list) => list.every((b) => b.dataset.theme === "Dark"))).toBe(true);

    await clickThemeButton();
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(false);
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("blue-theme"))).toBe(false);
    await expect.poll(() => buttons.evaluateAll((list) => list.every((b) => /Theme: Light/.test(b.textContent || "")))).toBe(true);
    await expect.poll(() => buttons.evaluateAll((list) => list.every((b) => b.dataset.theme === "Light"))).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
    await expect.poll(() => buttons.evaluateAll((list) => list.every((b) => b.getAttribute("aria-label") === "Theme: Light. Click to change to Dark."))).toBe(true);

    // The selected light theme stays applied after a reload.
    await page.reload({ waitUntil: "load" });
    await waitDocumentLoaded(page);
    expect(await page.evaluate(() => ({ dark: document.documentElement.classList.contains("dark"), blue: document.documentElement.classList.contains("blue-theme"), theme: localStorage.getItem("theme") }))).toEqual({ dark: false, blue: false, theme: "light" });
    await expect.poll(() => buttons.evaluateAll((list) => list.every((b) => /Theme: Light/.test(b.textContent || "")))).toBe(true);

    await revealAll(page);
    await page.waitForTimeout(200);
    await clickThemeButton();
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("blue-theme"))).toBe(false);
    await expect.poll(() => buttons.evaluateAll((list) => list.every((b) => /Theme: Dark/.test(b.textContent || "")))).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
    await expect.poll(() => buttons.evaluateAll((list) => list.every((b) => b.getAttribute("aria-label") === "Theme: Dark. Click to change to Light."))).toBe(true);
    expect(errors).toEqual([]);
  });

  test("Form text size buttons scale form text and update the percentage", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    const openTools = async () => {
      if (!(await page.locator(".v85-tools-menu .zoom-control-btn:visible").count())) await page.locator(".v85-tools-button").click();
    };
    await openTools();
    const plus = page.locator(".v85-tools-menu .zoom-control-btn:visible", { hasText: "A+" }).first();
    const reset = page.locator(".v85-tools-menu .zoom-control-btn:visible").filter({ hasText: /%$/ }).first();
    await expect(plus).toBeVisible();
    await expect(reset).toHaveText("100%");
    const measure = () => page.evaluate(() => {
      const label = [...document.querySelectorAll("#panel-2 label")].find((el) => el.getClientRects().length);
      const input = [...document.querySelectorAll('#panel-2 input[type="text"]')].find((el) => el.getClientRects().length);
      return { labelH: label ? label.getBoundingClientRect().height : 0, inputH: input ? input.getBoundingClientRect().height : 0, inputW: input ? input.getBoundingClientRect().width : 0 };
    });
    const before = await measure();

    await plus.click();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--form-zoom").trim())).toBe("1.1");
    await openTools();
    await expect(reset).toHaveText("110%");
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".zoom-control-btn")].filter((b) => /%$/.test(b.textContent.trim())).every((b) => b.textContent.trim() === "110%"))).toBe(true);
    expect(await reset.getAttribute("aria-label")).toBe("Reset form text size to 100 percent. Current size: 110%.");
    await expect.poll(async () => { const now = await measure(); return now.labelH > before.labelH && now.inputH > before.inputH && now.inputW > before.inputW; }).toBe(true);
    expect(await page.evaluate(() => getComputedStyle(document.getElementById("main-app")).zoom)).toBe("1.1");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

    await openTools();
    await reset.click();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--form-zoom").trim())).toBe("1");
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".zoom-control-btn")].filter((b) => /%$/.test(b.textContent.trim())).every((b) => b.textContent.trim() === "100%"))).toBe(true);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".zoom-control-btn")].filter((b) => /%$/.test(b.textContent.trim())).every((b) => b.getAttribute("aria-label") === "Reset form text size to 100 percent. Current size: 100%."))).toBe(true);
    const after = await measure();
    expect(after.labelH).toBe(before.labelH);
    expect(after.inputH).toBe(before.inputH);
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
    }), { timeout: 8000 }).toBe(1);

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

  test("DOCX rating pills match the Page 3 preview pills", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await openPanel2(page);
    await revealAll(page);
    await s.activatePanel2(page);

    // Set scorecard ratings for all three codes, plus Overall and Attendance ratings.
    await page.locator('tr[data-column-key="outbound calls"] .sbs-parsed-rating').first().selectOption("EE");
    await page.locator('tr[data-column-key="outbound calls"] .sbs-current-rating').first().selectOption("BE");
    await page.locator('tr[data-column-key="average talk time"] .sbs-parsed-rating').first().selectOption("ME");
    await page.locator('tr[data-column-key="average talk time"] .sbs-current-rating').first().selectOption("EE");
    await page.locator("#eom-overall-rating").selectOption("meets");
    await page.locator("#eom-attendance-rating").selectOption("below");
    await page.waitForTimeout(400);

    await clickControl(page, "#btn-next-panel2");
    await expect.poll(() => page.evaluate(() => {
      const doc = document.getElementById("page3-actual-review-document");
      return doc ? doc.querySelectorAll(".prd-sheet").length : 0;
    }), { timeout: 15000 }).toBe(1);
    await expect.poll(() => page.evaluate(() => {
      const doc = document.getElementById("page3-actual-review-document");
      return doc ? doc.querySelectorAll(".prd-rating").length : 0;
    }), { timeout: 8000 }).toBe(2);

    const toHex = (rgb) => {
      const match = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!match) return "";
      return [match[1], match[2], match[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("").toUpperCase();
    };
    const previewRaw = await page.evaluate(() => {
      const doc = document.getElementById("page3-actual-review-document");
      return [...doc.querySelectorAll(".prd-rating")].map((el) => {
        const st = getComputedStyle(el);
        return { text: el.textContent.trim(), bg: st.backgroundColor, color: st.color };
      });
    });
    const previewPills = previewRaw.map((pill) => ({ text: pill.text, bg: toHex(pill.bg), fg: toHex(pill.color) }));
    // The KPI table follows the reference paper: a red period banner row, the column header row,
    // then one colored line per cell (value, short thick arrow and the rating in brackets).
    const previewKpi = await page.evaluate(() => {
      const hex = (rgb) => {
        const m = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("").toUpperCase() : "";
      };
      const doc = document.getElementById("page3-actual-review-document");
      const headRows = [...doc.querySelectorAll(".prd-kpi-table .prd-kpi-head-row")];
      return {
        banners: [...doc.querySelectorAll(".prd-kpi-table th.prd-kpi-period")].map((el) => ({ text: el.textContent.trim(), color: hex(getComputedStyle(el).color), span: el.colSpan })),
        headerCounts: headRows.map((row) => row.querySelectorAll("th").length),
        headerHasPeriodColumn: [...doc.querySelectorAll(".prd-kpi-table th")].some((el) => /^period$/i.test(el.textContent.trim())),
        ratings: [...doc.querySelectorAll(".prd-kpi-table .prd-kpi-rating")].map((el) => ({ text: el.textContent.replace(/\s+/g, " ").trim(), color: hex(getComputedStyle(el).color) })),
        unrated: [...doc.querySelectorAll(".prd-kpi-table .prd-kpi-unrated")].length,
      };
    });
    expect(previewKpi.banners.length).toBe(2);
    expect(previewKpi.banners[0].text).toMatch(/^Last month - [A-Z][a-z]+ \d{4}$/);
    expect(previewKpi.banners[1].text).toMatch(/^This month - [A-Z][a-z]+ \d{4}$/);
    previewKpi.banners.forEach((banner) => {
      expect(banner.color).toBe("9C0006");
      expect(banner.span).toBe(previewKpi.headerCounts[0]);
    });
    expect(previewKpi.headerCounts.length).toBe(2);
    expect(previewKpi.headerCounts[0]).toBeGreaterThanOrEqual(8);
    expect(previewKpi.headerCounts[1]).toBe(previewKpi.headerCounts[0]);
    expect(previewKpi.headerHasPeriodColumn).toBe(false);
    expect(previewKpi.ratings.length).toBe(4);
    const kpiColor = { EE: "14532D", ME: "713F12", BE: "7F1D1D" };
    for (const cell of previewKpi.ratings) {
      const match = cell.text.match(/^(.*?)\s*([▲▼►])\s*\((EE|ME|BE)\)$/);
      expect(match, cell.text).not.toBeNull();
      expect(cell.color, cell.text).toBe(kpiColor[match[3]]);
    }
    expect(previewKpi.unrated).toBeGreaterThan(0);
    const previewStructure = await page.evaluate(() => {
      const doc = document.getElementById("page3-actual-review-document");
      return {
        topline: doc?.querySelector(".prd-topline")?.textContent.trim() || "",
        title: doc?.querySelector(".prd-title")?.textContent.trim() || "",
        boxTitles: [...(doc?.querySelectorAll(".prd-box-title") || [])].map((el) => el.textContent.trim()),
        statement: doc?.querySelector(".prd-statement .prd-box-body")?.textContent.trim() || "",
        signatures: [...(doc?.querySelectorAll(".prd-sig-table th") || [])].map((el) => el.textContent.trim()),
        identities: [...(doc?.querySelectorAll(".prd-identity th") || [])].map((el) => el.textContent.trim()),
        hasLegend: Boolean(doc?.querySelector(".prd-legend, .prd-summary-strip")),
        arrows: [...(doc?.querySelectorAll(".prd-kpi-table tbody .prd-trend") || [])].map((el) => el.textContent.trim()),
      };
    });
    expect(previewStructure.topline).toBe("WB Mason | Daytona One on One / End of Month Document");
    expect(previewStructure.title).toMatch(/End of Month/i);
    expect(previewStructure.boxTitles).toEqual([
      "Summary of Expectations",
      "Opportunities Last Month",
      "Opportunities This Month",
      "Ongoing Opportunities",
      "SMART Action Plan",
      "Best Practices & Tips",
      "EOM Employee Voice / Commitment",
      "Overall Rating",
      "Attendance Rating",
      "Statement of Understanding",
    ]);
    expect(previewStructure.statement).toBe("I understand this is not corrective action; this is an overview of my monthly performance based on set expectations. I agree to work with management to improve on any performance opportunities using the outlined action plan in this document.");
    expect(previewStructure.signatures).toEqual(["Employee Signature", "Date", "Manager Signature", "Date", "Witness Signature", "Date"]);
    expect(previewStructure.identities).toEqual(["Agent Name", "Job Title", "Department", "Manager/Supervisor", "Senior Manager", "Reviewer", "Date", "Review Period"]);
    expect(previewStructure.hasLegend).toBe(false);
    expect(previewStructure.arrows.length).toBe(4);
    previewStructure.arrows.forEach((arrow) => expect(["▲", "▼", "►"]).toContain(arrow));
    const previewScorecard = await page.evaluate(() => {
      const table = document.querySelector("#page3-actual-review-document .prd-kpi-table");
      if (!table) return null;
      const th = table.querySelector("th:not(.prd-kpi-period)");
      const td = table.querySelector("td");
      const trend = table.querySelector(".prd-trend");
      const thStyle = th ? getComputedStyle(th) : null;
      const tdStyle = td ? getComputedStyle(td) : null;
      return {
        headerAlign: thStyle?.textAlign,
        headerVAlign: thStyle?.verticalAlign,
        headerFont: thStyle ? parseFloat(thStyle.fontSize) : 0,
        cellAlign: tdStyle?.textAlign,
        cellVAlign: tdStyle?.verticalAlign,
        trendFont: trend ? parseFloat(getComputedStyle(trend).fontSize) : 0,
        kpiWidths: [...table.querySelector(".prd-kpi-head-row").querySelectorAll("th")].map((cell) => Math.round(cell.getBoundingClientRect().width)),
        overflow: table.scrollWidth - table.clientWidth,
      };
    });
    expect(previewScorecard.headerAlign).toBe("center");
    expect(previewScorecard.headerVAlign).toBe("middle");
    expect(previewScorecard.headerFont).toBeGreaterThanOrEqual(11);
    expect(previewScorecard.cellAlign).toBe("center");
    expect(previewScorecard.cellVAlign).toBe("middle");
    expect(previewScorecard.trendFont).toBeGreaterThanOrEqual(18);
    expect(new Set(previewScorecard.kpiWidths).size).toBe(1);
    expect(previewScorecard.overflow).toBeLessThanOrEqual(1);

    // Put one small Dataverse table in each report card so the DOCX includes both reports.
    await page.evaluate(() => {
      const fill = (id, headers, rows) => {
        const table = document.querySelector(`#${id} table.report-table`);
        if (!table) throw new Error(`Missing report table: ${id}`);
        table.querySelector("thead").innerHTML = `<tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr>`;
        table.querySelector("tbody").innerHTML = rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
      };
      fill("page3-login-report-v224", ["Date", "Scheduled Shift", "Login", "Logout", "Worked", "Target", "Variance"], [
        ["11/02/2026", "8:00 AM - 4:30 PM", "8:01 AM", "4:31 PM", "8:00", "8:00", "0:00"],
        ["11/03/2026", "8:00 AM - 4:30 PM", "8:00 AM", "4:30 PM", "8:00", "8:00", "0:00"],
      ]);
      fill("page3-avaya-report-v224", ["Date", "Agent", "Staffed", "Available", "Aux", "ACD Calls", "Talk Time"], [
        ["11/02/2026", "Avery Abbott", "8:00", "0:45", "0:30", "42", "2:10"],
        ["11/03/2026", "Avery Abbott", "8:00", "0:40", "0:25", "44", "2:05"],
      ]);
    });

    const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
    await clickControl(page, "#btn-export-review-docx");
    await downloadPromise;
    await expect.poll(() => page.evaluate(() => window.__reviewDocxBlob instanceof Blob && window.__reviewDocxBlob.size > 0), { timeout: 30000 }).toBe(true);

    const docx = await page.evaluate(async () => {
      const blob = window.__reviewDocxBlob;
      const zip = await window.JSZip.loadAsync(blob);
      const file = zip.file("word/document.xml");
      const xml = file ? await file.async("string") : "";
      const runs = xml.match(/<w:r[ >][\s\S]*?<\/w:r>/g) || [];
      const pills = [];
      let pillMinSize = 99;
      for (const run of runs) {
        const text = [...run.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join("").trim();
        if (!/^(EE|ME|BE)$/.test(text)) continue;
        const shd = run.match(/<w:shd[^>]*w:fill="([0-9A-Fa-f]{6})"[^>]*\/>/);
        const color = run.match(/<w:color[^>]*w:val="([0-9A-Fa-f]{6})"/);
        const size = run.match(/<w:sz[^>]*w:val="(\d+)"/);
        if (size) pillMinSize = Math.min(pillMinSize, Number(size[1]));
        pills.push({ text, bg: shd ? shd[1].toUpperCase() : "", fg: color ? color[1].toUpperCase() : "" });
      }
      const xmlDoc = new DOMParser().parseFromString(xml, "application/xml");
      const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
      const bodyEl = xmlDoc.getElementsByTagNameNS(ns, "body")[0];
      const tableText = (tbl) => [...tbl.getElementsByTagNameNS(ns, "t")].map((t) => t.textContent).join(" ");
      const minFont = (tbl) => {
        const sizes = [];
        for (const r of tbl.getElementsByTagNameNS(ns, "r")) {
          const text = [...r.getElementsByTagNameNS(ns, "t")].map((t) => t.textContent).join("").trim();
          if (!text) continue;
          const sz = r.getElementsByTagNameNS(ns, "sz")[0];
          sizes.push(sz ? Number(sz.getAttributeNS(ns, "val")) : 0);
        }
        return sizes.length ? Math.min(...sizes) : 0;
      };
      const sections = [];
      let current = { tables: [], orient: "portrait" };
      for (const child of [...bodyEl.children]) {
        if (child.localName === "tbl") current.tables.push({ text: tableText(child), rows: child.getElementsByTagNameNS(ns, "tr").length, minFont: minFont(child), node: child });
        const isBreak = child.localName === "p" && child.getElementsByTagNameNS(ns, "sectPr").length > 0;
        if (isBreak) {
          const sect = child.getElementsByTagNameNS(ns, "sectPr")[0];
          const pg = sect.getElementsByTagNameNS(ns, "pgSz")[0];
          current.orient = pg ? (pg.getAttributeNS(ns, "orient") || "portrait") : "portrait";
          sections.push(current);
          current = { tables: [], orient: "portrait" };
        }
      }
      const bodySect = [...bodyEl.children].find((c) => c.localName === "sectPr");
      if (bodySect) {
        const pg = bodySect.getElementsByTagNameNS(ns, "pgSz")[0];
        current.orient = pg ? (pg.getAttributeNS(ns, "orient") || "portrait") : "portrait";
      }
      if (current.tables.length || sections.length) sections.push(current);
      const scorecardSection = sections.findIndex((s) => s.tables.some((t) => /LAST MONTH -/i.test(t.text) && /THIS MONTH -/i.test(t.text) && !/OPPORTUNITIES LAST MONTH/i.test(t.text)));
      const coachingSection = sections.findIndex((s) => s.tables.some((t) => /OPPORTUNITIES LAST MONTH/i.test(t.text)));
      const scorecardTable = sections[scorecardSection]?.tables.find((t) => /LAST MONTH -/i.test(t.text) && /THIS MONTH -/i.test(t.text));
      const coachingTable = sections[coachingSection]?.tables.find((t) => /OPPORTUNITIES LAST MONTH/i.test(t.text));
      const bodyText = [...bodyEl.getElementsByTagNameNS(ns, "t")].map((t) => t.textContent).join(" ");
      const reportSection = (needle) => sections.findIndex((s) => s.tables.some((t) => t.text.toUpperCase().includes(needle)));
      const scorecardRows = scorecardTable?.node ? [...scorecardTable.node.getElementsByTagNameNS(ns, "tr")] : [];
      const runText = (run) => [...run.getElementsByTagNameNS(ns, "t")].map((node) => node.textContent).join("");
      const runSize = (run) => { const sz = run.getElementsByTagNameNS(ns, "sz")[0]; return sz ? Number(sz.getAttributeNS(ns, "val")) : 0; };
      const headerRows = [scorecardRows[1], scorecardRows[4]].filter(Boolean);
      const dataRows = [scorecardRows[2], scorecardRows[5]].filter(Boolean);
      const headerRuns = headerRows.flatMap((row) => [...row.getElementsByTagNameNS(ns, "r")].filter((run) => runText(run).trim()));
      const headerSizes = headerRuns.map(runSize);
      const paragraphAligns = (row) => row ? [...row.getElementsByTagNameNS(ns, "p")].map((para) => {
        const jc = para.getElementsByTagNameNS(ns, "jc")[0];
        return jc ? jc.getAttributeNS(ns, "val") : "";
      }) : [];
      const headerVAligns = headerRows.flatMap((row) => [...row.getElementsByTagNameNS(ns, "tc")].map((tc) => {
        const va = tc.getElementsByTagNameNS(ns, "vAlign")[0];
        return va ? va.getAttributeNS(ns, "val") : "";
      }));
      const arrowSizes = dataRows.flatMap((row) => [...row.getElementsByTagNameNS(ns, "r")]
        .filter((run) => /^[▲▼►]$/.test(runText(run).trim()))
        .map(runSize));
      const runColor = (run) => { const c = run.getElementsByTagNameNS(ns, "color")[0]; return c ? String(c.getAttributeNS(ns, "val") || "").toUpperCase() : ""; };
      const bannerRows = [scorecardRows[0], scorecardRows[3]].filter(Boolean);
      const scorecardBanners = bannerRows.map((row) => {
        const tc = row.getElementsByTagNameNS(ns, "tc")[0];
        const grid = tc ? tc.getElementsByTagNameNS(ns, "gridSpan")[0] : null;
        const runs = [...row.getElementsByTagNameNS(ns, "r")].filter((run) => runText(run).trim());
        return { text: runs.map(runText).join("").trim(), color: runs.length ? runColor(runs[0]) : "", span: grid ? Number(grid.getAttributeNS(ns, "val")) : 0 };
      });
      const kpiCellTexts = dataRows.flatMap((row) => [...row.getElementsByTagNameNS(ns, "tc")].map((tc) => [...tc.getElementsByTagNameNS(ns, "r")].map(runText).join("").replace(/\s+/g, " ").trim()));
      const kpiRatingRuns = dataRows.flatMap((row) => [...row.getElementsByTagNameNS(ns, "r")]
        .filter((run) => /^\((EE|ME|BE)\)$/.test(runText(run).trim()))
        .map((run) => ({ text: runText(run).trim(), color: runColor(run), size: runSize(run) })));
      return {
        pills,
        pillMinSize,
        sectionOrients: sections.map((s) => s.orient),
        sectionTableCounts: sections.map((s) => s.tables.length),
        scorecardSection,
        coachingSection,
        bodyText,
        loginReportSection: reportSection("SCHEDULED SHIFT"),
        avayaReportSection: reportSection("ACD CALLS"),
        reportTableCounts: sections.map((s) => s.tables.filter((t) => /SCHEDULED SHIFT|ACD CALLS/.test(t.text.toUpperCase())).length),
        scorecardMinFont: scorecardTable ? scorecardTable.minFont : 0,
        scorecardHeaderSizes: headerSizes,
        scorecardHeaderAligns: headerRows.flatMap((row) => paragraphAligns(row)),
        scorecardHeaderVAligns: headerVAligns,
        scorecardDataAligns: dataRows.flatMap((row) => paragraphAligns(row)),
        scorecardArrowSizes: arrowSizes,
        scorecardBanners,
        kpiCellTexts,
        kpiRatingRuns,
        coachingMinFont: coachingTable ? coachingTable.minFont : 0,
      };
    });

    const expected = {
      EE: { bg: "176B3A", fg: "E8F7EE" },
      ME: { bg: "F2C96B", fg: "4A3500" },
      BE: { bg: "A83232", fg: "FFFFFF" },
    };
    expect(previewPills.length).toBe(2);
    for (const pill of previewPills) {
      expect(pill.bg, `${pill.text} preview background`).toBe(expected[pill.text].bg);
      expect(pill.fg, `${pill.text} preview text color`).toBe(expected[pill.text].fg);
    }
    // Every DOCX rating run is a shaded pill, and the list matches the preview in order and color.
    expect(docx.pills.length).toBe(previewPills.length);
    for (const pill of docx.pills) {
      expect(pill.bg, `${pill.text} DOCX fill`).toBe(expected[pill.text].bg);
      expect(pill.fg, `${pill.text} DOCX text color`).toBe(expected[pill.text].fg);
    }
    expect(docx.pills).toEqual(previewPills);
    // The Word document matches the reference form: headings, statement, signatures and arrows.
    ["SUMMARY OF EXPECTATIONS", "OPPORTUNITIES LAST MONTH", "OPPORTUNITIES THIS MONTH", "ONGOING OPPORTUNITIES", "SMART ACTION PLAN", "BEST PRACTICES & TIPS", "EOM EMPLOYEE VOICE / COMMITMENT", "OVERALL RATING", "ATTENDANCE RATING", "STATEMENT OF UNDERSTANDING"].forEach((heading) => {
      expect(docx.bodyText.toUpperCase(), heading).toContain(heading);
    });
    expect(docx.bodyText).toContain("I understand this is not corrective action; this is an overview of my monthly performance based on set expectations. I agree to work with management to improve on any performance opportunities using the outlined action plan in this document.");
    expect(docx.bodyText).toContain("WB Mason | Daytona One on One / End of Month Document");
    ["Employee Signature", "Manager Signature", "Witness Signature", "Review Period", "Manager/Supervisor"].forEach((label) => {
      expect(docx.bodyText).toContain(label);
    });
    // The review stays together in one portrait flow; each Dataverse report starts on its own landscape page.
    expect(docx.sectionOrients).toEqual(["portrait", "landscape", "landscape"]);
    expect(docx.scorecardSection).toBe(0);
    expect(docx.coachingSection).toBe(0);
    expect(docx.loginReportSection).toBe(1);
    expect(docx.avayaReportSection).toBe(2);
    expect(docx.reportTableCounts).toEqual([0, 1, 1]);
    expect(docx.scorecardMinFont).toBeGreaterThanOrEqual(13);
    expect(docx.scorecardHeaderSizes.length).toBe(20);
    expect(Math.min(...docx.scorecardHeaderSizes)).toBeGreaterThanOrEqual(17);
    expect(docx.scorecardHeaderAligns.length).toBe(20);
    expect(docx.scorecardHeaderAligns.every((value) => value === "center")).toBe(true);
    expect(docx.scorecardHeaderVAligns.length).toBe(20);
    expect(docx.scorecardHeaderVAligns.every((value) => value === "center")).toBe(true);
    expect(docx.scorecardDataAligns.length).toBe(20);
    expect(docx.scorecardDataAligns.every((value) => value === "center")).toBe(true);
    expect(docx.scorecardArrowSizes.length).toBe(4);
    expect(Math.min(...docx.scorecardArrowSizes)).toBeGreaterThanOrEqual(26);
    // White-on-navy header rows repeat for each period, and the red banner spans every KPI column.
    expect(previewKpi.headerCounts[0]).toBe(10);
    expect(docx.scorecardBanners.length).toBe(2);
    expect(docx.scorecardBanners[0].text).toMatch(/^Last month - [A-Z][a-z]+ \d{4}$/);
    expect(docx.scorecardBanners[1].text).toMatch(/^This month - [A-Z][a-z]+ \d{4}$/);
    docx.scorecardBanners.forEach((banner) => {
      expect(banner.color).toBe("9C0006");
      expect(banner.span).toBe(10);
    });
    expect(docx.kpiCellTexts.length).toBe(20);
    docx.kpiCellTexts.forEach((value) => expect(value).not.toBe(""));
    expect(docx.kpiCellTexts.filter((value) => /\((EE|ME|BE)\)$/.test(value)).length).toBe(4);
    docx.kpiCellTexts.filter((value) => /\((EE|ME|BE)\)$/.test(value)).forEach((value) => {
      expect(value).toMatch(/^(.*?)\s*[▲▼►]\s*\((EE|ME|BE)\)$/);
    });
    expect(docx.kpiRatingRuns.length).toBe(4);
    docx.kpiRatingRuns.forEach((run) => {
      expect(run.color).toBe(kpiColor[run.text.replace(/[()]/g, "")]);
    });
    expect(docx.coachingMinFont).toBeGreaterThanOrEqual(16);
    expect(docx.pillMinSize).toBeGreaterThanOrEqual(16);
    expect(errors).toEqual([]);
  });

  test("Portal exposes a native main landmark", async ({ page }) => {
    await stubNetwork(page);
    await gotoPortal(page);
    const info = await page.evaluate(() => {
      const main = document.getElementById("main-app");
      return {
        mains: document.querySelectorAll("main, [role='main']").length,
        tag: main?.tagName || "",
        role: main?.getAttribute("role") || "",
        label: main?.getAttribute("aria-label") || "",
        hasReview: Boolean(main?.querySelector("#review-type")),
      };
    });
    expect(info).toEqual({ mains: 1, tag: "MAIN", role: "main", label: "Performance review workspace", hasReview: true });
  });

  test("Step 3 exposes the labelled main landmark and a logical heading order", async ({ page }) => {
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
    }), { timeout: 8000 }).toBe(1);

    // One main landmark, named, and it wraps Step 3.
    const main = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll("main, [role='main']")];
      const node = nodes[0];
      return {
        count: nodes.length,
        tag: node?.tagName || "",
        label: node?.getAttribute("aria-label") || "",
        wrapsStep3: Boolean(node?.querySelector("#panel-3")),
      };
    });
    expect(main).toEqual({ count: 1, tag: "MAIN", label: "Performance review workspace", wrapsStep3: true });
    await expect(page.getByRole("main", { name: "Performance review workspace" })).toHaveCount(1);

    // Step 3: the portal title is the only H1, the document title is H2, and no level is skipped.
    const titleTag = await page.evaluate(() => document.querySelector("#page3-actual-review-document .prd-title")?.tagName || "");
    expect(titleTag).toBe("H2");
    const headings = await page.evaluate(() => [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")]
      .filter((h) => h.getClientRects().length && getComputedStyle(h).visibility !== "hidden" && !h.closest("[hidden],[inert]"))
      .map((h) => ({ level: Number(h.tagName.slice(1)), text: (h.textContent || "").trim().replace(/\s+/g, " ").slice(0, 50) })));
    expect(headings.filter((h) => h.level === 1)).toHaveLength(1);
    const skips = [];
    for (let i = 1; i < headings.length; i += 1) {
      if (headings[i].level - headings[i - 1].level > 1) skips.push(`${headings[i - 1].text} (H${headings[i - 1].level}) -> ${headings[i].text} (H${headings[i].level})`);
    }
    expect(skips).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("Saved draft resumes automatically after reload", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await gotoPortal(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await ensurePeriodAndDate(page);
    await page.locator("#employee-id").fill("RESUME-42");
    await page.waitForTimeout(300);
    await page.locator("#btn-save-draft-v525").click();
    await expect.poll(() => page.evaluate(() => Object.keys(window.ReviewDraftsV525?.list() || {}).length), { timeout: 5000 }).toBe(1);

    await page.reload({ waitUntil: "load" });
    await waitDocumentLoaded(page);
    await revealAll(page);
    await expect.poll(() => page.evaluate(() => document.getElementById("employee-id")?.value || ""), { timeout: 12000 }).toBe("RESUME-42");
    expect(await page.evaluate(() => document.documentElement.dataset.activeWorkflowPage)).toBe("2");
    expect(await page.evaluate(() => /Resumed /.test(document.querySelector("#review-draft-toast-v525")?.textContent || ""))).toBe(true);
    expect(errors).toEqual([]);
  });

  test("Mobile Tools stays clear and hosts Start Over", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await openPanel2(page);
    await revealAll(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);

    const layout = await page.evaluate(() => {
      const tools = document.querySelector("#v85-tools .v85-tools-button");
      const header = document.querySelector("header.flat-header-v5");
      const tr = tools.getBoundingClientRect();
      const hr = header.getBoundingClientRect();
      const hits = [];
      for (const el of document.querySelectorAll("#panel-2 label, #panel-2 input, #panel-2 select, #panel-2 button, #panel-2 p, #panel-2 h2, #panel-2 span")) {
        if (el.closest("#v85-tools")) continue;
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden" || r.width < 5 || r.height < 5) continue;
        const ox = Math.min(tr.right, r.right) - Math.max(tr.left, r.left);
        const oy = Math.min(tr.bottom, r.bottom) - Math.max(tr.top, r.top);
        if (ox > 4 && oy > 4) hits.push(el.id || el.textContent.trim().slice(0, 30));
      }
      return {
        inHeaderBand: tr.top >= 0 && tr.bottom <= hr.bottom + 1 && tr.right <= window.innerWidth + 1,
        overlaps: hits.slice(0, 5),
      };
    });
    expect(layout.inHeaderBand).toBe(true);
    expect(layout.overlaps).toEqual([]);

    await page.locator("#v85-tools .v85-tools-button").click();
    await expect.poll(() => page.evaluate(() => {
      const menu = document.querySelector("#v85-tools .v85-tools-menu");
      const start = document.getElementById("ultra-start-over");
      if (!menu || !menu.getClientRects().length || !start || !start.getClientRects().length) return null;
      const mr = menu.getBoundingClientRect();
      const sr = start.getBoundingClientRect();
      return {
        menuInViewport: mr.top >= 0 && mr.left >= 0 && mr.bottom <= window.innerHeight + 1 && mr.right <= window.innerWidth + 1,
        startInMenu: menu.contains(start),
        startLabel: start.textContent.trim(),
        startHeight: Math.round(sr.height),
      };
    }), { timeout: 5000 }).toEqual({ menuInViewport: true, startInMenu: true, startLabel: "Start Over", startHeight: 44 });

    let message = "";
    page.once("dialog", (dialog) => { message = dialog.message(); dialog.accept(); });
    const reloaded = page.waitForEvent("load", { timeout: 15000 }).catch(() => null);
    await page.locator("#ultra-start-over").click();
    await reloaded;
    expect(message).toContain("Clear this review and start over?");
    expect(await page.evaluate(() => document.getElementById("employee-id")?.value || "")).toBe("");
    expect(errors).toEqual([]);
  });

  test("Help control explains portal terms and header wording avoids Flow jargon", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await gotoPortal(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await ensurePeriodAndDate(page);

    const headerText = await page.evaluate(() => document.querySelector("header.flat-header-v5")?.innerText.replace(/\s+/g, " ") || "");
    expect(headerText).not.toMatch(/\bFlow\b/);
    expect(headerText).toContain("Metrics: Waiting for sign-in");

    const helpButton = page.locator("#btn-portal-help");
    await expect(helpButton).toBeVisible();
    await helpButton.click();
    await expect.poll(() => page.evaluate(() => document.getElementById("portal-help-dialog")?.open)).toBe(true);
    const helpText = await page.evaluate(() => document.getElementById("portal-help-dialog")?.innerText.replace(/\s+/g, " ") || "");
    expect(helpText).toContain("Help");
    for (const term of ["Auth", "Metrics", "Archive", "Saved in this browser", "Dataverse", "EE / ME / BE"]) {
      expect(helpText, `help should explain ${term}`).toContain(term);
    }
    expect(helpText).not.toMatch(/\bFlow\b/);
    await page.keyboard.press("Escape");
    await expect.poll(() => page.evaluate(() => document.getElementById("portal-help-dialog")?.open)).toBe(false);
    expect(await page.evaluate(() => document.activeElement?.id || "")).toBe("btn-portal-help");

    // Step 2 uses plain wording instead of "Flow".
    await page.evaluate(() => window.goToPanel2());
    await page.waitForFunction(() => document.querySelectorAll("tr[data-column-key]").length >= 5, null, { timeout: 45000 });
    await revealPanel2(page);
    await page.waitForTimeout(1600);
    const source = await page.evaluate(() => document.getElementById("page2-sbs-source")?.textContent || "");
    expect(source).not.toMatch(/\bFlow\b/);
    expect(errors).toEqual([]);
  });

  test("Empty KPI table shows a message and recovery actions", async ({ page }) => {
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);

    for (let i = 0; i < 25; i += 1) {
      const removed = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll("#panel-2 #page2-sbs-grid .sbs-remove-row")].filter((b) => b.getClientRects().length);
        if (!buttons.length) return false;
        buttons[0].click();
        return true;
      });
      if (!removed) break;
      await page.waitForTimeout(60);
    }
    await expect.poll(() => page.evaluate(() => {
      const empty = document.querySelector("#panel-2 #page2-sbs-grid .ultra-empty-v526");
      return empty && empty.getClientRects().length ? empty.innerText.replace(/\s+/g, " ").trim() : "";
    }), { timeout: 6000 }).toContain("No KPI rows are shown");
    const emptyInfo = await page.evaluate(() => {
      const empty = document.querySelector("#panel-2 #page2-sbs-grid .ultra-empty-v526");
      const status = empty?.querySelector(".kpi-empty-state-v533");
      return {
        text: empty?.innerText.replace(/\s+/g, " ").trim() || "",
        role: status?.getAttribute("role") || "",
        rows: [...document.querySelectorAll("#panel-2 #page2-sbs-grid tbody tr[data-column-key], #panel-2 #page2-sbs-grid tbody tr[data-manual-kpi='true']")].filter((r) => r.getClientRects().length).length,
      };
    });
    expect(emptyInfo.text).toContain("No KPI rows are shown");
    expect(emptyInfo.text).toContain("Reset KPI rows");
    expect(emptyInfo.text).toContain("Add KPI Manually");
    expect(emptyInfo.role).toBe("status");
    expect(emptyInfo.rows).toBe(0);

    page.once("dialog", (dialog) => dialog.accept());
    await clickControl(page, "#sbs-restore-rows");
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#panel-2 #page2-sbs-grid tbody tr[data-column-key], #panel-2 #page2-sbs-grid tbody tr[data-manual-kpi='true']")].filter((r) => r.getClientRects().length).length), { timeout: 15000 }).toBeGreaterThanOrEqual(5);
    expect(await page.evaluate(() => Boolean(document.querySelector("#panel-2 #page2-sbs-grid .ultra-empty-v526")))).toBe(false);
    expect(errors).toEqual([]);
  });

  test("KPI field names match the Last Month and This Month headers", async ({ page }) => {
    await stubNetwork(page);
    await openPanel2(page);
    await revealAll(page);
    await expect.poll(() => page.evaluate(() => {
      const row = [...document.querySelectorAll("#panel-2 #page2-sbs-grid tbody tr[data-column-key]")].find((tr) => tr.getClientRects().length);
      const label = row?.querySelector(".sbs-kpi-label-input")?.value || "";
      const name = (sel) => row?.querySelector(sel)?.getAttribute("aria-label") || "";
      return Boolean(label)
        && name(".sbs-parsed-value-input") === `Last Month value for ${label}`
        && name(".sbs-current-value") === `This Month value for ${label}`
        && name(".sbs-parsed-rating") === `Last Month rating for ${label}`
        && name(".sbs-current-rating") === `This Month rating for ${label}`;
    }), { timeout: 8000 }).toBe(true);
    const info = await page.evaluate(() => {
      const grid = document.querySelector("#panel-2 #page2-sbs-grid");
      const headers = [...grid.querySelectorAll("thead th")].map((th) => th.textContent.replace(/\s+/g, " ").trim());
      const row = [...grid.querySelectorAll("tbody tr[data-column-key]")].find((tr) => tr.getClientRects().length);
      const label = row?.querySelector(".sbs-kpi-label-input")?.value || "";
      const name = (sel) => row?.querySelector(sel)?.getAttribute("aria-label") || "";
      return {
        headers,
        label,
        lastMonthValue: name(".sbs-parsed-value-input"),
        thisMonthValue: name(".sbs-current-value"),
        lastMonthRating: name(".sbs-parsed-rating"),
        thisMonthRating: name(".sbs-current-rating"),
        placeholders: ["Last Month value", "This Month value"],
      };
    });
    expect(info.headers).toEqual(["KPI / Measure", "Last Month", "Last Month's Rating", "This Month", "This Month's Rating", "Remove"]);
    expect(info.label).not.toBe("");
    expect(info.lastMonthValue).toBe(`Last Month value for ${info.label}`);
    expect(info.thisMonthValue).toBe(`This Month value for ${info.label}`);
    expect(info.lastMonthRating).toBe(`Last Month rating for ${info.label}`);
    expect(info.thisMonthRating).toBe(`This Month rating for ${info.label}`);
    expect(await page.locator("#panel-2 #page2-sbs-grid tbody tr[data-column-key] .sbs-parsed-value-input").first().getAttribute("placeholder")).toBe(info.placeholders[0]);
    expect(await page.locator("#panel-2 #page2-sbs-grid tbody tr[data-column-key] .sbs-current-value").first().getAttribute("placeholder")).toBe(info.placeholders[1]);
  });

  test("DOCX KPI parser preserves KPI name line breaks and ignores NA dropdown columns", async ({ page }) => {
    await stubNetwork(page);
    await gotoPortal(page);
    const result = await page.evaluate(() => {
      const headers = [
        "Projects/Opps Assigned", "Projects/Opps Completed", "NA", "Oldest Project Date", "Accuracy/Revisions",
        "Availability Per Shift\nTotal Working Days/Days Worked/ Occurrences for the month",
        "AUX Issues for the Month", "Average Break - 30 Minutes", "Average Lunch - 60 Minutes", "Average Personal ≤ 10 Minutes"
      ];
      const values = ["↑ 24", "↑ 0%", "N/A", "ME", "↑ 0", "21/17/2", "→ 11", "→ 08:49", "→ 53:49", "↑ 00:00"];
      const headerHtml = headers.map((header) => `<td>${header.split("\n").map((line) => `<p>${line}</p>`).join("")}</td>`).join("");
      const valueHtml = values.map((value, index) => index === 2
        ? `<td><select><option>N/A</option><option>Choose an item.</option></select></td>`
        : `<td><p>${value}</p></td>`).join("");
      const html = `<html><body><table><tbody>
        <tr><td colspan="10"><p>Last month - Sep 2026</p></td></tr>
        <tr>${headerHtml}</tr>
        <tr>${valueHtml}</tr>
        <tr><td colspan="10"><p>This month - Oct 2026</p></td></tr>
        <tr>${headerHtml}</tr>
        <tr>${valueHtml}</tr>
      </tbody></table></body></html>`;
      const rawText = [
        "Last month - Sep 2026",
        ...headers.flatMap((header) => header.split("\n")),
        ...values,
        "This month - Oct 2026",
        ...headers.flatMap((header) => header.split("\n")),
        ...values,
        "Opportunities Last Month: Sep."
      ].join("\n");
      const mergedRaw = rawText.replace("Availability Per Shift\nTotal Working Days/Days Worked/ Occurrences for the month", "Availability Per Shift Total Working Days/Days Worked/ Occurrences for the month");
      const table = window.extractDocxKpiTablesV525(html);
      const tableSnap = window.parseLastMonthMetrics("Last month - Sep 2026\nThis month - Oct 2026", "EOM_TestUser_Oct2026.docx", table);
      const rawSnap = window.parseLastMonthMetrics(rawText, "EOM_TestUser_Oct2026.docx");
      const mergedSnap = window.parseLastMonthMetrics(mergedRaw, "EOM_TestUser_Oct2026.docx");
      return {
        table,
        tableMetrics: tableSnap.metrics,
        rawMetrics: rawSnap.metrics,
        mergedMetrics: mergedSnap.metrics,
        tableSource: tableSnap.parserAudit.source,
      };
    });
    const multilineKey = "Availability Per Shift\nTotal Working Days/Days Worked/ Occurrences for the month";
    for (const metrics of [result.tableMetrics, result.rawMetrics, result.mergedMetrics]) {
      expect(Object.keys(metrics)).toHaveLength(9);
      expect(metrics[multilineKey]).toBe("21 / 17 / 2");
      expect(metrics["Projects/Opps Assigned"]).toBe("24");
      expect(metrics["Projects/Opps Completed"]).toBe("0%");
      expect(metrics["Oldest Project Date"]).toBe("ME");
      expect(metrics["Accuracy/Revisions"]).toBe("0");
      expect(metrics["AUX Issues for the Month"]).toBe("11");
      expect(metrics["Average Break"]).toBe("08:49");
      expect(metrics["Average Lunch"]).toBe("53:49");
      expect(metrics["Average Personal"]).toBe("00:00");
      expect(Object.keys(metrics).some((key) => /call notes lines entered/i.test(key))).toBe(false);
      expect(Object.keys(metrics).some((key) => /^n\/?a$/i.test(key))).toBe(false);
      expect(Object.values(metrics).some((value) => /02:00/.test(value))).toBe(false);
    }
    expect(result.table.source).toBe("docx-table");
    expect(result.tableMetrics).toEqual(result.rawMetrics);
    expect(result.tableMetrics).toEqual(result.mergedMetrics);
    expect(result.tableSource).toBe("docx-table");
  });

  test("PDF KPI parser uses the header grid when value columns are blank", async ({ page }) => {
    await stubNetwork(page);
    await gotoPortal(page);
    const result = await page.evaluate(async () => {
      const header = [
        { str: "Projects/O", x: 63.8, y: 0, w: 53.1 }, { str: "pps", x: 81.8, y: 14.6, w: 17.5 }, { str: "Assigned", x: 68.7, y: 29.2, w: 44.3 },
        { str: "Projects/O", x: 137.7, y: 0, w: 53.1 }, { str: "pps", x: 155.7, y: 14.6, w: 17.5 }, { str: "Completed", x: 137.3, y: 29.2, w: 54.4 },
        { str: "NA", x: 231.9, y: 14.6, w: 15.1 },
        { str: "Oldest", x: 297.9, y: 0, w: 32.6 }, { str: "Project", x: 296.4, y: 14.6, w: 34.9 }, { str: "Date", x: 302.4, y: 29.2, w: 23.7 },
        { str: "Accuracy/R", x: 360.1, y: 7.1, w: 56.2 }, { str: "evisions", x: 368.4, y: 22.1, w: 40 },
        { str: "Availability Per Shift", x: 445.3, y: -3.4, w: 88.3 }, { str: "Total Working Days/Days", x: 434.4, y: 9.4, w: 110.2 },
        { str: "Worked/", x: 434.4, y: 22.5, w: 39 }, { str: "Occurrences for", x: 475.7, y: 22.5, w: 68.9 }, { str: "the month", x: 466.7, y: 35.2, w: 46.1 },
        { str: "AUX", x: 563.1, y: 0, w: 21.6 }, { str: "Issues", x: 587.5, y: 0, w: 30.2 }, { str: "for the", x: 573.6, y: 14.6, w: 33.4 }, { str: "Month", x: 573.6, y: 29.2, w: 33.8 },
        { str: "Average", x: 644.1, y: 0, w: 40.5 }, { str: "Break", x: 639.6, y: 14.6, w: 28.6 }, { str: "-", x: 670.8, y: 14.6, w: 3.7 }, { str: "30", x: 677.2, y: 14.6, w: 12.1 }, { str: "Minutes", x: 643.8, y: 29.2, w: 41.1 },
        { str: "Average", x: 718.4, y: 0, w: 40.5 }, { str: "Lunch", x: 713.5, y: 14.6, w: 29.3 }, { str: "-", x: 745.4, y: 14.6, w: 3.7 }, { str: "6", x: 751.8, y: 14.6, w: 6.1 }, { str: "0", x: 757.8, y: 14.6, w: 6.1 }, { str: "Minutes", x: 718, y: 29.2, w: 41.1 },
        { str: "Average", x: 799.8, y: 0, w: 40.5 }, { str: "Personal ≤ 10", x: 787.1, y: 14.6, w: 66.4 }, { str: "Minutes", x: 799.5, y: 29.2, w: 41.1 }
      ];
      const lastValues = [
        [{ str: "↑", x: 68, w: 10.9 }, { str: "24", x: 81.7, w: 12.1 }], [{ str: "↑", x: 142, w: 10.9 }, { str: "0%", x: 155.7, w: 13.5 }],
        [{ str: "N/A", x: 229.2, w: 20.4 }], [{ str: "ME", x: 305.7, w: 16.4 }], [{ str: "↑", x: 378.5, w: 10.9 }, { str: "0", x: 392, w: 6.1 }],
        [{ str: "21/17/2", x: 469.3, w: 40.5 }], [{ str: "→", x: 563, w: 10.9 }, { str: "11", x: 576.5, w: 12.1 }],
        [{ str: "→", x: 643.8, w: 10.9 }, { str: "08:49", x: 657.3, w: 27.4 }], [{ str: "→", x: 718, w: 10.9 }, { str: "53:49", x: 731.5, w: 27.4 }], [{ str: "↑", x: 799.5, w: 10.9 }, { str: "00:00", x: 813, w: 27.4 }]
      ];
      const thisValues = [
        [], [], [{ str: "N/A", x: 229.2, w: 20.4 }], [{ str: "ME", x: 305.7, w: 16.4 }], [{ str: "↑", x: 378.5, w: 10.9 }, { str: "0", x: 392, w: 6.1 }],
        [{ str: "23/23/0", x: 469.3, w: 40.5 }], [], [{ str: "→", x: 643.8, w: 10.9 }, { str: "00:04", x: 657.3, w: 27.4 }],
        [{ str: "→", x: 718, w: 10.9 }, { str: "00:53", x: 731.5, w: 27.4 }], [{ str: "↑", x: 799.5, w: 10.9 }, { str: "00:00", x: 813, w: 27.4 }]
      ];
      const buildPeriod = (marker, markerY, baseY, valueY, values) => {
        const items = [{ str: marker, x: 60, y: markerY, w: 160 }];
        header.forEach((item) => items.push({ ...item, y: baseY + item.y }));
        values.forEach((cells) => cells.forEach((item) => items.push({ ...item, y: valueY })));
        return items;
      };
      const rawItems = [
        ...buildPeriod("Last month - Sep 2026", 300, 330, 381.7, lastValues),
        ...buildPeriod("This month - Oct 2026", 405, 430, 481.7, thisValues)
      ];
      const fakePdf = {
        numPages: 1,
        getPage: async () => ({
          getViewport: () => ({ scale: 1.5, transform: [1, 0, 0, 1, 0, 0] }),
          getTextContent: async () => ({
            items: rawItems.map((item) => ({ str: item.str, transform: [1, 0, 0, 1, item.x, item.y + 7], width: item.w / 1.5 }))
          })
        })
      };
      const originalPdfjs = window.pdfjsLib;
      window.pdfjsLib = { Util: { transform: (_viewport, itemTransform) => itemTransform }, GlobalWorkerOptions: {} };
      try {
        const parsed = await window.extractPdfTableCells(fakePdf);
        return {
          text: parsed.text,
          periods: parsed.periods,
          selected: window.__lastCellParseResult?.selectedThisMonthTable || null
        };
      } finally {
        window.pdfjsLib = originalPdfjs;
      }
    });
    const multilineLabel = "Availability Per Shift\nTotal Working Days/Days Worked/ Occurrences for the month";
    const expectedLabels = [
      "Projects/Opps Assigned", "Projects/Opps Completed", "Oldest Project Date", "Accuracy/Revisions", multilineLabel,
      "AUX Issues for the Month", "Average Break - 30 Minutes", "Average Lunch - 60 Minutes", "Average Personal ≤ 10 Minutes"
    ];
    expect(result.periods).toHaveLength(2);
    const last = result.periods.find((period) => /^last month/i.test(period.heading));
    const current = result.periods.find((period) => /^this month/i.test(period.heading));
    expect(last.pairs.map((pair) => pair.label)).toEqual(expectedLabels);
    expect(last.pairs.map((pair) => pair.value)).toEqual(["↑ 24", "↑ 0%", "ME", "↑ 0", "21/17/2", "→ 11", "→ 08:49", "→ 53:49", "↑ 00:00"]);
    expect(current.pairs.map((pair) => pair.label)).toEqual(expectedLabels);
    expect(current.pairs.map((pair) => pair.value)).toEqual(["", "", "ME", "↑ 0", "23/23/0", "", "→ 00:04", "→ 00:53", "↑ 00:00"]);
    expect(current.pairs.some((pair) => /^n\/?a$/i.test(pair.label))).toBe(false);
    expect(result.selected?.heading).toBe("This month - Oct 2026");
    expect(result.selected?.pairs.map((pair) => pair.label)).toEqual(expectedLabels);
    expect(result.selected?.pairs.map((pair) => pair.value)).toEqual(["", "", "ME", "↑ 0", "23/23/0", "", "→ 00:04", "→ 00:53", "↑ 00:00"]);
  });

  test("Parsed multiline KPI names keep line breaks in Step 2, Page 3 and the DOCX", async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    trackErrors(page, errors);
    await stubNetwork(page);
    const s = await staging();
    await gotoPortal(page);
    await page.evaluate(s.SETUP);
    await revealAll(page);
    await ensurePeriodAndDate(page);
    await page.evaluate(() => {
      const tableHtml = `<table><tbody>
        <tr><td colspan="10"><p>Last month - Sep 2026</p></td></tr>
        <tr>
          <td><p>Projects/Opps Assigned</p></td><td><p>Projects/Opps Completed</p></td><td><p>NA</p></td><td><p>Oldest Project Date</p></td><td><p>Accuracy/Revisions</p></td>
          <td><p>Availability Per Shift</p><p>Total Working Days/Days Worked/ Occurrences for the month</p></td>
          <td><p>AUX Issues for the Month</p></td><td><p>Average Break - 30 Minutes</p></td><td><p>Average Lunch - 60 Minutes</p></td><td><p>Average Personal ≤ 10 Minutes</p></td>
        </tr>
        <tr><td><p>↑ 24</p></td><td><p>↑ 0%</p></td><td><p>N/A</p></td><td><p>ME</p></td><td><p>↑ 0</p></td><td><p>21/17/2</p></td><td><p>→ 11</p></td><td><p>→ 08:49</p></td><td><p>→ 53:49</p></td><td><p>↑ 00:00</p></td></tr>
      </tbody></table>`;
      const parsed = window.extractDocxKpiTablesV525(tableHtml);
      window.__lastCellParseResult = null;
      window.__kpiFlowHelperRows = [];
      window.__sideBySideLabelEdits?.clear?.();
      window.previousReviewSnapshot = { fileName: "EOM_TestUser_Oct2026.docx", previousPeriod: "Sep 2026", metrics: parsed.metrics };
      window.dispatchEvent(new CustomEvent("previous-review-parsed", { detail: window.previousReviewSnapshot }));
      window.__specPanel2EntryAt = performance.now();
      window.goToPanel2();
    });
    await page.waitForFunction(() => document.querySelectorAll("tr[data-column-key]").length >= 5, null, { timeout: 45000 });
    await revealPanel2(page);
    await page.waitForFunction(() => window.__productionFixesReadyV530 === true, null, { timeout: 15000 });
    await waitForPortalIdle(page);

    await expect.poll(() => page.evaluate(() => {
      const row = [...document.querySelectorAll("#page2-sbs-grid tbody tr[data-column-key]")].find((tr) => /availability/i.test(tr.querySelector(".sbs-kpi-label-input")?.value || ""));
      return row?.querySelector("td.sbs-kpi-label")?.classList.contains("kpi-label-long-v532") || false;
    }), { timeout: 10000 }).toBe(true);
    const step2 = await page.evaluate(() => {
      const rows = [...document.querySelectorAll("#page2-sbs-grid tbody tr[data-column-key]")];
      const row = rows.find((tr) => /availability/i.test(tr.querySelector(".sbs-kpi-label-input")?.value || ""));
      const input = row?.querySelector(".sbs-kpi-label-input");
      const cell = row?.querySelector("td.sbs-kpi-label");
      return {
        labels: rows.map((tr) => tr.querySelector(".sbs-kpi-label-input")?.value || ""),
        inputValue: input?.value || "",
        multiline: input?.dataset.kpiMultilineLabel || "",
        previous: row?.querySelector(".sbs-parsed-value-input")?.value || "",
        overlayLabel: cell?.getAttribute("data-kpi-fullname-v532") || "",
        overlayWhiteSpace: cell ? getComputedStyle(cell, "::before").whiteSpace : "",
      };
    });
    expect(step2.multiline).toMatch(/^Availability Per Shift\nTotal Working Days\s*\/\s*Days Worked\s*\/\s*Occurrences for the month$/);
    expect(step2.inputValue).not.toContain("\n");
    expect(step2.inputValue).toContain("Availability Per Shift");
    expect(step2.previous).toBe("21 / 17 / 2");
    expect(step2.overlayLabel).toMatch(/Availability Per Shift\nTotal Working Days/);
    expect(step2.overlayWhiteSpace).toBe("pre-line");
    expect(step2.labels.some((label) => /call notes lines entered/i.test(label))).toBe(false);
    expect(step2.labels.some((label) => /^n\/?a$/i.test(label))).toBe(false);

    await page.locator("#eom-overall-rating").selectOption("meets");
    await page.locator("#eom-attendance-rating").selectOption("meets");
    await clickControl(page, "#btn-next-panel2");
    await expect.poll(() => page.evaluate(() => document.querySelectorAll("#page3-actual-review-document .prd-kpi-table").length), { timeout: 15000 }).toBe(1);
    await expect.poll(() => page.evaluate(() => {
      const row = [...document.querySelectorAll("#page3-connected-kpi-host tr[data-column-key]")].find((tr) => /availability/i.test(tr.querySelector(".sbs-kpi-label-input")?.value || ""));
      return row?.querySelector("td.sbs-kpi-label")?.classList.contains("kpi-label-long-v532") || false;
    }), { timeout: 10000 }).toBe(true);

    const step3 = await page.evaluate(() => {
      const doc = document.getElementById("page3-actual-review-document");
      const th = [...doc.querySelectorAll(".prd-kpi-head-row th")].find((el) => /Availability Per Shift/i.test(el.textContent || ""));
      const row = [...document.querySelectorAll("#page3-connected-kpi-host tr[data-column-key]")].find((tr) => /availability/i.test(tr.querySelector(".sbs-kpi-label-input")?.value || ""));
      const cell = row?.querySelector("td.sbs-kpi-label");
      return {
        headerText: th?.textContent || "",
        headerWhiteSpace: th ? getComputedStyle(th).whiteSpace : "",
        overlayLabel: cell?.getAttribute("data-kpi-fullname-v532") || "",
        hostMultiline: row?.querySelector(".sbs-kpi-label-input")?.dataset.kpiMultilineLabel || "",
        previous: row?.querySelector(".sbs-parsed-value-input")?.value || "",
      };
    });
    expect(step3.headerText).toMatch(/Availability Per Shift\nTotal Working Days/);
    expect(step3.headerWhiteSpace).toBe("pre-line");
    expect(step3.overlayLabel).toMatch(/Availability Per Shift\nTotal Working Days/);
    expect(step3.hostMultiline).toMatch(/Availability Per Shift\nTotal Working Days/);
    expect(step3.previous).toBe("21 / 17 / 2");

    const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
    await clickControl(page, "#btn-export-review-docx");
    await downloadPromise;
    await expect.poll(() => page.evaluate(() => window.__reviewDocxBlob instanceof Blob && window.__reviewDocxBlob.size > 0), { timeout: 30000 }).toBe(true);
    const docx = await page.evaluate(async () => {
      const blob = window.__reviewDocxBlob;
      const zip = await window.JSZip.loadAsync(blob);
      const file = zip.file("word/document.xml");
      const xml = file ? await file.async("string") : "";
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
      return [...doc.getElementsByTagNameNS(ns, "tc")]
        .filter((cell) => /AVAILABILITY PER SHIFT/i.test(cell.textContent || ""))
        .map((cell) => ({ text: cell.textContent || "", breaks: cell.getElementsByTagNameNS(ns, "br").length }));
    });
    expect(docx.length).toBeGreaterThanOrEqual(2);
    for (const cell of docx) {
      expect(cell.text).toMatch(/AVAILABILITY PER SHIFT/i);
      expect(cell.text).toMatch(/TOTAL WORKING DAYS/i);
      expect(cell.breaks).toBeGreaterThan(0);
    }
    expect(errors).toEqual([]);
  });

  test("Reduced motion removes transitions and animations", async ({ page }) => {
    await stubNetwork(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openPanel2(page);
    await revealAll(page);
    await page.waitForTimeout(500);
    const offenders = await page.evaluate(() => {
      const seconds = (value) => Math.max(...String(value || "0s").split(",").map((part) => {
        const text = part.trim();
        const number = parseFloat(text) || 0;
        return text.includes("ms") ? number / 1000 : number;
      }));
      const out = [];
      for (const el of document.body.querySelectorAll("*")) {
        const st = getComputedStyle(el);
        const td = seconds(st.transitionDuration);
        const ad = seconds(st.animationDuration);
        if (td > 0.005 || (st.animationName !== "none" && ad > 0.005)) {
          out.push({ tag: el.tagName, id: el.id || "", cls: String(el.className || "").slice(0, 45), transition: st.transitionDuration, animation: st.animationDuration, name: st.animationName });
        }
      }
      return out.slice(0, 10);
    });
    expect(offenders).toEqual([]);
  });

});

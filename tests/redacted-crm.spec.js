// Daytona CRM (redacted local copy): theme toggle, compact top bar, tools popover,
// filter overlay, responsive layout 320-1440 and WCAG A/AA contrast in light and dark.
// Run: npx playwright test tests/redacted-crm.spec.js --reporter=line
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const BASE_URL = process.env.REDACTED_URL || "http://127.0.0.1:4440/redacted/REDACTED.html";
const OUT_DIR = path.join(__dirname, "..", "test-results", "top-secret", "playwright");
const SHOT_DIR = path.join(__dirname, "..", "test-results", "top-secret", "roundtable", "screenshots");
const AXE_PATH = require.resolve("axe-core/axe.min.js");

// Relative luminance of an "rgb(r, g, b)" string: dark themes sit below 0.08, light above 0.6.
function luminance(rgb) {
  const parts = String(rgb).match(/[\d.]+/g).slice(0, 3).map(Number).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
}

async function stubExternals(page, errors) {
  page.on("pageerror", error => errors.push(String(error)));
  page.on("console", message => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/Failed to load resource|net::ERR_FAILED/.test(text)) return;
    errors.push(text);
  });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    const local = url.hostname === "127.0.0.1" || url.hostname === "localhost" || ["data:", "blob:", "about:"].includes(url.protocol);
    if (local || url.hostname === "cdnjs.cloudflare.com") return route.continue();
    return route.abort();
  });
}

async function dismissModals(page) {
  for (let i = 0; i < 6; i += 1) {
    let clicked = false;
    const fresh = page.locator("#act-resume-fresh");
    if (await fresh.isVisible().catch(() => false)) {
      await fresh.click().catch(() => {});
      clicked = true;
      await page.waitForTimeout(350);
    }
    const ack = page.locator("#new-intros-modal button").first();
    if (await ack.isVisible().catch(() => false)) {
      await ack.click().catch(() => {});
      clicked = true;
      await page.waitForTimeout(350);
    }
    const stillOpen = await page.evaluate(() =>
      [...document.querySelectorAll(".modal-overlay")].filter(n => getComputedStyle(n).display !== "none" && !n.classList.contains("hidden")).map(n => n.id)
    );
    if (!stillOpen.length) return;
    if (!clicked) {
      await page.keyboard.press("Escape").catch(() => {});
      await page.waitForTimeout(200);
    }
  }
}

async function waitReady(page) {
  await page.waitForFunction(
    () => document.documentElement.getAttribute("data-crm-ready") === "true" && (document.getElementById("stat-total")?.textContent || "").trim() === "41",
    null,
    { timeout: 30000 }
  );
  await page.waitForTimeout(900);
}

async function openApp(page) {
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
  await waitReady(page);
  await dismissModals(page);
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(250);
}

async function shot(page, dir, name) {
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, name) });
}

async function loadAxe(page) {
  await page.addScriptTag({ path: AXE_PATH });
}

function axeRunner(page) {
  return () => page.evaluate(async () => {
    const result = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return result.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map(n => n.target.join(" ")) }));
  });
}

// When boot storage is blocked the app shows the local sign-in first; this opens the workspace.
async function loginLocal(page) {
  await page.locator("#login-button").click();
  await page.locator("#new-intros-modal").waitFor({ state: "visible", timeout: 30000 });
  await expect(page.locator("#stat-total")).toHaveText("41");
  await dismissModals(page);
  await page.waitForTimeout(250);
}

async function toggleThemeAndAssert(page, expected) {
  const dark = expected === "midnight";
  await page.locator("#theme-toggle-btn").click();
  await page.waitForTimeout(350);
  await expect(page.locator("body")).toHaveAttribute("data-theme", expected);
  await expect(page.locator("#theme-toggle-btn")).toHaveAttribute("aria-pressed", String(dark));
  await expect(page.locator("#theme-toggle-btn")).toHaveAttribute("title", dark ? "Switch to light theme" : "Switch to dark theme");
  expect(await page.evaluate(() => document.querySelector("#theme-toggle-btn i").className)).toContain(dark ? "fa-sun" : "fa-moon");
}

// Opens the app with a storage init script. The ready flag must still appear when storage is broken.
async function newPageWithInitScript(browser, initScript) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(initScript);
  const page = await context.newPage();
  const errors = [];
  await stubExternals(page, errors);
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForFunction(() => document.documentElement.getAttribute("data-crm-ready") === "true", null, { timeout: 30000 });
  await page.waitForTimeout(600);
  return { context, page, errors };
}

// When boot storage is blocked the app shows the local sign-in; the theme round trip stays in memory.
async function expectMemoryTheme(page) {
  await loginLocal(page);
  await expect(page.locator("body")).toHaveAttribute("data-theme", "modern");
  await toggleThemeAndAssert(page, "midnight");
  expect(await page.evaluate(() => localStorage.getItem("daytona_user_theme"))).toBe("midnight");
  await toggleThemeAndAssert(page, "modern");
}

test("Redacted CRM: theme toggle, compact top bar, tools keyboard flow and filter overlay at 1440", async ({ page }) => {
  test.setTimeout(150000);
  const errors = [];
  await stubExternals(page, errors);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);

  await expect(page).toHaveTitle(/^Daytona CRM/);
  await expect(page.locator(".crm-brand-copy strong")).toHaveText(/Daytona/);
  await expect(page.locator("#stat-total")).toHaveText("41");
  await expect(page.locator("#crm-quickviews .crm-qv")).toHaveCount(5);

  // Theme button lives in the top bar session area, not hidden in the Tools popover.
  const theme = page.locator("#theme-toggle-btn");
  await expect(theme).toBeVisible();
  await expect(theme).toHaveAttribute("aria-pressed", "false");
  await expect(theme).toHaveAttribute("title", "Switch to dark theme");
  const themeInfo = await theme.evaluate(node => {
    const box = node.getBoundingClientRect();
    return { parent: node.parentElement.id, w: box.width, h: box.height, inPopover: document.getElementById("topbar-utility-controls").contains(node) };
  });
  expect(themeInfo.parent).toBe("header-session-area");
  expect(themeInfo.inPopover).toBe(false);
  expect(themeInfo.w).toBeGreaterThanOrEqual(28);
  expect(themeInfo.h).toBeGreaterThanOrEqual(28);

  // Secondary text stays readable: 9px floor for kickers and metric labels, 11px for controls.
  const fonts = await page.evaluate(() => {
    const size = sel => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
    return {
      brandSmall: size(".crm-brand-copy small"),
      statsLabel: size("#header-panel .stats-label"),
      tools: size(".crm-tools-toggle"),
      reset: size("#filter-reset-toolbar-btn"),
      historySub: size("#history-subtitle"),
      filterToggle: size("#crm-filter-toggle")
    };
  });
  expect(fonts.brandSmall).toBeGreaterThanOrEqual(9);
  expect(fonts.statsLabel).toBeGreaterThanOrEqual(9);
  expect(fonts.tools).toBeGreaterThanOrEqual(11);
  expect(fonts.reset).toBeGreaterThanOrEqual(11);
  expect(fonts.historySub).toBeGreaterThanOrEqual(11);
  expect(fonts.filterToggle).toBeGreaterThanOrEqual(11);

  // Compact top bar: brand, quick views, metrics and session share row 1; filter bar is row 2.
  const layout = await page.evaluate(() => {
    const box = sel => {
      const node = document.querySelector(sel);
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
    };
    const header = box("#header-panel");
    const grid = box(".app-grid");
    const tabs = document.querySelector("#crm-quickviews .crm-qv-tabs");
    return {
      header,
      brand: box(".crm-brand"),
      quick: box("#crm-quickviews"),
      metrics: box(".crm-metrics"),
      session: box("#header-session-area"),
      filter: box("#filter-bar-container"),
      grid,
      filterInHeader: document.getElementById("header-panel").contains(document.getElementById("filter-bar-container")),
      tabsFit: tabs ? tabs.scrollWidth <= tabs.clientWidth + 1 : false,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      themeInSession: document.getElementById("header-session-area").contains(document.getElementById("theme-toggle-btn")),
      lightBody: getComputedStyle(document.body).backgroundColor,
      lightHeader: getComputedStyle(document.getElementById("header-panel")).backgroundColor
    };
  });
  expect(layout.header.h).toBeLessThanOrEqual(108);
  expect(layout.filterInHeader).toBe(true);
  expect(layout.themeInSession).toBe(true);
  expect(Math.abs(layout.brand.y - layout.quick.y)).toBeLessThanOrEqual(8);
  expect(layout.quick.x).toBeGreaterThanOrEqual(layout.brand.right - 1);
  expect(layout.metrics.x).toBeGreaterThanOrEqual(layout.quick.right - 1);
  expect(layout.session.x).toBeGreaterThanOrEqual(layout.metrics.right - 1);
  expect(layout.filter.y).toBeGreaterThanOrEqual(layout.quick.bottom - 1);
  expect(layout.filter.bottom).toBeLessThanOrEqual(layout.header.bottom + 1);
  expect(layout.tabsFit).toBe(true);
  expect(layout.overflow).toBeLessThanOrEqual(0);
  // Bottom workspace keeps the space freed by the tighter header.
  expect(layout.grid.y).toBeLessThanOrEqual(132);
  expect(layout.grid.h).toBeGreaterThanOrEqual(750);
  expect(luminance(layout.lightBody)).toBeGreaterThan(0.6);
  expect(luminance(layout.lightHeader)).toBeGreaterThan(0.6);

  // Tools popover: click opens, Escape closes and returns focus, Enter focuses the first tool.
  const toolsButton = page.locator("#crm-tools-btn");
  const popover = page.locator("#topbar-utility-controls");
  await toolsButton.click();
  await expect(page.locator("body")).toHaveClass(/crm-tools-open/);
  await expect(popover).toBeVisible();
  await expect(popover).toHaveAttribute("role", "dialog");
  await expect(popover).toHaveAttribute("aria-label", "Tools");
  const popText = (await popover.innerText()).replace(/\s+/g, " ").trim();
  for (const label of ["Special Email Templates Active", "Search Order", "Masonville", "Hourly Limit", "AA", "Reconnect", "Diagnostics"]) {
    expect(popText).toContain(label);
  }
  expect(popText).not.toContain("Switch to dark theme");
  const popBox = await popover.boundingBox();
  expect(popBox.x).toBeGreaterThanOrEqual(0);
  expect(popBox.y).toBeGreaterThanOrEqual(0);
  expect(popBox.x + popBox.width).toBeLessThanOrEqual(1440);
  expect(popBox.y + popBox.height).toBeLessThanOrEqual(900);
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toHaveClass(/crm-tools-open/);
  expect(await page.evaluate(() => document.activeElement.id)).toBe("crm-tools-btn");
  await toolsButton.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("body")).toHaveClass(/crm-tools-open/);
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => document.activeElement.id)).toBe("act-so-search");
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toHaveClass(/crm-tools-open/);

  // All filters opens as an overlay: header height and workspace position do not move.
  const beforeFilters = await page.evaluate(() => ({ h: document.getElementById("header-panel").getBoundingClientRect().height, gy: document.querySelector(".app-grid").getBoundingClientRect().y }));
  await page.locator("#crm-filter-toggle").click();
  await expect(page.locator("body")).toHaveClass(/crm-filters-open/);
  await expect(page.locator("#crm-filter-toggle")).toHaveText("Hide filters");
  await expect(page.locator(".crm-advanced-filters")).toBeVisible();
  const openFilters = await page.evaluate(() => {
    const panel = document.querySelector(".crm-advanced-filters");
    const pb = panel.getBoundingClientRect();
    const hb = document.getElementById("header-panel").getBoundingClientRect();
    const fb = document.getElementById("filter-bar-container").getBoundingClientRect();
    return { h: hb.height, gy: document.querySelector(".app-grid").getBoundingClientRect().y, pos: getComputedStyle(panel).position, display: getComputedStyle(panel).display, top: pb.top, filterBottom: fb.bottom, headerBottom: hb.bottom, left: pb.left, right: pb.right, headerLeft: hb.left, headerRight: hb.right };
  });
  expect(openFilters.display).toBe("flex");
  expect(openFilters.pos).toBe("absolute");
  expect(Math.abs(openFilters.h - beforeFilters.h)).toBeLessThanOrEqual(1);
  expect(Math.abs(openFilters.gy - beforeFilters.gy)).toBeLessThanOrEqual(1);
  expect(openFilters.top).toBeGreaterThanOrEqual(openFilters.filterBottom - 1);
  expect(openFilters.top).toBeLessThanOrEqual(openFilters.headerBottom + 12);
  expect(openFilters.left).toBeGreaterThanOrEqual(openFilters.headerLeft);
  expect(openFilters.right).toBeLessThanOrEqual(openFilters.headerRight);
  await page.locator("#crm-filter-toggle").click();
  await expect(page.locator("#crm-filter-toggle")).toHaveText("All filters");
  await expect(page.locator(".crm-advanced-filters")).toBeHidden();

  // Active quick view keeps the compact header: the legend stays on the filter row with Clear Filters visible.
  await page.locator('.crm-qv[data-crm-view="followup"]').click();
  await page.waitForTimeout(250);
  const activeLayout = await page.evaluate(() => {
    const header = document.getElementById("header-panel").getBoundingClientRect();
    const grid = document.querySelector(".app-grid").getBoundingClientRect();
    const legend = document.getElementById("filter-legend-container");
    const clear = document.getElementById("clear-filters-btn");
    const cb = clear ? clear.getBoundingClientRect() : null;
    return { h: header.height, gy: grid.y, legendDisplay: getComputedStyle(legend).display, legendW: legend.getBoundingClientRect().width, clearVisible: Boolean(cb && cb.width > 0 && cb.height > 0), overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  expect(activeLayout.h).toBeLessThanOrEqual(108);
  expect(activeLayout.gy).toBeLessThanOrEqual(132);
  expect(activeLayout.legendDisplay).toBe("flex");
  expect(activeLayout.legendW).toBeGreaterThan(40);
  expect(activeLayout.clearVisible).toBe(true);
  expect(activeLayout.overflow).toBeLessThanOrEqual(0);
  // Reset closes the All filters overlay and returns to All accounts.
  await page.locator("#crm-filter-toggle").click();
  await expect(page.locator("body")).toHaveClass(/crm-filters-open/);
  await page.locator("#filter-reset-toolbar-btn").click();
  await page.waitForTimeout(250);
  await expect(page.locator("body")).not.toHaveClass(/crm-filters-open/);
  await expect(page.locator("#crm-filter-toggle")).toHaveText("All filters");
  await expect(page.locator(".crm-qv.is-active")).toHaveAttribute("data-crm-view", "all");
  await expect(page.locator("#stat-filtered")).toHaveText("41");

  await shot(page, SHOT_DIR, "topbar-after.png");
  await shot(page, OUT_DIR, "desktop-light.png");

  // Toggle to dark theme: body theme, saved preference, button state and dark surfaces.
  await theme.click();
  await page.waitForTimeout(350);
  const dark = await page.evaluate(() => ({
    theme: document.body.getAttribute("data-theme"),
    saved: localStorage.getItem("daytona_user_theme"),
    header: getComputedStyle(document.getElementById("header-panel")).backgroundColor,
    body: getComputedStyle(document.body).backgroundColor,
    pressed: document.getElementById("theme-toggle-btn").getAttribute("aria-pressed"),
    title: document.getElementById("theme-toggle-btn").title,
    icon: document.querySelector("#theme-toggle-btn i")?.className || ""
  }));
  expect(dark.theme).toBe("midnight");
  expect(dark.saved).toBe("midnight");
  expect(dark.pressed).toBe("true");
  expect(dark.title).toBe("Switch to light theme");
  expect(dark.icon).toContain("fa-sun");
  expect(luminance(dark.header)).toBeLessThan(0.06);
  expect(luminance(dark.body)).toBeLessThan(0.04);
  await shot(page, SHOT_DIR, "topbar-after-dark.png");
  await shot(page, OUT_DIR, "desktop-dark.png");

  // Reload keeps the dark theme; the Resume modal is dark too, then Start fresh closes it.
  await page.reload({ waitUntil: "domcontentloaded" });
  await waitReady(page);
  await page.locator("#act-resume-modal").waitFor({ state: "visible", timeout: 6000 });
  const resume = await page.evaluate(() => {
    const modal = document.getElementById("act-resume-modal");
    const card = modal.firstElementChild;
    return { bg: getComputedStyle(card).backgroundColor, color: getComputedStyle(card).color, freshBg: getComputedStyle(document.getElementById("act-resume-fresh")).backgroundColor };
  });
  expect(luminance(resume.bg)).toBeLessThan(0.06);
  expect(luminance(resume.color)).toBeGreaterThan(0.5);
  expect(luminance(resume.freshBg)).toBeLessThan(0.06);
  await page.locator("#act-resume-fresh").click();
  await expect(page.locator("#act-resume-modal")).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute("data-theme", "midnight");
  await expect(theme).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => localStorage.getItem("daytona_user_theme"))).toBe("midnight");

  // Keyboard toggles back to light and the preference is saved.
  await theme.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  await expect(page.locator("body")).toHaveAttribute("data-theme", "modern");
  await expect(theme).toHaveAttribute("aria-pressed", "false");
  await expect(theme).toHaveAttribute("title", "Switch to dark theme");
  expect(await page.evaluate(() => localStorage.getItem("daytona_user_theme"))).toBe("modern");

  // Any non-modern host theme is treated as dark, and one host toggle returns to light.
  const otherDark = await page.evaluate(() => {
    localStorage.setItem("daytona_user_theme", "oled");
    document.body.setAttribute("data-theme", "oled");
    window.toggleThemeMode();
    return { theme: document.body.getAttribute("data-theme"), saved: localStorage.getItem("daytona_user_theme"), pressed: document.getElementById("theme-toggle-btn").getAttribute("aria-pressed"), title: document.getElementById("theme-toggle-btn").title };
  });
  expect(otherDark).toEqual({ theme: "modern", saved: "modern", pressed: "false", title: "Switch to dark theme" });

  expect(errors).toEqual([]);
});

test("Redacted CRM: responsive top bar, overlays and width sweep 320-1440", async ({ browser }) => {
  test.setTimeout(200000);
  const cases = [
    { width: 1024, height: 768, name: "tablet-1024.png", maxHeader: 144, tabsFit: true, checkPopover: true },
    { width: 390, height: 844, name: "phone-390.png", maxHeader: 140, tabsFit: true, checkPopover: true, singleRowFilter: true },
    { width: 320, height: 568, name: "small-320.png", maxHeader: 178, tabsFit: false }
  ];
  for (const item of cases) {
    const context = await browser.newContext({ viewport: { width: item.width, height: item.height } });
    const page = await context.newPage();
    const errors = [];
    await stubExternals(page, errors);
    await openApp(page);

    const info = await page.evaluate(() => {
      const rect = sel => {
        const node = document.querySelector(sel);
        if (!node) return null;
        const r = node.getBoundingClientRect();
        return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
      };
      const tabs = document.querySelector("#crm-quickviews .crm-qv-tabs");
      const theme = document.getElementById("theme-toggle-btn");
      const themeBox = theme.getBoundingClientRect();
      return {
        header: rect("#header-panel"),
        quick: rect("#crm-quickviews"),
        tabs: rect("#crm-quickviews .crm-qv-tabs"),
        filter: rect("#filter-bar-container"),
        reset: rect("#filter-reset-toolbar-btn"),
        grid: rect(".app-grid"),
        theme: { w: themeBox.width, h: themeBox.height, visible: getComputedStyle(theme).display !== "none", parent: theme.parentElement.id },
        tabsFit: tabs ? tabs.scrollWidth <= tabs.clientWidth + 1 : false,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        quickCount: document.querySelectorAll("#crm-quickviews .crm-qv").length,
        resetAria: document.getElementById("filter-reset-toolbar-btn")?.getAttribute("aria-label") || ""
      };
    });
    expect(info.overflow, `${item.width}px page overflow`).toBeLessThanOrEqual(0);
    expect(info.header.h, `${item.width}px header height`).toBeLessThanOrEqual(item.maxHeader);
    expect(info.quick.right, `${item.width}px quick views inside header`).toBeLessThanOrEqual(info.header.right + 1);
    expect(info.tabs.right, `${item.width}px tabs inside header`).toBeLessThanOrEqual(info.header.right + 1);
    expect(info.quickCount).toBe(5);
    expect(info.theme.visible, `${item.width}px theme button visible`).toBe(true);
    expect(info.theme.parent).toBe("header-session-area");
    expect(info.theme.w).toBeGreaterThanOrEqual(28);
    expect(info.theme.h).toBeGreaterThanOrEqual(28);
    expect(info.grid.y, `${item.width}px grid starts below header`).toBeGreaterThanOrEqual(info.header.bottom);
    if (item.tabsFit) expect(info.tabsFit, `${item.width}px quick view tabs fit without clipping`).toBe(true);

    // Active quick view keeps the header compact at this width (legend hidden below 480px).
    await page.locator('.crm-qv[data-crm-view="followup"]').click();
    await page.waitForTimeout(250);
    const active = await page.evaluate(() => ({ h: document.getElementById("header-panel").getBoundingClientRect().height, legend: getComputedStyle(document.getElementById("filter-legend-container")).display, overflow: document.documentElement.scrollWidth - window.innerWidth }));
    expect(active.h, `${item.width}px header with active quick view`).toBeLessThanOrEqual(item.maxHeader);
    expect(active.overflow, `${item.width}px overflow with active quick view`).toBeLessThanOrEqual(0);
    if (item.width <= 480) expect(active.legend).toBe("none");
    else expect(active.legend).toBe("flex");
    await page.locator("#filter-reset-toolbar-btn").click();
    await page.waitForTimeout(250);

    if (item.singleRowFilter) {
      expect(info.reset.w).toBeLessThanOrEqual(36);
      expect(info.resetAria).toBe("Reset filters");
      expect(info.filter.h).toBeLessThanOrEqual(44);
    }

    if (item.checkPopover) {
      // The Tools popover keeps its visible labels and keyboard behaviour at tablet and phone widths.
      await page.locator("#crm-tools-btn").click();
      await expect(page.locator("body")).toHaveClass(/crm-tools-open/);
      await page.waitForTimeout(120);
      const pop = await page.evaluate(() => {
        const panel = document.getElementById("topbar-utility-controls");
        const box = panel.getBoundingClientRect();
        return {
          text: panel.innerText.replace(/\s+/g, " ").trim(),
          inView: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1,
          active: document.activeElement?.id || ""
        };
      });
      expect(pop.text).toContain("Special Email Templates Active");
      expect(pop.text).toContain("Hourly Limit");
      expect(pop.inView).toBe(true);
      expect(pop.active).toBe("act-so-search");
      await page.keyboard.press("Escape");
      await expect(page.locator("body")).not.toHaveClass(/crm-tools-open/);
      expect(await page.evaluate(() => document.activeElement.id)).toBe("crm-tools-btn");
    }

    // All filters overlays the workspace without moving it.
    const before = await page.evaluate(() => ({ h: document.getElementById("header-panel").getBoundingClientRect().height, gy: document.querySelector(".app-grid").getBoundingClientRect().y }));
    await page.locator("#crm-filter-toggle").click();
    await expect(page.locator(".crm-advanced-filters")).toBeVisible();
    const after = await page.evaluate(() => {
      const panel = document.querySelector(".crm-advanced-filters").getBoundingClientRect();
      const header = document.getElementById("header-panel").getBoundingClientRect();
      return { h: header.height, gy: document.querySelector(".app-grid").getBoundingClientRect().y, insideX: panel.left >= header.left - 1 && panel.right <= header.right + 1 };
    });
    expect(Math.abs(after.h - before.h), `${item.width}px filter overlay keeps header height`).toBeLessThanOrEqual(1);
    expect(Math.abs(after.gy - before.gy), `${item.width}px filter overlay keeps workspace position`).toBeLessThanOrEqual(1);
    expect(after.insideX, `${item.width}px filter overlay stays inside header width`).toBe(true);
    if (item.singleRowFilter) {
      // On phones a filter choice collapses the overlay and returns focus to the toggle.
      await page.locator('.crm-advanced-filters input[type="checkbox"]').first().check();
      await page.waitForTimeout(250);
      await expect(page.locator("body")).not.toHaveClass(/crm-filters-open/);
      expect(await page.evaluate(() => document.activeElement.id)).toBe("crm-filter-toggle");
      await page.locator("#filter-reset-toolbar-btn").click();
      await page.waitForTimeout(200);
    } else {
      await page.locator("#crm-filter-toggle").click();
    }

    await shot(page, OUT_DIR, item.name);
    expect(errors).toEqual([]);
    await context.close();
  }

  // Width sweep: no page overflow, quick views stay inside the header, tabs fit above 332px.
  const context = await browser.newContext({ viewport: { width: 1440, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  await stubExternals(page, errors);
  await openApp(page);
  const widths = [320, 332, 340, 360, 384, 390, 414, 480, 560, 640, 768, 860, 900, 960, 990, 1024, 1028, 1040, 1120, 1180, 1200, 1280, 1360, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(180);
    const m = await page.evaluate(() => {
      const tabs = document.querySelector(".crm-qv-tabs");
      const quick = document.getElementById("crm-quickviews").getBoundingClientRect();
      const header = document.getElementById("header-panel").getBoundingClientRect();
      return {
        fit: tabs.scrollWidth <= tabs.clientWidth + 1,
        h: header.height,
        quickOver: quick.right - header.right,
        overflow: document.documentElement.scrollWidth - window.innerWidth
      };
    });
    expect(m.overflow, `${width}px overflow`).toBeLessThanOrEqual(0);
    expect(m.quickOver, `${width}px quick views inside header`).toBeLessThanOrEqual(1);
    if (width > 332) expect(m.fit, `${width}px tabs fit`).toBe(true);
    if (width > 1028) expect(m.h, `${width}px header height`).toBeLessThanOrEqual(108);
    else if (width > 960) expect(m.h, `${width}px header height`).toBeLessThanOrEqual(144);
    else expect(m.h, `${width}px header height`).toBeLessThanOrEqual(178);
  }
  // At 320px the tab strip scrolls; focusing the last tab brings it fully into view.
  await page.setViewportSize({ width: 320, height: 800 });
  await page.waitForTimeout(200);
  await page.locator('.crm-qv[data-crm-view="intro"]').focus();
  await page.waitForTimeout(150);
  const focusTab = await page.evaluate(() => {
    const tabs = document.querySelector(".crm-qv-tabs");
    const btn = document.querySelector('.crm-qv[data-crm-view="intro"]').getBoundingClientRect();
    const wrap = tabs.getBoundingClientRect();
    return { scrollLeft: tabs.scrollLeft, clipped: btn.right - wrap.right };
  });
  expect(focusTab.scrollLeft).toBeGreaterThan(0);
  expect(focusTab.clipped).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
  await context.close();
});

test("Redacted CRM: axe-core WCAG A/AA with modals, light and dark themes", async ({ browser }) => {
  test.setTimeout(180000);
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    await stubExternals(page, errors);
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
    await waitReady(page);
    await loadAxe(page);
    const runAxe = axeRunner(page);

    // New Intros dialog open: its scrollable list must be keyboard focusable and the dialog must pass axe.
    await expect(page.locator("#new-intros-modal")).toBeVisible();
    const introsList = await page.evaluate(() => {
      const node = document.getElementById("new-intros-list");
      return { tabindex: node.getAttribute("tabindex"), aria: node.getAttribute("aria-label") };
    });
    expect(introsList).toEqual({ tabindex: "0", aria: "New intros list" });
    expect(await runAxe(), `${viewport.width}px New Intros dialog`).toEqual([]);

    await dismissModals(page);
    expect(await runAxe(), `${viewport.width}px light theme`).toEqual([]);
    await page.locator("#theme-toggle-btn").click();
    await page.waitForTimeout(450);
    await expect(page.locator("body")).toHaveAttribute("data-theme", "midnight");
    expect(await runAxe(), `${viewport.width}px dark theme`).toEqual([]);
    await page.locator("#crm-tools-btn").click();
    await page.waitForTimeout(200);
    expect(await runAxe(), `${viewport.width}px dark theme Tools open`).toEqual([]);
    await page.keyboard.press("Escape");
    await page.locator("#crm-filter-toggle").click();
    await page.waitForTimeout(200);
    expect(await runAxe(), `${viewport.width}px dark theme All filters open`).toEqual([]);
    await page.locator("#crm-filter-toggle").click();
    expect(errors).toEqual([]);
    await context.close();
  }
});

test("Redacted CRM: zero-match filter shows a clear empty state and recovers", async ({ browser }) => {
  test.setTimeout(150000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  await stubExternals(page, errors);
  await openApp(page);
  await loadAxe(page);
  const runAxe = axeRunner(page);

  // The local sample data has no email dates, so Recent emails matches zero of 41 accounts.
  await page.locator('.crm-qv[data-crm-view="recent-email"]').click();
  await page.waitForTimeout(400);
  await expect(page.locator("#gallery-visible-count")).toHaveText("(0 matching of 41 accounts)");
  const empty = page.locator("#record-gallery-list .crm-empty-state");
  await expect(empty).toBeVisible();
  await expect(empty).toHaveAttribute("role", "status");
  await expect(empty).toContainText("No accounts match these filters");
  await expect(empty).toContainText("None of the 41 accounts match");
  await expect(page.locator(".crm-empty-clear")).toHaveText("Clear filters");
  await expect(page.locator("#record-gallery-list .gallery-item")).toHaveCount(0);
  const keep = await page.evaluate(() => ({ h: document.getElementById("header-panel").getBoundingClientRect().height, gy: document.querySelector(".app-grid").getBoundingClientRect().y, overflow: document.documentElement.scrollWidth - window.innerWidth }));
  expect(keep.h).toBeLessThanOrEqual(108);
  expect(keep.gy).toBeLessThanOrEqual(132);
  expect(keep.overflow).toBeLessThanOrEqual(0);
  expect(await runAxe(), "empty state light").toEqual([]);
  await shot(page, OUT_DIR, "empty-filter-light.png");

  // Dark theme empty state stays readable and passes axe.
  await page.locator("#theme-toggle-btn").click();
  await page.waitForTimeout(400);
  const darkEmpty = await page.evaluate(() => ({ btnBg: getComputedStyle(document.querySelector(".crm-empty-clear")).backgroundColor, title: getComputedStyle(document.querySelector(".crm-empty-state strong")).color }));
  expect(luminance(darkEmpty.btnBg)).toBeLessThan(0.25);
  expect(luminance(darkEmpty.title)).toBeGreaterThan(0.5);
  expect(await runAxe(), "empty state dark").toEqual([]);
  await shot(page, OUT_DIR, "empty-filter-dark.png");

  // Clear filters brings all accounts back, resets the quick view and moves focus to search.
  await page.locator(".crm-empty-clear").click();
  await page.waitForTimeout(350);
  await expect(page.locator(".crm-empty-state")).toHaveCount(0);
  await expect(page.locator("#record-gallery-list .gallery-item")).toHaveCount(30);
  await expect(page.locator("#gallery-visible-count")).toHaveText("(30 of 41 visible)");
  await expect(page.locator(".crm-qv.is-active")).toHaveAttribute("data-crm-view", "all");
  await expect(page.locator("#stat-filtered")).toHaveText("41");
  expect(await page.evaluate(() => document.activeElement.id)).toBe("search-bar");

  // Search with no matches uses the search wording and clears back to the full list.
  await page.locator("#search-bar").fill("zzzz-no-such-account");
  await page.waitForTimeout(450);
  await expect(page.locator("#gallery-visible-count")).toHaveText("(0 matching of 41 accounts)");
  await expect(page.locator(".crm-empty-state")).toContainText("No accounts match this search");
  await expect(page.locator(".crm-empty-clear")).toHaveText("Clear search");
  await page.locator(".crm-empty-clear").click();
  await page.waitForTimeout(350);
  await expect(page.locator("#search-bar")).toHaveValue("");
  await expect(page.locator("#record-gallery-list .gallery-item")).toHaveCount(30);
  await expect(page.locator("#gallery-visible-count")).toHaveText("(30 of 41 visible)");

  // A filter with more matches than one 30-card page reports shown / matching / total.
  await page.locator('.crm-qv[data-crm-view="followup"]').click();
  await page.waitForTimeout(400);
  await expect(page.locator("#stat-filtered")).toHaveText("36");
  await expect(page.locator("#gallery-visible-count")).toHaveText("(30 of 36 matching · 41 total)");
  await expect(page.locator("#record-gallery-list .gallery-item")).toHaveCount(30);
  await page.evaluate(() => { const list = document.getElementById("record-gallery-list"); list.scrollTop = list.scrollHeight; list.dispatchEvent(new Event("scroll")); });
  await page.waitForTimeout(800);
  await expect(page.locator("#record-gallery-list .gallery-item")).toHaveCount(36);
  await expect(page.locator("#gallery-visible-count")).toHaveText("(36 of 36 matching · 41 total)");

  // Clear filters also closes the All filters overlay when the empty state came from it.
  await page.locator('.crm-qv[data-crm-view="all"]').click();
  await page.waitForTimeout(300);
  await page.locator("#crm-filter-toggle").click();
  await expect(page.locator("body")).toHaveClass(/crm-filters-open/);
  await page.locator("#filter-emailed-7d").check();
  await page.waitForTimeout(350);
  await expect(page.locator(".crm-empty-clear")).toBeVisible();
  await page.locator(".crm-empty-clear").click({ force: true });
  await page.waitForTimeout(350);
  await expect(page.locator("body")).not.toHaveClass(/crm-filters-open/);
  await expect(page.locator("#crm-filter-toggle")).toHaveText("All filters");
  await expect(page.locator("#record-gallery-list .gallery-item")).toHaveCount(30);
  await expect(page.locator("#gallery-visible-count")).toHaveText("(30 of 41 visible)");

  expect(errors).toEqual([]);
  await context.close();
});

test("Redacted CRM: narrow workspace stacks and every host dark theme stays readable", async ({ browser }) => {
  test.setTimeout(180000);
  // Phone: after selecting an account the note box and action column stack at full width.
  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const phone = await phoneCtx.newPage();
  const phoneErrors = [];
  await stubExternals(phone, phoneErrors);
  await openApp(phone);
  await phone.locator(".gallery-item").first().click();
  await phone.waitForTimeout(700);
  const measure = () => phone.evaluate(() => {
    const box = sel => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
    };
    const left = document.getElementById("left-workspace-panel");
    const right = document.getElementById("right-workspace-panel");
    return {
      left: box("#left-workspace-panel"),
      right: box("#right-workspace-panel"),
      ws: box(".card.workspace"),
      dir: getComputedStyle(left.parentElement).flexDirection,
      leftBorderRight: getComputedStyle(left).borderRightWidth,
      leftBorderBottom: getComputedStyle(left).borderBottomWidth,
      leftOver: left.scrollWidth - left.clientWidth,
      rightOver: right.scrollWidth - right.clientWidth,
      notesW: document.getElementById("qb-notes-input").getBoundingClientRect().width,
      copyToolbar: box("#workspace-copy-toolbar"),
      footer: box("#workspace-controls-footer"),
      midW: document.getElementById("profile-column").getBoundingClientRect().width,
      rowOverflowY: getComputedStyle(left.parentElement).overflowY,
      midOverflowY: getComputedStyle(document.getElementById("profile-column")).overflowY,
      overflow: document.documentElement.scrollWidth - window.innerWidth
    };
  });
  const stack = await measure();
  expect(stack.dir).toBe("column");
  expect(stack.overflow).toBeLessThanOrEqual(0);
  expect(stack.leftOver).toBeLessThanOrEqual(0);
  expect(stack.rightOver).toBeLessThanOrEqual(0);
  expect(stack.left.w).toBeGreaterThanOrEqual(stack.ws.w - 10);
  expect(stack.right.w).toBeGreaterThanOrEqual(stack.ws.w - 10);
  expect(Math.abs(stack.right.x - stack.left.x)).toBeLessThanOrEqual(1);
  expect(stack.right.y).toBeGreaterThanOrEqual(stack.left.bottom - 1);
  expect(stack.leftBorderRight).toBe("0px");
  expect(stack.leftBorderBottom).toBe("1px");
  expect(stack.notesW).toBeGreaterThanOrEqual(300);
  expect(stack.copyToolbar.right).toBeLessThanOrEqual(stack.ws.right + 1);
  expect(stack.footer.bottom).toBeLessThanOrEqual(stack.ws.bottom + 1);
  // The expand toggle still hides the right column.
  const expanded = await phone.evaluate(() => {
    if (typeof window.expandLeftWorkspace === "function") window.expandLeftWorkspace();
    const left = document.getElementById("left-workspace-panel");
    const right = document.getElementById("right-workspace-panel");
    const result = { expanded: left.classList.contains("expanded"), rightDisplay: getComputedStyle(right).display, leftW: left.getBoundingClientRect().width, wsW: document.querySelector(".card.workspace").getBoundingClientRect().width };
    if (result.expanded) window.expandLeftWorkspace();
    return result;
  });
  expect(expanded.expanded).toBe(true);
  expect(expanded.rightDisplay).toBe("none");
  expect(expanded.leftW).toBeGreaterThanOrEqual(expanded.wsW - 10);
  await phone.evaluate(() => { document.querySelector(".card.workspace").scrollIntoView({ block: "start" }); });
  await phone.waitForTimeout(250);
  await shot(phone, OUT_DIR, "workspace-390.png");
  // At 320px with an account open the footer buttons still fit their labels inside the card.
  await phone.setViewportSize({ width: 320, height: 568 });
  await phone.waitForTimeout(300);
  const narrow = await phone.evaluate(() => {
    const ws = document.querySelector(".card.workspace").getBoundingClientRect();
    const footer = document.getElementById("workspace-controls-footer").getBoundingClientRect();
    const buttons = Array.from(document.querySelectorAll("#workspace-controls-footer .btn-secondary"));
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      footerBottom: footer.bottom,
      wsBottom: ws.bottom,
      clipped: buttons.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.id || b.textContent.trim()),
      heights: buttons.map(b => Math.round(b.getBoundingClientRect().height))
    };
  });
  expect(narrow.overflow, "320px page overflow").toBeLessThanOrEqual(0);
  expect(narrow.clipped, "320px footer button labels fit").toEqual([]);
  expect(narrow.heights, "320px footer button height").toEqual([34, 34, 34]);
  expect(narrow.footerBottom, "320px footer inside card").toBeLessThanOrEqual(narrow.wsBottom + 1);
  // Stacking starts at 760px; from 768px the two columns return with no overflow.
  await phone.setViewportSize({ width: 760, height: 844 });
  await phone.waitForTimeout(250);
  expect((await measure()).dir).toBe("column");
  await phone.setViewportSize({ width: 768, height: 844 });
  await phone.waitForTimeout(250);
  const wide = await measure();
  expect(wide.dir).toBe("row");
  expect(wide.overflow).toBeLessThanOrEqual(0);
  expect(wide.left.w).toBeGreaterThan(320);
  // 769-900px uses the single-column layout: full-width workspace, panels side by side (~370px+).
  await phone.setViewportSize({ width: 900, height: 844 });
  await phone.waitForTimeout(300);
  const tablet = await measure();
  expect(tablet.midW).toBeGreaterThanOrEqual(800);
  expect(tablet.dir).toBe("row");
  expect(tablet.left.w).toBeGreaterThan(400);
  expect(tablet.right.w).toBeGreaterThan(400);
  expect(tablet.overflow).toBeLessThanOrEqual(0);
  // 901-1279px stacks the panels at full middle-column width: the card grows to fit both panels
  // and the middle column scrolls (no short inner scroll window).
  for (const [width, minPanel] of [[901, 340], [1024, 460], [1200, 540], [1279, 600]]) {
    await phone.setViewportSize({ width, height: 844 });
    await phone.waitForTimeout(300);
    const stacked = await measure();
    expect(stacked.dir, `${width}px workspace direction`).toBe("column");
    expect(stacked.left.w, `${width}px left panel width`).toBeGreaterThanOrEqual(minPanel);
    expect(stacked.right.w, `${width}px right panel width`).toBeGreaterThanOrEqual(minPanel);
    expect(Math.abs(stacked.right.x - stacked.left.x), `${width}px panel alignment`).toBeLessThanOrEqual(1);
    expect(stacked.right.y, `${width}px right panel below left`).toBeGreaterThanOrEqual(stacked.left.bottom - 1);
    expect(stacked.rowOverflowY, `${width}px row overflow`).toBe("visible");
    expect(stacked.midOverflowY, `${width}px middle-column scroll`).toBe("auto");
    expect(stacked.leftOver, `${width}px left panel overflow`).toBeLessThanOrEqual(0);
    expect(stacked.rightOver, `${width}px right panel overflow`).toBeLessThanOrEqual(0);
    expect(stacked.ws.h, `${width}px workspace card height`).toBeGreaterThanOrEqual(stacked.left.h + stacked.right.h - 4);
    expect(stacked.right.bottom, `${width}px right panel inside card`).toBeLessThanOrEqual(stacked.ws.bottom + 1);
    expect(stacked.overflow, `${width}px page overflow`).toBeLessThanOrEqual(0);
  }
  // In the stacked range the middle column scrolls to the workspace footer while the account header stays pinned.
  await phone.setViewportSize({ width: 1024, height: 844 });
  await phone.waitForTimeout(300);
  const scrolled = await phone.evaluate(() => {
    const mid = document.getElementById("profile-column");
    mid.scrollTop = mid.scrollHeight;
    const header = document.getElementById("contact-sticky-header").getBoundingClientRect();
    const footer = document.getElementById("workspace-controls-footer").getBoundingClientRect();
    const midRect = mid.getBoundingClientRect();
    return {
      scrolled: mid.scrollTop > 0,
      headerTop: Math.round(header.top - midRect.top),
      headerVisible: header.top >= midRect.top - 1 && header.bottom <= midRect.bottom + 1,
      footerVisible: footer.top >= midRect.top - 1 && footer.bottom <= midRect.bottom + 1
    };
  });
  expect(scrolled.scrolled, "middle column scrolls").toBe(true);
  expect(scrolled.headerVisible, "account header stays visible while scrolling").toBe(true);
  expect(Math.abs(scrolled.headerTop), "account header pinned at top").toBeLessThanOrEqual(2);
  expect(scrolled.footerVisible, "workspace footer reachable by scrolling").toBe(true);
  // The expand toggle works in the stacked range too.
  const stackedExpanded = await phone.evaluate(() => {
    if (typeof window.expandLeftWorkspace === "function") window.expandLeftWorkspace();
    return new Promise(resolve => setTimeout(() => {
      const left = document.getElementById("left-workspace-panel");
      const right = document.getElementById("right-workspace-panel");
      const ws = document.querySelector(".card.workspace");
      const result = { expanded: left.classList.contains("expanded"), rightDisplay: getComputedStyle(right).display, leftW: left.getBoundingClientRect().width, wsW: ws.getBoundingClientRect().width };
      if (result.expanded) window.expandLeftWorkspace();
      resolve(result);
    }, 400));
  });
  expect(stackedExpanded.expanded).toBe(true);
  expect(stackedExpanded.rightDisplay).toBe("none");
  expect(stackedExpanded.leftW).toBeGreaterThanOrEqual(stackedExpanded.wsW - 10);
  await phone.waitForTimeout(450);
  await phone.evaluate(() => { document.querySelector(".card.workspace").scrollIntoView({ block: "start" }); });
  await phone.waitForTimeout(200);
  await shot(phone, OUT_DIR, "workspace-1024.png");
  // From 1280px the two columns return beside each other with panels over 300px wide.
  await phone.setViewportSize({ width: 1280, height: 844 });
  await phone.waitForTimeout(300);
  const desktop = await measure();
  expect(desktop.dir).toBe("row");
  expect(desktop.left.w).toBeGreaterThan(300);
  expect(desktop.overflow).toBeLessThanOrEqual(0);
  expect(phoneErrors).toEqual([]);
  await phoneCtx.close();

  // Desktop: with an account open, every non-modern host theme shares the dark tokens and passes axe.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  await stubExternals(page, errors);
  await openApp(page);
  await page.locator(".gallery-item").first().click();
  await page.waitForTimeout(700);
  const middle = await page.evaluate(() => {
    const quick = Array.from(document.querySelectorAll("#quick-action-grid .quick-action-btn"));
    const tileTargets = Array.from(document.querySelectorAll("#contact-sticky-header .grid.grid-cols-4 > div:not(.hidden) > label, #contact-sticky-header .grid.grid-cols-4 > div:not(.hidden) > input"));
    const footerBtns = Array.from(document.querySelectorAll("#workspace-controls-footer .btn-secondary"));
    return {
      quickClipped: quick.filter(b => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map(b => b.textContent.trim()),
      smallTiles: tileTargets.filter(el => el.getBoundingClientRect().height < 24).length,
      footerHeights: [...new Set(footerBtns.map(b => Math.round(b.getBoundingClientRect().height)))]
    };
  });
  expect(middle.quickClipped, "quick-action labels are not clipped").toEqual([]);
  expect(middle.smallTiles, "contact tile targets are at least 24px").toBe(0);
  expect(middle.footerHeights, "footer buttons share one height").toEqual([34]);
  await loadAxe(page);
  for (const theme of ["midnight", "oled", "matt", "gatsby", "ocean", "forest", "sunset"]) {
    const result = await page.evaluate(async (name) => {
      document.body.setAttribute("data-theme", name);
      await new Promise(resolve => setTimeout(resolve, 250));
      const axe = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return {
        body: getComputedStyle(document.body).backgroundColor,
        header: getComputedStyle(document.getElementById("header-panel")).backgroundColor,
        ink: getComputedStyle(document.querySelector(".crm-brand-copy strong")).color,
        violations: axe.violations.map(v => v.id + ":" + v.nodes.length)
      };
    }, theme);
    expect(luminance(result.body), `${theme} body`).toBeLessThan(0.05);
    expect(luminance(result.header), `${theme} header`).toBeLessThan(0.06);
    expect(luminance(result.ink), `${theme} ink`).toBeGreaterThan(0.6);
    expect(result.violations, `${theme} axe`).toEqual([]);
  }
  // One host toggle from a non-midnight dark theme returns to light and saves modern.
  const back = await page.evaluate(() => { window.toggleThemeMode(); return { theme: document.body.getAttribute("data-theme"), saved: localStorage.getItem("daytona_user_theme") }; });
  expect(back).toEqual({ theme: "modern", saved: "modern" });
  expect(errors).toEqual([]);
  await ctx.close();
});

test("Redacted CRM: blocked browser storage still opens and keeps the theme in sync", async ({ browser }) => {
  test.setTimeout(150000);
  // Local data keys throw (quota or permission block): the app boots straight into the workspace.
  const daytonaCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await daytonaCtx.addInitScript(() => {
    const nativeGet = Storage.prototype.getItem, nativeSet = Storage.prototype.setItem;
    const blocked = key => String(key).indexOf("daytona_") === 0;
    Storage.prototype.getItem = function (key) { if (blocked(key)) throw new DOMException("blocked", "SecurityError"); return nativeGet.call(this, key); };
    Storage.prototype.setItem = function (key, value) { if (blocked(key)) throw new DOMException("blocked", "QuotaExceededError"); return nativeSet.call(this, key, value); };
  });
  const daytonaPage = await daytonaCtx.newPage();
  const daytonaErrors = [];
  await stubExternals(daytonaPage, daytonaErrors);
  await openApp(daytonaPage);
  await expect(daytonaPage.locator("#stat-total")).toHaveText("41");
  await expect(daytonaPage.locator("body")).toHaveAttribute("data-theme", "modern");
  await toggleThemeAndAssert(daytonaPage, "midnight");
  await toggleThemeAndAssert(daytonaPage, "modern");
  expect(daytonaErrors).toEqual([]);
  await daytonaCtx.close();

  // setItem throws for every key (quota mode): reads still work and writes fall back to memory.
  const quota = await newPageWithInitScript(browser, () => {
    Storage.prototype.setItem = function () { throw new DOMException("quota", "QuotaExceededError"); };
  });
  await expectMemoryTheme(quota.page);
  expect(quota.errors).toEqual([]);
  await quota.context.close();

  // Every storage access throws (private mode or locked-down frame): the local sign-in still opens
  // the workspace and the theme choice is kept in memory with the button in sync.
  const blocked = await newPageWithInitScript(browser, () => {
    const thrower = function () { throw new DOMException("storage blocked", "SecurityError"); };
    Storage.prototype.getItem = thrower; Storage.prototype.setItem = thrower; Storage.prototype.removeItem = thrower; Storage.prototype.clear = thrower;
    Object.defineProperty(window, "localStorage", { configurable: true, get: thrower });
    Object.defineProperty(window, "sessionStorage", { configurable: true, get: thrower });
  });
  await expectMemoryTheme(blocked.page);
  expect(blocked.errors).toEqual([]);
  await blocked.context.close();

  // Storage.prototype is locked (non-writable): the prototype patch cannot install, so the
  // localStorage/sessionStorage getters are swapped for memory stores instead.
  const locked = await newPageWithInitScript(browser, () => {
    const lockedFn = function () { throw new DOMException("locked storage", "SecurityError"); };
    Object.defineProperty(Storage.prototype, "getItem", { configurable: true, writable: false, value: lockedFn });
    Object.defineProperty(Storage.prototype, "setItem", { configurable: true, writable: false, value: lockedFn });
  });
  await expectMemoryTheme(locked.page);
  expect(locked.errors).toEqual([]);
  await locked.context.close();
});

test("Redacted CRM: Competitor menu stays attached, shows every option and does not dirty an unchanged record", async ({ page, browser }) => {
  test.setTimeout(150000);
  const errors = [];
  await stubExternals(page, errors);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await page.locator(".gallery-item").first().click();
  await page.waitForFunction(() => document.getElementById("competitor-display")?.classList.contains("is-editable"));
  const trigger = page.locator("#competitor-display");
  const menu = page.locator("#competitor-dropdown");
  await trigger.scrollIntoViewIfNeeded();
  const cleanState = await page.evaluate(() => ({ manual: !!window.hasUnsavedChanges, dirty: typeof window.isDirty === "function" ? window.isDirty() : false }));
  expect(cleanState).toEqual({ manual: false, dirty: false });

  await trigger.click();
  await expect(menu).toBeVisible();
  await page.waitForFunction(() => document.getElementById("competitor-dropdown")?.dataset.dropDirection === "up");
  const desktop = await page.evaluate(() => {
    const d = document.getElementById("competitor-display").getBoundingClientRect();
    const dd = document.getElementById("competitor-dropdown");
    const m = dd.getBoundingClientRect();
    const options = [...dd.querySelectorAll(".custom-dropdown-item")];
    const done = dd.querySelector("button");
    const br = done.getBoundingClientRect();
    return {
      gap: Math.round(d.top - m.bottom),
      menuBottom: Math.round(m.bottom), triggerTop: Math.round(d.top),
      menuLeft: Math.round(m.left), menuRight: Math.round(m.right), triggerLeft: Math.round(d.left), triggerRight: Math.round(d.right),
      options: options.length,
      allOptionsVisible: options.every(el => { const r = el.getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1; }),
      doneVisible: br.top >= m.top - 1 && br.bottom <= m.bottom + 1,
      scrolls: dd.scrollHeight > dd.clientHeight + 1,
      insideViewport: m.left >= 0 && m.right <= innerWidth && m.top >= 0 && m.bottom <= innerHeight
    };
  });
  expect(desktop.gap, "menu sits just above the field").toBeGreaterThanOrEqual(4);
  expect(desktop.gap).toBeLessThanOrEqual(6);
  expect(desktop.menuBottom).toBeLessThan(desktop.triggerTop);
  expect(Math.abs(desktop.menuLeft - desktop.triggerLeft)).toBeLessThanOrEqual(1);
  expect(Math.abs(desktop.menuRight - desktop.triggerRight)).toBeLessThanOrEqual(1);
  expect(desktop.options).toBe(11);
  expect(desktop.allOptionsVisible).toBe(true);
  expect(desktop.doneVisible).toBe(true);
  expect(desktop.scrolls).toBe(false);
  expect(desktop.insideViewport).toBe(true);
  await expect(trigger).toHaveAttribute("aria-expanded", "true");

  // Closing with Done after no change keeps the record clean.
  await menu.getByRole("button", { name: "Done" }).click();
  await expect(menu).toBeHidden();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => ({ manual: !!window.hasUnsavedChanges, dirty: window.isDirty?.() }))).toEqual(cleanState);

  // Activating Done with Enter closes the menu and returns focus to the field.
  await trigger.click();
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Done" }).focus();
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => ({ manual: !!window.hasUnsavedChanges, dirty: window.isDirty?.() }))).toEqual(cleanState);

  // Keyboard: Tab enters the menu, Escape closes it and returns focus to the field.
  await trigger.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator(".comp-chk").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => ({ manual: !!window.hasUnsavedChanges, dirty: window.isDirty?.() }))).toEqual(cleanState);

  // Selecting a value and typing an Other value updates the field, label and dirty state.
  await trigger.click();
  await expect(menu).toBeVisible();
  await menu.locator('.comp-chk[value="Amazon"]').check();
  await expect(trigger).toHaveText("Amazon");
  await expect(trigger).toHaveAttribute("aria-label", "Amazon");
  expect(await page.evaluate(() => !!window.hasUnsavedChanges)).toBe(true);
  await expect(page.locator("#comp-chk-other")).toHaveAccessibleName("Other");
  await page.locator("#comp-chk-other").check();
  await expect(page.locator("#comp-other-text")).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const dd = document.getElementById("competitor-dropdown");
    const m = dd.getBoundingClientRect();
    const b = dd.querySelector("button").getBoundingClientRect();
    const d = document.getElementById("competitor-display").getBoundingClientRect();
    return Math.round(d.top - m.bottom) >= 4 && Math.round(d.top - m.bottom) <= 6 && b.bottom <= m.bottom + 1;
  })).toBe(true);
  await page.locator("#comp-other-text").fill("Acme");
  await expect(trigger).toHaveText("Amazon, Acme");
  await menu.getByRole("button", { name: "Done" }).click();
  await expect(menu).toBeHidden();

  // Dark theme uses the dark menu tokens and keeps the menu attached.
  await page.locator("#theme-toggle-btn").click();
  await expect(page.locator("body")).toHaveAttribute("data-theme", "midnight");
  await trigger.click();
  await expect(menu).toBeVisible();
  await page.waitForFunction(() => document.getElementById("competitor-dropdown")?.dataset.dropDirection === "up");
  const dark = await page.evaluate(() => {
    const d = document.getElementById("competitor-display").getBoundingClientRect();
    const dd = document.getElementById("competitor-dropdown");
    const m = dd.getBoundingClientRect();
    const item = getComputedStyle(dd.querySelector(".custom-dropdown-item"));
    return { gap: Math.round(d.top - m.bottom), bg: getComputedStyle(dd).backgroundColor, ink: item.color };
  });
  expect(dark.gap).toBeGreaterThanOrEqual(4);
  expect(dark.gap).toBeLessThanOrEqual(6);
  expect(luminance(dark.bg)).toBeLessThan(0.08);
  expect(luminance(dark.ink)).toBeGreaterThan(0.6);
  await page.keyboard.press("Escape");

  // A resize that moves the trigger off-screen closes the menu instead of leaving it floating.
  await trigger.click();
  await expect(menu).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 600 });
  await expect(menu).toBeHidden();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(errors).toEqual([]);

  // Phone: the menu fits the viewport, shows every option without a cut-off Done button,
  // and reveals the Other input plus Done after Other is checked.
  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const phone = await phoneCtx.newPage();
  const phoneErrors = [];
  await stubExternals(phone, phoneErrors);
  await openApp(phone);
  await phone.locator(".gallery-item").first().click();
  await phone.waitForFunction(() => document.getElementById("competitor-display")?.classList.contains("is-editable"));
  await phone.locator("#competitor-display").scrollIntoViewIfNeeded();
  await phone.locator("#competitor-display").click();
  await phone.waitForFunction(() => document.getElementById("competitor-dropdown")?.dataset.dropDirection);
  const mobile = await phone.evaluate(() => {
    const d = document.getElementById("competitor-display").getBoundingClientRect();
    const dd = document.getElementById("competitor-dropdown");
    const m = dd.getBoundingClientRect();
    const options = [...dd.querySelectorAll(".custom-dropdown-item")];
    return {
      gap: Math.round(d.top - m.bottom),
      allOptionsVisible: options.every(el => { const r = el.getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1; }),
      scrolls: dd.scrollHeight > dd.clientHeight + 1,
      insideViewport: m.left >= 0 && m.right <= innerWidth && m.top >= 0 && m.bottom <= innerHeight,
      doneHidden: getComputedStyle(dd.querySelector("button")).display === "none"
    };
  });
  expect(mobile.gap).toBeGreaterThanOrEqual(4);
  expect(mobile.gap).toBeLessThanOrEqual(6);
  expect(mobile.allOptionsVisible).toBe(true);
  expect(mobile.scrolls).toBe(false);
  expect(mobile.insideViewport).toBe(true);
  expect(mobile.doneHidden).toBe(true);
  await phone.locator("#comp-chk-other").check();
  await expect(phone.locator("#comp-other-text")).toBeVisible();
  await expect.poll(() => phone.evaluate(() => {
    const dd = document.getElementById("competitor-dropdown");
    const m = dd.getBoundingClientRect();
    const input = document.getElementById("comp-other-text").getBoundingClientRect();
    const done = dd.querySelector("button").getBoundingClientRect();
    return input.top >= m.top && input.bottom <= m.bottom + 1 && done.top >= m.top && done.bottom <= m.bottom + 1;
  })).toBe(true);
  expect(phoneErrors).toEqual([]);
  await phoneCtx.close();
});

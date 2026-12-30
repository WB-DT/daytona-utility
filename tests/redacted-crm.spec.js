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

// Relative luminance of an "rgb(r, g, b)" or "color(srgb r g b)" string: dark themes sit below 0.08, light above 0.6.
function luminance(rgb) {
  const text = String(rgb);
  const isSrgb = /^color\(srgb\s/i.test(text);
  const parts = (text.match(/[\d.]+/g) || []).slice(0, 3).map(Number).map(v => {
    const c = isSrgb ? v : v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
}

function contrastRatio(foreground, background) {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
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

  // Closed off-canvas side panel is out of the Tab order; Tab reaches the header and quick views.
  const closedSidebar = await page.evaluate(() => {
    const side = document.getElementById("unified-sidebar");
    return { active: side.classList.contains("active"), visibility: getComputedStyle(side).visibility };
  });
  expect(closedSidebar.active).toBe(false);
  expect(closedSidebar.visibility).toBe("hidden");
  const tabStops = [];
  for (let i = 0; i < 18; i += 1) {
    await page.keyboard.press("Tab");
    tabStops.push(await page.evaluate(() => {
      const el = document.activeElement;
      const r = el.getBoundingClientRect();
      return { id: el.id || "", cls: String(el.className || ""), tag: el.tagName, x: r.x, w: r.width };
    }));
  }
  expect(tabStops.every(stop => stop.x < 1440), "Tab stops stay inside the visible workspace").toBe(true);
  expect(tabStops.some(stop => stop.id === "crm-tools-btn"), "Tab reaches Tools").toBe(true);
  expect(tabStops.filter(stop => /crm-qv/.test(stop.cls)).length, "Tab reaches all five quick views").toBe(5);
  const openSidebarVisibility = await page.evaluate(() => {
    const side = document.getElementById("unified-sidebar");
    side.classList.add("active");
    const visibility = getComputedStyle(side).visibility;
    side.classList.remove("active");
    return visibility;
  });
  expect(openSidebarVisibility, "open side panel stays visible").toBe("visible");
  await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });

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

  // Compact top bar: brand and Tools share row 1 with grouped metrics and session; quick views live in the filter bar on row 2.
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
    const quickButton = document.querySelector("#crm-quickviews .crm-qv");
    const quickStyle = getComputedStyle(quickButton);
    return {
      header,
      brand: box(".crm-brand"),
      quick: box("#crm-quickviews"),
      metrics: box(".crm-metrics"),
      session: box("#header-session-area"),
      filter: box("#filter-bar-container"),
      sort: box("#sort-dropdown"),
      toggle: box("#crm-filter-toggle"),
      reset: box("#filter-reset-toolbar-btn"),
      grid,
      toolsInBrand: document.querySelector(".crm-brand").contains(document.getElementById("crm-tools-btn")),
      filterInHeader: document.getElementById("header-panel").contains(document.getElementById("filter-bar-container")),
      quickInFilter: document.getElementById("filter-bar-container").contains(document.getElementById("crm-quickviews")),
      tabsFit: tabs ? tabs.scrollWidth <= tabs.clientWidth + 1 : false,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      themeInSession: document.getElementById("header-session-area").contains(document.getElementById("theme-toggle-btn")),
      quickButton: {
        borderWidth: quickStyle.borderTopWidth,
        borderStyle: quickStyle.borderTopStyle,
        radius: parseFloat(quickStyle.borderTopLeftRadius),
        height: quickButton.getBoundingClientRect().height,
        background: quickStyle.backgroundColor,
        pressed: quickButton.getAttribute("aria-pressed")
      },
      cardBorder: getComputedStyle(document.querySelector(".col-left .card")).borderTopColor,
      filterBorder: getComputedStyle(document.getElementById("filter-bar-container")).borderTopColor,
      cardBg: getComputedStyle(document.querySelector(".col-left .card")).backgroundColor,
      lightBody: getComputedStyle(document.body).backgroundColor,
      lightHeader: getComputedStyle(document.getElementById("header-panel")).backgroundColor
    };
  });
  expect(layout.header.h).toBeLessThanOrEqual(108);
  expect(layout.filterInHeader).toBe(true);
  expect(layout.themeInSession).toBe(true);
  expect(layout.toolsInBrand, "Tools sits in the brand group").toBe(true);
  expect(layout.quickInFilter, "quick views sit in the filter bar").toBe(true);
  expect(Math.abs(layout.brand.y - layout.metrics.y), "brand and metrics share row 1").toBeLessThanOrEqual(8);
  expect(Math.abs(layout.metrics.y - layout.session.y), "metrics and session share row 1").toBeLessThanOrEqual(8);
  expect(layout.metrics.x).toBeGreaterThanOrEqual(layout.brand.right - 1);
  expect(layout.session.x).toBeGreaterThanOrEqual(layout.metrics.right - 1);
  expect(layout.filter.y).toBeGreaterThanOrEqual(Math.max(layout.brand.bottom, layout.metrics.bottom, layout.session.bottom) - 1);
  expect(layout.filter.bottom).toBeLessThanOrEqual(layout.header.bottom + 1);
  expect(layout.quick.y, "quick views start inside the filter bar").toBeGreaterThanOrEqual(layout.filter.y - 1);
  expect(layout.quick.bottom, "quick views end inside the filter bar").toBeLessThanOrEqual(layout.filter.bottom + 1);
  expect(Math.abs(layout.quick.y - layout.sort.y), "quick views and sort share the filter row").toBeLessThanOrEqual(2);
  expect(Math.abs(layout.quick.y - layout.toggle.y), "quick views and All filters share the filter row").toBeLessThanOrEqual(2);
  expect(layout.reset.x, "Reset Filters stays at the right of the filter bar").toBeGreaterThan(layout.toggle.right);
  expect(layout.quickButton.borderWidth, "quick view buttons have a visible border").toBe("1px");
  expect(layout.quickButton.borderStyle).toBe("solid");
  expect(layout.quickButton.radius, "quick view buttons have rounded corners").toBeGreaterThanOrEqual(4);
  expect(layout.quickButton.height, "quick view button height").toBeGreaterThanOrEqual(28);
  expect(layout.quickButton.pressed).toBe("true");

  // Mouse layout keeps the compact 30px filter controls; only coarse touch pointers get 44px controls.
  const mouseControls = await page.evaluate(() => {
    const box = sel => { const n = document.querySelector(sel); const r = n.getBoundingClientRect(); return { w: r.width, h: r.height }; };
    return {
      coarse: matchMedia("(pointer: coarse)").matches,
      quick: box("#crm-quickviews .crm-qv"),
      sort: box("#sort-dropdown"),
      action: box("#action-filter-container button"),
      toggle: box("#crm-filter-toggle"),
      reset: box("#filter-reset-toolbar-btn")
    };
  });
  expect(mouseControls.coarse, "desktop mouse context is a fine pointer").toBe(false);
  for (const name of ["quick", "sort", "action", "toggle", "reset"]) {
    expect(mouseControls[name].h, `1440px mouse ${name} control stays 30px high`).toBe(30);
  }
  expect(luminance(layout.quickButton.background), "quick view button light surface").toBeGreaterThan(0.8);
  expect(contrastRatio(layout.cardBorder, layout.cardBg), "light card border contrast").toBeGreaterThanOrEqual(2);
  expect(contrastRatio(layout.filterBorder, layout.cardBg), "light filter bar border contrast").toBeGreaterThanOrEqual(2);
  expect(contrastRatio(layout.cardBg, layout.lightBody), "light card and canvas separation").toBeGreaterThanOrEqual(1.15);
  expect(layout.tabsFit).toBe(true);
  expect(layout.overflow).toBeLessThanOrEqual(0);

  // N-1: quick views, All filters and Reset Filters read as three different actions.
  const actionKinds = await page.evaluate(() => {
    const label = document.querySelector('.crm-qv-label');
    const tabs = document.querySelector('#crm-quickviews .crm-qv-tabs');
    const active = document.querySelector('.crm-qv.is-active');
    const inactive = document.querySelector('.crm-qv:not(.is-active)');
    const toggle = document.getElementById('crm-filter-toggle');
    const reset = document.getElementById('filter-reset-toolbar-btn');
    const css = node => getComputedStyle(node);
    return {
      labelText: label ? label.textContent.trim() : '',
      labelDisplay: label ? css(label).display : 'none',
      trackBg: css(tabs).backgroundColor,
      activeBg: css(active).backgroundColor,
      inactiveBg: css(inactive).backgroundColor,
      toggleBorderStyle: css(toggle).borderTopStyle,
      toggleIcon: getComputedStyle(toggle, '::before').content,
      toggleChevron: getComputedStyle(toggle, '::after').content,
      toggleControls: toggle.getAttribute('aria-controls'),
      advancedId: document.querySelector('.crm-advanced-filters').id,
      toggleTitle: toggle.getAttribute('title') || '',
      viewTitles: Array.from(document.querySelectorAll('.crm-qv'), b => b.getAttribute('title') || ''),
      resetBg: css(reset).backgroundColor,
      resetTitle: reset.getAttribute('title') || ''
    };
  });
  expect(actionKinds.labelText, 'quick views have a visible Views label').toBe('Views');
  expect(actionKinds.labelDisplay).not.toBe('none');
  expect(luminance(actionKinds.trackBg), 'quick view track is tinted').toBeLessThan(0.95);
  expect(luminance(actionKinds.activeBg), 'active quick view is a raised white tab').toBeGreaterThan(0.9);
  expect(actionKinds.activeBg).not.toBe(actionKinds.inactiveBg);
  expect(actionKinds.toggleBorderStyle, 'All filters uses a dashed disclosure border').toBe('dashed');
  expect(actionKinds.toggleIcon, 'All filters shows a funnel icon').not.toBe('none');
  expect(actionKinds.toggleChevron, 'All filters shows a chevron').not.toBe('none');
  expect(actionKinds.toggleControls, 'All filters names the panel it opens').toBe(actionKinds.advancedId);
  expect(actionKinds.toggleControls).toBe('crm-advanced-filters');
  expect(actionKinds.toggleTitle).toMatch(/more filters/i);
  expect(actionKinds.viewTitles.every(title => /^View /.test(title)), 'each quick view explains its view').toBe(true);
  expect(luminance(actionKinds.resetBg), 'Reset Filters has a red-tinted surface').toBeLessThan(0.97);
  expect(actionKinds.resetTitle).toMatch(/Reset all filters/i);
  // Bottom workspace keeps the space freed by the tighter header.
  expect(layout.grid.y).toBeLessThanOrEqual(132);
  expect(layout.grid.h).toBeGreaterThanOrEqual(750);
  expect(luminance(layout.lightBody)).toBeGreaterThan(0.6);
  expect(luminance(layout.lightHeader)).toBeGreaterThan(0.6);

  // Sort select expands to fit the selected option text, including the native arrow.
  const compactSortWidth = await page.evaluate(() => document.getElementById("sort-dropdown").getBoundingClientRect().width);
  await page.selectOption("#sort-dropdown", { label: "Note Date (Descending)" });
  await page.waitForTimeout(200);
  const longSort = await page.evaluate(() => {
    const select = document.getElementById("sort-dropdown");
    const style = getComputedStyle(select);
    const canvas = document.createElement("canvas").getContext("2d");
    canvas.font = style.font || [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
    const label = select.options[select.selectedIndex].text;
    const textWidth = canvas.measureText(label).width;
    const contentWidth = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return { label, width: select.getBoundingClientRect().width, textWidth, contentWidth, headerH: document.getElementById("header-panel").getBoundingClientRect().height, overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  expect(longSort.label).toBe("Note Date (Descending)");
  expect(longSort.width).toBeGreaterThan(compactSortWidth);
  expect(longSort.contentWidth - longSort.textWidth, "sort select leaves room for the label and arrow").toBeGreaterThanOrEqual(18);
  expect(longSort.headerH).toBeLessThanOrEqual(108);
  expect(longSort.overflow).toBeLessThanOrEqual(0);
  await page.selectOption("#sort-dropdown", { label: "Company (A-Z)" });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.getElementById("sort-dropdown").getBoundingClientRect().width)).toBeLessThanOrEqual(compactSortWidth + 1);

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
  // Escape closes All filters while focus stays on the toggle and returns focus there.
  await page.locator("#crm-filter-toggle").focus();
  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toHaveClass(/crm-filters-open/);
  await expect(page.locator("#crm-filter-toggle")).toHaveText("All filters");
  await expect(page.locator(".crm-advanced-filters")).toBeHidden();
  expect(await page.evaluate(() => document.activeElement.id)).toBe("crm-filter-toggle");
  // Reopen and close with the button for the remaining checks.
  await page.locator("#crm-filter-toggle").click();
  await expect(page.locator(".crm-advanced-filters")).toBeVisible();
  await expect(page.locator("#crm-filter-toggle")).toHaveAttribute("title", "Hide the extra filters");
  await page.locator("#crm-filter-toggle").click();
  await expect(page.locator("#crm-filter-toggle")).toHaveText("All filters");
  await expect(page.locator("#crm-filter-toggle")).toHaveAttribute("title", "Open more filters: follow-up, notes and email");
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
    { width: 390, height: 844, name: "phone-390.png", maxHeader: 140, tabsFit: true, checkPopover: true, phoneFilterBar: true },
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
        quickInFilter: document.getElementById("filter-bar-container").contains(document.getElementById("crm-quickviews")),
        quickCount: document.querySelectorAll("#crm-quickviews .crm-qv").length,
        resetAria: document.getElementById("filter-reset-toolbar-btn")?.getAttribute("aria-label") || ""
      };
    });
    expect(info.overflow, `${item.width}px page overflow`).toBeLessThanOrEqual(0);
    expect(info.header.h, `${item.width}px header height`).toBeLessThanOrEqual(item.maxHeader);
    expect(info.quickInFilter, `${item.width}px quick views inside filter bar`).toBe(true);
    expect(info.quick.right, `${item.width}px quick views inside header`).toBeLessThanOrEqual(info.header.right + 1);
    expect(info.quick.y, `${item.width}px quick views inside filter bar top`).toBeGreaterThanOrEqual(info.filter.y - 1);
    expect(info.quick.bottom, `${item.width}px quick views inside filter bar bottom`).toBeLessThanOrEqual(info.filter.bottom + 1);
    expect(info.tabs.right, `${item.width}px tabs inside header`).toBeLessThanOrEqual(info.header.right + 1);
    expect(info.quickCount).toBe(5);
    expect(info.theme.visible, `${item.width}px theme button visible`).toBe(true);
    expect(info.theme.parent).toBe("header-session-area");
    expect(info.theme.w).toBeGreaterThanOrEqual(28);
    expect(info.theme.h).toBeGreaterThanOrEqual(28);
    expect(info.grid.y, `${item.width}px grid starts below header`).toBeGreaterThanOrEqual(info.header.bottom);
    if (item.tabsFit) expect(info.tabsFit, `${item.width}px quick view tabs fit without clipping`).toBe(true);

    // Phone filter controls and workspace footer buttons meet the 44px tap target floor.
    if (item.width <= 560) {
      const tap = await page.evaluate(() => {
        const size = el => {
          const r = el.getBoundingClientRect();
          return { name: el.id || (el.innerText || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 20), w: r.width, h: r.height };
        };
        const quick = Array.from(document.querySelectorAll("#crm-quickviews .crm-qv"), size);
        const filters = ["#sort-dropdown", "#action-filter-container button", "#crm-filter-toggle", "#filter-reset-toolbar-btn"].map(sel => size(document.querySelector(sel)));
        const footer = Array.from(document.querySelectorAll("#workspace-controls-footer .btn-secondary"), size);
        return [...quick, ...filters, ...footer];
      });
      for (const target of tap) {
        expect(target.w, `${item.width}px tap target width: ${target.name}`).toBeGreaterThanOrEqual(44);
        expect(target.h, `${item.width}px tap target height: ${target.name}`).toBeGreaterThanOrEqual(44);
      }
    }

    // Wider desktop mouse windows keep the compact 30px filter controls.
    if (item.width > 900) {
      const mouse = await page.evaluate(() => {
        const h = sel => document.querySelector(sel).getBoundingClientRect().height;
        return {
          coarse: matchMedia("(pointer: coarse)").matches,
          quick: h("#crm-quickviews .crm-qv"),
          sort: h("#sort-dropdown"),
          action: h("#action-filter-container button"),
          toggle: h("#crm-filter-toggle"),
          reset: h("#filter-reset-toolbar-btn")
        };
      });
      expect(mouse.coarse, `${item.width}px mouse context is a fine pointer`).toBe(false);
      for (const name of ["quick", "sort", "action", "toggle", "reset"]) {
        expect(mouse[name], `${item.width}px mouse ${name} control stays 30px high`).toBe(30);
      }
    }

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

    if (item.phoneFilterBar) {
      expect(info.reset.w).toBeGreaterThanOrEqual(44);
      expect(info.resetAria).toBe("Reset filters");
      expect(info.filter.h, `${item.width}px phone filter bar height`).toBeLessThanOrEqual(104);
      expect(info.reset.right, `${item.width}px reset stays inside the filter bar`).toBeLessThanOrEqual(info.filter.right + 1);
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
    if (item.phoneFilterBar) {
      // On phones a filter choice collapses the overlay and returns focus to the toggle.
      await page.locator('.crm-advanced-filters input[type="checkbox"]').first().check();
      await page.waitForTimeout(250);
      await expect(page.locator("body")).not.toHaveClass(/crm-filters-open/);
      expect(await page.evaluate(() => document.activeElement.id)).toBe("crm-filter-toggle");
      await page.locator("#filter-reset-toolbar-btn").click();
      await page.waitForTimeout(200);
      // The 390px sort select still shows its longest option text in full.
      await page.selectOption("#sort-dropdown", { label: "Note Date (Descending)" });
      await page.waitForTimeout(200);
      const phoneSort = await page.evaluate(() => {
        const select = document.getElementById("sort-dropdown");
        const style = getComputedStyle(select);
        const canvas = document.createElement("canvas").getContext("2d");
        canvas.font = style.font || [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
        const label = select.options[select.selectedIndex].text;
        const contentWidth = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return { textWidth: canvas.measureText(label).width, contentWidth, overflow: document.documentElement.scrollWidth - window.innerWidth };
      });
      expect(phoneSort.contentWidth - phoneSort.textWidth, "390px sort select shows the full label").toBeGreaterThanOrEqual(18);
      expect(phoneSort.overflow).toBeLessThanOrEqual(0);
      await page.selectOption("#sort-dropdown", { label: "Company (A-Z)" });
      await page.waitForTimeout(200);
    } else {
      await page.locator("#crm-filter-toggle").click();
    }

    await shot(page, OUT_DIR, item.name);
    expect(errors).toEqual([]);
    await context.close();
  }

  // Width sweep: no page overflow, quick views stay inside the filter bar, tabs fit above 332px.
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
        quickInFilter: document.getElementById("filter-bar-container").contains(document.getElementById("crm-quickviews")),
        overflow: document.documentElement.scrollWidth - window.innerWidth
      };
    });
    expect(m.overflow, `${width}px overflow`).toBeLessThanOrEqual(0);
    expect(m.quickInFilter, `${width}px quick views inside filter bar`).toBe(true);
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

test("Redacted CRM: unified form fits every width and every host dark theme stays readable", async ({ browser }) => {
  test.setTimeout(180000);
  // Phone: the unified form is one column with strategy first, then contact tiles, quick copy and note.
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
    const host = document.getElementById("profile-column");
    const ws = document.querySelector(".card.workspace");
    const form = document.getElementById("crm-form-body");
    const fields = [...form.children].filter(el => el.getBoundingClientRect().width > 0);
    const contacts = fields.filter(el => el.classList.contains("crm-contact-copy"));
    const order = {
      strategy: fields.findIndex(el => el.classList.contains("crm-field-strategy")),
      contact: fields.findIndex(el => el.classList.contains("crm-contact-copy")),
      quickCopy: fields.findIndex(el => el.id === "workspace-copy-toolbar"),
      note: fields.findIndex(el => el.classList.contains("crm-field-note")),
      footer: fields.findIndex(el => el.id === "workspace-controls-footer")
    };
    const left = document.getElementById("left-workspace-panel");
    const right = document.getElementById("right-workspace-panel");
    const formRect = form.getBoundingClientRect();
    return {
      ws: box(".card.workspace"),
      host: box("#profile-column"),
      form: box("#crm-form-body"),
      cols: getComputedStyle(form).gridTemplateColumns.split(" ").length,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      formOver: form.scrollWidth - form.clientWidth,
      wsOver: ws.scrollWidth - ws.clientWidth,
      hostOver: host.scrollWidth - host.clientWidth,
      hostOverflowY: getComputedStyle(host).overflowY,
      hostScrolls: host.scrollHeight > host.clientHeight + 1,
      leftHidden: left.hidden && getComputedStyle(left).display === "none",
      rightHidden: right.hidden && getComputedStyle(right).display === "none",
      firstFieldStrategy: fields[0]?.classList.contains("crm-field-strategy") === true,
      order,
      strategy: box(".crm-field-strategy"),
      contact: box(".crm-contact-copy"),
      contactWidths: contacts.map(el => Math.round(el.getBoundingClientRect().width)),
      contactTops: contacts.map(el => Math.round(el.getBoundingClientRect().top)),
      contactReadOnly: Array.from(document.querySelectorAll("#crm-form-body .crm-contact-copy input")).every(input => input.readOnly),
      quickCopy: box("#workspace-copy-toolbar"),
      noteField: box(".crm-field-note"),
      notesW: document.getElementById("qb-notes-input").getBoundingClientRect().width,
      footer: box("#workspace-controls-footer"),
      footerHeights: [...new Set(Array.from(document.querySelectorAll("#workspace-controls-footer .btn-secondary")).map(b => Math.round(b.getBoundingClientRect().height)))],
      copyHeights: Array.from(document.querySelectorAll("#workspace-copy-toolbar .workspace-copy-btn")).map(b => Math.round(b.getBoundingClientRect().height)),
      quickGroups: Array.from(document.querySelectorAll("#quick-action-grid .crm-quick-group")).map(g => g.dataset.quickGroup),
      contentFits: fields.every(el => {
        const r = el.getBoundingClientRect();
        return r.left >= formRect.left - 1 && r.right <= formRect.right + 1;
      })
    };
  });
  const stack = await measure();
  expect(stack.cols, "phone form is one column").toBe(1);
  expect(stack.overflow, "390px page overflow").toBeLessThanOrEqual(0);
  expect(stack.formOver, "390px form overflow").toBeLessThanOrEqual(0);
  expect(stack.wsOver, "390px sheet overflow").toBeLessThanOrEqual(0);
  expect(stack.hostOver, "390px host overflow").toBeLessThanOrEqual(0);
  expect(stack.leftHidden && stack.rightHidden, "old split panels stay hidden").toBe(true);
  expect(stack.firstFieldStrategy, "strategy panel is the first form field").toBe(true);
  expect(stack.order.strategy).toBeLessThan(stack.order.contact);
  expect(stack.order.contact).toBeLessThan(stack.order.quickCopy);
  expect(stack.order.quickCopy).toBeLessThan(stack.order.note);
  expect(stack.order.note).toBeLessThan(stack.order.footer);
  expect(stack.strategy.bottom, "strategy panel sits above contact tiles").toBeLessThanOrEqual(stack.contact.y + 1);
  expect(stack.quickCopy.bottom, "quick copy sits above the note").toBeLessThanOrEqual(stack.noteField.y + 1);
  expect(stack.contactWidths.length, "three contact tiles").toBe(3);
  expect(Math.min(...stack.contactWidths), "phone contact tiles span the form").toBeGreaterThanOrEqual(300);
  expect(stack.contactTops[0]).toBeLessThan(stack.contactTops[1]);
  expect(stack.contactTops[1]).toBeLessThan(stack.contactTops[2]);
  expect(stack.contactReadOnly, "contact tiles are copy-only").toBe(true);
  expect(stack.quickGroups, "quick links keep Tools and Scripts groups").toEqual(["tools", "scripts"]);
  expect(stack.notesW, "phone note width").toBeGreaterThanOrEqual(300);
  expect(stack.copyHeights.length, "quick copy buttons exist").toBeGreaterThan(0);
  expect(Math.min(...stack.copyHeights), "phone quick copy tap height").toBeGreaterThanOrEqual(44);
  expect(stack.contentFits, "phone form fields stay inside the form").toBe(true);
  expect(stack.footer.right).toBeLessThanOrEqual(stack.ws.right + 1);
  expect(stack.footer.bottom).toBeLessThanOrEqual(stack.ws.bottom + 1);
  await phone.evaluate(() => { document.querySelector(".card.workspace").scrollIntoView({ block: "start" }); });
  await phone.waitForTimeout(250);
  await shot(phone, OUT_DIR, "workspace-390.png");
  // At 320px with an account open the fields and footer buttons still fit inside the card.
  await phone.setViewportSize({ width: 320, height: 568 });
  await phone.waitForTimeout(300);
  const narrow = await measure();
  const narrowButtons = await phone.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll("#workspace-controls-footer .btn-secondary"));
    return {
      clipped: buttons.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.id || b.textContent.trim()),
      heights: buttons.map(b => Math.round(b.getBoundingClientRect().height))
    };
  });
  expect(narrow.cols, "320px form is one column").toBe(1);
  expect(narrow.overflow, "320px page overflow").toBeLessThanOrEqual(0);
  expect(narrow.formOver, "320px form overflow").toBeLessThanOrEqual(0);
  expect(narrow.contentFits, "320px form fields stay inside the form").toBe(true);
  expect(narrow.notesW, "320px note width").toBeGreaterThanOrEqual(250);
  expect(narrowButtons.clipped, "320px footer button labels fit").toEqual([]);
  expect(narrowButtons.heights, "320px footer button height").toEqual([44, 44, 44]);
  expect(narrow.footer.bottom, "320px footer inside card").toBeLessThanOrEqual(narrow.ws.bottom + 1);
  // One column holds through 640px; from 641px the six-column form returns with no overflow.
  await phone.setViewportSize({ width: 640, height: 844 });
  await phone.waitForTimeout(250);
  expect((await measure()).cols, "640px form is one column").toBe(1);
  await phone.setViewportSize({ width: 760, height: 844 });
  await phone.waitForTimeout(250);
  const wide = await measure();
  expect(wide.cols, "760px form uses six columns").toBe(6);
  expect(wide.overflow, "760px page overflow").toBeLessThanOrEqual(0);
  expect(wide.formOver, "760px form overflow").toBeLessThanOrEqual(0);
  expect(wide.strategy.bottom, "760px strategy stays above contact tiles").toBeLessThanOrEqual(wide.contact.y + 1);
  expect(Math.min(...wide.contactWidths), "760px contact tiles fit three across").toBeGreaterThanOrEqual(210);
  expect(wide.contactTops.every(top => Math.abs(top - wide.contactTops[0]) <= 1), "760px contact tiles share one row").toBe(true);
  // 768-900px uses the single wide column: the full-width form keeps six columns and fits.
  for (const width of [768, 900]) {
    await phone.setViewportSize({ width, height: 844 });
    await phone.waitForTimeout(300);
    const single = await measure();
    expect(single.cols, `${width}px form uses six columns`).toBe(6);
    expect(single.host.w, `${width}px middle column width`).toBeGreaterThanOrEqual(width === 900 ? 800 : 700);
    expect(single.overflow, `${width}px page overflow`).toBeLessThanOrEqual(0);
    expect(single.formOver, `${width}px form overflow`).toBeLessThanOrEqual(0);
    expect(single.contentFits, `${width}px form fields fit`).toBe(true);
  }
  // 901-1279px keeps the six-column form inside the narrower middle column.
  // The form host scrolls so the footer stays reachable without page overflow.
  for (const width of [901, 1024, 1200, 1279]) {
    await phone.setViewportSize({ width, height: 844 });
    await phone.waitForTimeout(300);
    const narrowCol = await measure();
    expect(narrowCol.cols, `${width}px form uses six columns`).toBe(6);
    expect(narrowCol.host.w, `${width}px middle column width`).toBeGreaterThanOrEqual(360);
    expect(narrowCol.hostOverflowY, `${width}px form host scroll`).toBe("auto");
    expect(narrowCol.overflow, `${width}px page overflow`).toBeLessThanOrEqual(0);
    expect(narrowCol.formOver, `${width}px form overflow`).toBeLessThanOrEqual(0);
    expect(narrowCol.wsOver, `${width}px sheet overflow`).toBeLessThanOrEqual(0);
    expect(narrowCol.hostOver, `${width}px host overflow`).toBeLessThanOrEqual(0);
    expect(narrowCol.contentFits, `${width}px form fields fit`).toBe(true);
    expect(narrowCol.firstFieldStrategy, `${width}px strategy is first`).toBe(true);
    expect(Math.min(...narrowCol.contactWidths), `${width}px contact tiles fit`).toBeGreaterThanOrEqual(100);
    expect(narrowCol.notesW, `${width}px note width`).toBeGreaterThanOrEqual(300);
    expect(narrowCol.footer.right, `${width}px footer fits the sheet`).toBeLessThanOrEqual(narrowCol.ws.right + 1);
    expect(narrowCol.footer.bottom, `${width}px footer inside sheet`).toBeLessThanOrEqual(narrowCol.ws.bottom + 1);
  }
  // At 1024px the middle column scrolls to the form footer while the form stays in bounds.
  await phone.setViewportSize({ width: 1024, height: 844 });
  await phone.waitForTimeout(300);
  const scrolled = await phone.evaluate(() => {
    const host = document.getElementById("profile-column");
    host.scrollTop = host.scrollHeight;
    const footer = document.getElementById("workspace-controls-footer").getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    const ws = document.querySelector(".card.workspace");
    return {
      scrolled: host.scrollTop > 0,
      footerVisible: footer.top >= hostRect.top - 1 && footer.bottom <= hostRect.bottom + 1,
      hostOver: host.scrollWidth - host.clientWidth,
      wsOver: ws.scrollWidth - ws.clientWidth,
      overflow: document.documentElement.scrollWidth - window.innerWidth
    };
  });
  expect(scrolled.scrolled, "middle column scrolls").toBe(true);
  expect(scrolled.footerVisible, "workspace footer reachable by scrolling").toBe(true);
  expect(scrolled.hostOver, "scrolled host overflow").toBeLessThanOrEqual(0);
  expect(scrolled.wsOver, "scrolled sheet overflow").toBeLessThanOrEqual(0);
  expect(scrolled.overflow, "scrolled page overflow").toBeLessThanOrEqual(0);
  await phone.waitForTimeout(200);
  await shot(phone, OUT_DIR, "workspace-1024.png");
  // From 1280px the middle column is wider again and the form still fits without overflow.
  for (const width of [1280, 1440]) {
    await phone.setViewportSize({ width, height: 844 });
    await phone.waitForTimeout(300);
    const desktop = await measure();
    expect(desktop.cols, `${width}px form uses six columns`).toBe(6);
    expect(desktop.host.w, `${width}px middle column width`).toBeGreaterThan(width === 1440 ? 700 : 600);
    expect(desktop.overflow, `${width}px page overflow`).toBeLessThanOrEqual(0);
    expect(desktop.formOver, `${width}px form overflow`).toBeLessThanOrEqual(0);
    expect(desktop.contentFits, `${width}px form fields fit`).toBe(true);
    expect(desktop.notesW, `${width}px note width`).toBeGreaterThanOrEqual(560);
    expect(desktop.footer.right, `${width}px footer fits the sheet`).toBeLessThanOrEqual(desktop.ws.right + 1);
  }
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
    const history = document.getElementById("history-column");
    const altLabel = document.getElementById("alt-address-show-inactive")?.closest("label");
    const altSpan = altLabel?.querySelector("span");
    const historyToolbar = Array.from(document.querySelectorAll("#history-column .history-toolbar > *")).filter(el => el.getBoundingClientRect().width > 0);
    return {
      quickClipped: quick.filter(b => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map(b => b.textContent.trim()),
      smallTiles: tileTargets.filter(el => el.getBoundingClientRect().height < 24).length,
      footerHeights: [...new Set(footerBtns.map(b => Math.round(b.getBoundingClientRect().height)))],
      historyExists: !!history,
      historyOverflow: history ? history.scrollWidth - history.clientWidth : 999,
      historyToolbarHeights: [...new Set(historyToolbar.map(el => Math.round(el.getBoundingClientRect().height)))],
      historyClipped: Array.from(document.querySelectorAll("#history-column .history-logistics-toggle span, #history-column .history-compact-toggle, #history-column .history-up-select-button span")).filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent.trim()),
      altFilter: altLabel ? { w: altLabel.getBoundingClientRect().width, h: altLabel.getBoundingClientRect().height, labelShown: !!altSpan && altSpan.getBoundingClientRect().width > 0 && getComputedStyle(altSpan).display !== "none" } : null,
      altExpand: document.querySelector("#alt-address-section .alt-address-expand")?.getBoundingClientRect().height || 0
    };
  });
  expect(middle.quickClipped, "quick-action labels are not clipped").toEqual([]);
  expect(middle.smallTiles, "contact tile targets are at least 24px").toBe(0);
  expect(middle.footerHeights, "footer buttons share one height").toEqual([44]);
  expect(middle.historyExists, "note history column is visible at 1440").toBe(true);
  expect(middle.historyOverflow, "note history column has no horizontal overflow").toBeLessThanOrEqual(0);
  expect(middle.historyToolbarHeights, "note history toolbar controls share one height").toEqual([32]);
  expect(middle.historyClipped, "note history toolbar labels are not clipped").toEqual([]);
  expect(middle.altFilter?.labelShown, "Show inactive label is visible").toBe(true);
  expect(middle.altFilter?.h, "Show inactive target is at least 24px").toBeGreaterThanOrEqual(24);
  expect(middle.altExpand, "alt-address expand target is at least 24px").toBeGreaterThanOrEqual(24);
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

  // The unified form keeps the trigger just at the fold at 600px tall, so resize to 480px
  // to move it off-screen; the menu must close instead of floating without its field.
  await trigger.click();
  await expect(menu).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 480 });
  await expect(menu).toBeHidden();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(errors).toEqual([]);

  // Phone: the menu attaches on the side with room, fits the viewport, shows every option
  // without a cut-off Done button, and reveals the Other input plus Done after Other is checked.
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
    const dir = dd.dataset.dropDirection;
    return {
      dir,
      gap: Math.round(dir === "up" ? d.top - m.bottom : m.top - d.bottom),
      aligned: Math.abs(m.left - d.left) <= 1 && Math.abs(m.right - d.right) <= 1,
      allOptionsVisible: options.every(el => { const r = el.getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1; }),
      scrolls: dd.scrollHeight > dd.clientHeight + 1,
      insideViewport: m.left >= 0 && m.right <= innerWidth && m.top >= 0 && m.bottom <= innerHeight,
      doneHidden: getComputedStyle(dd.querySelector("button")).display === "none"
    };
  });
  expect(["up", "down"]).toContain(mobile.dir);
  expect(mobile.gap, "phone menu sits next to the field").toBeGreaterThanOrEqual(4);
  expect(mobile.gap).toBeLessThanOrEqual(6);
  expect(mobile.aligned, "phone menu aligns with the field").toBe(true);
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

test("Redacted CRM: timeline long-note controls, bulk header wrap and expanded alt-address cards fit", async ({ page }) => {
  test.setTimeout(150000);
  const errors = [];
  await stubExternals(page, errors);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);

  const firstCardText = await page.locator(".gallery-item").first().innerText();
  const accountNumber = (firstCardText.match(/C\d{7}/) || ["C9100036"])[0];
  const dayAgo = offset => new Date(Date.now() - offset * 86400000).toISOString();
  const longNote = "Long customer note: " + Array.from({ length: 16 }, (_, i) =>
    `Sent updated pricing sheet ${i + 1} and confirmed the delivery window for the branch office.`
  ).join(" ") + " Reference: https://example.test/" + "a".repeat(64);
  const timelineRows = [
    {
      cr714_dt_act_fctblid: "stub-long-note", cr714_activitydate: dayAgo(1), cr714_notedate: dayAgo(1),
      cr714_activitytype: "General Note", cr714_notetext: longNote, cr714_notetextraw: longNote,
      cr714_emailsubject: "", cr714_emailbody: "", cr714_sourcetype: "ACT Fact Table",
      cr714_sourcetable: "cr714_dt_act_fctbls", cr714_repfromnote: "Test Rep", cr714_accountnumber: accountNumber
    },
    {
      cr714_dt_act_fctblid: "stub-short-note", cr714_activitydate: dayAgo(2), cr714_notedate: dayAgo(2),
      cr714_activitytype: "Save", cr714_notetext: "Short follow-up note for the account.", cr714_notetextraw: "Short follow-up note for the account.",
      cr714_emailsubject: "", cr714_emailbody: "", cr714_sourcetype: "ACT Fact Table",
      cr714_sourcetable: "cr714_dt_act_fctbls", cr714_repfromnote: "Test Rep", cr714_accountnumber: accountNumber
    }
  ];
  // The local shelf filter compares ISO dates as numbers and drops timeline rows; stub the
  // authorized GET with the same row shape the live timeline reads, then click a real card.
  await page.evaluate(rows => {
    const original = window.actAuthorizedFetch;
    window.actAuthorizedFetch = async function (url, options = {}, scope, allowInteractive) {
      const href = String(url || "");
      const json = body => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
      if (href.includes("/cr714_dt_act_fctbls") && String(options.method || "GET").toUpperCase() === "GET") return json({ value: rows });
      if (href.includes("/Account_ActivityPointers")) return json({ value: [] });
      if (href.includes("/customeraddresses")) return json({ value: Array.isArray(window.__altStubRows) ? window.__altStubRows : [] });
      return original.call(this, url, options, scope, allowInteractive);
    };
  }, timelineRows);
  await page.locator(".gallery-item").first().click();
  await expect(page.locator("#acct-number-header")).toHaveText(accountNumber);
  const timelineSection = "#history-column #qb-notes-preview .tlsec-cohesive";
  const longBody = page.locator(`${timelineSection} .tlbody.is-note-preview`);
  await expect(longBody).toHaveCount(1);
  await expect(longBody).toBeVisible();
  await expect(page.locator(`${timelineSection} .tlnote-expand`)).toBeVisible();
  await expect(page.locator(`${timelineSection} .tlnote-preview-label`)).toBeVisible();

  const note = await page.evaluate(() => {
    const section = document.querySelector("#history-column #qb-notes-preview .tlsec-cohesive");
    const body = section.querySelector(".tlbody.is-note-preview");
    const card = body.closest(".tlcard");
    const expand = section.querySelector(".tlnote-expand");
    const label = section.querySelector(".tlnote-preview-label");
    const wrap = section.querySelector(".tlnote-expand-wrap");
    const after = getComputedStyle(body, "::after");
    const labelStyle = getComputedStyle(label);
    const labelBefore = getComputedStyle(label, "::before");
    const cardRect = card.getBoundingClientRect();
    const wrapRect = wrap.getBoundingClientRect();
    return {
      cardBg: getComputedStyle(card).backgroundColor,
      bodyFont: parseFloat(getComputedStyle(body).fontSize),
      expandFont: parseFloat(getComputedStyle(expand).fontSize),
      expandHeight: expand.getBoundingClientRect().height,
      expandText: expand.innerText.trim(),
      labelFont: parseFloat(labelStyle.fontSize),
      labelHeight: label.getBoundingClientRect().height,
      labelText: label.innerText.trim(),
      labelBg: labelStyle.backgroundColor,
      labelColor: labelStyle.color,
      labelBeforeContent: labelBefore.content,
      labelBeforeColor: labelBefore.color,
      labelBorderTopWidth: labelStyle.borderTopWidth,
      labelBorderRightWidth: labelStyle.borderRightWidth,
      labelBorderBottomWidth: labelStyle.borderBottomWidth,
      labelBorderLeftWidth: labelStyle.borderLeftWidth,
      labelBorderLeftStyle: labelStyle.borderLeftStyle,
      labelRadius: labelStyle.borderRadius,
      labelBoxShadow: labelStyle.boxShadow,
      labelCursor: labelStyle.cursor,
      labelPointerEvents: labelStyle.pointerEvents,
      labelUserSelect: labelStyle.userSelect,
      fade: {
        content: after.content,
        display: after.display,
        position: after.position,
        height: parseFloat(after.height),
        background: after.backgroundImage,
        pointerEvents: after.pointerEvents
      },
      wrapInsideCard: wrapRect.left >= cardRect.left - 1 && wrapRect.right <= cardRect.right + 1,
      wrapOverflow: wrap.scrollWidth - wrap.clientWidth,
      bodyOverflow: body.scrollWidth - body.clientWidth,
      cardOverflow: card.scrollWidth - card.clientWidth,
      feedOverflow: document.getElementById("qb-notes-preview").scrollWidth - document.getElementById("qb-notes-preview").clientWidth,
      historyOverflow: document.getElementById("history-column").scrollWidth - document.getElementById("history-column").clientWidth,
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
    };
  });
  expect(note.bodyFont, "preview note text font size").toBeGreaterThanOrEqual(11);
  expect(note.bodyFont, "preview note text font size").toBeLessThanOrEqual(12);
  expect(note.expandFont, "Read full note font size").toBeGreaterThanOrEqual(11);
  expect(note.expandFont, "Read full note font size").toBeLessThanOrEqual(12);
  expect(note.labelFont, "note preview label font size").toBeGreaterThanOrEqual(11);
  expect(note.labelFont, "note preview label font size").toBeLessThanOrEqual(12);
  expect(note.expandHeight, "Read full note control height").toBeGreaterThanOrEqual(28);
  expect(note.expandHeight, "Read full note control height").toBeLessThanOrEqual(32);
  expect(note.labelHeight, "note preview label height").toBeGreaterThanOrEqual(28);
  expect(note.labelHeight, "note preview label height").toBeLessThanOrEqual(32);
  expect(note.expandText).toMatch(/Read full note/i);
  expect(note.labelText).toMatch(/7-line summary/i);
  expect(note.labelBeforeContent).toMatch(/Preview/);
  expect(luminance(note.labelBg), "light note preview label background").toBeGreaterThan(0.8);
  expect(note.labelBg, "light status label uses the card surface, not a pill fill").toBe(note.cardBg);
  expect(contrastRatio(note.labelColor, note.labelBg), "light note preview label contrast").toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(note.labelBeforeColor, note.labelBg), "light Preview tag contrast").toBeGreaterThanOrEqual(4.5);
  expect(note.labelBorderTopWidth, "light status label has no top border").toBe("0px");
  expect(note.labelBorderRightWidth, "light status label has no right border").toBe("0px");
  expect(note.labelBorderBottomWidth, "light status label has no bottom border").toBe("0px");
  expect(note.labelBorderLeftWidth, "light status label has a left accent line").toBe("2px");
  expect(note.labelBorderLeftStyle, "light status label left accent style").toBe("solid");
  expect(note.labelRadius, "light status label is not a rounded pill").toBe("0px");
  expect(note.labelBoxShadow, "light status label has no elevation").toBe("none");
  expect(note.labelCursor, "light status label cursor is not a click cursor").toBe("default");
  expect(note.labelPointerEvents, "light status label ignores pointer events").toBe("none");
  expect(note.labelUserSelect, "light status label text is not selectable").toBe("none");
  expect(note.fade.display).not.toBe("none");
  expect(note.fade.content).not.toBe("none");
  expect(note.fade.position).toBe("absolute");
  expect(note.fade.height, "preview fade height").toBeGreaterThanOrEqual(28);
  expect(note.fade.height, "preview fade height").toBeLessThanOrEqual(32);
  expect(note.fade.background).toContain("linear-gradient");
  expect(note.fade.pointerEvents).toBe("none");
  expect(note.wrapInsideCard, "long-note controls stay inside the card").toBe(true);
  expect(note.wrapOverflow, "long-note controls overflow").toBeLessThanOrEqual(1);
  expect(note.bodyOverflow, "preview note overflow").toBeLessThanOrEqual(1);
  expect(note.cardOverflow, "timeline card overflow").toBeLessThanOrEqual(1);
  expect(note.feedOverflow, "timeline feed overflow").toBeLessThanOrEqual(0);
  expect(note.historyOverflow, "history column overflow").toBeLessThanOrEqual(0);
  expect(note.pageOverflow, "page overflow with long note").toBeLessThanOrEqual(0);

  // The cohesive timeline does not render a bulk-owner bar; add the host .tlsec + .tlbulkwrap
  // markup and check it drops onto its own wrapped row inside the column.
  const bulk = await page.evaluate(() => {
    const feed = document.getElementById("qb-notes-preview");
    const section = document.createElement("section");
    section.className = "tlsec";
    section.innerHTML = '<div class="tlhead"><div><b>★ Note History</b><small>Bulk owner correction</small></div><div class="tlbulkwrap"><span class="tlbulkstatus">3 notes need an owner</span><button type="button" class="tlbulkowner"><i class="fas fa-users-gear mr-1"></i>Bulk correct owners (3)</button><span class="tlcount">3</span></div></div>';
    (feed.querySelector(".tlgrid") || feed).appendChild(section);
    const head = section.querySelector(".tlhead");
    const title = head.firstElementChild;
    const wrap = head.querySelector(".tlbulkwrap");
    const button = wrap.querySelector(".tlbulkowner");
    const headRect = head.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    const wrapRect = wrap.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const result = {
      flexWrap: getComputedStyle(head).flexWrap,
      titleBottom: titleRect.bottom,
      wrapTop: wrapRect.top,
      headOverflow: head.scrollWidth - head.clientWidth,
      wrapOverflow: wrap.scrollWidth - wrap.clientWidth,
      wrapInsideHead: wrapRect.left >= headRect.left - 1 && wrapRect.right <= headRect.right + 1,
      buttonInsideHead: buttonRect.left >= headRect.left - 1 && buttonRect.right <= headRect.right + 1,
      feedOverflow: feed.scrollWidth - feed.clientWidth
    };
    section.remove();
    return result;
  });
  expect(bulk.flexWrap, "timeline header wraps with .tlbulkwrap").toBe("wrap");
  expect(bulk.wrapTop, "bulk-owner bar starts on its own line").toBeGreaterThanOrEqual(bulk.titleBottom - 1);
  expect(bulk.wrapInsideHead, "bulk-owner bar stays inside the header").toBe(true);
  expect(bulk.buttonInsideHead, "bulk-owner button stays inside the header").toBe(true);
  expect(bulk.headOverflow, "timeline header overflow").toBeLessThanOrEqual(1);
  expect(bulk.wrapOverflow, "bulk-owner bar overflow").toBeLessThanOrEqual(1);
  expect(bulk.feedOverflow, "timeline feed overflow with bulk bar").toBeLessThanOrEqual(0);

  const altRows = [
    {
      name: "HQ Receiving", line1: "100 Main Street", city: "Boston", stateorprovince: "MA", postalcode: "02110", country: "USA",
      addresstypecode: 1, "addresstypecode@OData.Community.Display.V1.FormattedValue": "Primary",
      mss_modeofdelivery: 1, "mss_modeofdelivery@OData.Community.Display.V1.FormattedValue": "Delivery",
      mss_altaddressrecid: "ALT-100", mss_addressstatus: 1
    },
    {
      name: "Warehouse and Distribution Receiving Dock North Campus", line1: "2500 Industrial Parkway",
      line2: "Suite 400 Building C LoadingBayNorthCampusReceivingDoor", city: "Worcester", stateorprovince: "MA", postalcode: "01604", country: "USA",
      addresstypecode: 2, "addresstypecode@OData.Community.Display.V1.FormattedValue": "Shipping",
      mss_modeofdelivery: 2, "mss_modeofdelivery@OData.Community.Display.V1.FormattedValue": "Pickup",
      mss_altaddressrecid: "ALT-200", mss_addressstatus: 1
    },
    {
      name: "West Coast Returns Hub", line1: "88 Long Wharf Avenue", line2: "Bay 12", city: "New Bedford", stateorprovince: "MA", postalcode: "02740", country: "USA",
      addresstypecode: 2, "addresstypecode@OData.Community.Display.V1.FormattedValue": "Shipping",
      mss_modeofdelivery: 1, "mss_modeofdelivery@OData.Community.Display.V1.FormattedValue": "Delivery",
      mss_altaddressrecid: "ALT-300", mss_addressstatus: 1
    }
  ];
  const altFetched = await page.evaluate(async rows => {
    window.__altStubRows = rows;
    const fetched = await window.fetchD365AltAddresses("11111111-1111-1111-1111-111111111111");
    window.renderD365AltAddresses(fetched);
    return { fetched: fetched.length, stored: (window.__d365AltAddressRows || []).length };
  }, altRows);
  expect(altFetched, "alt-address rows come through the authorized lookup").toEqual({ fetched: 3, stored: 3 });
  await expect(page.locator("#alt-address-count")).toHaveText("3");
  const altToggle = page.getByRole("button", { name: /Alternate Addresses\s+\d+/ });
  if ((await altToggle.getAttribute("aria-expanded")) !== "true") await altToggle.click();
  await expect(altToggle).toHaveAttribute("aria-expanded", "true");
  const altCards = page.locator("#history-column #alt-address-body .alt-address-card");
  await expect(altCards).toHaveCount(3);
  await expect(altCards.first()).toBeVisible();

  const alt = await page.evaluate(() => {
    const section = document.getElementById("alt-address-section");
    const body = document.getElementById("alt-address-body");
    const list = body.querySelector(".alt-address-group-list");
    const bodyStyle = getComputedStyle(body);
    const listRect = list.getBoundingClientRect();
    const cards = Array.from(body.querySelectorAll(".alt-address-card"));
    return {
      open: section.classList.contains("is-open"),
      count: cards.length,
      contentWidth: body.clientWidth - parseFloat(bodyStyle.paddingLeft) - parseFloat(bodyStyle.paddingRight),
      listWidth: list.clientWidth,
      listLeft: listRect.left,
      listRight: listRect.right,
      cards: cards.map(card => {
        const rect = card.getBoundingClientRect();
        const grid = card.querySelector(".alt-address-grid");
        const gridStyle = getComputedStyle(grid);
        const values = Array.from(card.querySelectorAll(".alt-address-value"));
        const fields = Array.from(card.querySelectorAll(".alt-address-field"));
        return {
          left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width,
          gridColumns: gridStyle.gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length,
          gridOverflow: grid.scrollWidth - grid.clientWidth,
          cardOverflow: card.scrollWidth - card.clientWidth,
          fieldOverflow: Math.max(0, ...fields.map(field => field.scrollWidth - field.clientWidth)),
          valueOverflow: Math.max(0, ...values.map(value => value.scrollWidth - value.clientWidth))
        };
      }),
      bodyOverflow: body.scrollWidth - body.clientWidth,
      historyOverflow: document.getElementById("history-column").scrollWidth - document.getElementById("history-column").clientWidth,
      feedOverflow: document.getElementById("qb-notes-preview").scrollWidth - document.getElementById("qb-notes-preview").clientWidth,
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
    };
  });
  expect(alt.open, "alternate address section is expanded").toBe(true);
  expect(alt.count, "alternate address cards").toBe(3);
  expect(alt.listWidth, "card column fills the body content width").toBeGreaterThanOrEqual(alt.contentWidth - 1);
  expect(alt.listWidth, "card column fills the body content width").toBeLessThanOrEqual(alt.contentWidth + 1);
  expect(alt.cards[0].width, "card width equals the single column width").toBeCloseTo(alt.listWidth, 0);
  for (const card of alt.cards) {
    expect(card.gridColumns, "expanded card field grid is one column").toBe(1);
    expect(Math.abs(card.width - alt.contentWidth), "card width fills the single column content width").toBeLessThanOrEqual(1.5);
    expect(Math.abs(card.width - alt.listWidth), "card fills the single column width").toBeLessThanOrEqual(1.5);
    expect(Math.abs(card.left - alt.cards[0].left), "cards stack in one column").toBeLessThanOrEqual(1);
    expect(card.left, "card starts inside the address column").toBeGreaterThanOrEqual(alt.listLeft - 1);
    expect(card.right, "card ends inside the address column").toBeLessThanOrEqual(alt.listRight + 1);
    expect(card.cardOverflow, "alt-address card overflow").toBeLessThanOrEqual(1);
    expect(card.gridOverflow, "alt-address field grid overflow").toBeLessThanOrEqual(1);
    expect(card.fieldOverflow, "alt-address field overflow").toBeLessThanOrEqual(1);
    expect(card.valueOverflow, "alt-address value overflow").toBeLessThanOrEqual(1);
  }
  for (let i = 1; i < alt.cards.length; i += 1) {
    expect(alt.cards[i].top, "cards stack vertically").toBeGreaterThanOrEqual(alt.cards[i - 1].bottom - 1);
  }
  expect(alt.bodyOverflow, "alt-address body overflow").toBeLessThanOrEqual(0);
  expect(alt.historyOverflow, "history column overflow with cards").toBeLessThanOrEqual(0);
  expect(alt.feedOverflow, "timeline feed overflow with cards").toBeLessThanOrEqual(0);
  expect(alt.pageOverflow, "page overflow with cards").toBeLessThanOrEqual(0);

  // The long-note toggle leaves the preview state and comes back with the same controls.
  const expandControl = page.locator(`${timelineSection} .tlnote-expand`);
  const previewLabel = page.locator(`${timelineSection} .tlnote-preview-label`);
  await expandControl.click();
  await expect(page.locator(`${timelineSection} .tlbody.is-note-preview`)).toHaveCount(0);
  await expect(expandControl).toContainText(/Show less/i);
  await expect(previewLabel).toHaveText(/Full note/i);
  const expandedFade = await page.evaluate(() => {
    const body = document.querySelector("#history-column #qb-notes-preview .tlsec-cohesive .tlbody");
    const after = getComputedStyle(body, "::after");
    return { preview: body.classList.contains("is-note-preview"), content: after.content, display: after.display };
  });
  expect(expandedFade.preview, "expanded note drops the preview class").toBe(false);
  expect(expandedFade.content === "none" || expandedFade.display === "none", "expanded note drops the fade").toBe(true);
  const expandedLabel = await page.evaluate(() => {
    const label = document.querySelector("#history-column #qb-notes-preview .tlsec-cohesive .tlnote-preview-label");
    const style = getComputedStyle(label);
    const before = getComputedStyle(label, "::before");
    return {
      state: label.dataset.state,
      height: label.getBoundingClientRect().height,
      bg: style.backgroundColor,
      color: style.color,
      beforeContent: before.content,
      beforeColor: before.color,
      borderTopWidth: style.borderTopWidth,
      borderRadius: style.borderRadius,
      pointerEvents: style.pointerEvents,
      cursor: style.cursor
    };
  });
  expect(expandedLabel.state, "light expanded status label state").toBe("full");
  expect(expandedLabel.height, "light expanded status label height").toBeGreaterThanOrEqual(28);
  expect(expandedLabel.height, "light expanded status label height").toBeLessThanOrEqual(32);
  expect(expandedLabel.beforeContent, "light expanded status label tag").toMatch(/Showing/);
  expect(contrastRatio(expandedLabel.color, expandedLabel.bg), "light expanded status label contrast").toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(expandedLabel.beforeColor, expandedLabel.bg), "light expanded Showing tag contrast").toBeGreaterThanOrEqual(4.5);
  expect(expandedLabel.borderTopWidth, "light expanded status label has no top border").toBe("0px");
  expect(expandedLabel.borderRadius, "light expanded status label is not a rounded pill").toBe("0px");
  expect(expandedLabel.pointerEvents, "light expanded status label ignores pointer events").toBe("none");
  expect(expandedLabel.cursor, "light expanded status label cursor is not a click cursor").toBe("default");
  await expandControl.click();
  await expect(page.locator(`${timelineSection} .tlbody.is-note-preview`)).toHaveCount(1);
  await expect(expandControl).toContainText(/Read full note/i);
  await expect(previewLabel).toHaveText(/7-line summary/i);
  const restoredFade = await page.evaluate(() => {
    const body = document.querySelector("#history-column #qb-notes-preview .tlsec-cohesive .tlbody.is-note-preview");
    const after = getComputedStyle(body, "::after");
    return { display: after.display, height: parseFloat(after.height), background: after.backgroundImage };
  });
  expect(restoredFade.display, "collapsed note restores the fade").not.toBe("none");
  expect(restoredFade.height, "restored fade height").toBeGreaterThanOrEqual(28);
  expect(restoredFade.height, "restored fade height").toBeLessThanOrEqual(32);
  expect(restoredFade.background, "restored fade gradient").toContain("linear-gradient");

  // Dark theme: the same long-note controls, label and fade use dark surfaces and readable colors.
  await page.locator("#theme-toggle-btn").click();
  await expect(page.locator("body")).toHaveAttribute("data-theme", "midnight");
  const darkNote = await page.evaluate(() => {
    const section = document.querySelector("#history-column #qb-notes-preview .tlsec-cohesive");
    const body = section.querySelector(".tlbody.is-note-preview");
    const card = body.closest(".tlcard");
    const expand = section.querySelector(".tlnote-expand");
    const label = section.querySelector(".tlnote-preview-label");
    const fade = getComputedStyle(body, "::after");
    const expandStyle = getComputedStyle(expand);
    const labelStyle = getComputedStyle(label);
    const labelBefore = getComputedStyle(label, "::before");
    const bodyStyle = getComputedStyle(body);
    return {
      theme: document.body.getAttribute("data-theme"),
      cardBg: getComputedStyle(card).backgroundColor,
      bodyFont: parseFloat(bodyStyle.fontSize),
      bodyColor: bodyStyle.color,
      expandFont: parseFloat(expandStyle.fontSize),
      expandHeight: expand.getBoundingClientRect().height,
      expandBg: expandStyle.backgroundColor,
      expandColor: expandStyle.color,
      labelFont: parseFloat(labelStyle.fontSize),
      labelHeight: label.getBoundingClientRect().height,
      labelText: label.innerText.trim(),
      labelBg: labelStyle.backgroundColor,
      labelColor: labelStyle.color,
      labelBeforeContent: labelBefore.content,
      labelBeforeColor: labelBefore.color,
      fade: {
        content: fade.content,
        display: fade.display,
        height: parseFloat(fade.height),
        background: fade.backgroundImage
      }
    };
  });
  expect(darkNote.theme).toBe("midnight");
  expect(darkNote.labelText).toMatch(/7-line summary/i);
  expect(darkNote.labelBeforeContent).toMatch(/Preview/);
  expect(luminance(darkNote.cardBg), "dark timeline card background").toBeLessThan(0.08);
  expect(luminance(darkNote.expandBg), "dark Read full note background").toBeLessThan(0.08);
  expect(luminance(darkNote.labelBg), "dark note preview label background").toBeLessThan(0.08);
  expect(darkNote.bodyFont, "dark preview note text font size").toBeGreaterThanOrEqual(11);
  expect(darkNote.bodyFont, "dark preview note text font size").toBeLessThanOrEqual(12);
  expect(darkNote.expandFont, "dark Read full note font size").toBeGreaterThanOrEqual(11);
  expect(darkNote.expandFont, "dark Read full note font size").toBeLessThanOrEqual(12);
  expect(darkNote.expandHeight, "dark Read full note height").toBeGreaterThanOrEqual(28);
  expect(darkNote.expandHeight, "dark Read full note height").toBeLessThanOrEqual(32);
  expect(darkNote.labelFont, "dark note preview label font size").toBeGreaterThanOrEqual(11);
  expect(darkNote.labelFont, "dark note preview label font size").toBeLessThanOrEqual(12);
  expect(darkNote.labelHeight, "dark note preview label height").toBeGreaterThanOrEqual(28);
  expect(darkNote.labelHeight, "dark note preview label height").toBeLessThanOrEqual(32);
  expect(contrastRatio(darkNote.bodyColor, darkNote.cardBg), "dark note text contrast").toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(darkNote.expandColor, darkNote.expandBg), "dark Read full note contrast").toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(darkNote.labelColor, darkNote.labelBg), "dark note preview label contrast").toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(darkNote.labelBeforeColor, darkNote.labelBg), "dark Preview tag contrast").toBeGreaterThanOrEqual(4.5);
  expect(darkNote.fade.content, "dark fade exists").not.toBe("none");
  expect(darkNote.fade.display, "dark fade display").not.toBe("none");
  expect(darkNote.fade.height, "dark fade height").toBeGreaterThanOrEqual(28);
  expect(darkNote.fade.height, "dark fade height").toBeLessThanOrEqual(32);
  expect(darkNote.fade.background, "dark fade gradient").toContain("linear-gradient");
  expect(darkNote.fade.background, "dark fade blends into the dark card").toContain(darkNote.cardBg);
  expect(darkNote.fade.background, "dark fade does not use the white gradient").not.toContain("rgb(255, 255, 255)");
  expect(errors).toEqual([]);
});

test("Redacted CRM: resume restores a typed note draft with Continue", async ({ browser }) => {
  test.setTimeout(90000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  await stubExternals(page, errors);
  await openApp(page);
  const draft = "Refill request pending - call Tuesday before 10.";
  await page.evaluate(() => { window.performSelect("C9100036"); });
  await expect(page.locator("#qb-notes-input")).toBeEnabled();
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await page.locator("#qb-notes-input").fill(draft);
  await page.waitForTimeout(1600);
  await page.reload({ waitUntil: "domcontentloaded" });
  await waitReady(page);
  await page.locator("#act-resume-modal").waitFor({ state: "visible", timeout: 8000 });
  const dialog = await page.locator("#act-resume-modal").innerText();
  expect(dialog).toContain("typed note draft");
  expect(dialog).toContain(`Note draft: ${draft.length} characters`);
  await page.locator("#act-resume-continue").click();
  await expect(page.locator("#act-resume-modal")).toHaveCount(0);
  await expect(page.locator("#qb-notes-input")).toHaveValue(draft);
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  const restored = await page.evaluate(() => ({
    disabled: document.getElementById("qb-notes-input").disabled,
    dirty: window.hasUnsavedChanges,
    noteDraft: window.ACTWorkspaceResume.read()?.noteDraft || ""
  }));
  expect(restored.disabled).toBe(false);
  expect(restored.dirty).toBe(true);
  expect(restored.noteDraft).toBe(draft);
  expect(errors).toEqual([]);
  await context.close();
});

test("Redacted CRM: touch tablets wider than 900px get 44px filter controls", async ({ browser }) => {
  test.setTimeout(180000);
  const cases = [
    { width: 912, height: 1368, maxHeader: 180, maxFilter: 115, singleRow: false },
    { width: 1024, height: 768, maxHeader: 180, maxFilter: 115, singleRow: false },
    { width: 1180, height: 820, maxHeader: 130, maxFilter: 62, singleRow: true },
    { width: 1440, height: 900, maxHeader: 130, maxFilter: 62, singleRow: true }
  ];
  for (const item of cases) {
    const context = await browser.newContext({ viewport: { width: item.width, height: item.height }, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    await stubExternals(page, errors);
    await openApp(page);
    const info = await page.evaluate(() => {
      const box = node => {
        const r = node.getBoundingClientRect();
        return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
      };
      const byId = id => box(document.getElementById(id));
      const header = byId("header-panel");
      const quickWrap = box(document.getElementById("crm-quickviews"));
      const tabs = document.querySelector("#crm-quickviews .crm-qv-tabs");
      return {
        coarse: matchMedia("(pointer: coarse)").matches,
        header,
        filter: byId("filter-bar-container"),
        quick: Array.from(document.querySelectorAll("#crm-quickviews .crm-qv"), node => ({ name: node.textContent.trim(), ...box(node) })),
        tabs: box(tabs),
        sort: byId("sort-dropdown"),
        action: box(document.querySelector("#action-filter-container button")),
        toggle: byId("crm-filter-toggle"),
        reset: byId("filter-reset-toolbar-btn"),
        tabsFit: tabs.scrollWidth <= tabs.clientWidth + 1,
        quickInsideHeader: quickWrap.x >= header.x - 1 && quickWrap.right <= header.right + 1,
        overflow: document.documentElement.scrollWidth - window.innerWidth
      };
    });
    expect(info.coarse, `${item.width}px touch context uses a coarse pointer`).toBe(true);
    expect(info.overflow, `${item.width}px touch overflow`).toBeLessThanOrEqual(0);
    expect(info.header.h, `${item.width}px touch header height`).toBeLessThanOrEqual(item.maxHeader);
    expect(info.filter.h, `${item.width}px touch filter bar height`).toBeLessThanOrEqual(item.maxFilter);
    expect(info.tabsFit, `${item.width}px touch quick view tabs fit`).toBe(true);
    expect(info.quickInsideHeader, `${item.width}px touch quick views stay inside the header`).toBe(true);
    for (const target of info.quick) {
      expect(target.w, `${item.width}px touch quick view width: ${target.name}`).toBeGreaterThanOrEqual(44);
      expect(target.h, `${item.width}px touch quick view height: ${target.name}`).toBeGreaterThanOrEqual(44);
    }
    for (const [name, target] of [["sort", info.sort], ["Action Target", info.action], ["All filters", info.toggle], ["Reset Filters", info.reset]]) {
      expect(target.w, `${item.width}px touch ${name} width`).toBeGreaterThanOrEqual(44);
      expect(target.h, `${item.width}px touch ${name} height`).toBeGreaterThanOrEqual(44);
    }
    expect(info.reset.right, `${item.width}px touch reset stays inside header`).toBeLessThanOrEqual(info.header.right + 1);
    if (item.singleRow) {
      expect(Math.abs(info.tabs.y - info.sort.y), `${item.width}px touch filter row shares one line`).toBeLessThanOrEqual(2);
      expect(Math.abs(info.reset.y - info.sort.y), `${item.width}px touch reset shares the filter row`).toBeLessThanOrEqual(2);
    } else {
      expect(info.sort.y, `${item.width}px touch controls wrap below quick views`).toBeGreaterThan(info.tabs.bottom - 1);
    }

    // Opening filters keeps the bar in place and the toggle stays 44px tall.
    const beforeH = info.header.h;
    await page.locator("#crm-filter-toggle").tap();
    await expect(page.locator(".crm-advanced-filters")).toBeVisible();
    const open = await page.evaluate(() => ({
      h: document.getElementById("header-panel").getBoundingClientRect().height,
      toggleH: document.getElementById("crm-filter-toggle").getBoundingClientRect().height,
      overflow: document.documentElement.scrollWidth - window.innerWidth
    }));
    expect(Math.abs(open.h - beforeH), `${item.width}px touch filter overlay keeps header height`).toBeLessThanOrEqual(1);
    expect(open.toggleH, `${item.width}px touch open toggle height`).toBeGreaterThanOrEqual(44);
    expect(open.overflow, `${item.width}px touch overlay overflow`).toBeLessThanOrEqual(0);
    await page.locator("#crm-filter-toggle").tap();
    await expect(page.locator(".crm-advanced-filters")).toBeHidden();

    // Tapping a quick view and Reset still filters and restores the full list.
    await page.locator('.crm-qv[data-crm-view="followup"]').tap();
    await page.waitForTimeout(300);
    await expect(page.locator("#stat-filtered")).toHaveText("36");
    const active = await page.evaluate(() => ({ h: document.getElementById("header-panel").getBoundingClientRect().height, overflow: document.documentElement.scrollWidth - window.innerWidth }));
    expect(active.h, `${item.width}px touch header height with active quick view`).toBeLessThanOrEqual(item.maxHeader);
    expect(active.overflow, `${item.width}px touch overflow with active quick view`).toBeLessThanOrEqual(0);
    await page.locator("#filter-reset-toolbar-btn").tap();
    await page.waitForTimeout(300);
    await expect(page.locator("#stat-filtered")).toHaveText("41");
    expect(errors).toEqual([]);
    await context.close();
  }
});

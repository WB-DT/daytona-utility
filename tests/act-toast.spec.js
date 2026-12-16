// ACT toast card: Manager-style dark card, slide-in animation, actions and manager notifications.
// Run: npx playwright test tests/act-toast.spec.js --reporter=line

const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const { openAct, stubSession, fixture, REP, APP_URL } = require("./helpers/act-session");

const PASSTHROUGH = [
  "127.0.0.1", "localhost", "wb-dt.github.io",
  "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "unpkg.com",
  "fonts.googleapis.com", "fonts.gstatic.com", "kit.fontawesome.com",
  "raw.githubusercontent.com",
];

test("ACT toast uses the Manager card style and slides into frame", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await openAct(page);

  const card = await page.evaluate(async () => {
    const toast = window.showToast("Extension saved!", "success");
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const running = toast.getAnimations();
    const animations = running.map((animation) => ({
      name: animation.animationName,
      duration: animation.effect.getTiming().duration,
      keys: animation.effect.getKeyframes().map((frame) => frame.transform).filter(Boolean),
    }));
    await Promise.all(running.map((animation) => animation.finished.catch(() => {})));
    const style = getComputedStyle(toast);
    const region = document.getElementById("toastRegion");
    const regionStyle = getComputedStyle(region);
    return {
      className: toast.className,
      text: toast.innerText.trim(),
      title: toast.querySelector("strong")?.textContent,
      hasEmoji: /✅|❌|⏳|ℹ️/.test(toast.textContent || ""),
      backgroundColor: style.backgroundColor,
      color: style.color,
      borderTopWidth: style.borderTopWidth,
      borderTopColor: style.borderTopColor,
      borderLeftWidth: style.borderLeftWidth,
      borderLeftColor: style.borderLeftColor,
      borderRadius: style.borderRadius,
      padding: style.padding,
      boxShadow: style.boxShadow,
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight,
      animationName: style.animationName,
      animationDuration: style.animationDuration,
      settledShift: Math.abs(new DOMMatrixReadOnly(style.transform).m42),
      width: Math.round(toast.getBoundingClientRect().width),
      animations,
      region: {
        id: region.id,
        className: region.className,
        position: regionStyle.position,
        right: regionStyle.right,
        bottom: regionStyle.bottom,
        width: regionStyle.width,
        display: regionStyle.display,
        gap: regionStyle.gap,
        live: region.getAttribute("aria-live"),
        atomic: region.getAttribute("aria-atomic"),
      },
    };
  });

  expect(card.className).toBe("toast success");
  expect(card.title).toBe("Extension saved!");
  expect(card.hasEmoji).toBe(false);
  expect(card.backgroundColor).toBe("rgb(23, 35, 59)");
  expect(card.color).toBe("rgb(238, 243, 255)");
  expect(card.borderTopWidth).toBe("1px");
  expect(card.borderTopColor).toBe("rgb(64, 86, 124)");
  expect(card.borderLeftWidth).toBe("4px");
  expect(card.borderLeftColor).toBe("rgb(86, 214, 156)");
  expect(card.borderRadius).toBe("12px");
  expect(card.padding).toBe("13px");
  expect(card.boxShadow).toContain("0px 18px 50px");
  expect(card.fontFamily).toContain("Inter");
  expect(card.fontWeight).toBe("400");
  expect(card.animationName).toBe("toastIn");
  expect(card.animationDuration).toBe("0.2s");
  expect(card.settledShift).toBeLessThan(0.5);
  expect(card.width).toBe(360);
  expect(card.animations).toEqual([{ name: "toastIn", duration: 200, keys: ["translateY(8px)", "none"] }]);
  expect(card.region).toEqual({
    id: "toastRegion", className: "toast-container", position: "fixed", right: "18px", bottom: "18px",
    width: "360px", display: "grid", gap: "9px", live: "polite", atomic: "false",
  });

  const actionToast = await page.evaluate(async () => {
    window.__toastClick = "";
    window.showToast("Manager reply", "Account 1002 — Can you call the buyer?", "info", [
      { label: "Open account", attributes: { "data-test-open": "" }, onClick: () => { window.__toastClick = "open"; } },
      { label: "Dismiss", attributes: { "data-test-dismiss": "" }, onClick: () => { window.__toastClick += "dismiss"; } },
    ], 20000);
    const toast = [...document.querySelectorAll("#toastRegion .toast")].pop();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => setTimeout(resolve, 230));
    const strong = toast.querySelector("strong");
    const paragraph = toast.querySelector("p");
    const row = toast.querySelector(".toast-actions");
    const buttons = [...toast.querySelectorAll(".toast-action")];
    const buttonStyle = getComputedStyle(buttons[0]);
    const style = getComputedStyle(toast);
    return {
      className: toast.className,
      title: strong?.textContent,
      body: paragraph?.textContent,
      titleSize: getComputedStyle(strong).fontSize,
      titleWeight: getComputedStyle(strong).fontWeight,
      bodyColor: getComputedStyle(paragraph).color,
      bodySize: getComputedStyle(paragraph).fontSize,
      borderLeftColor: style.borderLeftColor,
      rowGap: getComputedStyle(row).gap,
      rowMarginTop: getComputedStyle(row).marginTop,
      buttons: buttons.map((button) => ({
        text: button.textContent,
        background: getComputedStyle(button).backgroundColor,
        color: getComputedStyle(button).color,
        radius: getComputedStyle(button).borderRadius,
        padding: getComputedStyle(button).padding,
        marginTop: getComputedStyle(button).marginTop,
        size: getComputedStyle(button).fontSize,
        weight: getComputedStyle(button).fontWeight,
        openAttr: button.hasAttribute("data-test-open"),
        dismissAttr: button.hasAttribute("data-test-dismiss"),
      })),
      height: Math.round(toast.getBoundingClientRect().height),
    };
  });

  expect(actionToast.className).toBe("toast info");
  expect(actionToast.title).toBe("Manager reply");
  expect(actionToast.body).toBe("Account 1002 — Can you call the buyer?");
  expect(actionToast.titleSize).toBe("16px");
  expect(actionToast.titleWeight).toBe("700");
  expect(actionToast.bodyColor).toBe("rgb(203, 213, 230)");
  expect(actionToast.bodySize).toBe("12.8px");
  expect(actionToast.borderLeftColor).toBe("rgb(139, 124, 255)");
  expect(actionToast.rowGap).toBe("8px");
  expect(actionToast.rowMarginTop).toBe("9px");
  expect(actionToast.buttons.map((button) => button.text)).toEqual(["Open account", "Dismiss"]);
  expect(actionToast.buttons[0]).toMatchObject({
    background: "rgb(34, 49, 79)", color: "rgb(238, 243, 255)", radius: "8px", padding: "6px 10px",
    marginTop: "9px", size: "11.84px", weight: "700", openAttr: true, dismissAttr: false,
  });
  expect(actionToast.height).toBeGreaterThanOrEqual(117);
  expect(actionToast.height).toBeLessThanOrEqual(121);

  await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, "..", "node_modules", "axe-core", "axe.min.js"), "utf8") });
  const axeViolations = await page.evaluate(async () => {
    const results = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
    return results.violations.map((violation) => ({ id: violation.id, targets: violation.nodes.map((node) => node.target) }));
  });
  expect(axeViolations).toEqual([]);

  await page.locator("[data-test-open]").click();
  await expect.poll(() => page.evaluate(() => window.__toastClick)).toBe("open");
  await expect(page.locator("#toastRegion .toast.info")).toHaveCount(0);

  const plain = await page.evaluate(() => {
    window.showToast("Moved to Archive");
    const toast = [...document.querySelectorAll("#toastRegion .toast")].pop();
    const style = getComputedStyle(toast);
    return { className: toast.className, text: toast.innerText.trim(), borderLeftColor: style.borderLeftColor };
  });
  expect(plain).toEqual({ className: "toast info", text: "Moved to Archive", borderLeftColor: "rgb(139, 124, 255)" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.querySelectorAll("#toastRegion .toast").forEach((toast) => toast.remove());
    window.showToast("Help requested for 1002", "Account 1002 — Alex asked for guidance on pricing.", "info", [
      { label: "Open account", onClick: () => {} },
      { label: "Dismiss", onClick: () => {} },
    ], 20000);
  });
  await page.waitForTimeout(250);
  const mobile = await page.evaluate(() => {
    const region = document.getElementById("toastRegion");
    const toast = region.querySelector(".toast");
    const regionRect = region.getBoundingClientRect();
    const toastRect = toast.getBoundingClientRect();
    const style = getComputedStyle(region);
    return {
      left: style.left, right: style.right, width: style.width,
      regionLeft: Math.round(regionRect.left), regionRight: Math.round(regionRect.right),
      toastLeft: Math.round(toastRect.left), toastRight: Math.round(toastRect.right),
      overflow: document.documentElement.scrollWidth > 390,
    };
  });
  expect(mobile).toEqual({
    left: "12px", right: "12px", width: "366px", regionLeft: 12, regionRight: 378,
    toastLeft: 12, toastRight: 378, overflow: false,
  });

  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await page.evaluate(() => {
    document.querySelectorAll("#toastRegion .toast").forEach((toast) => toast.remove());
    const toast = window.showToast("Reduced motion");
    return getComputedStyle(toast).animationName;
  });
  expect(reduced).toBe("none");
  expect(errors).toEqual([]);
});

test("ACT turns manager notifications into the same card with Open account and Dismiss", async ({ page }) => {
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await stubSession(page, REP);

  const data = JSON.parse(JSON.stringify(fixture));
  const notification = (id, account, title, body) => ({
    cr714_actnotificationid: id,
    cr714_type: 100000001,
    cr714_title: title,
    cr714_message: "Original help note",
    cr714_managerresponse: body,
    cr714_accountnumber: account,
    cr714_actionroute: `#account=${account}`,
    cr714_status: 100000000,
    cr714_sendername: "Test Manager",
    cr714_recipientemail: "test.rep@example.com",
    cr714_expireson: "2027-01-15T10:00:00Z",
    createdon: "2026-12-15T10:00:00Z",
  });
  data.cr714_actnotifications = {
    value: [
      notification("bbbbbbbb-0000-0000-0000-000000000101", "C9100036", "Help requested for C9100036", "Alex asked for guidance on pricing."),
      notification("bbbbbbbb-0000-0000-0000-000000000102", "C9100021", "Help requested for C9100021", "Blair needs help with the renewal."),
    ],
  };

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const host = url.hostname;
    if (host.endsWith("crm.dynamics.com")) {
      requests.push({ method: request.method(), url: request.url(), body: request.postData() });
      const entity = url.pathname.split("/").find((part) => part.startsWith("cr714_"));
      const base = entity ? entity.split("(")[0] : "";
      if (request.method() === "PATCH") return route.fulfill({ status: 204, contentType: "application/json", body: "" });
      if (request.method() === "POST") return route.fulfill({ status: 201, contentType: "application/json", body: "{}" });
      if (data[base]) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data[base]) });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
    }
    if (host === "graph.microsoft.com") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ displayName: REP, mail: "test.rep@example.com" }) });
    if (host.endsWith("login.microsoftonline.com")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    if (PASSTHROUGH.includes(host)) return route.continue();
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });

  await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", null, { timeout: 45000 });
  const ack = page.getByRole("button", { name: /Acknowledge/i });
  if (await ack.isVisible().catch(() => false)) await ack.click();

  const first = page.locator("#toastRegion .toast", { hasText: "Help requested for C9100036" });
  const second = page.locator("#toastRegion .toast", { hasText: "Help requested for C9100021" });
  await expect(first).toBeVisible({ timeout: 20000 });
  await expect(second).toBeVisible({ timeout: 20000 });

  await expect(first.locator("strong")).toHaveText("Help requested for C9100036");
  await expect(first.locator("p")).toHaveText("Account C9100036 — Alex asked for guidance on pricing.");
  await expect(first.locator(".toast-action")).toHaveText(["Open account", "Dismiss"]);
  await expect(first.locator("[data-act-notification-open]")).toHaveText("Open account");
  await expect(first.locator("[data-act-notification-dismiss]")).toHaveText("Dismiss");

  const look = await first.evaluate((toast) => {
    const style = getComputedStyle(toast);
    const animation = toast.getAnimations().map((item) => item.animationName);
    const button = toast.querySelector(".toast-action");
    const buttonStyle = getComputedStyle(button);
    return {
      className: toast.className,
      background: style.backgroundColor,
      color: style.color,
      radius: style.borderRadius,
      borderLeftWidth: style.borderLeftWidth,
      borderLeftColor: style.borderLeftColor,
      animationName: style.animationName,
      animationDuration: style.animationDuration,
      width: Math.round(toast.getBoundingClientRect().width),
      buttonBackground: buttonStyle.backgroundColor,
      buttonColor: buttonStyle.color,
      buttonRadius: buttonStyle.borderRadius,
      animation,
    };
  });
  expect(look).toMatchObject({
    className: "toast info",
    background: "rgb(23, 35, 59)",
    color: "rgb(238, 243, 255)",
    radius: "12px",
    borderLeftWidth: "4px",
    borderLeftColor: "rgb(139, 124, 255)",
    animationName: "toastIn",
    animationDuration: "0.2s",
    width: 360,
    buttonBackground: "rgb(34, 49, 79)",
    buttonColor: "rgb(238, 243, 255)",
    buttonRadius: "8px",
  });

  await page.evaluate(() => window.selectRecord("C9100001"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100001");
  await first.locator("[data-act-notification-open]").click();
  await expect(first).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.currentSelectedRecord?.cr714_id || window.currentSelectedRecord?.cr714_accountnum || "")).toBe("C9100036");
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await second.locator("[data-act-notification-dismiss]").click();
  await expect(second).toHaveCount(0);
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await expect.poll(() => requests.filter((request) => request.method === "PATCH" && request.url.includes("cr714_actnotifications")).length).toBe(2);
  const patches = requests.filter((request) => request.method === "PATCH" && request.url.includes("cr714_actnotifications"));
  expect(patches.some((request) => request.url.includes("bbbbbbbb-0000-0000-0000-000000000101"))).toBe(true);
  expect(patches.some((request) => request.url.includes("bbbbbbbb-0000-0000-0000-000000000102"))).toBe(true);
  for (const patch of patches) expect(JSON.parse(patch.body).cr714_status).toBe(100000001);
  expect(errors).toEqual([]);
});

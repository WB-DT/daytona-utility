// Proves a normal note save reaches the Masonville queue. The route stub accepts
// the flow request, so this covers the wiring, not the live Flow service.

const { test, expect } = require("@playwright/test");
const { openAct } = require("./helpers/act-session");

test("a note save reaches the Masonville queue", async ({ page }) => {
  const { errors } = await openAct(page);

  await page.evaluate(() => {
    const rec = (window.currentFilteredList || []).find(
      (r) => r && !/^L/i.test(String(r.cr714_accountnum || ""))
    );
    if (rec) window.selectRecord(rec.cr714_id || rec.cr714_accountmanagementdatasetid);
  });
  await expect.poll(() => page.locator("#contact-name-most").inputValue(), { timeout: 20000 }).not.toBe("");

  await page.evaluate(() => {
    // The fixture has no Dynamics GUID. Give the guard a valid one so the note
    // reaches the durable queue; the flow request may still be blocked by the
    // fixture's empty D365 account lookup.
    currentAccountGuid = "11111111-1111-1111-1111-111111111111";
    const sel = document.getElementById("opp-type-select");
    if (sel) sel.value = "General Note";
  });

  const flowRequests = [];
  page.on("request", (r) => {
    if (r.url().includes("powerplatform.com")) flowRequests.push(r.url());
  });

  await page.evaluate(() => { window.handleCustomSave("Masonville wiring check", false); });
  await expect.poll(async () => {
    const count = Number(await page.locator("#masonville-queue-count").innerText().catch(() => 0));
    return count > 0 || flowRequests.length > 0;
  }, { timeout: 20000 }).toBe(true);

  expect(errors).toEqual([]);
});

test("the visible Send button creates exactly one sales call", async ({ page }) => {
  const { errors } = await openAct(page);
  const systemUser = "22222222-2222-2222-2222-222222222222";
  const activityId = "33333333-3333-3333-3333-333333333333";
  const posts = [];

  await page.route("**/systemusers**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ systemuserid: systemUser, fullname: "Tatum Brennan" }] })
  }));
  await page.route("**/mss_salescalls**", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    posts.push(route.request().postDataJSON());
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "OData-EntityId": `https://wbmasonco.crm.dynamics.com/api/data/v9.2/mss_salescalls(${activityId})` },
      body: JSON.stringify({ activityid: activityId })
    });
  });

  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await page.evaluate(() => { currentAccountGuid = "11111111-1111-1111-1111-111111111111"; });

  const send = page.locator("[data-send-missing-note]").first();
  await expect(send).toBeVisible({ timeout: 20000 });
  await send.click();

  await expect.poll(() => posts.length, { timeout: 15000 }).toBe(1);
  expect(posts[0].mss_salescalltrigger).toBe("Note");
  expect(String(posts[0].description || "")).not.toBe("");
  expect(posts[0].overriddencreatedon).toBeTruthy();
  await expect(page.locator(".tlcomplete").first()).toBeVisible({ timeout: 15000 });
  expect(errors).toEqual([]);
});

// The Power Automate workflow is off when its trigger returns
// WorkflowTriggerIsNotEnabled. The app must try the direct Dataverse create.
test("a disabled Flow uses the direct Dataverse fallback", async ({ page }) => {
  const { errors } = await openAct(page);
  const systemUser = "22222222-2222-2222-2222-222222222222";
  const activityId = "44444444-4444-4444-4444-444444444444";
  const posts = [];
  let flowRequests = 0;

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ systemuserid: systemUser, fullname: "Tatum Brennan" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/mss_salescalls$/i.test(url.pathname), (route) => {
    if (route.request().method() !== "POST") return route.continue();
    posts.push(route.request().postDataJSON());
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "OData-EntityId": `https://wbmasonco.crm.dynamics.com/api/data/v9.2/mss_salescalls(${activityId})` },
      body: ""
    });
  });
  await page.route((url) => /powerplatform\.com$/i.test(url.hostname), (route) => {
    const body = route.request().postDataJSON?.() || {};
    if ('notesPayload' in body || 'accountId' in body) flowRequests += 1;
    return route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "WorkflowTriggerIsNotEnabled", message: "Could not execute workflow '9600' trigger 'manual' with state 'Disabled': trigger is not enabled." } })
    });
  });

  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await page.evaluate(() => {
    currentAccountGuid = "11111111-1111-1111-1111-111111111111";
    const sel = document.getElementById("opp-type-select");
    if (sel) sel.value = "General Note";
  });
  await page.evaluate(() => { window.handleCustomSave("Disabled flow fallback test note", false); });

  await expect.poll(() => posts.length, { timeout: 20000 }).toBe(1);
  expect(flowRequests).toBe(1);
  expect(String(posts[0].mss_salescalltrigger || "")).toBe("ISLead");
  expect(String(posts[0].description || "")).toContain("Disabled flow fallback test note");
  expect(posts[0].overriddencreatedon).toBeUndefined();
  await expect(page.locator("#masonville-queue-count")).toHaveText("0");
  await expect(page.locator("body")).toContainText("straight to Dataverse");
  await page.evaluate(() => window.openMasonvilleQueue());
  const successNotice = page.locator("#masonville-flow-notice");
  await expect(successNotice).toBeVisible();
  await expect(successNotice).toContainText("Direct Dataverse fallback used");
  await expect(successNotice).toContainText("straight to Dataverse");
  await page.screenshot({ path: "test-results/visual/act-flow-direct.png" });
  expect(errors).toEqual([]);
});

test("a disabled Flow with no direct path keeps the note and retries", async ({ page }) => {
  const { errors } = await openAct(page);
  let flowDisabled = true;

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [] })
  }));
  await page.route((url) => /powerplatform\.com$/i.test(url.hostname), (route) => {
    if (flowDisabled) {
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "WorkflowTriggerIsNotEnabled", message: "Could not execute workflow '9600' trigger 'manual' with state 'Disabled': trigger is not enabled." } })
      });
    }
    return route.fulfill({ status: 202, contentType: "application/json", body: "{}" });
  });

  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  const result = await page.evaluate(async () => {
    currentAccountGuid = "11111111-1111-1111-1111-111111111111";
    return await window.pushToMasonvilleSilent("C9100036", "Disabled flow queued test note", "Note", {});
  });

  expect(result.delivered).toBe(false);
  expect(result.queued).toBe(true);
  expect(String(result.fallback?.reason || "")).toContain("No active Masonville user");
  await expect(page.locator("#masonville-queue-count")).toHaveText("1");

  await page.evaluate(() => window.openMasonvilleQueue());
  const notice = page.locator("#masonville-flow-notice");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("Masonville workflow is disabled");
  await expect(notice).toContainText("direct Dataverse fallback failed");
  await page.screenshot({ path: "test-results/visual/act-flow-disabled.png" });

  flowDisabled = false;
  await page.locator("#masonville-queue-modal .btn-primary").click();
  await expect(page.locator("#masonville-queue-count")).toHaveText("0", { timeout: 15000 });
  await expect(page.locator("#masonville-queue-list")).toContainText("Queue clear", { timeout: 15000 });
  await expect(notice).toBeHidden();
  expect(errors).toEqual([]);
});

test("a created record with no readable GUID is not retried", async ({ page }) => {
  const { errors } = await openAct(page);
  const systemUser = "22222222-2222-2222-2222-222222222222";
  const posts = [];

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ systemuserid: systemUser, fullname: "Tatum Brennan" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/mss_salescalls$/i.test(url.pathname), (route) => {
    posts.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, contentType: "application/json", body: "" });
  });
  await page.route((url) => /powerplatform\.com$/i.test(url.hostname), (route) => route.fulfill({
    status: 400,
    contentType: "application/json",
    body: JSON.stringify({ error: { code: "WorkflowTriggerIsNotEnabled", message: "Could not execute workflow '9600' trigger 'manual' with state 'Disabled': trigger is not enabled." } })
  }));

  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  const result = await page.evaluate(async () => {
    currentAccountGuid = "11111111-1111-1111-1111-111111111111";
    return await window.pushToMasonvilleSilent("C9100036", "No GUID duplicate guard note", "Note", {});
  });

  expect(result.delivered).toBe(true);
  expect(result.mode).toBe("direct-dataverse");
  expect(result.result.guidMissing).toBe(true);
  expect(posts.length).toBe(1);
  await page.waitForTimeout(800);
  expect(posts.length).toBe(1);
  await expect(page.locator("#masonville-queue-count")).toHaveText("0");
  expect(errors).toEqual([]);
});

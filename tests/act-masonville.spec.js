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

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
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
  await page.evaluate(() => { currentAccountGuid = null; });

  const send = page.locator("[data-send-missing-note]").first();
  await expect(send).toBeVisible({ timeout: 20000 });
  await send.click();

  await expect.poll(() => posts.length, { timeout: 15000 }).toBe(1);
  expect(posts[0].mss_salescalltrigger).toBe("Note");
  expect(String(posts[0].description || "")).not.toBe("");
  expect(posts[0].overriddencreatedon).toBeTruthy();
  expect(posts[0]["regardingobjectid_account_mss_salescall@odata.bind"]).toBe("/accounts(11111111-1111-1111-1111-111111111111)");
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

test("the MVGO Catalog request creates an ISLead sales call for the Catalog team", async ({ page }) => {
  const { errors } = await openAct(page);
  const activityId = "55555555-5555-5555-5555-555555555555";
  const posts = [];
  let systemUserRequests = 0;

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => {
    systemUserRequests += 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/mss_salescalls$/i.test(url.pathname), (route) => {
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
  await page.evaluate(() => window.generateMVGOUrl());

  await expect.poll(() => posts.length, { timeout: 15000 }).toBe(1);
  expect(posts[0].mss_salescalltrigger).toBe("ISLead");
  expect(String(posts[0].subject)).toContain("- ISLead");
  expect(posts[0]["ownerid_mss_salescall@odata.bind"]).toBe("/systemusers(a7df50fb-7d16-e811-a953-000d3a34ecdb)");
  expect(String(posts[0].description)).toContain("MVGO CATALOG REQUEST");
  expect(posts[0].overriddencreatedon).toBeUndefined();
  expect(systemUserRequests).toBe(0);
  await expect(page.locator("#mvgo-masonville-modal")).toBeVisible({ timeout: 10000 });
  await expect(page.locator("#mvgo-masonville-iframe")).toHaveAttribute("src", new RegExp(`activitysalescall\\?id=${activityId}`));
  expect(errors).toEqual([]);
});

test("the Send button retries without overriddencreatedon when Dataverse denies the date override", async ({ page }) => {
  const { errors } = await openAct(page);
  const systemUser = "22222222-2222-2222-2222-222222222222";
  const activityId = "66666666-6666-6666-6666-666666666666";
  const posts = [];
  const dialogs = [];
  page.on("dialog", (dialog) => { dialogs.push(dialog.message()); dialog.dismiss(); });

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ systemuserid: systemUser, fullname: "Harper Grant" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/mss_salescalls$/i.test(url.pathname), (route) => {
    if (route.request().method() !== "POST") return route.continue();
    posts.push(route.request().postDataJSON());
    if (posts.length === 1) {
      return route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "0x80040220", message: "The user does not have permission to set the 'overriddencreatedon' property." } })
      });
    }
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "OData-EntityId": `https://wbmasonco.crm.dynamics.com/api/data/v9.2/mss_salescalls(${activityId})` },
      body: JSON.stringify({ activityid: activityId })
    });
  });

  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await page.evaluate(() => { currentAccountGuid = null; });
  const send = page.locator("[data-send-missing-note]").first();
  await expect(send).toBeVisible({ timeout: 20000 });
  await send.click();

  await expect.poll(() => posts.length, { timeout: 15000 }).toBe(2);
  expect(posts[0].overriddencreatedon).toBeTruthy();
  expect(posts[1].overriddencreatedon).toBeUndefined();
  expect(posts[1].mss_salescalltrigger).toBe("Note");
  await expect(page.locator(".tlcomplete").first()).toBeVisible({ timeout: 15000 });
  expect(dialogs).toEqual([]);
  expect(errors).toEqual([]);
});

test("the Send button recovers the note author and falls back to the assigned rep", async ({ page }) => {
  const { errors } = await openAct(page);
  const systemUser = "22222222-2222-2222-2222-222222222222";
  const activityId = "77777777-7777-7777-7777-777777777777";
  const posts = [];
  const userQueries = [];
  const dialogs = [];
  page.on("dialog", (dialog) => { dialogs.push(dialog.message()); dialog.dismiss(); });

  const customRows = [
    { cr714_dt_act_fctblid: "fact-modified-by", cr714_activitydate: "2026-11-20T12:00:00Z", cr714_activitytype: "Save", cr714_notetext: "Modified By: Jordan Lee\nModified On: 11/20/2026\n\nNote: Older history note", cr714_repfromnote: "", cr714_accountnumber: "C9100036" },
    { cr714_dt_act_fctblid: "fact-plain-note", cr714_activitydate: "2026-11-19T12:00:00Z", cr714_activitytype: "General Note", cr714_notetext: "Note: Plain older note", cr714_repfromnote: "", cr714_accountnumber: "C9100036" }
  ];

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/cr714_dt_act_fctbls"), (route) => {
    const filter = new URL(route.request().url()).searchParams.get("$filter") || "";
    if (filter.includes("C9100036")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: customRows }) });
    }
    return route.fallback();
  });
  const repUser = "88888888-8888-8888-8888-888888888888";
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => {
    const filter = decodeURIComponent(new URL(route.request().url()).searchParams.get("$filter") || "");
    userQueries.push(filter);
    const user = filter.includes("Jordan Lee")
      ? { systemuserid: systemUser, fullname: "Jordan Lee" }
      : filter.includes("Test Rep")
        ? { systemuserid: repUser, fullname: "Test Rep" }
        : null;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: user ? [user] : [] }) });
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/mss_salescalls$/i.test(url.pathname), (route) => {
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
  await page.evaluate(() => { currentAccountGuid = null; });
  const sendButtons = page.locator("#qb-notes-preview [data-send-missing-note]");
  await expect(sendButtons).toHaveCount(2, { timeout: 20000 });

  await sendButtons.first().click();
  await expect.poll(() => posts.length, { timeout: 15000 }).toBe(1);
  await expect(sendButtons).toHaveCount(1, { timeout: 15000 });
  await sendButtons.first().click();
  await expect.poll(() => posts.length, { timeout: 15000 }).toBe(2);

  expect(userQueries.some((query) => query.includes("Jordan Lee"))).toBe(true);
  expect(userQueries.some((query) => query.includes("Test Rep"))).toBe(true);
  const authorPost = posts.find((post) => String(post.description).includes("Older history note"));
  const fallbackPost = posts.find((post) => String(post.description).includes("Plain older note"));
  expect(authorPost["ownerid_mss_salescall@odata.bind"]).toBe(`/systemusers(${systemUser})`);
  expect(fallbackPost["ownerid_mss_salescall@odata.bind"]).toBe(`/systemusers(${repUser})`);
  await expect(page.locator("#qb-notes-preview .tl-completed")).toHaveCount(2, { timeout: 15000 });
  await expect(page.locator("#qb-notes-preview")).toContainText("Assigned to: Jordan Lee");
  await expect(page.locator("#qb-notes-preview")).toContainText("Assigned to: Test Rep");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", { timeout: 45000 });
  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#qb-notes-preview .tl-completed")).toHaveCount(2, { timeout: 20000 });
  await expect(page.locator("#qb-notes-preview")).toContainText("Assigned to: Jordan Lee");
  await expect(page.locator("#qb-notes-preview")).toContainText("Assigned to: Test Rep");
  expect(dialogs).toEqual([]);
  expect(errors).toEqual([]);
});

test("the Send button uses a valid cached account GUID without the account lookup", async ({ page }) => {
  const { errors } = await openAct(page);
  const systemUser = "22222222-2222-2222-2222-222222222222";
  const activityId = "99999999-9999-9999-9999-999999999999";
  const cachedGuid = "12121212-1212-1212-1212-121212121212";
  const posts = [];
  const dialogs = [];
  let accountLookups = 0;
  let blockAccountLookup = false;
  page.on("dialog", (dialog) => { dialogs.push(dialog.message()); dialog.dismiss(); });

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => {
    accountLookups += 1;
    if (blockAccountLookup) {
      return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { message: "Account lookup must not run." } }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
    });
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ systemuserid: systemUser, fullname: "Harper Grant" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/mss_salescalls$/i.test(url.pathname), (route) => {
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
  const send = page.locator("#qb-notes-preview [data-send-missing-note]").first();
  await expect(send).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.evaluate(() => !!currentAccountGuid)).toBe(true);
  await page.evaluate((guid) => { currentAccountGuid = guid; }, cachedGuid);
  const accountLookupsAtClick = accountLookups;
  blockAccountLookup = true;

  await send.click();
  await expect.poll(() => posts.length, { timeout: 15000 }).toBe(1);
  expect(accountLookups).toBe(accountLookupsAtClick);
  expect(posts[0]["regardingobjectid_account_mss_salescall@odata.bind"]).toBe(`/accounts(${cachedGuid})`);
  await expect(page.locator("#qb-notes-preview .tlcomplete").first()).toBeVisible({ timeout: 15000 });
  expect(dialogs).toEqual([]);
  expect(errors).toEqual([]);
});

test("the Send button falls back to the active logged-in rep when the original rep is disabled or missing", async ({ page }) => {
  const { errors } = await openAct(page);
  const loggedInRepUser = "88888888-8888-8888-8888-888888888888";
  const activityId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const posts = [];
  const userQueries = [];
  const dialogs = [];
  let activityRequests = 0;
  page.on("dialog", (dialog) => { dialogs.push(dialog.message()); dialog.dismiss(); });

  const customRows = [
    { cr714_dt_act_fctblid: "fact-former-rep", cr714_activitydate: "2026-11-21T12:00:00Z", cr714_activitytype: "Save", cr714_notetext: "Note: Note from a disabled rep", cr714_repfromnote: "Former Rep", cr714_accountnumber: "C9100036" }
  ];

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/Account_ActivityPointers"), (route) => {
    activityRequests += 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/cr714_dt_act_fctbls"), (route) => {
    const filter = new URL(route.request().url()).searchParams.get("$filter") || "";
    if (filter.includes("C9100036")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: customRows }) });
    }
    return route.fallback();
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => {
    const filter = decodeURIComponent(new URL(route.request().url()).searchParams.get("$filter") || "");
    userQueries.push(filter);
    const user = filter.includes("Test Rep") ? { systemuserid: loggedInRepUser, fullname: "Test Rep" } : null;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: user ? [user] : [] }) });
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/mss_salescalls$/i.test(url.pathname), (route) => {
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
  const send = page.locator("#qb-notes-preview [data-send-missing-note]").first();
  await expect(send).toBeVisible({ timeout: 20000 });
  await expect(page.locator("#qb-notes-preview")).toContainText("Assigned to: Former Rep");
  await expect.poll(() => page.evaluate(() => !!currentAccountGuid)).toBe(true);
  const activityRequestsBeforeSend = activityRequests;

  await send.click();
  await expect.poll(() => posts.length, { timeout: 15000 }).toBe(1);
  expect(userQueries.some((query) => query.includes("Former Rep"))).toBe(true);
  expect(userQueries.some((query) => query.includes("Test Rep"))).toBe(true);
  expect(posts[0]["ownerid_mss_salescall@odata.bind"]).toBe(`/systemusers(${loggedInRepUser})`);
  expect(posts[0].mss_salescalltrigger).toBe("Note");
  expect(String(posts[0].description)).toContain("Note from a disabled rep");
  await expect.poll(() => activityRequests, { timeout: 15000 }).toBeGreaterThan(activityRequestsBeforeSend);
  await expect(page.locator("#qb-notes-preview .tlcomplete").first()).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#qb-notes-preview")).toContainText("Assigned to: Test Rep");
  await expect(page.locator("#qb-notes-preview")).not.toContainText("Assigned to: Former Rep");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (document.getElementById("stat-total")?.textContent || "").trim() === "41", { timeout: 45000 });
  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#qb-notes-preview .tlcomplete").first()).toBeVisible({ timeout: 20000 });
  await expect(page.locator("#qb-notes-preview")).toContainText("Assigned to: Test Rep");
  await expect(page.locator("#qb-notes-preview")).not.toContainText("Assigned to: Former Rep");
  expect(dialogs).toEqual([]);
  expect(errors).toEqual([]);
});

test("the completed card keeps the Masonville owner for an already-sent note", async ({ page }) => {
  const { errors } = await openAct(page);
  const customRows = [
    { cr714_dt_act_fctblid: "fact-already-sent", cr714_activitydate: "2026-11-23T12:00:00Z", cr714_activitytype: "Save", cr714_notetext: "Note: Already in Masonville", cr714_repfromnote: "Former Rep", cr714_accountnumber: "C9100036" }
  ];
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/cr714_dt_act_fctbls"), (route) => {
    const filter = new URL(route.request().url()).searchParams.get("$filter") || "";
    if (filter.includes("C9100036")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: customRows }) });
    }
    return route.fallback();
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/Account_ActivityPointers"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{
      activityid: "cccccccc-cccc-cccc-cccc-cccccccccccc",
      activitytypecode: "4210",
      subject: "C9100036 - Note",
      description: "Note: Already in Masonville",
      actualstart: "2026-11-23T12:05:00Z",
      _ownerid_value: "88888888-8888-8888-8888-888888888888",
      "_ownerid_value@OData.Community.Display.V1.FormattedValue": "Test Rep",
      "activitytypecode@OData.Community.Display.V1.FormattedValue": "Note"
    }] })
  }));

  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  await expect(page.locator("#qb-notes-preview .tl-completed").first()).toBeVisible({ timeout: 20000 });
  await expect(page.locator("#qb-notes-preview")).toContainText("Assigned to: Test Rep");
  await expect(page.locator("#qb-notes-preview")).not.toContainText("Assigned to: Former Rep");
  expect(errors).toEqual([]);
});

test("the Send button shows the Dataverse error and records the raw response", async ({ page }) => {
  const { errors } = await openAct(page);
  let dialogMessage = "";
  page.on("dialog", (dialog) => {
    dialogMessage = dialog.message();
    dialog.dismiss();
  });
  const rawBody = JSON.stringify({ error: { code: "0x80040265", message: "Invalid owner bind for test." } });

  const customRows = [
    { cr714_dt_act_fctblid: "fact-raw-error", cr714_activitydate: "2026-11-22T12:00:00Z", cr714_activitytype: "Save", cr714_notetext: "Note: Raw error note", cr714_repfromnote: "Test Rep", cr714_accountnumber: "C9100036" }
  ];

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/cr714_dt_act_fctbls"), (route) => {
    const filter = new URL(route.request().url()).searchParams.get("$filter") || "";
    if (filter.includes("C9100036")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: customRows }) });
    }
    return route.fallback();
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ systemuserid: "88888888-8888-8888-8888-888888888888", fullname: "Test Rep" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/mss_salescalls$/i.test(url.pathname), (route) => {
    if (route.request().method() !== "POST") return route.continue();
    return route.fulfill({ status: 400, contentType: "application/json", body: rawBody });
  });

  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  const send = page.locator("#qb-notes-preview [data-send-missing-note]").first();
  await expect(send).toBeVisible({ timeout: 20000 });
  await send.click();

  await expect.poll(() => dialogMessage, { timeout: 15000 }).toBe("Could not send this note to Masonville: Dataverse Create mss_salescalls failed: 400 Invalid owner bind for test.");
  const diagnostic = await page.evaluate(() => window.__actPerformanceDiagnostics?.actions?.find((action) => action.name === "masonville-send-note-failed"));
  expect(diagnostic?.detail?.status).toBe(400);
  expect(diagnostic?.detail?.message).toBe(dialogMessage);
  expect(diagnostic?.detail?.rawResponse).toBe(rawBody);
  await expect(page.locator(`#qb-notes-preview [data-send-missing-note]`).first()).toContainText("Retry send to Masonville");
  expect(errors).toEqual([]);
});

test("the Send button shows an error when neither the original rep nor the logged-in rep is active", async ({ page }) => {
  const { errors } = await openAct(page);
  const posts = [];
  const userQueries = [];
  let dialogMessage = "";
  const dialogSeen = new Promise((resolve) => {
    page.on("dialog", (dialog) => {
      dialogMessage = dialog.message();
      dialog.dismiss();
      resolve();
    });
  });

  const customRows = [
    { cr714_dt_act_fctblid: "fact-former-rep-error", cr714_activitydate: "2026-11-21T12:00:00Z", cr714_activitytype: "Save", cr714_notetext: "Note: Note from a disabled rep error case", cr714_repfromnote: "Former Rep", cr714_accountnumber: "C9100036" }
  ];

  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/accounts"), (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ value: [{ accountid: "11111111-1111-1111-1111-111111111111", accountnumber: "C9100036", name: "Granite City Services" }] })
  }));
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && url.pathname.endsWith("/cr714_dt_act_fctbls"), (route) => {
    const filter = new URL(route.request().url()).searchParams.get("$filter") || "";
    if (filter.includes("C9100036")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: customRows }) });
    }
    return route.fallback();
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/systemusers$/i.test(url.pathname), (route) => {
    userQueries.push(decodeURIComponent(new URL(route.request().url()).searchParams.get("$filter") || ""));
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ value: [] }) });
  });
  await page.route((url) => url.hostname.endsWith("crm.dynamics.com") && /\/mss_salescalls$/i.test(url.pathname), (route) => {
    if (route.request().method() !== "POST") return route.continue();
    posts.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({}) });
  });

  await page.evaluate(() => window.selectRecord("C9100036"));
  await expect(page.locator("#acct-number-header")).toHaveText("C9100036");
  const send = page.locator("#qb-notes-preview [data-send-missing-note]").first();
  await expect(send).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.evaluate(() => !!currentAccountGuid)).toBe(true);

  await send.click();
  await Promise.race([
    dialogSeen,
    new Promise((_, reject) => setTimeout(() => reject(new Error("No error dialog was shown.")), 15000))
  ]);
  expect(dialogMessage).toContain("No active Masonville user matched rep Test Rep.");
  expect(userQueries.some((query) => query.includes("Former Rep"))).toBe(true);
  expect(userQueries.some((query) => query.includes("Test Rep"))).toBe(true);
  expect(posts.length).toBe(0);
  await expect(page.locator("#qb-notes-preview .tlcomplete")).toHaveCount(0);
  await expect(page.locator("#qb-notes-preview [data-send-missing-note]").first()).toContainText("Retry send to Masonville");
  expect(errors).toEqual([]);
});

// Saving a note on a selected account, with the write stubbed.
// The write goes to Dataverse cr714_dt_act_fctbls; the helper answers every
// data host with fixture JSON, so no record is created anywhere.
// Run: npx playwright test tests/act-note-save.spec.js --reporter=line

const { test, expect } = require("@playwright/test");
const { openAct, cards } = require("./helpers/act-session");

const NOTE = "Called about the renewal. Asked for a quote by Friday.";

test("a note is saved on the selected account", async ({ page }) => {
  const writes = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && /cr714_dt_act_fctbls/i.test(request.url())) {
      writes.push(request.postDataJSON());
    }
  });

  await openAct(page);

  await cards(page).first().click();
  const noteBox = page.locator("#qb-notes-input");
  await expect(noteBox).toBeEnabled();
  await noteBox.fill(NOTE);

  await page.getByRole("button", { name: "Phone Call" }).click();
  const save = page.locator("#save-controls").getByRole("button", { name: /SAVE/i });
  await expect(save).toBeVisible();
  await save.click();

  await expect(page.locator(".toast").filter({ hasText: /Saved/i }).first()).toBeVisible();
  await expect.poll(() => writes.length).toBe(1);

  const body = writes[0];
  expect(body.cr714_notetext).toContain("Called about the renewal");
  expect(body.cr714_activitytype).toBe("Save");
  expect(body.cr714_accountnumber).toBeTruthy();
  // The chosen opportunity type travels in the effective type field.
  expect(JSON.stringify(body.cr714_effectiveopportunitytype || "")).toContain("Call");

  await expect(noteBox).toHaveValue("");
});

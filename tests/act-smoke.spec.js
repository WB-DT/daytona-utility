// ACT smoke gate: the app loads the fixture and opens one record, with no uncaught error.
// Setup lives in tests/helpers/act-session.js. Run: npx playwright test --reporter=line

const { test, expect } = require("@playwright/test");
const { openAct, cards } = require("./helpers/act-session");

test("1. the app loads 41 records with no uncaught error", async ({ page }) => {
  const { errors } = await openAct(page);

  await expect(page.locator("#stat-total")).toHaveText("41");
  await expect(cards(page).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("2. one card opens a detail view", async ({ page }) => {
  await openAct(page);

  await cards(page).first().click();
  await expect.poll(() => page.locator("#contact-name-most").inputValue(), { timeout: 15000 }).not.toBe("");
});

test("3. the email asset payload loads", async ({ page }) => {
  const { errors } = await openAct(page);

  const assets = await page.evaluate(async () => {
    const ids = Object.keys(window.ACT_EMAIL_ASSET_MANIFEST || {});
    const values = await Promise.all(ids.map((id) => window.getActPayloadAsset(`act-payload:${id}`)));
    return { ids, ok: values.every((value) => String(value).startsWith("data:image/")) };
  });
  expect(assets.ids.length).toBe(12);
  expect(assets.ok).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__actResolvedPayloadFile || ""), { timeout: 30000 }).toBe("ACT101_Email_Assets.payload.txt");
  expect(errors).toEqual([]);
});

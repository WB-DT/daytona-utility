// 390 px check for the ACT account list. Serve build/ at 127.0.0.1:4411 first.
// Run: node tools/act-mobile-check.cjs
// Exit 0 when the list is usable; exit 1 when no card is visible.

const { chromium } = require("playwright");
const { openAct } = require("../tests/helpers/act-session");

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let openError = "";
  try {
    await openAct(page);
  } catch (error) {
    openError = String(error.message || error).split("\n")[0];
  }
  const total = await page.locator("#stat-total").innerText().catch(() => "");
  const visibleText = await page.locator("#gallery-visible-count").innerText().catch(() => "");
  const cards = await page.locator("#record-gallery-list > div.gallery-item").count();
  const visibleCards = await page.locator("#record-gallery-list > div.gallery-item:visible").count();
  const listHeight = await page
    .locator("#record-gallery-list")
    .evaluate((element) => Math.round(element.getBoundingClientRect().height * 100) / 100)
    .catch(() => 0);
  const firstCard = await page
    .locator("#record-gallery-list > div.gallery-item")
    .first()
    .isVisible()
    .catch(() => false);
  const ok = total.trim() === "41" && visibleCards > 0 && listHeight > 50 && firstCard;
  console.log(
    JSON.stringify(
      { total, visibleText, cards, visibleCards, listHeight, firstCard, openError, ok },
      null,
      2
    )
  );
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

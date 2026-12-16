// The docx reader parses a real OOXML package in the page.
// Run: DOCX_URL=http://127.0.0.1:4413/docx/index.html npx playwright test tests/docx-parse.spec.js --reporter=line

const path = require("node:path");
const { test, expect } = require("@playwright/test");

const DOCX_URL = process.env.DOCX_URL || "http://127.0.0.1:4413/docx/index.html";

test("a .docx file shows paragraphs, a table, a comment and tracked changes", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(DOCX_URL);
  await page.locator("#file").setInputFiles(path.join(__dirname, "fixtures", "sample.docx"));

  await expect(page.locator("#result")).toBeVisible();
  await expect(page.locator("#summary")).toContainText("paragraphs");
  await expect(page.locator("#document h2")).toContainText("Circular review");
  await expect(page.locator("#document")).toContainText("The quick brown fox jumps over the lazy dog.");
  await expect(page.locator("#document")).toContainText("The request was approved by the committee.");
  await expect(page.locator("#document")).not.toContainText("rejected");
  await expect(page.locator("#document .ins").filter({ hasText: "approved" })).toContainText("approved");
  await expect(page.locator(".comment-mark")).toHaveCount(1);
  await expect(page.locator("#comments")).toContainText("C. Editor");
  await expect(page.locator("#comments")).toContainText("Check this word.");
  await expect(page.locator("#revisions")).toContainText("rejected");
  await expect(page.locator("#revisions")).toContainText("approved");
  const outerTable = page.locator("#document table").first();
  await expect(outerTable).toContainText("Paper");
  await expect(outerTable).toContainText("12");
  await expect(outerTable.locator(".ins")).toContainText("(new)");
  await expect(outerTable.locator("table")).toContainText("Nested");
  await expect(page.locator("#plain")).not.toContainText("rejected");
  await expect(page.locator("#plain")).toContainText("The quick brown fox");
  await expect(page.locator("#original")).toContainText("rejected");

  const href = await page.locator("#document a").first().getAttribute("href");
  expect(href).toBe("https://example.com/");
  await expect(page.locator("#document a[href^='javascript']")).toHaveCount(0);
  await expect(page.locator("#document")).toContainText("Bad link");
  expect(errors).toEqual([]);

  await page.screenshot({ path: "test-results/docx-demo.png", fullPage: true });
});

test("a python-docx generated file parses", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(DOCX_URL);
  await page.locator("#file").setInputFiles(path.join(__dirname, "fixtures", "generated.docx"));

  await expect(page.locator("#result")).toBeVisible();
  await expect(page.locator("#document h2")).toContainText("Quarterly report");
  await expect(page.locator("#document")).toContainText("The north region grew by 12%.");
  await expect(page.locator("#document table")).toContainText("North");
  await expect(page.locator("#document table")).toContainText("12%");
  await expect(page.locator("#summary")).toContainText("paragraphs");
  expect(errors).toEqual([]);

  await page.screenshot({ path: "test-results/docx-generated.png", fullPage: true });
});

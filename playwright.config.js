// Keep Playwright output out of test-results/, which holds our evidence.
// Without this file Playwright clears test-results/ before every run.

module.exports = {
  testDir: "./tests",
  outputDir: "./test-results-pw",
  timeout: 30000,
  reporter: [["line"]],
  use: {
    headless: true,
  },
};

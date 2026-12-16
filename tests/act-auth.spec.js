// Auth cache regression: the newest signed-in tenant account must win over a stale saved account.
// Run: npx playwright test tests/act-auth.spec.js --reporter=line

const { test, expect } = require("@playwright/test");
const { APP_URL, fixture, REP, stubNetwork } = require("./helpers/act-session");

test("the newest cached tenant account wins over the stale saved account", async ({ page }) => {
  const tenant = "9a7c474b-f702-4ae4-a2f9-b72a1e117401";
  const stale = {
    name: "Old Rep", username: "old.rep@example.com", tenantId: tenant,
    homeAccountId: "stale-account", localAccountId: "stale-account",
    environment: "login.windows.net", idTokenClaims: { tid: tenant, iat: 1700000000 },
  };
  const fresh = {
    name: "New Rep", username: "new.rep@example.com", tenantId: tenant,
    homeAccountId: "fresh-account", localAccountId: "fresh-account",
    environment: "login.windows.net", idTokenClaims: { tid: tenant, iat: 1800000000 },
  };

  await page.addInitScript(({ staleAccount, freshAccount }) => {
    const noop = () => {};
    class PublicClientApplication {
      getAllAccounts() { return [staleAccount, freshAccount]; }
      getActiveAccount() { return null; }
      setActiveAccount(account) { this.active = account; }
      handleRedirectPromise() { return Promise.resolve(null); }
      acquireTokenSilent(request) {
        return Promise.resolve({ accessToken: "mock-token", account: request?.account || freshAccount, expiresOn: new Date(Date.now() + 3600e3) });
      }
      acquireTokenPopup(request) { return this.acquireTokenSilent(request); }
      loginPopup() { return Promise.resolve({ account: freshAccount }); }
      loginRedirect() { return Promise.resolve(); }
      logoutPopup() { return Promise.resolve(); }
      clearCache() {}
      addEventCallback() { return "mock"; }
      removeEventCallback() {}
      enableAccountStorageEvents() {}
      disableAccountStorageEvents() {}
      getLogger() { return { verbose: noop, info: noop, warning: noop, error: noop }; }
    }
    Object.defineProperty(window, "msal", {
      configurable: true,
      get: () => ({
        PublicClientApplication, EventType: {}, LogLevel: {
          Error: 0, Warning: 1, Info: 2, Verbose: 3,
        },
        BrowserCacheLocation: { LocalStorage: "localStorage" },
        InteractionRequiredAuthError: class extends Error {},
      }),
      set: () => {},
    });
    localStorage.setItem("act.auth.homeAccountId.v1", staleAccount.homeAccountId);
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    localStorage.setItem("act.auth.freshLoginDate.v1", `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
  }, { staleAccount: stale, freshAccount: fresh });

  await stubNetwork(page, fixture, REP);
  await page.goto(APP_URL, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => (document.getElementById("stat-total")?.textContent || "").trim() === "41",
    { timeout: 45000 }
  );

  const selected = await page.evaluate(() => window.resolveActAccount()?.username);
  expect(selected).toBe(fresh.username);
});

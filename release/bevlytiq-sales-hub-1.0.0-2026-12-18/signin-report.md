# Sign-in report — BevLytiq Sales Hub

App: `release/daytona-utility-main/BevLytiq_Sales_Hub.html` build `1.0.0-dataverse-2026-12-18`. Publish pass (2026-12-28): 196,885 bytes, sha256 `f6c216512d0bcebf18196d05b108f8158f0af0003dbb66bce26d37dcb534c8b3` (round-4 build T5-T7 fixed, 2026-12-27; review pass and flag-fix pass 2026-12-28; publish pass 2026-12-28: redirect URI set to the full app URL and the origin check compares URL origin + pathname). Round-3 build (table below recorded there, 2026-12-18; no sign-in code changed in rounds 3 and 4): 195,018 bytes, sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3`. Round 4: the phone pill now shows "Dataverse live" after sign-in (test `demo pill: ...`).
Registration values read from the file:
- `redirectUri`: `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html` (add this full URL as a **Single-page application** redirect URI in the Azure app registration; the app's `DV_REDIRECT` equals it)
- `authority`: `https://login.microsoftonline.com/9a7c474b-f702-4ae4-a2f9-b72a1e117401`
- `clientId`: `afe649b6-9c70-4b1a-8592-78588284c8ee`
- scope: `https://org23279050.crm.dynamics.com/user_impersonation`
- MSAL: `https://alcdn.msauth.net/browser/2.14.2/js/msal-browser.min.js` (SRI + crossorigin)

## Screens that need a signed-in user

| Screen / state | Needs sign-in | Role |
|---|---|---|
| Demo mode, help, price book | No | none |
| Live pipeline, deals, accounts, approvals, save | Yes | Rep or Manager |
| Approve / send back (Pending Approval) | Yes | Manager (role from `cr714_employeeinformation1`) |
| Data connection dialog (live tables, outbox) | Yes | any signed-in user |

## Results from the stubbed session run (`tests/bevlytiq-sales-hub.spec.js`)

| Step | Result | Evidence |
|---|---|---|
| Signed out: opens demo data (no banner); pill reads "Demo data" on desktop and phone (round 4) and opens Data connection with "Sign in to Dataverse"; Settings has the button too | Pass | demo mode and demo pill tests |
| Published origin (publish pass): opened at the full Pages URL in demo mode, the Data connection dialog has no "Sign-in origin" local warning | Pass | `published origin` test |
| Returning user: reload with cached MSAL account auto-connects via `acquireTokenSilent` without prompt | Pass | live rep/manager tests; `__msalCalls.acquireTokenSilent` used |
| Consent: popup requests only Dataverse `user_impersonation` via `loginPopup` with `prompt: 'select_account'` | Pass by code/static test; real consent screen not seen | static test |
| Token expiry while silent refresh works: 401 on a Dataverse call triggers one silent re-acquire, then retries | Not coverable with the current 400-based stub; code path reviewed | needs live test |
| Token expiry and silent refresh fails: shows "Last synced copy" banner, read-only cache data, edits queue | Pass | stale copy test |
| Keyboard from demo: pill -> Enter -> focus on Sign in -> Enter -> live | Pass | keyboard test |
| Keyboard focus trap: Tab and Shift+Tab stay inside an open dialog and wrap at both ends; Escape returns focus to the opener | Pass | keyboard Tab test |
| Sign-in cancelled or fails in demo: banner "Dataverse not connected", pill "Not connected", demo data stays | code path only | not exercised |
| Mid-save failure: save queues in outbox, banner "1 save waiting", Retry sends PATCH | Pass | rejected save test |
| Sign in again from stale banner: loads fresh rows, keeps queued local edit (`mergePendingLocal`), flushes outbox, banner clears | Pass | stale copy test |
| Wrong account (not in employee table): loads live rows as Rep with a scope note, way out via Sign out | Pass | signed-in user not in table test |
| Lower role (Rep) sees no role switch in live mode; approve button hidden/blocked | Pass | rep test (no role seg, no approve button on live settings) |
| Deep link while signed out: app has no deep-link routes; opens Today in demo mode | N/A | – |
| Sign out: `logoutPopup` called, live cache/outbox/overlay removed, Back/reload opens demo mode | Pass (cache cleared, logout called); browser Back not exercised | sign out test |
| Two tabs: sign out in one, other tab notices before sending | Not implemented / not tested | open note |
| Popup blocked / third-party storage blocked | Shows auth error text from `authErrorText` ("allow popups"); not exercised in a real browser | needs live test |
| CSP blocks MSAL CDN or wrong SRI | `ensureMsal()` rejects with "Microsoft sign-in library could not load..."; error shown in banner/dialog | code path; not exercised |

## Console and network
No uncaught errors were recorded in any test (page errors and console errors are asserted empty; stub resource errors filtered). No 401 loop: a failed silent refresh moves to the stale copy and stops. All stubbed Dataverse requests carried `Authorization: Bearer ...` (asserted in the rep test).

## Needs live test
1. Real popup sign-in on the registered Pages origin with a rep account and a manager account.
2. Real consent prompt contents for a new user.
3. Silent token refresh after ~1 hour, and 401 → `acquireTokenSilent` retry against the real service.
4. CSP with the real MSAL script (SRI hash must match MSAL 2.14.2 as served by Microsoft).
5. Two-tab sign-out behaviour (not implemented: signing out in one tab does not notify another open tab; the other tab would fail its next write with 401 and queue it).

## Top 3 sign-in steps to check live
1. Rep sign-in → 7/5 rows scoped correctly, real "Microsoft sign-in only completes on the published page" path not needed on Pages.
2. Manager sign-in → all rows and Approve works.
3. Silent refresh and expiry → no lost save, outbox flushes after re-sign-in.

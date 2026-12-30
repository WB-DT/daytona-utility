# Security pass — BevLytiq_Sales_Hub.html

Target: `release/daytona-utility-main/BevLytiq_Sales_Hub.html`. Publish pass (2026-12-28): 196,885 bytes, sha256 `f6c216512d0bcebf18196d05b108f8158f0af0003dbb66bce26d37dcb534c8b3` (round-4 build T5-T7 fixed, 2026-12-27; review pass and flag-fix pass 2026-12-28; publish pass 2026-12-28 changed only the `DV_REDIRECT` constant to the full app URL and `connOnRegisteredOrigin()`, which parses the constant and `location.href` with `new URL` and compares origin + pathname; no new sink, no new network call, no third-party origin; sink counts unchanged). Round-3 build (this review was made on it, 2026-12-18): 195,018 bytes, sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3`. Re-reviewed in the release round after 4 small HTML edits (aria-label text, heading tags/aria-level, `<main>` landmark, numeric clamp, Enter key handler) and again in round 4 after the look edits (pill label text, title, aria-label; CSS-only phone touch-target rules): none adds a sink, inline handler, URL or network call; sink counts are unchanged.

## Findings

| ID | Severity | Area | Finding | Evidence | Status |
|---|---|---|---|---|---|
| S1 | Medium | CSP | `script-src` allows `'unsafe-inline'` because the app is one HTML file with one inline script (same convention as the team's other hosted single-file apps). `style-src` allows `'unsafe-inline'` for the same reason. `object-src 'none'` and `base-uri 'self'` are set. | app head, CSP meta | accepted (single-file convention) |
| S2 | Low | CSP | `frame-src` allows `https://login.microsoftonline.com` for the MSAL popup flow. No other frame source. | app head | accepted |
| S3 | Medium | Data at rest | The last synced copy of live data, the outbox and the overlay are kept in `localStorage` for offline use. No tokens are written there by this app (MSAL owns its cache). Sign-out removes all three keys. | `03-sync.js` `saveLiveCache`, `signOutLive` | accepted (offline design; cleared on sign-out) |
| S4 | Low | Native write mapping | Native columns are written from mapped fields on a best-effort basis; Dataverse column-level security and table permissions stay the authority. Hidden-only UI controls are not access control. | `03-sync.js` `dvWriteBody` | accepted (server enforces) |
| S5 | Low | Export | "Export data" copies full deal data to the clipboard/file. This is user-triggered. | app `ACT.export` | accepted |

## Checks

1. **Secrets:** no client secret, password, token or connection string in the file. The client ID and tenant ID are public browser identifiers. Test fixtures contain only fake data.
2. **Token storage:** access tokens are held in memory (`CONN.token`) only. MSAL uses `localStorage` for its own cache (shared team app registration setting). The live cache contains account name, username, homeAccountId, deals and tasks — no tokens.
3. **XSS sinks (round-4 build, re-counted 2026-12-27):** 7 `innerHTML` uses in the file: the two render mounts (`#desk`, `#mob`), the modal, toast, palette list and `#mstrip`. All dynamic values pass through `esc()`; numeric fields are coerced with `Number`/`r2` in the live normaliser. New engine HTML builds use `esc()` for every server value (`connStatusLabel`, table rows, warnings, error text, account names). The round-4 pill label comes from `connStatusLabel()` (fixed literals) and is wrapped in `esc()`. Test "HTML in an account name is shown as text, not run" passes; round-3 probe put HTML in new-deal contact, a task title and an import file (no element created, no handler ran). One `insertAdjacentHTML` with a fixed constant button (original export code). 0 `outerHTML`, 0 `document.write`, 0 `eval`, 0 `new Function`, 0 string `setTimeout` (4 `setTimeout` calls, all function arguments), 0 `javascript:` URLs, 0 inline event handlers.
4. **CSP:** `default-src 'self'; script-src 'self' 'unsafe-inline' https://alcdn.msauth.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' https://org23279050.crm.dynamics.com https://login.microsoftonline.com https://alcdn.msauth.net; frame-src https://login.microsoftonline.com; object-src 'none'; base-uri 'self'; form-action 'self'`. `'unsafe-inline'` for scripts is S1.
5. **External scripts:** one CDN script: `https://alcdn.msauth.net/browser/2.14.2/js/msal-browser.min.js` with `integrity="sha384-ggh+EF1aSqm+Y4yvv2n17KpurNcZTeYtUZUvhPziElsstmIEubyEB6AIVpKLuZgr"` and `crossOrigin="anonymous"`, injected on demand by `ensureMsal()`.
6. **Auth:** scope is Dataverse `user_impersonation` only (no Graph, no Files.ReadWrite). Redirect URI is the fixed registered Pages URL. `loginPopup` uses `prompt: 'select_account'`.
7. **Data in the page:** demo data is fictional (original sample). Live data is only shown while signed in, or from the local last-synced copy which sign-out clears.
8. **Access control:** rep scoping and the manager role are convenience filters in the browser. Dataverse table permissions and column security enforce the real rule. Documented in `threat-model.md` (T3).
9. **postMessage / iframes:** the app does not call `postMessage` or create iframes; MSAL handles the popup.
10. **Links and uploads:** no `target="_blank"` links. Import reads a user-chosen JSON file, validates shape and sanitises every field (`sanitizeOpp`, `sanitizeTask`); no file is uploaded.

## Notes
- `nextLink` and `@odata.nextLink` are checked to stay on `https://org23279050.crm.dynamics.com` before following.
- ARIA/token values from Dataverse are never rendered as HTML without `esc()`.
- No Critical or High findings.

## Top 3 fixes (in order)
1. Remove `'unsafe-inline'` from `script-src` if the app is ever split into an HTML + JS file (S1).
2. Optionally shorten MSAL cache lifetime / switch to session storage if the team registration allows (S3).
3. Add column allow-listing per environment if the payload column is ever exposed to a wider audience (S4).

## Review pass addendum (2026-12-30)

Build 230,429 bytes, sha256 `35294f6e3a054696b2332879e408c9d5c4b4ed5e3e79887acd9690e54f022bc7`. Read-only check of the loading screen and IndexedDB cache changes:
- No new secret, token, external script, URL or network call. CSP is unchanged.
- New data at rest: IndexedDB `bevlytiq-sales-hub-cache` stores raw rows, table metadata, the normalized view and pending edits (no access tokens). Sign out clears it (`cacheClear()`). This extends S3 from localStorage to IndexedDB; accepted offline design.
- XSS sinks: 7 `innerHTML` uses remain, same as the round-4 count; the loading screen updates only `textContent` and fixed DOM nodes. Cached rows and edits pass through `sanitizeOpp` / `sanitizeTask` before render.
- No Critical or High findings. T8/T14 fixes are text and key-handler changes only.

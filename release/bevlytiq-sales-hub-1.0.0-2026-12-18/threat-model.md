# Threat model — BevLytiq Sales Hub

Adapted from the threat-model approach in `openai/skills` (`security-threat-model`). Scope: `release/daytona-utility-main/BevLytiq_Sales_Hub.html` build `1.0.0-dataverse-2026-12-18`. Round-4 build (T5-T7 fixed, 2026-12-27; review pass and flag-fix pass 2026-12-28): 196,824 bytes, sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47` (re-checked 2026-12-27); round-3 build: 195,018 bytes, sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3` (re-checked 2026-12-18). Round-3 edits (heading semantics, accessible name text, numeric clamp on the mobile consumable dialog, Enter key clicking an existing dialog button) and round-4 edits (`syncPill` label text from fixed literals escaped with `esc()`, CSS-only touch-target rules, removed inline border style) add no boundary, asset, storage key or network call; the T1-T6 states below are unchanged.

## Who uses it
Inside sales reps and sales managers of W.B. Mason Beverage Service, signed in with the shared Entra tenant through the team's public MSAL app.

## Assets
| Asset | Owner | Impact if lost |
|---|---|---|
| Dataverse deal and activity rows (`cr714_beveragelog`) | Sales team | Customer data exposure, wrong pricing, lost work |
| Employee roster, roles, reporting lines (`cr714_employeeinformation1`) | Sales management | Wrong role, wrong data scope |
| Access token (in memory; MSAL cache) | Signed-in user | Read/write Dataverse as the user |
| Local last-synced copy, outbox, overlay (`localStorage`) | Browser user | Customer data on a shared device |
| Browser exports (JSON file/clipboard) | User | Customer data outside the app |

## Trust boundaries and threats
| ID | Boundary | Abuse path | Impact | Mitigation | State |
|---|---|---|---|---|---|
| T1 | Browser ↔ Entra ID | Token stolen from MSAL `localStorage` on a shared PC and reused elsewhere | Attacker acts as the rep in Dataverse | MSAL owns the cache (team setting); app keeps its own token in memory only and never logs it; sign-out clears app keys and calls MSAL `logoutPopup` | accepted (redirect/session settings are team-wide) |
| T2 | Browser ↔ Dataverse | Server or nextLink response injects HTML/script into deal fields, warnings, table names or errors | Script runs with the user's token | All server strings pass through `esc()`; CSP blocks non-Microsoft scripts; `connect-src` limits exfiltration hosts; nextLink origin checked | fixed (CSP + escaping + origin check; test "HTML … is shown as text" passes) |
| T3 | Browser ↔ Dataverse | Rep edits `localStorage` or uses devtools to lift the rep filter and see or write other reps' rows | Sees data the tenant would allow them to read anyway, or writes rows they should not | Rep scoping and role are UI filters only. The real control is Dataverse table permissions, column security and audit. UI never claims to enforce security | accepted (server enforces; noted in UI as a scope filter) |
| T4 | Browser ↔ localStorage | Another person uses the same browser profile and sees the cached live copy before it expires | Customer data exposure | Cache holds no tokens; sign-out deletes cache, outbox and overlay; stale view is labelled "Last synced copy" with "Sign in again" shown first; "blocked" is losing the cache, not tenant data | accepted (documented) |
| T5 | Browser ↔ import file | A crafted backup file contains extra fields, huge strings, `__proto__`/prototype keys or HTML | Stored XSS or broken records | Import filters to objects with id/f, rebuilds each deal/task through `sanitizeOpp`/`sanitizeTask` (field allow-list, length caps, numeric coercion, catalog SKU allow-list); output escaped | fixed |
| T6 | Browser ↔ payload column | Payload JSON in `cr714_payload` is changed by another system to a different shape | Wrong data or crash in one row | Every payload goes through `sanitizeOpp`; invalid fields fall back to defaults; missing payload falls back to native columns; malformed JSON is ignored | fixed |

## What an attacker cannot do
- Read a token from app-written storage (tokens are not written by the app).
- Follow an `@odata.nextLink` to another host (origin check).
- Send writes to read-only, secured or system columns (attribute flags filter the body).
- Run inline script from data through the normal inputs (escaping; CSP limits external script sources to `'self'` and `alcdn.msauth.net`).

## Not visible to this model
- The real Dataverse security model (table permissions, business units, column security) — not accessible here.
- The real payload column contents and schema of `cr714_beveragelog` — unknown; resolved at run time.
- MSAL's own cache internals and consent configuration in the tenant.
- A live exploit test — none was run against a real tenant.

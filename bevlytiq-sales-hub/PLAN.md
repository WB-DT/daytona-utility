# BevLytiq Sales Hub — Dataverse connection plan

**Goal:** One working copy of `BevLytiq_Sales_Hub.html` that reads and writes Dataverse through the three Power Query sources the team gave us, and keeps the original demo mode.

**Files**
- App (deliverable): `release/daytona-utility-main/BevLytiq_Sales_Hub.html` (single file, build tag `1.0.0-dataverse-2026-12-18`; round 4, 2026-12-27; review pass and flag-fix pass 2026-12-28; publish pass 2026-12-28; cache/offline pass 2026-12-30: 230,429 bytes, sha256 `35294f6e3a054696b2332879e408c9d5c4b4ed5e3e79887acd9690e54f022bc7`; local review fixes not yet pushed; published root copy will update on push; Pages URL `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html`)
- Engine source: `bevlytiq-sales-hub/src/01-dataverse.js`, `02-normalize.js`, `03-sync.js` (built into the app by `bevlytiq-sales-hub/tools/build_app.py`)
- Fixtures: `bevlytiq-sales-hub/mock-data.json` (deal mode), `mock-data-logmode.json` (log mode), built by `tools/make_fixture.py`
- Tests: `tests/bevlytiq-sales-hub.spec.js` (52 tests), `tests/helpers/bevlytiq-session.js`
- Tour spec: `bevlytiq-sales-hub/tools/guide.json`; outputs in `guide/bevlytiq/`

**Origin and auth (read from the app)**
- `redirectUri`: `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html` (the published GitHub Pages app URL; add this full URL as an SPA redirect URI in the Azure app registration; only this origin can finish Microsoft sign-in)
- `authority`: `https://login.microsoftonline.com/9a7c474b-f702-4ae4-a2f9-b72a1e117401`
- `clientId`: `afe649b6-9c70-4b1a-8592-78588284c8ee` (shared W.B. Mason browser app; not a secret)
- `scope`: `https://org23279050.crm.dynamics.com/user_impersonation`
- MSAL browser 2.14.2 from `https://alcdn.msauth.net/browser/2.14.2/js/msal-browser.min.js` with SRI
- Build tag: `meta name="bevlytiq-build" content="1.0.0-dataverse-2026-12-18"`
- Payload assets: none (no `act-payload:` images; the app is one self-contained HTML file)

**Data sources (org23279050.crm.dynamics.com, schema dbo)**
| M source | Use in the app |
|---|---|
| `cr714_beveragelog` | Deals, or activity log rows grouped by account (auto-detected). Reads all rows; writes back with PATCH, or POST for new deals. |
| `cr714_employeeinformation1` | Signed-in user's role (manager / director / supervisor flags, title, or reporting lines) and rep name; drives rep-scope filtering. |
| `cr714_employeetable_crm_sync` | CRM sync roster: row count and status shown in the Data connection dialog. Display only; it does not set role or scope. |

**How the unknown schema is handled**
- Entity set name is read from `EntityDefinitions(LogicalName=...)`; if metadata is blocked, pluralized candidate names are tried.
- Writable columns are read from `EntityAttributes` (types, option sets, max length, secured / read-only flags). If metadata is blocked, candidate names are used and only the payload column is written when it exists.
- Payload: the full app deal object is stored as JSON in a detected payload column (`cr714_payload`, `cr714_appjson`, ... with a Memo/string type that fits). Mapped native columns are also written: account name/number, contact, phone, email, rep, stage, mode, type, term, notes, equipment.
- Native-only rows (no payload) are rebuilt from the mapped columns; pricing/history/tasks cannot be rebuilt from native columns alone and stay in a local overlay.
- When fewer than half the rows have a payload and the table has activity columns with repeated account+rep rows, the table is read as a log (one row per activity): rows group into deals, history entries become the timeline, follow-up rows become tasks. Saves PATCH the latest row of the group.

**Modes and safety**
- Demo mode: original sample pipeline in localStorage. Never removed. Demo view (round 4, user approved T5-T7): no banner; pill reads "Demo data" on desktop and phone and shows the connection state; phone touch targets are at least 44 x 44 px; sign-in from the pill, Settings, palette and Help. Other screens keep the supplied look.
- Live mode: auto-connects when MSAL has a cached account. Reps see only rows whose rep matches the employee table; managers see all rows. If the user is not in the employee table, all rows show with a scope note.
- Session expired / offline: last synced copy from localStorage (no tokens stored). Changes queue in an outbox; Retry or the next sign-in flushes them over fresh rows.
- Sign out: clears live cache, outbox and overlay, returns to demo data.

**Test list (all 29 in `tests/bevlytiq-sales-hub.spec.js`, stubbed MSAL + Dataverse)**
| Path | Sign-in |
|---|---|
| Static config: build tag, CSP, MSAL SRI, IDs, table names, no secrets, one script | no sign-in |
| Demo mode (no banner, "Demo data" pill), connection dialog | no sign-in |
| Keyboard: Enter on pill opens Data connection focused on Sign in; Escape returns focus; Enter signs in | no sign-in, then stub |
| Keyboard: Tab and Shift+Tab stay inside an open dialog and wrap at both ends (buttons and form fields) | no sign-in |
| Keyboard: Enter in a single-line dialog field runs the primary action (New opportunity, Add task) — new in round 3 | no sign-in |
| Desktop headings: each main screen has one h1 and no skipped heading level (Today, Pipeline, Accounts, Approvals, Price book) — new in round 3 | no sign-in |
| Mobile axe and headings: no serious violations, main landmark, one h1 per screen, ordered headings; avatar named "JR, Settings" (Today + deal) — new in round 3 | no sign-in |
| Mobile: Add consumable clamps negative price and minimum to 0 — new in round 3 | no sign-in |
| Live rep: auto-connect, 7 loaded / 5 open, rep scope, native-only row, dialog counts | needs sign-in (stub) |
| Live manager: 9 rows, Manager role, all rows | needs sign-in (stub) |
| Live supervisor flag alone: Manager role, all rows | needs sign-in (stub) |
| Edit notes: PATCH body has payload + mapped native + option codes; no readonly/secured fields | needs sign-in (stub) |
| Submit clean quote: stage PATCH uses option set code 100000003 | needs sign-in (stub) |
| New opportunity: POST then PATCH to the new id | needs sign-in (stub) |
| Rejected save: outbox banner + Retry PATCH | needs sign-in (stub) |
| Log mode: grouping, history, follow-up task, PATCH latest row, overlay note | needs sign-in (stub) |
| Missing sync table: warning, live data still loads | needs sign-in (stub) |
| Metadata 403 + nextLink pagination: candidate entity sets, payload-only PATCH | needs sign-in (stub) |
| Sign out: cache cleared, demo restored | needs sign-in (stub) |
| Stale copy: silent token failure, queued edit, flush after sign-in | needs sign-in (stub) |
| User not in employee table: all rows with scope note | needs sign-in (stub) |
| HTML in account name is text, not script | no sign-in |
| Mobile 390 px: header with "Demo data" pill, dialog, pipeline, no sideways scroll | no sign-in |
| Demo pill: desktop and phone show the visible label "Demo data"; phone pill shows "Dataverse live" in live mode — new in round 4 | no sign-in, then stub |
| Phone touch targets: >= 44 x 44 px and no sideways scroll on 390 px Today, Pipeline, deal, Accounts, Account detail, Approvals and More/Edit details sheets, and 320 px Pipeline/deal — new in round 4 | no sign-in |
| axe-core smoke: no serious/critical WCAG A/AA violations | no sign-in |
| Overlay reload: table without payload column keeps notes, edited price and new task after reload | needs sign-in (stub) |
| Overlay reload: log mode without payload column keeps notes after reload | needs sign-in (stub) |
| Unknown stage labels: keyword-mapped to the nearest stage, unmatched listed in a note | needs sign-in (stub) |

**Review fix pass (2026-12-30):** T8 (empty board search says `No deals match`) and T14 (Enter on the Import file input does not run Merge) fixed with named tests; added a large-workspace online-overlay offline-reload test. Full suite 52/52 twice. Review fixes are local and not pushed.

**Stages (html-app-team)**
- [x] 0 Intake, [x] 1 Plan, [x] 2 Design (kept the app's existing design system; no new visuals), [x] 3 Build (node --check clean), [x] 4 Data and sign-in
- [x] 5 Security (`security-report.md`, `threat-model.md`, `static-analysis.md`; Semgrep/CodeQL not installed - manual pass, noted)
- [x] 6 Serve locally (127.0.0.1; sign-in cannot finish there - stated in the dialog and reports; no payload assets)
- [x] 6b Performance (`perf-report.md`, measured on the local stub in two sessions; budgets pass)
- [x] 7 Playwright — 29 tests, two runs, both 29/29 (round 4); one run against the app file unpacked from the release zip: 29/29; red run on the round-3 build: 4 failed; round-3 build: 27/27 twice + auditor re-run 27/27; review pass 2026-12-28: 29/29 twice, unpacked zip app + spec run 29/29 (the earlier round-4 zip had shipped the old 27-test spec — fixed); flag-fix pass 2026-12-28: 29/29 twice (13.1 s, 13.7 s), unpacked zip app + spec run 29/29; touch-target test now covers the Settings, Quick add, New opportunity and Mark as lost sheets; publish pass 2026-12-28: 30 tests (new published-origin test), 30/30 twice (16.3 s, 16.6 s), unpacked zip app + spec run 30/30 (19.5 s)
- [x] 7b Full persona end-user pass: newbie, power, chaos, a11y, mobile and sign-in passes run in round 3 (`fresh-eyes-report.md`, `power-user-report.md`, `chaos-report.md`, `a11y-report.md`, `mobile-report.md`, `signin-report.md`), merged in `TEST-REPORT.md`
- [x] 8 Fix loop: 4 round-3 defects fixed with red/green tests; 3 round-4 look changes fixed after the user said yes to T5-T7 (`FIX-ORDER.md`); gate: 0 open locally checkable defects; live-tenant items marked Needs live test
- [x] 9 Docs and look parity: README, PLAN, RELEASE, DIRECTOR-LOG and all reports updated; look parity held through round 3 (0 diff pixels; 7 screen pairs byte-identical); round 4 (user approved T5-T7) applied the look changes: pill wording, phone status label, 44 px phone targets
- [x] 9 Demo video and instruction deck: built from the running app in demo mode (`GUIDE=bevlytiq-sales-hub/tools/guide.json node tools/guide_deck.mjs`; `python tools/build_guide_pptx.py guide/bevlytiq/steps.json`): 11 steps, 12 zoomed sections, 25-slide `guide/bevlytiq/bevlytiq-guide.pptx` (picture, text and speaker notes on every content slide; closing slide has text and notes), `preview.html`, `demo.webm`; regenerated 2026-12-27 from the round-4 build
- [x] 10 Close: `app-release-packager` built `release/bevlytiq-sales-hub-1.0.0-2026-12-18/` + `.zip` (round-4 rebuild 2026-12-27 with the T5-T7 fixes; refreshed 2026-12-28 after the review pass), manifest and unpacked smoke test (`RELEASE.md`); round table shows zero open seat items (29 lines, 9 before/after pairs); no email sent (not requested); local servers stopped; publish pass 2026-12-28: redirect URI set to the full Pages app URL, app rebuilt (`f6c21651…`, 196,885 bytes), docs and package refreshed, 30-test suite passed twice, published to `main` (repo root `BevLytiq_Sales_Hub.html`)

**Skipped or limited, with reasons**
- Real Dataverse sign-in and real table schema: no credentials/session and no access to org23279050 here. Everything live is verified against stubs that mirror Dataverse Web API responses. Live-test notes L1-L5 stay open as "Needs live test" (not counted as open defects).
- `app-static-analysis` Semgrep/CodeQL and pa11y: tools not installed; manual sink review (`static-analysis.md`) and axe (Playwright) used instead.
- `canvas-design` (no poster/art requested), `excel-workbooks` (no spreadsheet requested), `outlook-alerts` (no email alert requested; none sent), `data-analytics` (no dataset question), `skill-update-approver` / `skill-card-eval` (no account skill created or changed), `conversation-tracking` (no cross-chat tracker requested), `update-proposals` (proposals are not requested; the fix loop ran under `app-fix-order` and the release director), `brainstorming` / `writing-plans` / `executing-plans` (no new feature or design; test-and-release round), `app-horde-fixtures` (fixtures already existed and are fake), `app-regression-pass` `tools/eval_round.mjs` (targets the ACT fixture, not this app; the Playwright suite was run twice).
- Look-parity product decisions T5-T7 were approved by the user on 2026-12-27 and fixed in round 4; later suggestions T8-T14 are recorded in `FIX-ORDER.md`.

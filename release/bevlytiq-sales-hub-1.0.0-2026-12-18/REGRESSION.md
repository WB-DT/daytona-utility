# Regression pass — BevLytiq Sales Hub

Build under test: `release/daytona-utility-main/BevLytiq_Sales_Hub.html`
- Build tag: `1.0.0-dataverse-2026-12-18`
- sha256: `f6c216512d0bcebf18196d05b108f8158f0af0003dbb66bce26d37dcb534c8b3` (publish-pass build, 2026-12-28; round-4 build 2026-12-27; review pass and flag-fix pass 2026-12-28)
- Bytes: 196,885
- Spec `tests/bevlytiq-sales-hub.spec.js`: 30 tests, 43,566 bytes, sha256 `a8e308e7de902595d74b5d3b03654f2322a388305d31ed200520e614e0528afe`
- Round 3 build (persona + release round): sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3`, 195,018 bytes
- Fixture `bevlytiq-sales-hub/mock-data.json` sha256 `4b1a714b27d4221d61aa84265435894b75f330915abec62d5cfae226c11d326d` (9 log rows, 5 employees, 3 sync rows)
- Fixture `bevlytiq-sales-hub/mock-data-logmode.json` sha256 `1e1fd92c99c72f20515b1d3f294c050f183b2931ad4d7392874975e6b427951a` (7 activity rows, no payload column)
- Origin during tests: local static server (`release/daytona-utility-main/tests/server.mjs`, 127.0.0.1, random port)
- Session: fake MSAL via `addInitScript`; no `session.json`, no real login; Dataverse stubbed; other hosts blocked
- Playwright `outputDir`: `./test-results-pw` (separate from the `test-results/` evidence folder)

## Runs (publish-pass build 2026-12-28; round-4 build, 2026-12-27; review pass 2026-12-28; flag-fix pass 2026-12-28)

| Run | Command | Result |
|---|---|---|
| 1 (publish-pass build) | `npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line` | 30 passed (16.3 s) |
| 2 (publish-pass build) | `npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line` | 30 passed (16.6 s) |
| Red run (publish-pass spec, new published-origin test, old build) | `npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line -g "published origin"` | 1 failed (Sign-in origin warning shown on the published URL) |
| Unpacked zip (publish pass 2026-12-28) | 30-test suite, run with the app file and the spec unpacked from the new zip | 30 passed (19.5 s) |
| 1 (flag-fix build) | `npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line` | 29 passed (13.1 s) |
| 2 (flag-fix build) | `npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line` | 29 passed (13.7 s) |
| Red run (review-pass build, touch-target test) | `npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line -g "mobile touch targets"` | 1 failed (Settings sheet: Rep 45.4 x 34, Manager 76.8 x 34, Guided 266.1 x 20.3) |
| Unpacked zip (flag-fix pass 2026-12-28) | 29-test suite, run with the app file AND the spec extracted from `release/bevlytiq-sales-hub-1.0.0-2026-12-18.zip` as the files under test | 29 passed (13.4 s) |
| Review-pass build (2026-12-28) | `npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line`, two runs | 29 passed (16.7 s), 29 passed (15.8 s) |
| Unpacked zip (review pass 2026-12-28) | 29-test suite, run with the app file and the spec extracted from the zip | 29 passed (16.3 s) |
| Red run (round-3 build, 4 changed/new tests) | `npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line -g "demo mode:|mobile 390 px:|demo pill:|mobile touch targets:"` | 4 failed (old pill text, 24/30 px targets) |
| Packaged spec check before the fix | the old 27-test spec from the round-4 zip run against the round-4 app | 3 failed, 24 passed (47.7 s) |

The publish-pass runs agree: 30 tests, 30 passed, 0 failed, 0 skipped (16.3 s, 16.6 s). The new test `published origin: ...` failed on the pre-publish build (the published URL showed the local-origin warning) and passes on the publish-pass build; the unpacked-zip run passed 30/30 (19.5 s) on the published bits (app `f6c21651…` and spec `a8e308e7…`, sha256 verified before and after).

The two regression runs agree: 29 tests, 29 passed, 0 failed, 0 skipped. On the flag-fix build the run with the files unpacked from the release zip (flag-fix pass 2026-12-28) also passed 29/29 (13.4 s): the unpacked app file (sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47` verified before and after) and the unpacked spec (sha256 `e0369d46a117bc2e8741e88ed55b3b23241ca588bc0774af929aa6c12aaf1c20`) were copied over `release/daytona-utility-main/BevLytiq_Sales_Hub.html` and `tests/bevlytiq-sales-hub.spec.js` for that run, then the workspace files were restored to the same bytes. The first round-4 zip had shipped the old 27-test spec (`c089fc08…`, 37,409 bytes); against the round-4 app it failed 3 tests (24 passed, 47.7 s) because of the old pill text and box expectations. The package now holds the current spec (`e0369d46…`, 42,543 bytes; the review pass held `937b43ba…`, 41,362 bytes). No flakes seen. Review-pass runs (2026-12-28, on the review-pass app `d04a85d3…`, 196,137 bytes): full suite 29 passed twice (16.7 s, 15.8 s); run with the app file and spec unpacked from that zip 29 passed (16.3 s). Each test uses a fresh browser context and does not touch shared records. Round-3 runs on build `f1cb62be…`: 27 passed twice (16.0 s, 12.0 s); auditor re-run 27 passed (15.7 s). Earlier runs of the 17-, 21-, 22- and 23-test sets passed twice on their builds.

## Specs
- `tests/bevlytiq-sales-hub.spec.js` — 30 tests covering the flows listed in `TEST-REPORT.md`:
  - 1 in the publish pass (published origin: the full Pages app URL shows no local-origin warning)
  - 3 added after the first audit (payload-less deal reload, log-mode overlay reload, unknown stage labels)
  - 1 after the parity audit (keyboard path on the pill)
  - 1 in the cleanup round (Tab/Shift+Tab focus trap in dialogs)
  - 1 in the focus round (supervisor flag alone gives Manager)
  - 4 in round 3:
    - line 571: `keyboard: Enter in a single-line dialog field runs the primary action` — New opportunity (account name + Enter opens the deal) and Add task (title + Enter adds the task).
    - line 587: `mobile: Add consumable clamps negative price and minimum to 0` — 390 px, NYC Health + Hospitals, Add consumable with `-5` / `-100`; stored `unitPrice` and `minMonthly` are 0 and the row shows `$0.00 each` and `$0.00/mo min`.
    - line 608: `mobile axe and headings: no serious violations, main landmark, one h1 per screen, ordered headings` — 390 px Today, then Pipeline -> first card (mobile deal). Runs axe with best-practice rules `label-content-name-mismatch`, `heading-order`, `landmark-one-main` (expects zero) and WCAG tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` (expects no serious or critical); checks avatar `aria-label="JR, Settings"`, one visible `h1` first and ordered heading levels, and `#mob main.mbody`.
    - line 643: `desktop headings: each main screen has one h1 and no skipped heading level` — loops Today, Pipeline, Accounts, Approvals, Price book at 1440 x 900; axe `heading-order` zero; one visible `h1` first; visible heading levels (using `aria-level`) sorted. The desktop deal page is covered by the axe probe (AXE-12 states), not by this test's loop.
  - 3 updated and 2 added in round 4 (user-approved look changes T5-T7):
    - line 41 (renamed): `demo mode: no banner, the demo pill reads "Demo data" and opens sign-in from pill and Settings` — pill text and aria-label exact.
    - line 529 (updated): mobile 390 px layout test — pill text "Demo data" (the 44 px box check was cut in the review pass; the touch-target test covers the pill).
    - line 662 (new): `demo pill: desktop and phone show the visible label "Demo data", and the phone pill shows the live state` — desktop pill text, title and aria-label; phone pill text; signed-in phone pill text "Dataverse live" (the duplicate 44 px box check was cut in the review pass).
    - line 681 (new): `mobile touch targets: phone views and sheets are at least 44 x 44 px` — every visible `#mob` control and `#modal .dlg` control >= 44 x 44 px on 390 px Today, Pipeline, deal, Accounts, Account detail, Approvals, Settings sheet, Quick add sheet, New opportunity sheet, deal More sheet, Mark as lost sheet and Edit details sheet, and on 320 px Pipeline and deal; sideways scroll checked on each `#mob` view; clicks the New opportunity `.chk` label twice to check the custom `#mx-q` checkbox toggles (review pass 2026-12-28; sheets and toggle check added in the flag-fix pass 2026-12-28).
- `tests/helpers/bevlytiq-session.js` — fake MSAL session, Dataverse Web API stub (EntityDefinitions, Attributes, GET with optional nextLink paging, PATCH, POST, 404 missing tables, 403 metadata, write failures), app opener, helpers.

## Round 3 (persona + release round) — red/green
- Four new tests were added before the fixes and run red: **4 failed** (desktop heading-order, mobile axe/landmark, mobile negative price, Enter submit).
- Fixes: avatar `aria-label` includes initials; mobile top-bar title `h1`, Today greeting `h2`, card `h3` with `aria-level="2"`, CSS accepts `h1`/`h2`, `<main class="mbody">`; `ACT.savePr` clamps price/min; Enter handler for single-line dialog fields.
- One test was tightened after the first green check (the mobile axe assertion was over-broad and tripped on the `region` best-practice rule, which is not a WCAG A/AA failure); it now asserts zero on three named best-practice rules plus zero serious/critical WCAG A/AA violations.
- Targeted rerun green, then full suite twice: 27 passed / 27 passed. Auditor re-run: 27 passed.
- Auditor edge probes on the Enter rule: mobile More -> Edit details -> type + Enter saves and closes (same as Done); Import dialog -> Enter on the file input shows the existing toast "Choose a file or paste the JSON first" and keeps the modal open with data intact (no unintended submit; recorded as later suggestion T14 to exclude `input[type=file]`).
- No engine source changed; the inline script was checked with `node --check`; `build_app.py` re-run gives the same file hash. Auditor confirmed rebuild provenance in memory: same sha256.

## Round 4 (user-approved look changes T5-T7, 2026-12-27) — red/green
- The user said yes to T5-T7 from `FIX-ORDER.md` on 2026-12-27.
- 3 tests updated, 2 added, then run against the round-3 build (`f1cb62be…`): **4 failed** — demo pill text "Saved on this device"; phone pill text ""; Today controls under 44 px (pill 24 x 24, avatar 30 x 30, Mark done 24 x 24 x 5); the new demo pill test failed on the phone dot.
- Fixes: `syncPill()` shows the status label in all states; the demo pill reads "Demo data" with a title and aria-label that name sample data; CSS-only `#mob` and `@media (max-width:600px)` rules set 44 px minimum targets; removed `style="border:0"` on the phone avatar.
- Targeted rerun green (4 passed); full suite twice: 29 passed / 29 passed (16.2 s, 14.5 s). Unpacked-zip run: 29 passed (15.6 s; app file only, workspace spec).
- No engine source changed; `node --check` passes on the inline script and the spec; `build_app.py` re-run gives the same file hash (first round-4 build `1ada4e7b…`, 196,175 bytes; review-pass build `d04a85d3…`, 196,137 bytes; flag-fix build `28e7f14e…`, 196,824 bytes).
- Probes: axe 12 states 0 WCAG A/AA violations (best-practice `region` only); touch targets 0 controls under 44 x 44 px at 390 and 320 px; no sideways scroll; perf and guide re-run on the new build.

## Round 4 review pass (2026-12-28)
- Scope: fresh-eyes review of T5-T7 (pill label code, touch-target CSS, the two new tests) and the round-4 package.
- Code/CSS: the demo pill text and aria-label come from `connStatusLabel()` (`esc(st)`); the `<=600 px` modal rule targets `input.in`/`select.in` so modal textareas keep auto height (rows 3 / 5 = 90 / 138 px at 390 px; they had collapsed to 64 px); the 2 px `.mv` gap applies only to rows with `.ck`/`.nd`; no-op `border-color` rules and the `.btn.sm` padding override were cut (Add 68 x 44). No text or pill output changed.
- Tests: duplicate pill 44 px box checks were cut from the demo-pill test and the mobile 390 px test; the touch-target test was renamed (`mobile touch targets: phone views and sheets are at least 44 x 44 px`) and extended to Accounts, Account detail, Approvals and sideways scroll.
- Package: the first round-4 zip shipped the old 27-test spec (3 failed against the round-4 app, 24 passed, 47.7 s). The current spec, manifest, zip and sidecar were rebuilt.
- Runs: full suite 29 passed twice (16.7 s, 15.8 s); run with the app file and spec unpacked from the new zip: 29 passed (16.3 s); smoke 8/8 PASS from the unpacked final zip.
- Flags outside T7's list (fixed in the flag-fix pass 2026-12-28, see below): Settings sheet role buttons 45 x 34 / 77 x 34, Guided switch 266 x 20; New opportunity checkbox 17 x 18; Mark as lost checkbox 18 x 18. Quick add, Log activity, Import and Data connection sheets: 0 controls under 44 px.

## Round 4 flag-fix pass (2026-12-28)
- Scope: the user asked to fix the review-pass flags outside T7's list to the phone touch-target rule: Settings sheet role buttons and Guided switch, New opportunity checkbox `#mx-q`, Mark as lost checkbox `#mx-lw`; then rebuild, retest and repack.
- Code/CSS (`@media (max-width:600px)` only; desktop unchanged): `#modal .dlg .seg button{height:44px}`; `#modal .dlg .sw{min-height:44px}`; both dialog checkboxes are wrapped in `label.chk` with an `<i>` box: the real input is a 44 x 44 px invisible hit area over an 18 x 18 px box with a CSS tick (checked navy, focus outline). No script logic changed; engine block unchanged (54,358 bytes).
- Tests: line 681 renamed `mobile touch targets: phone views and sheets are at least 44 x 44 px`; now measures Settings, Quick add, New opportunity and Mark as lost sheets at 390 px and checks the `#mx-q` toggle.
- Red/green: against the review-pass build the updated test failed at the Settings sheet (Rep 45.4 x 34, Manager 76.8 x 34, Guided 266.1 x 20.3). On the flag-fix build the probe found 0 controls under 44 x 44 px in Settings (Rep 45 x 44, Manager 77 x 44, Guided 266 x 44), Quick add (4 controls), New opportunity (8 controls; `#mx-q` 44 x 44, label row 44 px), deal More (10 controls) and Mark as lost (6 controls; `#mx-lw` 44 x 44, label row 44 px); desktop `#mx-q` stays 18 x 18 px native; no page errors.
- Runs: full suite 29 passed twice (13.1 s, 13.7 s); run with the app file and spec unpacked from the final zip: 29 passed (13.4 s); smoke 8/8 PASS from the unpacked final zip.
- Build: 196,824 bytes, sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47`; spec 42,543 bytes, sha256 `e0369d46a117bc2e8741e88ed55b3b23241ca588bc0774af929aa6c12aaf1c20`; docs, manifest, zip and sidecar rebuilt (zip bytes and hash in the post-pack record of `DIRECTOR-LOG.md`).
- Flags: none open in the sheets measured at 390 px.

## Publish pass (2026-12-28) — red/green
- Sources: `src/01-dataverse.js` `DV_REDIRECT` = full app URL `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html`; `src/03-sync.js` `connOnRegisteredOrigin()` compares `new URL(DV_REDIRECT)` with `new URL(location.href)` origin + pathname (before: case-sensitive string compare against `https://WB-DT.github.io/daytona-utility/`, which pointed at the repo root and would show the local-origin warning on the published lowercase host).
- Build: `python bevlytiq-sales-hub/tools/build_app.py` -> engine 54,419 bytes, app 196,885 bytes, sha256 `f6c216512d0bcebf18196d05b108f8158f0af0003dbb66bce26d37dcb534c8b3`; second build gives the same hash; inline script passes `node --check`.
- Tests: static assertion updated to the full URL; new test `published origin: the full Pages app URL is the registered origin and shows no local-origin warning` routes the app at `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html`.
- Red: `npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line -g "published origin"` on the old build -> 1 failed (the "Sign-in origin" warning appeared in Data connection). Green on the new build -> 1 passed (1.6 s).
- Runs: full suite 30 passed twice (16.3 s, 16.6 s); app + spec unpacked from the rebuilt zip: 30 passed (19.5 s); smoke 8/8 PASS from the unpacked final zip.
- Round table: before/after screenshots `screenshots/publish-before-data-connection.png` / `screenshots/publish-after-data-connection.png` (demo mode Data connection dialog, 1440 x 900); note posted to `live-log.jsonl`; tracker day `2026-12-28` added; Team Hub note posted.

## Earlier rounds (kept for history)
- **Initial red round:** 15 of 17 failed; fixed task absorption, task scoping, missing `firstField`, log-mode detection key and id collisions, stale-edit merge, metadata-403 paging.
- **Audit fix round:** overlay loss without payload column (prices/tasks), unknown stage labels, over-length payload warning.
- **Parity/cleanup rounds:** dialog focus move/trap/return, demo pill "Not connected" label, mobile pill 24 x 24 hit box, shared `dealRowReader`, dead fields removed, `supervisorFlag` grants Manager.

## Look parity check (supplied HTML vs final build, demo mode)
An ad-hoc Playwright script (temp folder, not part of the suite) loaded the supplied file and the final build with the same stubbed network:
- Text: identical on 18 of 20 captured states; differences are additions in Help and Settings (Dataverse text) and the command palette for "sign" (original "No matches"; new "Sign in to Dataverse").
- Screenshots: 0 differing pixels on Today, Pipeline board, deal, Price book (1440 x 900) and Today, Pipeline (390 x 844).
- Structure: all ids, CSS class rules and `data-act` names present except `loadSample` (unused team-workspace banner).
- After round 3: 7 screen pairs verified byte-identical before/after in the probe (desktop Today, Pipeline, Price book, deal; mobile Today, Pipeline, deal), so the round-3 fixes did not change the look. Round-3 storyboards hold 4 of those pairs as 8 files: desktop Today, mobile Today, mobile Pipeline, mobile deal (all byte-identical).
- Round 4 (user approved T5-T7): 4 more storyboard pairs (desktop Today, mobile Today, mobile Pipeline, mobile deal) differ as intended — pill text "Demo data" on desktop, visible "Demo data" label on the phone pill, 44 px phone targets. Everything else keeps the supplied look. Review pass 2026-12-28: small phone CSS differences (Add 68 x 44 instead of 76 x 44; 12 px gap on phone rows without a leading task/bell control); the round-table screenshots are from 2026-12-27 and were not re-captured. The round-table live log now has 25 lines (3 system, 10 file, 12 update; 8 notes with before/after pairs) and 16 screenshots.

## Visual baselines
None added (new baselines need the user's yes). Screenshots in `test-results/bevlytiq-sales-hub/roundtable/screenshots/` are round-table evidence (before/after storyboards), not `toHaveScreenshot` baselines. The suite asserts layout with overflow and bounding-box checks.

## Not covered
- Real Dataverse tenant and sign-in (see live-test notes L1-L5 in `TEST-REPORT.md`).
- Other apps in the repo: their suites were not re-run and do not count for this app.
- `tools/eval_round.mjs` was not used (it targets the ACT eval fixture, not this app; `tests/bevlytiq-sales-hub.spec.js` twice is the regression evidence for this app).

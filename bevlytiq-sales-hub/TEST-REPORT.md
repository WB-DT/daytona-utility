# Test report — BevLytiq Sales Hub (Dataverse-connected copy)

Build: `1.0.0-dataverse-2026-12-18`, sha256 `f6c216512d0bcebf18196d05b108f8158f0af0003dbb66bce26d37dcb534c8b3`, 196,885 bytes (round 4, 2026-12-27; review pass and flag-fix pass 2026-12-28; publish pass 2026-12-28). Round 3 (2026-12-18) ran on sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3`, 195,018 bytes.
Scope: `release/daytona-utility-main/BevLytiq_Sales_Hub.html`. Fixtures: `bevlytiq-sales-hub/mock-data.json`, `mock-data-logmode.json` (all fake). Sign-in: fake MSAL session; Dataverse: stubbed Web API. Date: 2026-12-18 (round 3); 2026-12-27 (round 4); 2026-12-28 (review pass; touch-target review; publish pass).

## Status

- **Review fix pass (2026-12-30):** build 230,429 bytes, sha256 `35294f6e3a054696b2332879e408c9d5c4b4ed5e3e79887acd9690e54f022bc7`. Full suite `tests/bevlytiq-sales-hub.spec.js`: **52 passed, 0 failed (29.2 s)**, run twice. Fixed T8 (Pipeline board empty search text) and T14 (Import file input Enter key); added a large-workspace overlay offline-reload test. Open locally verifiable defects: 0. Later suggestions still open: T9, T10, T11, T12, T13. This build is local only; not pushed.
- **Current build on disk (2026-12-28, after the report edits):** sha256 `0ef245da8dfae448d3dc92a68f2f4f38daec5e2ef4a2ce545927c2d23acf37f2`, 187,673 bytes. Full suite `tests/bevlytiq-sales-hub.spec.js` run against a pinned temp copy of this file: **30 passed, 0 failed (14.4 s; an earlier run in the same session took 14.8 s)**. The suite ran against a temp copy served by a temp server, so `H.APP_FILE` and the app file were never touched; the app file hash was the same before and after the run, and the temp copy was deleted. **These figures supersede `28e7f14e…` (196,824 bytes, 29 passed) and `f6c21651…` (196,885 bytes) below. Neither build is on disk now.**
- Automated suite `tests/bevlytiq-sales-hub.spec.js` on the publish-pass build (`f6c21651…`, 196,885 bytes): **30 passed, 0 failed** on two runs in a row (16.3 s, 16.6 s; see `REGRESSION.md`), plus one run of the suite with the app file and spec unpacked from the release zip: 30 passed (19.5 s; see `REGRESSION.md`). The new test `published origin: ...` failed on the old build (local-origin warning shown on the published URL) and passes on the new build.
- Persona, a11y, mobile, perf, security and threat-model reports keep the hashes of the builds they reviewed (round-4 / flag-fix build `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47`, 196,824 bytes); the publish pass changed only the `DV_REDIRECT` constant and `connOnRegisteredOrigin()`, and was verified with the 30-test suite and the red/green published-origin test.
- Round-4 build (before the publish pass): **29 passed, 0 failed** on two runs in a row (16.7 s, 15.8 s; see `REGRESSION.md`), plus one run of the suite with the app file and spec unpacked from the release zip: 29 passed (16.3 s; see `REGRESSION.md`). Red run on the round-3 build: 4 failed (old pill text and 24/30 px targets). Round-3 build: 27 passed twice (16.0 s, 12.0 s); auditor re-run on that build: 27 passed (15.7 s).
- Re-run for the touch-target review (2026-12-28): **29 passed (14.3 s)** on build `28e7f14e…` (196,824 bytes) — **superseded by the current-build line above.** The app hash did not change during the review; only a temp spec copy was used for the old-markup check, then deleted.
- axe-core on the round-4 build: 0 WCAG A/AA violations in 12 probe states (demo desktop 8, demo mobile Today/Data connection/Pipeline, live-stub Today); best-practice `region` notes the `#desk` and `#mob` wrappers only (moderate; not WCAG A/AA; noted, not counted as open). Mobile deal and desktop headings checked in the suite; deal page checked in the probe (see `a11y-report.md`).
- Persona passes run this round: `app-horde-newbie` (`fresh-eyes-report.md`), `app-horde-power` (`power-user-report.md`), `app-horde-chaos` (`chaos-report.md`), `app-horde-a11y` (`a11y-report.md`), `app-horde-mobile` (`mobile-report.md`), `app-horde-signin` (`signin-report.md`), plus `app-security-pass`, `app-perf-pass`, `app-static-analysis`, `app-threat-model`, `app-a11y-audit`. Reads and stubs only; no live tenant writes.
- **Review pass on the touch-target change (2026-12-28):** the extended test still fails on the old checkbox markup (`#mx-q` 17 x 18 px, the first item under 44 x 44 on the New opportunity sheet), so the size rule still catches the old build. The two toggle assertions also pass on the old build, because a click anywhere on the wrapping `<label>` toggles the input; they prove the toggle, not the target size. **Done (2026-12-28):** a size check now sits beside them: `#mx-q` must be at least 44 px wide and high, and its label row at least 44 px high. On a temp copy with the old markup (served by a temp server, so `H.APP_FILE` was not touched), `#mx-q` measures 17 x 18 px and the width assertion fails (`#mx-q is at least 44 px wide`); the touch-target test as a whole also fails there at the New opportunity sheet check (`controls under 44 x 44 px: [{"label":"mx-q","w":17,"h":18}]`). The same size check and toggle check were added for `#mx-lw` on the Mark as lost sheet (44 x 44 px input, label row at least 44 px high); the touch-target test passed on the current build, but no red run was made for `#mx-lw`.
- **No live tenant test was run.** All checks here use a fake MSAL session and a stubbed Dataverse Web API from the mock fixtures. L1-L5 need a real tenant and are listed under "Tests not run".
- **Open locally verifiable defects: 0.** Fixed: 7 (T1-T4 in round 3; T5-T7 in round 4 after the user said yes on 2026-12-27). Open product decisions: none. Later suggestions: 7 (T8-T14). Live-test notes: 5 (L1-L5, not counted as open).

## Findings (all locally checkable findings)

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence / status |
|---|---|---|---|---|---|---|---|
| T1 | A11y | Medium | Mobile Settings button | 390 px demo -> Today / Pipeline / Data connection | Accessible name contains the visible text "JR" | Before: `aria-label="Settings"` only; axe serious `label-content-name-mismatch` on every mobile state | **Fixed:** `aria-label="JR, Settings"`; axe 0 violations. Rows A4, MO-1. |
| T2 | A11y | Medium | Headings / landmark | axe `heading-order` on desktop Today/Approvals/Price book/deal; `page-has-heading-one`, `landmark-one-main` on 390 px Today/deal | One `h1` per screen, ordered headings, one main landmark | Before: top-bar title `h2`, Today greeting `h1`, no `h1` on deal/Pipeline, mixed `h2`/`h3` cards, mobile body was a `div` | **Fixed:** top-bar `h1`, greeting `h2`, card `h3` with `aria-level="2"`, `<main class="mbody">`, CSS accepts `h1`/`h2`; no pixel change. Rows A5, A6, MO-3. |
| T3 | Bug | Medium | Mobile consumable dialog | 390 px -> NYC Health + Hospitals -> Consumables Add -> price `-5`, minimum `-100` -> Add | Negative numbers rejected or clamped to 0 (desktop path clamps) | Before: stored `unitPrice: -5, minMonthly: -100` | **Fixed:** `ACT.savePr` clamps both to `>= 0`. Rows CH-1, MO-2. |
| T4 | UX | Low | Dialog submit | Press `n`, type account name, press Enter; Add task, type title, press Enter | Enter runs the primary dialog action | Before: nothing happened; had to Tab or click Create/Add task | **Fixed:** Enter in a single-line `.dlg` field clicks `.dlg .acts .pri`. Row PU-1. |
| T5 | UX | Low | Phone status label | 390 px demo header | Visible connection state | Before: pill was a dot only (state in `aria-label`) | **Fixed (round 4):** phone pill shows the status label text ("Demo data"; "Dataverse live" in live mode). Rows U1, A1, MO-6, FE-1. |
| T6 | UX | Low | Demo state label | Demo header, desktop | New user can tell data is sample data | Before: pill said "Saved on this device" | **Fixed (round 4):** pill reads "Demo data" on desktop and phone; tooltip says sample data; aria-label "Data connection: Demo data". Row FE-1. |
| T7 | A11y | Low | Touch targets | 390 px and 320 px: measure every visible control | Targets >= 44 x 44 px | Before: pill 24 x 24, avatar 30 x 30, Mark done 24 x 24, Back 26 x 40, stage chips 34 high, deal Add 68 x 32, Edit details 89 x 32 | **Fixed (round 4):** 0 visible controls under 44 x 44 px on Today, Pipeline, deal, Accounts, Account detail, Approvals and the More and Edit details sheets at 390 px, and on Pipeline and deal at 320 px. Rows A3, MO-4. |
| T8 | UX | Low | Pipeline board empty search | Pipeline -> `zzzz` in search (board view) | A "no deals match" message | "0 deals shown"; each column says "Drop a deal here" (List view shows "No deals match.") | **Later suggestion; not fixed.** Row FE-2. |
| T9 | UX | Low | Notes save | Deal -> type in Notes -> reload before leaving the field | Note saved or warned | Typed text lost; other fields save on blur; Notes card has no hint/warning | **Later suggestion; not fixed.** Row PU-2. |
| T10 | UX | Low | Browser Back | Open Pipeline or a deal, press browser Back | Previous in-app view | Leaves the app (about:blank); in-app Back works | **Later suggestion; not fixed.** Rows PU-3, CH-2. |
| T11 | UX | Low | Rotation state | 390 x 844 Pipeline -> rotate to 844 x 390 -> back | Same screen after rotating | 844 wide uses desktop shell; rotating back lands on mobile Today (0 cards); tab/deal state is separate per shell | **Later suggestion; not fixed.** Row MO-5. |
| T12 | Content | Low | Wording | Read Today and deal pages without training | Terms spelled out or in Help | MRR, TCV, BSA, OCS used without definitions | **Later suggestion; not fixed.** Row FE-3. |
| T13 | UX | Low | Export format | Export data | (observation) | JSON backup + Copy only; no CSV/PDF export | **Later suggestion; not fixed.** Row PU-4. |
| T14 | UX | Low | Import file input + Enter | Import dialog -> focus the file input -> press Enter | Nothing or file picker | Primary action (Merge) fires and shows "Choose a file or paste the JSON first"; dialog stays open, data intact | **Later suggestion; not fixed** (auditor probe; excluding `input[type=file]` from the Enter rule would be cleaner). |

Counts: Blocker 0, High 0, Medium 3 (T1-T3, all fixed), Low 11 (T4-T7 fixed; T8-T14 later suggestions). Fixed: 7. Open locally verifiable: 0. T5-T7 were look changes and were fixed in round 4 after the user said yes (2026-12-27).

## Look parity with the supplied HTML
The supplied file (132,184 bytes) and the final build were loaded side by side in Chromium in demo mode (signed out), at 1440 x 900 and 390 x 844. They use the same sample data and the same stub network.

- **Pixels:** rounds 1-3 kept the supplied look: 0 differing pixels in 6 screenshot pairs (Today, Pipeline board, deal page, Price book on desktop; Today and Pipeline on mobile) and 7 fresh before/after pairs were byte-identical in round 3. **Round 4 (user approved T5-T7 on 2026-12-27) changes the demo look on purpose:** the pill reads "Demo data" on desktop (was "Saved on this device"), the phone pill shows the visible text "Demo data" (was a dot only), and phone touch targets are at least 44 x 44 px (pill, avatar, Back, Mark done, stage chips, Add/Edit, title buttons, stepper, inputs). Other screens keep the supplied look. Screenshots are in `test-results/bevlytiq-sales-hub/roundtable/screenshots/`.
- **Text:** identical on Today, Pipeline (board, list, show won and lost), deal (Overview, Quote, Agreement), BSA preview, Flow 2 payload, New opportunity dialog, Import dialog, command palette, Accounts, Approvals, Price book, mobile Today and mobile Pipeline. The only text differences are additions: **Help and shortcuts** (Dataverse connection paragraph), **Settings** (one line plus a Sign in to Dataverse button), and the command palette when you search "sign" (original: "No matches"; new: "Sign in to Dataverse" action).
- **Structure:** all 43 element ids, all 117 CSS class rules and 56 of 57 `data-act` names from the supplied file are present. The missing `data-act="loadSample"` belonged to the unused empty-team-workspace banner. Round 3 added no classes, no ids and no text. Round 4 adds no ids and no classes; it changes pill text, title and aria-label and adds `#mob` and `@media (max-width:600px)` CSS rules.
- **What changed in rounds 1-3:** the demo-mode "Demo data" banner was removed, the pill is a button that opens Data connection, and the demo pill CSS reset uses no padding. Live, stale, error, outbox and note banners are unchanged.
- **Sign-in in demo mode** is reached by: the pill (desktop text; phone dot in round 3, both show "Demo data" in round 4; keyboard: focus pill, Enter, focus lands on Sign in), **Settings -> Sign in to Dataverse**, the command palette (type "sign"), or Help. There is no persistent "Demo data" banner in demo mode.

## Fix round 3 (persona + release round)
Four defects were reproduced with Playwright probes, written as failing tests first (red: 4 failed), fixed in the app HTML, and retested (green: 4 targeted tests passed; full suite 27 passed twice; auditor re-run 27 passed):

1. **T1** mobile avatar accessible name (`aria-label="JR, Settings"`).
2. **T2** mobile heading hierarchy and main landmark (`h1`/`h2`, `aria-level="2"`, `<main>`).
3. **T3** `ACT.savePr` clamps `unitPrice` and `minMonthly` to `>= 0` (mobile dialog).
4. **T4** Enter in a single-line dialog field clicks the dialog's enabled primary action.

New tests in `tests/bevlytiq-sales-hub.spec.js`:
- line 571: `keyboard: Enter in a single-line dialog field runs the primary action`
- line 587: `mobile: Add consumable clamps negative price and minimum to 0`
- line 608: `mobile axe and headings: no serious violations, main landmark, one h1 per screen, ordered headings` (mobile Today + open deal)
- line 643: `desktop headings: each main screen has one h1 and no skipped heading level` (Today, Pipeline, Accounts, Approvals, Price book; deal covered by the probe)

No engine source file changed; the HTML was edited directly and checked with `node --check`. No build change: `build_app.py` was last run before this round and reproduces the same HTML hash from the engine sources and tooling (auditor confirmed in memory).

Other probe results recorded this round: Enter submits dialogs; mobile More -> Edit details + Enter saves and closes; 50 desktop / 26 mobile tab stops all with visible outline; tasks Undo works; Export JSON valid; import errors plain; XSS probes inert; double-click create adds one deal; blocked app-only localStorage still loads demo data; perf budgets pass in demo and live-stub modes with session variance noted (`perf-report.md`); Semgrep/CodeQL/pa11y were not run (not installed) - manual static review of the new lines shows no new sink.

Documentation and release artifacts: persona reports, `FIX-ORDER.md`, `DIRECTOR-LOG.md`, `RELEASE.md`, round-table `app.json` + live log + 9 screenshots, guide deck `guide/bevlytiq/` (25 slides + preview + `demo.webm`), and the zip package under `release/` (see `RELEASE.md`).

## Fix round 4 (user-approved look changes T5-T7, 2026-12-27)
The user said yes to T5-T7 on 2026-12-27. The app HTML changed; the engine source did not.
1. **T5 + T6** `syncPill()`: the demo pill reads "Demo data" on desktop and phone; title "Sample data saved in this browser on this device. Use Export data to back it up. Click for data connection and Dataverse sign-in."; `aria-label="Data connection: Demo data"`. Other states show `connStatusLabel()` with the dot or shield icon on desktop and phone. The `t===false` empty-pill branch is removed. Review pass 2026-12-28: the demo branch takes its text and aria-label from `connStatusLabel()` (`esc(st)`), so the label has one source.
2. **T7** CSS only: `#mob` rules give the pill, Back, Mark done, avatar, title buttons, `.btn`, stage chips, stepper buttons, price input and tel links at least 44 x 44 px; `@media (max-width:600px)` rules give modal chips 44 px, modal inputs and selects 44 px high (textareas keep auto height) and buttons min-height 44 px. The avatar circle stays 30 px (7 px transparent border) and the Mark done circle stays 24 px (`::before`). Removed `style="border:0"` from the phone avatar. Review pass 2026-12-28: the modal textarea rule was fixed (rows 3 / 5 = 90 / 138 px at 390 px; they had collapsed to 64 px), the `.btn.sm` padding override and no-op `border-color` rules were cut (Add 68 x 44), and the 2 px `.mv` gap now applies only to rows with `.ck`/`.nd`. Flag-fix pass 2026-12-28 (`@media (max-width:600px)` only; desktop unchanged): `#modal .dlg .seg button{height:44px}` (Settings role buttons), `#modal .dlg .sw{min-height:44px}` (Guided switch), and the two dialog checkboxes `#mx-q`/`#mx-lw` are wrapped in `label.chk` with an `<i>` box: the real input is a 44 x 44 px invisible hit area over an 18 x 18 px box with a CSS tick (checked navy, focus outline).

Red/green: 3 tests updated, 2 added; run on the round-3 build: **4 failed** (desktop pill text "Saved on this device"; phone pill text ""; Today controls under 44 px: pill 24 x 24, avatar 30 x 30, Mark done 24 x 24 x 5). After the fix: 4 targeted tests passed; full suite **29 passed twice** (16.2 s, 14.5 s on the first round-4 build; 16.7 s, 15.8 s on the 2026-12-28 review-pass build; 13.1 s, 13.7 s on the 2026-12-28 flag-fix build); suite run with the app file and spec unpacked from the release zip: **29 passed** (16.3 s review pass; 13.4 s flag-fix pass; see `REGRESSION.md`). Flag-fix pass 2026-12-28: the updated touch-target test first failed on the review-pass build at the Settings sheet (Rep 45.4 x 34, Manager 76.8 x 34, Guided 266.1 x 20.3); after the CSS fix it passes also on the Settings, Quick add, New opportunity and Mark as lost sheets at 390 px. The first round-4 zip shipped the old 27-test spec, which failed 3 tests against the round-4 app (24 passed, 47.7 s); the package now holds the current spec. Build: 196,824 bytes, sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47`; `build_app.py` reproduces the hash; inline script passes `node --check`.

Tests in `tests/bevlytiq-sales-hub.spec.js`:
- line 41 (updated, renamed): `demo mode: no banner, the demo pill reads "Demo data" and opens sign-in from pill and Settings`
- line 529 (updated): mobile 390 px test (pill text "Demo data"; the 44 px box check was cut in the review pass because the touch-target test covers it)
- line 662 (new): `demo pill: desktop and phone show the visible label "Demo data", and the phone pill shows the live state` (desktop text, title and aria-label; phone text; "Dataverse live" after sign-in; the duplicate 44 px box check was cut in the review pass)
- line 681 (new): `mobile touch targets: phone views and sheets are at least 44 x 44 px` (390 px Today, Pipeline, deal, Accounts, Account detail, Approvals, Settings sheet, Quick add sheet, New opportunity sheet, deal More sheet, Mark as lost sheet, Edit details sheet; clicks the `#mx-q` label twice to check the custom checkbox toggles; 320 px Pipeline and deal; sideways scroll checked on each `#mob` view; sheets and toggle check added in the flag-fix pass 2026-12-28)

Probes on the round-4 build: axe 0 WCAG A/AA violations in 12 states (best-practice `region` notes `#desk`/`#mob` only); 0 controls under 44 x 44 px (pill 83 x 44, avatar 44 x 44, Back 44 x 44, chips 70 x 44, Add 68 x 44, Edit details 97 x 44, stepper 44 x 44, price input 104 x 44, title button 215 x 68); no sideways scroll at 390, 320 or 1440 px; perf re-measured, budgets pass (`perf-report.md`); guide deck and video regenerated from the round-4 build; 4 new before/after storyboards in the round table. Review pass 2026-12-28 probe: modal textareas 90 / 138 px (rows 3 / 5), Add 68 x 44, 0 controls under 44 px and 0 sideways scroll on all T7 screens; Settings sheet and checkbox rows flagged outside T7's list. Flag-fix pass 2026-12-28 probe: Settings sheet 0 controls under 44 px (role buttons 45 x 44 / 77 x 44, Guided switch 266 x 44), Quick add 0 under 44, New opportunity 0 under 44 (`#mx-q` 44 x 44, label row 44 px), deal More 0 under 44, Mark as lost 0 under 44 (`#mx-lw` 44 x 44, label row 44 px); desktop `#mx-q` stays 18 x 18 px native; 4 screenshots checked by eye (Settings sheet; New opportunity checked and unchecked; Mark as lost). Touch-target review 2026-12-28: the extended test fails on a copy with the old checkbox markup (New opportunity sheet, `#mx-q` 17 x 18 px); the two toggle assertions pass on that copy too, so they guard the toggle, not the target size; current build suite 29 passed (14.3 s).

## Live-test notes (not counted as open)

| ID | What to test on the real tenant | Why it cannot be checked here | Status |
|---|---|---|---|
| L1 | Sign in on `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html` with a real rep account | Requires the published page, tenant consent and a real account | Needs live test |
| L2 | Real column names / entity set names of `cr714_beveragelog`, `cr714_employeeinformation1`, `cr714_employeetable_crm_sync` | Schema not in the repo; resolved at run time by metadata and candidate names | Needs live test |
| L3 | Real payload column size and native column requirements (required columns on create, option set labels that do not match app stage/mode names) | Unknown schema; a rejected create or PATCH would surface in the outbox banner and Data connection dialog | Needs live test |
| L4 | Whether the real beverage log is one row per deal or one row per activity | Auto-detected (payload share + repeated account/rep rows); check the dialog's "deal mode" / "log mode" label | Needs live test |
| L5 | Real Dataverse permissions for a rep vs manager | Server-side rules cannot be simulated | Needs live test |

## Coverage (automated, 30 tests)

| Flow | Test | Result |
|---|---|---|
| Static config, CSP, MSAL SRI, IDs, table names, no secrets, one script | static | Pass |
| Demo mode (no banner, pill reads "Demo data"), sample pipeline, connection dialog, sign-in in Settings | demo mode: no banner, the demo pill reads "Demo data" and opens sign-in from pill and Settings | Pass |
| Published origin (publish pass): the app opened at the full Pages URL shows no local-origin warning in Data connection | published origin: the full Pages app URL is the registered origin and shows no local-origin warning (new) | Pass |
| Demo pill: desktop text, title, aria-label; phone text, "Dataverse live" after sign-in (round 4; 44 px box covered by the touch-target test) | demo pill: desktop and phone show the visible label "Demo data", and the phone pill shows the live state | Pass |
| Phone touch targets: >= 44 x 44 px and no sideways scroll on 390 px Today, Pipeline, deal, Accounts, Account detail, Approvals, Settings, Quick add, New opportunity, More, Mark as lost and Edit details sheets, and 320 px Pipeline/deal (round 4; flag-fix pass 2026-12-28) | mobile touch targets: phone views and sheets are at least 44 x 44 px | Pass |
| Keyboard: Enter on pill opens Data connection with focus on Sign in; Tab/Shift+Tab wrap inside; Escape returns focus; Enter signs in | keyboard: Enter on the demo pill | Pass |
| Keyboard: Tab and Shift+Tab stay inside an open dialog (buttons and form fields) and wrap at both ends | keyboard: Tab stays inside an open dialog | Pass |
| Keyboard: Enter in a single-line dialog field runs the primary action (New opportunity, Add task) | keyboard: Enter in a single-line dialog field runs the primary action (new) | Pass |
| Desktop main screens: axe `heading-order` zero, one `h1` first, ordered levels (Today, Pipeline, Accounts, Approvals, Price book) | desktop headings: each main screen has one h1 and no skipped heading level (new) | Pass |
| Mobile 390 px: axe (3 best-practice rules + serious/critical WCAG on Today and open deal), `aria-label="JR, Settings"`, one `h1` first, ordered levels, `main.mbody` | mobile axe and headings: no serious violations, main landmark, one h1 per screen, ordered headings (new) | Pass |
| Mobile 390 px: consumable dialog clamps negative price and minimum to 0 | mobile: Add consumable clamps negative price and minimum to 0 (new) | Pass |
| Mobile 390 px layout: no demo banner, pill text "Demo data", connection dialog and pipeline fit without sideways scroll | mobile 390 px: no demo banner, connection dialog and pipeline fit without sideways scroll | Pass |
| Rep auto-connect, rep scope, native-only row rebuilt, dialog counts | live: a rep auto-connects | Pass |
| Manager role from employee table, all rows | live: a manager sees every row | Pass |
| Supervisor flag alone gives the Manager role | live: a supervisor flag alone gives the Manager role | Pass |
| Notes edit -> PATCH payload + native columns + option codes, skips read-only/secured | live: editing notes | Pass |
| Submit clean quote -> stage PATCH option code 100000003 | live: submitting a clean quote | Pass |
| New opportunity POST -> PATCH new record id | live: a new opportunity | Pass |
| Rejected save -> outbox banner -> Retry | live: a rejected save | Pass |
| Log mode grouping, history, follow-up task, PATCH latest row, overlay note | log mode | Pass |
| Missing CRM sync table warning | live: a missing sync table | Pass |
| Metadata 403 fallback, candidate entity sets, nextLink pagination, payload-only PATCH | live: without metadata access | Pass |
| Sign out clears cache/outbox/overlay, demo restored | sign out | Pass |
| Stale copy from cache, queued edit, flush after sign-in | stale copy | Pass |
| User missing from employee table -> all rows + scope note | signed-in user not in table | Pass |
| HTML in account name shown as text | demo: HTML in an account name | Pass |
| axe-core smoke (desktop demo, serious/critical WCAG) | axe smoke on the demo page | Pass |
| Payload-less deal table: notes, edited price and new task survive reload | overlay: a table without a payload column | Pass |
| Payload-less log mode: notes survive reload | overlay: log mode without a payload column | Pass |
| Unknown stage labels mapped by keyword; unmatched label listed in a note | unknown stage labels | Pass |

## Earlier rounds (kept for history)
- **Publish pass (2026-12-28):** `DV_REDIRECT` set to the full app URL; `connOnRegisteredOrigin()` compares URL origin + pathname (fixes host-case mismatch: the published host is lowercase `wb-dt.github.io`); spec: static URL assertion updated, new published-origin test added (red on the old build, green on the new); app rebuilt (`f6c21651`, 196,885 bytes), engine block 54,419 bytes; 30 passed twice (16.3 s, 16.6 s); docs and package refreshed; published at repo root `BevLytiq_Sales_Hub.html` on `main` and to the round table with before/after screenshots of the Data connection dialog.
- **Round 4 (2026-12-27):** user approved T5-T7; fixed the demo pill wording ("Demo data"), the phone status label and 44 px phone touch targets; suite 29 passed twice + run against the unpacked-zip app 29 passed; first round-4 build `1ada4e7b6e1d14b57d51ff38e7dc5b681ef477a0fb27f5014b73ed1ccfae7173` (196,175 bytes).
- **Flag-fix pass (2026-12-28):** fixed the review-pass flags to the phone touch-target rule: Settings role buttons and Guided switch 44 px high, New opportunity `#mx-q` and Mark as lost `#mx-lw` as 44 x 44 px hit areas over 18 px boxes (CSS/markup only at <=600 px); touch-target test renamed and extended to Settings, Quick add, New opportunity and Mark as lost sheets; red run on the review-pass build 1 failed; suite 29 passed twice (13.1 s, 13.7 s) + unpacked-zip run 29 passed (13.4 s); build `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47` (196,824 bytes); spec 42,543 bytes.
- **Review pass (2026-12-28):** fresh-eyes review of T5-T7: demo pill text and aria-label from `connStatusLabel()` (`esc(st)`); modal textarea height restored at <=600 px; duplicate CSS and duplicate pill-box checks cut; touch-target test extended to Accounts, Account detail, Approvals and sideways scroll; zip test spec updated from the stale 27-test copy; suite 29 passed twice (16.7 s, 15.8 s) + unpacked-zip run 29 passed (16.3 s); build `d04a85d3f818f351c23a948f31e9824263eabf667b50975bf533e195e058f02d` (196,137 bytes).
- **Audit round 1:** fixed payload-less overlay loss (prices/tasks after reload), unknown stage labels falling through as Closed-Lost, and silent skip of over-length payloads (now warned); Refresh no longer opens a popup when a token exists.
- **Audit round 2 (look parity):** dialog focus move to first input/primary action; demo pill label "Not connected" after failed/cancelled sign-in; mobile pill 24 x 24 hit box without visual change; docs corrected.
- **Cleanup round:** Tab/Shift+Tab focus trap inside dialogs; one shared `dealRowReader()` for deal and log modes; dead engine fields removed; `supervisorFlag` now grants Manager and the unused `goldstarFlag` mapping was removed.
- Known limits kept: dialogs with inputs do not auto-focus on phone widths (avoids opening the keyboard); sync table is display only; Import "replace" in live mode replaces only the in-memory list.

## Tests not run / not coverable here
- **Live tenant sign-in and Dataverse reads/writes (L1-L5): no live tenant test was run.** All suite runs use a fake MSAL session and a stubbed Dataverse Web API from the mock fixtures.
- pa11y 9.1.1, Semgrep, CodeQL (not installed); manual static review only (`static-analysis.md`).
- Real screen reader, real phone keyboard/rotation, slow-3G throttling, two-tab sign-out (not implemented).
- `tools/eval_round.mjs` (targets the ACT fixture/other app; not this app). App regression uses the Playwright suite run twice.

## Top 3 fixes in order
1. L1-L5: run a live sign-in and one edit/create against the real tenant before rollout; adjust the column map or payload column if metadata differs.
2. T9: save Notes as the user types or warn before leaving an unsaved field.
3. T11: keep the mobile tab and open deal when the screen rotates across 760 px.

T5, T6 and T7 were fixed in round 4.
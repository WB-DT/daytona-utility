# Fix order — BevLytiq Sales Hub

Build under test: `1.0.0-dataverse-2026-12-18`, sha256 `f6c216512d0bcebf18196d05b108f8158f0af0003dbb66bce26d37dcb534c8b3`, 196,885 bytes (`release/daytona-utility-main/BevLytiq_Sales_Hub.html`; published at repo root `BevLytiq_Sales_Hub.html`). Round 4, 2026-12-27 (user-approved look changes T5-T7 applied; review pass and flag-fix pass 2026-12-28; publish pass 2026-12-28: full app URL as redirect URI, origin check by URL origin + pathname, 30 tests); round 3 (persona + release round, 2026-12-18) ran on sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3`, 195,018 bytes. Sources: `fresh-eyes-report.md`, `power-user-report.md`, `chaos-report.md`, `mobile-report.md`, `a11y-report.md`, `security-report.md`, `perf-report.md`, auditor report. Duplicates merged; worst severity kept; every report row maps to one task below.

## A. Fix tasks (all fixed and retested)

### T1 — Mobile Settings button name does not contain its visible text
- Link: `a11y-report.md` A4, `mobile-report.md` MO-1.
- Screen / steps: 390 px demo -> Today (also Pipeline, Data connection). Look at the top-bar avatar button "JR" (`#mob .av`).
- Cause: `aria-label="Settings"` overrode the visible initials; WCAG 2.5.3 requires the visible text in the name. File: `BevLytiq_Sales_Hub.html`, mobile top bar markup in `shell()`.
- Smallest change: `aria-label="${esc(initials(U.me))}, Settings"`.
- Acceptance: axe on mobile Today and an open deal has 0 `label-content-name-mismatch`; the avatar `aria-label` is `"JR, Settings"`; test `mobile axe and headings: no serious violations, main landmark, one h1 per screen, ordered headings` passes.
- Risk: accessible name only; no visual change. **Status: Fixed.** Evidence: axe 0 violations; suite test passes.

### T2 — Heading hierarchy and main landmark on desktop and phone
- Link: `a11y-report.md` A5, A6, `mobile-report.md` MO-3.
- Screen / steps: axe best-practice `heading-order` on desktop Today, Approvals, Price book and deal; `page-has-heading-one` and `landmark-one-main` on 390 px Today and deal.
- Cause: top-bar title was `h2`; mobile Today greeting was `h1`; deal and Pipeline had no `h1`; mobile content was a `div`; card titles were `h3` in some places and `h2` in others. Files: CSS `.mtop h2` / `.mhi h1` and `shell()` / `mRender()` / `mToday()` / the 21 `h3` card titles.
- Smallest change: mobile top-bar title `h1`, mobile Today greeting `h2`, CSS selectors accept both `h1`/`h2`, card `h3` elements get `aria-level="2"` so the outline steps h1 -> h2, mobile body is `<main class="mbody">`.
- Acceptance: axe `heading-order` 0 on desktop Today, Pipeline, Accounts, Approvals, Price book (test loop) and the deal page (probe); `page-has-heading-one` and `landmark-one-main` 0 on mobile Today and deal; tests `mobile axe and headings: no serious violations, main landmark, one h1 per screen, ordered headings` and `desktop headings: each main screen has one h1 and no skipped heading level` pass; screenshots byte-identical before/after.
- Risk: CSS font-size inheritance could shift pixels (checked: 7 screen pairs byte-identical); `aria-level="2"` on `h3` changes only the accessibility tree. **Status: Fixed.** Evidence: axe 0 violations; both tests pass.

### T3 — Negative price / minimum accepted in the mobile consumable dialog
- Link: `chaos-report.md` CH-1, `mobile-report.md` MO-2.
- Screen / steps: 390 px -> NYC Health + Hospitals -> Consumables Add -> product "NegMobile", Unit price `-5`, Minimum per month `-100` -> Add.
- Cause: `ACT.savePr` stored `+get('pr-price')||0` and `+get('pr-min')||0` without clamping; the desktop inline table already used `Math.max(0, ...)`. File: `ACT.savePr` in the page script.
- Smallest change: `r2(Math.max(0, +get(...) || 0))` for both fields.
- Acceptance: stored pricing has `unitPrice: 0, minMonthly: 0` and the row shows `$0.00 each` / `$0.00/mo min`; test `mobile: Add consumable clamps negative price and minimum to 0` passes.
- Risk: desktop path untouched; positive values unchanged. **Status: Fixed.** Evidence: test passes.

### T4 — Enter in a single-line dialog field did nothing
- Link: `power-user-report.md` PU-1.
- Screen / steps: press `n`, type an account name, press Enter; or Add task, type a title, press Enter.
- Cause: the keydown handler handled Escape/Tab/focus trap only; it had no Enter rule for forms.
- Smallest change: in the dialog keydown handler, Enter on `input:not([type=checkbox]):not([type=radio])` inside `.dlg` clicks `.dlg .acts .pri` when the target is not a button. Palette input keeps its own Enter handler; textareas and checkboxes are excluded.
- Acceptance: New opportunity dialog closes and opens the new deal; Add task adds the task; test `keyboard: Enter in a single-line dialog field runs the primary action` passes; mobile More -> Edit details + Enter saves and closes (auditor probe); Import dialog Enter leaves the dialog open (see T14).
- Risk: Enter inside an inline deal field is not affected (handler requires `.dlg`); a multi-line `textarea` is excluded. **Status: Fixed.** Evidence: test passes; full suite 27 passed twice; auditor re-run 27 passed.

## B. Look changes approved by the user (T5-T7: fixed and retested in round 4)

The user said yes to T5-T7 on 2026-12-27. These changes alter the demo look on purpose; pixel parity with the supplied HTML is no longer kept for these three items.

### T5 — Phone status label was a dot only
- Link: `a11y-report.md` A1, `mobile-report.md` MO-6, `fresh-eyes-report.md` FE-1.
- Screen / steps: 390 px demo header, `#mob .mtop .sync`.
- Cause: `syncPill(false)` rendered an empty button on the phone; the state lived only in `aria-label`.
- Smallest change: `syncPill()` always renders the status label (no `t===false` branch). Demo mode shows the text "Demo data"; live, stale, error, connecting and not-connected states show `connStatusLabel()` with the dot/icon. Review pass 2026-12-28: the demo branch takes its visible text and aria-label from `esc(st)` (no repeated literals; output unchanged).
- Acceptance: phone pill shows visible text "Demo data" in demo mode and "Dataverse live" after sign-in; test `demo pill: desktop and phone show the visible label "Demo data", and the phone pill shows the live state` passes; `mobile 390 px: ...` checks the text.
- Risk: the phone title has less width (223 px at 390, 153 px at 320) and truncates sooner; no sideways scroll. **Status: Fixed (round 4; review pass 2026-12-28).** Evidence: probe 390 px pill 83 x 44, text "Demo data"; 320 px pill 83 x 44, overflow 0.

### T6 — Desktop demo pill wording
- Link: `fresh-eyes-report.md` FE-1.
- Screen / steps: 1440 px demo header, `#desk .dh .sync`.
- Cause: the pill text "Saved on this device" did not say the data is sample data.
- Smallest change: pill text "Demo data" on desktop and phone; title "Sample data saved in this browser on this device. Use Export data to back it up. Click for data connection and Dataverse sign-in."; `aria-label="Data connection: Demo data"`.
- Acceptance: desktop pill text "Demo data", title contains "Sample data", aria-label "Data connection: Demo data"; tests `demo mode: no banner, the demo pill reads "Demo data" and opens sign-in from pill and Settings` and `demo pill: ...` pass.
- Risk: desktop header pill is 75 px wide (was 126 px); header height stays 59 px; no sideways scroll. **Status: Fixed (round 4; review pass 2026-12-28).** Evidence: probe and tests pass.

### T7 — Touch targets below 44 x 44 px on the phone
- Link: `a11y-report.md` A3, `mobile-report.md` MO-4.
- Screen / steps: 390 x 844 and 320 x 568: measure every visible control in the phone shell and in phone-width sheets.
- Cause: compact CSS sizes: pill 24 x 24, avatar 30 x 30, Mark done 24 x 24, Back 26 x 40, stage chips 34 high, deal Add 68 x 32, Edit details 89 x 32; the probe also found title buttons 22 high, stepper buttons 40 x 40, price input 40 high, `.btn` 38 high on the phone, tel links 19 high, and at <=600 px modal chips 34 high, inputs 42 high and buttons 38 high.
- Smallest change (CSS only): `#mob` rules: pill min 44 x 44; avatar 44 x 44 with a 7 px transparent border clipped to the padding box (visible circle stays 30 px); Back 44 x 44; chips 44 high; Mark done 44 x 44 with a `::before` circle (visible circle stays 24 px); title buttons min-height 44; `.btn` min-height 44; stepper buttons 44 x 44; price input 44 high; tel links 44 high. `@media (max-width:600px)`: modal chips 44 high, inputs and selects 44 high (textareas keep auto height), buttons min-height 44. Removed `style="border:0"` from the phone avatar button. Review pass 2026-12-28: the modal rule now targets `input.in` and `select.in` (textareas had collapsed to 64 px at 390 px); the `.btn.sm` padding override and no-op `border-color` rules were cut (Add 68 x 44); the 2 px `.mv` gap applies only to rows with `.ck`/`.nd`. Flag-fix pass 2026-12-28 (user asked to fix the review-pass flags; `@media (max-width:600px)` only, desktop unchanged): `#modal .dlg .seg button{height:44px}` (Settings role buttons), `#modal .dlg .sw{min-height:44px}` (Guided switch), and the two dialog checkboxes `#mx-q`/`#mx-lw` are wrapped in `label.chk` with an `<i>` box: the real input is a 44 x 44 px invisible hit area over an 18 x 18 px box with a CSS tick (checked navy, focus outline).
- Acceptance: 0 visible controls under 44 x 44 px in `#mob` on Today, Pipeline, deal, Accounts, Account detail and Approvals at 390 px, on Pipeline and deal at 320 px, and in the Settings, Quick add, New opportunity, More, Mark as lost and Edit details sheets at 390 px; test `mobile touch targets: phone views and sheets are at least 44 x 44 px` passes (covers Today, Pipeline, deal, Accounts, Account detail, Approvals, Settings, Quick add, New opportunity, deal More, Mark as lost and Edit details at 390 px; clicks the `#mx-q` label to check it toggles; Pipeline and deal at 320 px; checks sideways scroll on each `#mob` view); no sideways scroll.
- Risk: phone rows are taller (title buttons 44 px, Today top bar 69 px, list and task rows grow); desktop above 600 px is unchanged except the pill wording. **Status: Fixed (round 4; review pass 2026-12-28; flag-fix pass 2026-12-28).** Evidence: probe measured 0 controls under 44 x 44 px on all listed screens; suite passes; Add button 68 x 44; modal textareas 90 / 138 px (rows 3 / 5) at 390 px; flag-fix pass probe: 0 controls under 44 px in Settings (Rep 45 x 44, Manager 77 x 44, Guided 266 x 44), Quick add, New opportunity (`#mx-q` 44 x 44, label row 44 px), deal More and Mark as lost (`#mx-lw` 44 x 44, label row 44 px); desktop above 600 px unchanged.
- Flag-fix pass (2026-12-28; user asked to fix the review-pass flags): before the fix, the updated touch-target test failed at the Settings sheet (Rep 45.4 x 34, Manager 76.8 x 34, Guided 266.1 x 20.3); the New opportunity checkbox `#mx-q` was 17 x 18 px and the Mark as lost checkbox `#mx-lw` 18 x 18 px. After the fix: Settings role buttons 45 x 44 / 77 x 44, Guided switch 266 x 44, `#mx-q` and `#mx-lw` 44 x 44 (18 px box), label rows 44 px. Quick add, Log activity, Import and Data connection sheets: 0 controls under 44 px. The touch-target test above now covers all these sheets.

## C. Later suggestions (not defects; separate list)

| ID | Suggestion | Report row |
|---|---|---|
| T8 | Pipeline board empty search: show "No deals match" instead of "Drop a deal here" in empty columns. | FE-2 |
| T9 | Notes: save as you type or warn before leaving an unsaved field (other fields save on blur; Quote tab says so, Notes card does not). | PU-2 |
| T10 | Browser Back leaves the app (about:blank); in-app Back works. Add history state if browser Back should return to the list. | PU-3, CH-2 |
| T11 | Rotating across the 760 px breakpoint switches desktop/mobile shells and resets the view to mobile Today (tab and open deal state not synced). | MO-5 |
| T12 | Spell out MRR, TCV, BSA, OCS in Help. | FE-3 |
| T13 | Add CSV export of the current pipeline list (Export gives a JSON backup and Copy only). | PU-4 |
| T14 | Import dialog: Enter on the file input fires Merge and shows the "Choose a file or paste the JSON first" toast; exclude `input[type=file]` from the Enter-to-submit selector. Harmless (dialog stays open, data intact). | Auditor probe |

## D. Needs live test (not counted as open)

L1-L5 in `TEST-REPORT.md`: real sign-in on the Pages origin, real column/entity names, payload and required-column rules, beverage-log row mode, rep vs manager permissions. Also: long-input names above 120 characters are capped on import/live paths but not in the demo create dialog (CH-3, layout holds).

## E. Closed as not reproducible / no defect

FE-2 list view already shows "No deals match."; Board empty-column text is kept as a suggestion. All validation probes in `chaos-report.md` (blank names, malformed import, XSS, double submit, huge/negative inline prices) passed with no change.

## F. Review fix pass (2026-12-30)

- **T8 — Fixed:** Pipeline board empty columns now say `No deals match` when a search or deal-type filter is active. Empty columns without a filter still say `Drop a deal here`. Test: `pipeline board search: empty filter results say No deals match, not Drop a deal here`.
- **T14 — Fixed:** the dialog Enter-to-submit rule now excludes `input[type=file]`, so Enter on the Import file picker leaves the dialog open and does not run Merge. Test: `import dialog: Enter on the file input does not run Merge`.
- Added `large workspace: an online no-payload edit survives an offline reload through the saved overlay` for the IndexedDB view/overlay restore path.
- Still later suggestions, not defects: T9, T10, T11, T12, T13. Build: 230,429 bytes, sha256 `35294f6e…`; suite 52 passed twice. Local only; not pushed.

## G. UI/UX pass and mapping cleanup (2026-12-31)

Sources: the Playwright screenshots from the 2026-12-30 review (data connection dialog, Test rep selector), `FIELD-AUDIT.md` M2/M3/M4/L4, and an axe-core check on the touched states. Full persona rerun not done; the existing axe smoke tests and the new dialog/list/deal axe probe pass.

- **G1 — Data connection dialog showed `no payload column` on the employee and CRM sync tables.** The payload note applies only to `cr714_beveragelog`. Each table now shows its role, counts use thousands separators, and the save note names mapped native columns. Test: `live: data connection dialog shows each table's role and the payload note only for the beverage log`. Files: `src/03-sync.js` (`tableRow`, `tableRoleText`, `connectionModal`).
- **G2 — Dialog had no accessible name (axe serious `aria-dialog-name`).** `#modal` gets an `aria-label` from the dialog heading when a dialog opens. Test asserts `role=dialog` and `aria-label=Data connection`; axe probe: 0 serious/critical on dialog, pipeline board/list and Sale deal desktop/phone. File: app `modal()`.
- **G3 — Request type was mapped to the deal type.** `cr714_typeofrequests` now maps to read-only `requestType`; `type` maps only real deal-type columns and defaults to New. The Deal type filter lists only deal types; the pipeline list has a Request column and the deal/card labels show the request type. Cached workspaces migrate on load. Tests: updated request-type mapping test; `REP selector` test; full suite 55 passed twice. Files: `src/02-normalize.js` (`LOG_FIELDS`, `sanitizeOpp`, `dealFromRow`), `src/03-sync.js` (`applyViewSnapshot`), app pipeline/deal/board/phone renders.
- **G4 — Sale (Own) deal header showed `$0.00 /mo est.`.** The deal summary rail and phone hero now show the sale total for Sale deals. Test extended: `live: Own/Sale deals show their sale total in the pipeline list and cards instead of $0/mo`.
- **G5 — Phone call link joined every digit.** `telOf()` now uses the first number only; text stays as typed; `cr714_whatisyourphoneextension` maps to Ext (write-safe) and shows once. Test: `live: phone text with an extension keeps the first number in the call link and shows the extension once`.
- **G6 — Test rep selector jumped back to All reps / My rows after choosing a rep, and source typos split reps.** `repOptsHtml()` renders the selected rep each time; `REP_ALIASES` maps known source typos to one rep (Bella Sanatana / Bella Santanna to Bella Santana; Becky Puckedtt to Becky Puckett; Bella Landi - Jonathan Shorrock to Bella Landi). Test: `live: Test rep selector shows the active rep and merges source name variants`.
- Build: 232,574 bytes, sha256 `c517aa5b…`; root `BevLytiq_Sales_Hub.html` byte-identical; suite 55 passed twice (37.8 s, 33.7 s). Local only; not committed or pushed. Live tenant not exercised in this pass. Not changed: CRM sync table still loaded unused (M4), Test rep selector still visible to Rep accounts (L6), original request dates still not mapped (L2).

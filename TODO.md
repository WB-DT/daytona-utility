# TODO

- [x] Sign in to the live BevLytiq Sales Hub with the real account (read-only) and record network/console errors.
  - Saw six Dataverse HTTP 400s on attribute metadata (`MaxLength`/`OptionSet` are not `AttributeMetadata` properties), a `favicon.ico` 404, and no other network or console errors. Live load: 41,192 beverage-log rows, 579 employees, 8,615 sync rows.
- [x] Fix the attribute metadata query: base fields plus String/Memo `MaxLength` and Picklist `OptionSet` casts, merged by logical name.
- [x] Fix collapsed live deals: row IDs now use the full GUID (`rowOppId`); `nextOppId` scans only `OPP-26-<n>`.
- [x] Remove the favicon 404 with an inline empty icon.
- [x] Update the Playwright stub to match Dataverse metadata rules and add two regression tests (metadata casts, shared-suffix GUIDs); 32 passed.
- [x] Rebuild the app from synced src parts and verify with the real account: all Dataverse requests 200, no console errors, 2 deals for Matt Bleakley.
- [x] Publish the fixed `BevLytiq_Sales_Hub.html` to `main` (GitHub Pages).
  - Commit `4f653c0c`, pushed to `origin/main`; live URL now serves 188,537 bytes, sha256 `bf795ebf10d0801610a5689983b6726fc495332eb46183db74549ca1e1689662`.
- [x] Verified edited MVGO Catalog Combined M in local Power BI Desktop (cleared stale .pbi/cache.abf): refreshed Employee Information 579, ACT 6,349, Manual 3,946; Combined 10,295 rows, 0 Unassigned Manager/Department/Branch rows.
- [x] Confirmed aliases and special reps: Anslee Erickson -> Anslee Laroche (Empower login ERICK34, submitter email anslee.erickson@wbmason.com, single Anslee employee/system user); Ashley OSteen 8 ACT rows now match Ashley OSteen; Rowdy Lefebvre 67 ACT + 26 manual rows match Celah Teschner / Jacksonville with no issue.
  - Local PBIP not yet deployed/refreshed on the live model.
- [x] Map the real `cr714_beveragelog` columns into deal fields: `cr714_name` -> contact name, `cr714_contactphonenumber` -> phone, `cr714_fulldetaileddescriptionofissue` (fallback `cr714_etarequestnotes`) -> notes, `cr714_agreementstatus` -> mode (`Own` -> Sale), `cr714_typeofrequests` -> deal type.
- [x] Add the temporary Test rep dropdown (desktop top bar and mobile bar) over all loaded rows, with My rows / All reps default, row counts, test-filter banner and reset, and scope text in the Data connection dialog.
- [x] Add 3 Playwright tests (real-column mapping, rep filter reset, manager default) and run the suite: 35 passed.
- [x] Live read-only check with the real account: `Dataverse live`, 27 Dataverse GETs, 0 errors; default 2 deals for Matt Bleakley show real contact/phone/notes/type/agreement; switching to George Rebisz (40 rows) and reset works.
- [x] Publish the updated `BevLytiq_Sales_Hub.html` to `main` (commit `ac30447a`) and verify the live URL: 192,752 bytes, sha256 `93ce1969ce1fe75a0af099316e348fe24e8d9457fb8e598700f82ee7a0be7d87`.

## PerformanceReviewPortal layout fixes (2026-12-29)
- [x] Fix scorecard KPI table clipping: auto table layout, word wrapping, no value ellipsis in Page 3 final document preview (`PerformanceReviewPortal.html`).
- [x] Move Page 3 "View Document Side-by-Side" and "Skip to This Month values" controls inside the review card with card/host padding.
- [x] Reserve close-button space in the side-by-side right pane header so external X does not overlap zoom or mode controls at desktop widths.
- [x] Stop stale/duplicate "Previous review not available" messages below the side-by-side previous review viewer by checking loader/document visibility instead of hidden text.
- [x] Sync root `index.html`, `release/daytona-utility-main/` and `release/packages/PerformanceReviewPortal/` HTML copies.
- [x] Validate with local Playwright probes at 1600x900 and 1280x800 (DPR 1.25): 8-KPI scorecard no clipped headers/values, Page 3 controls inside card, header controls clear of close button, 0 stale unavailable messages after 13s.

## BevLytiq write-safe mappings and equipment pricing (2026-12-29)
- [x] Make the new cr714_ column mappings write-safe: snapshot app values (`_orig`) at load and after confirmed saves; PATCH only changed new columns (agreement `Own`, long issue text, empty request types, raw item text, contact name/phone are not overwritten on unrelated edits).
- [x] Map `cr714_mostcommonitemnumbers` into equipment lines with price-book SKU parsing; fallback by item text + `cr714_equipmenttype` + `cr714_servicemachinetype` to the closest price-book item; Sale (`Own`) parsed lines use sale price.
- [x] Update tests fixture helper and add 2 tests (write-safe edits, equipment pricing); full suite 37 passed.
- [x] Live read-only check with the real account: `Dataverse live`, 27 GETs, 0 errors; default deals Matt Test $15/mo and Chrysalis $12/mo; George Rebisz 40 deals, 4 with $0.00 MRR.
- [x] Update `bevlytiq-sales-hub/README.md` (196,945 bytes, sha256 `8c5be9c4c492de9102e3f0e73f4533520f2e2574bb04c79f5cc0e6536e050ccb`); tests still 37 passed after tightening the POU keyword match (Pour Over stays uncompensated).
- [x] Publish to main in commit `43b1ed5c`; live URL returns HTTP 200, 196,945 bytes, sha256 `8c5be9c4c492de9102e3f0e73f4533520f2e2574bb04c79f5cc0e6536e050ccb` (matches local build).
- [x] Tested updated portal with the real prior-review PDF parsed into 13 KPI rows via the local shelf signed-in test-data mode: scorecard headers/values not clipped, Page 3 launch/skip controls inside card, right-pane header clear of close button at 1600 and 1280 widths, and 0 stale unavailable messages after 13 seconds (21s+ across Page 2/3).
- [x] Hardened stale unavailable-message cleanup so removing the message keeps the iframe loader hidden once a document is present.
- [x] Published portal layout fixes to GitHub main (commit 84c154db) and confirmed the live GitHub Pages file serves live-layout-fixes-v531.
- [x] Verified live signed-in portal with Anthony Casella (November 2026) and real prior review "Anthony Casella EOM October 2026.docx" (2-page PDF): 8-row document scorecard wraps all headers/values, Page 3 launch/skip controls stay in the review card, right-pane close button is separate from zoom controls on Page 2 and Page 3, and no unavailable-review message appears after 14 seconds with the PDF loaded. No live row was submitted.
- [x] Show long editable KPI names in the Page 3 comparison grid wrapped in full at rest, with in-place editing on focus (`kpi-label-long-v532`, `page3-kpi-name-wrap-v532`); Page 2 stays single-line.
- [x] Validate on local shelf at 1600x900 and 1280x800 with the long Availability measure: full 3-line wrap, focus shows editable field, blur restores full name, no table/host horizontal overflow, Page 2 unchanged, Page 2↔3 round-trip clean.
- [x] Published commit `01a01d3b` to main; live GitHub Pages serves `page3-kpi-name-wrap-v532`. Verified live signed-in Anthony Casella November 2026 draft on Page 3: Availability measure wraps fully at rest, focuses to an editable field, blur restores full name. No value edited and no live row submitted.
- [x] Check dark theme and narrow phone widths on the Page 3 grid; fix read box to copy the input's computed colors, border, radius, padding and font (`--kpi-name-*-v532`) and resync on `data-kpi-name-changed`.
- [x] Validate local shelf in dark and light at 1600x900, 390x844 DPR2 and 320x700 DPR2: read box matches normal input exactly, focus box uses the same rectangle, no page horizontal overflow, phone table scrolls inside `.sbs-scroll` only, no errors.
- [x] Published `a2fb2913` and confirmed live GitHub Pages serves `kpi-name-pad-v532`.
- [x] Match Page 2 paragraph layout in the DOCX exporter: `qualGrid` in `performance-review-core.v524.js` now stacks each paragraph field in one full-width table row; Page 3 preview `.prd-qual-grid` is single column; bump core script query to `v=525.43` and sync core JS copies.
- [x] Validate local shelf: preview shows 6 stacked full-width cards with no page overflow; core DOCX table has one `10800`-twip column, 6 rows, one cell per row in Page 2 order.
- [x] Published `b1759d2c`; live GitHub Pages serves HTML `v=525.43` and updated `qualGrid`. Demo sample DOCX was not regenerated.
- [x] Fix Page 2 paragraph editor contrast in dark mode: isolated paragraph iframes now set `#101729` background with `color-scheme:dark` when `html.v101-dark` is active, matching the Last Month textarea; updated 5 static iframe `srcdoc` blocks in all 6 HTML copies and `frameHtml` in all 3 core JS copies; core query bumped to `v=525.44`.
- [x] Validate local shelf dark mode: all 5 paragraph iframes have `#101729` background, `#f8fafc` text (17.06:1), placeholder `#9ca3af` (7.03:1), no page overflow at 1600x900 and 390x844 DPR2, no page errors; light mode remains white with dark text.
- [x] Published `c42fb644`; live GitHub Pages serves HTML `v=525.44` and updated `frameHtml`/iframe styles.
- [x] Match the demo DOCX scorecard to the Page 3 KPI table: `demo-review-october-2026.json` now has 12 KPI columns in the Page 3 order (Inbound, % Call Linking, Outbound Calls, Average Talk Time, % Call Notes, Call Notes Invoices, Availability per Shift, Working Days / Hours, Auxiliary Accuracy, Average Break (30 min), Average Lunch (60 min), Average Personal (10 min)), with missing values as `—`, and `Average Break (30 min)` this month trend `up`; rebuilt HTML and DOCX and synced all copies. Published `af6c8336`.

## Action Tracker rep-name and Unassigned fixes (2026-12-29)
- [x] Add shared `fnRepKey` name key in the live and test models, live build script and OData switch script: trim/lowercase; remove spaces, NBSP, apostrophes (`'`, `’`), hyphen, period, comma and underscore; strip trailing Jr/Sr; strip email domain; aliases `vanessaparette` -> `vanessamclellan`, `ansleeerickson` -> `ansleelaroche`, `daniellethiessen` -> `daniellefleishel`, `joshuaemorywilliams` -> `joshuawilliams`.
- [x] Fix `ACT_Org_Hierarchy_Raw` Department extraction (use the OData formatted label) and Manager fallback Manager Assigned -> Supervisors -> SR Manager; normalize Org hierarchy keys, merge name variants and use canonical employee names.
- [x] Apply normalized keys, canonical names and Manager fallback to `Employees`, `Logistics`, `ACT_Facts`, `ACT_Facts_3Month_Only`, `Sales Reps`, `Sales Rep Summary`, `Account Status`, `MVGO Requests` and `Prospecting`; update the live mode in `release/action-tracker/dv-live.js` and `app.js` with the same mapping.
- [x] Local Power BI Desktop verification against live Dataverse / Inside Sales (no publish): Employees 579 rows, Manager Unassigned 196; Org 762 rows (763 before; variants merged), Manager Unassigned 379, Department Unassigned 185 (2 employees + 183 non-employees), no blank Department; Logistics 42,766 rows, Manager/Department/Branch Unassigned 15/5/15 (remaining: Kris Boswell 10 rows with no Location/manager chain, Unassigned 4, S158035444 1); ACT_Facts 131,029 rows, normalized keys and canonical names (`Ashley O'Steen` 744, `KJ Ross` 242, `Vanessa Mclellan` 199, `Anslee Laroche` 6); ACT_Facts_3Month_Only 30,154; Sales Reps 4,968 rows with 375 employees mapped; Sales Rep Summary 876 keys; Account Status 212,802 rows; MVGO Requests 3,947 rows / 142 reps; Prospecting 70,074 rows / 139 reps (25,238 source Unassigned rows stay Unassigned because `cr714_repassigned` is blank).
- [x] Structural validation passes for `action-tracker-live` and `action-tracker-pbi`; `action-tracker-live.zip` rebuilt.
- [ ] Deploy and refresh the published Action Tracker model (needs explicit approval). MVGO live deploy is still pending.

## Action Tracker data export views (2026-12-29)
- [x] Unhide `FactNoteText` and `FactRecordID` on `ACT_Facts` and `ACT_Facts_3Month_Only`, and `FactRecordID` on `ACT_Audit_Changes` in the live and test TMDL plus `build_model.py`; keep `IsEmailActivityRaw`, `RepKey` and `auditid` hidden.
- [x] Add three report pages to both live and test reports (plus `build_report.mjs` and live page ordering):
  - `Action Data Export` — all filtered `ACT_Facts` rows with all fact fields and raw `FactNoteText`; Action, Action tag, Effective action, Rep, Activity Type and date range slicers; cards for Total Assigned, Notes Saved and Actions Completed; export instructions.
  - `Upcoming Data Export` — all filtered `ACT_Facts_3Month_Only` rows with raw `FactNoteText`, horizon month and all fact fields; matching slicers and Upcoming cards; export instructions.
  - `Audit Data Export` — `ACT_Audit_Changes` rows with old/new values, field label, audit user, date and fact record ID; `ACT_Audits_Prepared` audit log rows; filters for Field Label, Audit User and date range; export instructions.
- [x] Update page counts in `validate_pbip.py` (18 pages) and `validate_live_pbip.py` (17 pages and 17 live badges); update page guide and READMEs.
- [x] Rebuild `action-tracker-live.zip`; `validate_pbip.py` and `validate_live_pbip.py` pass with 0 errors; `powerbi-report-author validate` passes both PBIPs with 0 errors and no warnings on the new pages. The new pages were not opened in Desktop, so the rendered layout was not viewed.


## Action Tracker export verification and live count audit (2026-12-29)
- [x] Reloaded the live PBIP in Power BI Desktop and captured pages 17–22 after refresh. Fixed export typography/layout: five dropdown slicers width 176, date range width 300, export note height 54, table y284/h412. Replaced the page 17 `Actions Completed` card (`--` on live data) with `Emails Sent`.
- [x] Added MVGO Data Export, Prospecting Data Export and Logistics Data Export pages to live and test PBIPs (pages 20–22); `RequestID` is visible on MVGO Requests. Live report has 20 pages, test report 21 pages.
- [x] Validators pass: `validate_live_pbip.py` 0 errors (zip has 394 files matching live folder); `validate_pbip.py` 0 errors; `powerbi-report-author validate` 0 errors on both PBIPs.
- [x] Live model counts: ACT_Facts 131,151 (2026-10-01 00:53:33 to 2026-12-29 16:46:19), ACT_Audits_Prepared 63,126 and ACT_Audit_Changes 189,378 (Nov 1–Dec 28 parameter window); MVGO Requests 3,948/Notes 3,948; Prospecting 70,074/ActionMessage nonblank 70,068; Logistics 42,786/Description nonblank 42,784; FactNoteText nonblank 131,151. Dataverse checks at refresh cutoff matched ACT_Facts (131,112 rows at cutoff), Prospecting (70,074), MVGO and Logistics within live growth after the local refresh.
- [x] Note attribution: `RepFromNote` is the rep who left the note (0 blank). `AccountRep` differs on 5,256 rows and `FactCreatedBy` differs on 3,419 rows (Matt Bleakley created 3,462 rows, e.g. 845 for Rachel Kaiser, 172 for Angela Kadera, 154 for Jon Klotz). Old `ACT Employee HUB` report counts dataset saves by dataset/rep assignment, not note author.
- [x] Actual Desktop CSV export test on page 17: header had all 14 fields including `FactNoteText`; all 30,000 exported rows had nonblank note text. Desktop showed `Data exceeds the limit` and sampled at 30,000 rows for the unfiltered 131,151-row table. Updated all six export page notes to say Desktop samples above 30,000 rows and to filter until the count is under 30,000.
- [ ] Decide whether to widen the audit model window (published model uses the same static window): ACT_Facts covers Oct 1–Dec 29 but ACT_Audits_Prepared/ACT_Audit_Changes use the static `RangeStart`/`RangeEnd` window Nov 1–Dec 28. Dataverse has 71,255 audit rows in October and about 2,862 in Dec 28–29 outside the audit table. The 63,126 rows in Nov 1–Dec 28 match Dataverse exactly. Widening needs an explicit choice because it increases refresh volume. An attempted MCP refresh of both audit tables failed with a PackageSession error; the model still holds the same audit counts.
- [x] Published the live Action Tracker semantic model (29 TMDL parts) and report (353 PBIR parts, 20 pages) to the Inside Sales workspace; report definition readback matches local and points byConnection. Remote readback has six export pages, page 17 Emails Sent card and 30,000-row sampling note. Dataset refresh request `853ba963-aabd-4fce-ae5d-d0df7218b5e9` Completed at 2026-12-29T17:51:37Z.
- [x] Fixed local Action Tracker audit measures/text (not published): `Avg Start to Finish Days` now uses elapsed days (`LastAudit - FirstAudit`) instead of `DATEDIFF(..., DAY)` which returned 0 for same-day spans; `Action Change Events` now counts distinct FactRecordID + 5-minute audit window (same 5 minutes = 1 activity). Updated page 3/page 7 notes and build scripts. Live published model still has the old measure definitions until republished.
- [ ] Audit percentages check (2026-12-29): live published values are mathematically consistent (`Audit Coverage %` 100% because every fact in the loaded window has an audit row; `Audit Match Rate %` 98.64% because 1,873 audit rows reference FactRecordIDs not in ACT_Facts). No date-format relationship was found on ACT tables (ACT date slicers use FactCreatedOn/createdon directly; Calendar is not related to ACT_Facts/ACT_Audits).

## PerformanceReviewPortal arrow and pill cleanup (2026-12-29)
- [x] Replace `trendFromValues` with `trendFromRating` in `scorecardCard` and `scorecardTable`; arrows follow the rating code EE↑, ME→, BE↓; remove `trendFromValues` from all 3 core copies.
- [x] Add colored EE/ME/BE pills in `ratingRun` (EE 176B3A/E8F7EE, ME F2C96B/4A3500, BE A83232/FFFFFF) in root and release core copies.
- [x] Remove the demo review loader from the live portal: remove the `<script src="demo-review-loader.v527.js?v=527.12">` line and the `#panel-3.demo-review-active #page3-actual-review-document { display: none !important; }` rule from the 3 live HTML copies, and delete the `demo-review-loader.v527.js` file from the root and the release copies.
- [x] Bump the core JS script query to `?v=525.45` in the 3 live HTML copies.
- [x] Remove the 3 demo-review tests from `tests/performance-review-portal.spec.js`; all 11 remaining portal tests pass.
- [x] DOCX pill shading: verified with ratings set in the export test; word/document.xml contains `<w:shd w:fill="176B3A" w:color="auto" w:val="clear"/>` (EE), `F2C96B` (ME) and `A83232` (BE). Embedded docx 8.5.0 does preserve TextRun shading; the earlier gap was a test-data issue (no KPI ratings set).

## Performance Review Portal docs and end-user test pass (2026-12-30)
- [x] Ran `npx playwright test tests/performance-review-portal.spec.js`: 12 passed (1.0m).
- [x] Created app documentation `docs/PERFORMANCE-REVIEW-PORTAL.md` (purpose, entry points, sign-in, three-step workflow, ratings, drafts, tools, support files, local run, tests).
- [x] Ran the five app-horde persona passes (newbie, power, chaos, a11y, mobile) read-only on the local build; reports and merged findings in `docs/horde-2026-12-30/` (`TEST-REPORT.md` plus five persona reports).
- [x] Findings: 11 total - 0 Blocker, 0 High, 4 Medium (PW-01 draft resume after reload, AY-01 no main landmark, MB-01 Tools button overlap on phone, MB-02 Start Over hidden on phone), 7 Low. No app code changed.

## Portal Medium horde findings fixed (2026-12-30)
- [x] Published docs and horde reports to main (commit `306abb20`).
- [x] Fixed MB-02 phone Start Over (moved into Tools menu on phones), MB-01 phone Tools overlap (top-right header band on phones), PW-01 draft resume after reload (single draft auto-resumes), AY-01 main landmark (`<main id="main-app">`).
- [x] Added 3 Playwright tests (main landmark, draft auto-resume, phone Tools/Start Over) and ran `tests/performance-review-portal.spec.js`: 15 passed (1.4m).
- [x] Fixed MB-03 phone Saved reviews "Start next month" button height (44 px) with CSS `?v=525.38`; added mobile test check; 15 passed; published.
- [x] Fixed Low AY-02 (Step 3 one H1, no heading jump) and CH-01 (inline KPI error below edited field, no stacked toasts); core `?v=525.48`; Playwright 15 passed; published.

## BevLytiq screenshot check (2026-12-30)
- [x] Check rep dropdown duplicates: no exact duplicate labels; near-duplicates are source typos (Becky Puckedtt, Bella Sanatana, Bella Santanna, Bella Landi - Jonathan Shorrock). Case variants merge. 1,620 rep entries from 41,192 rows.
- [x] Check Role: Rep for Matt Bleakley: employee row has title Rep, all manager flags N, manager John Diaz, sr manager Taylor Whitaker, 0 reports. Role is correct from cr714_employeeinformation1.
- [x] Fix rep select display: after choosing a rep, the select showed My rows while the temporary filter was active. It now shows the chosen rep (src/03-sync.js repOptsHtml, built from CONN.reps with selected).
- [x] Connection dialog: show "no payload column" only for cr714_beveragelog, not for the employee tables.
- [x] Tests: add select value and dialog assertions to the rep filter and manager tests; full suite 37 passed. Local build 196,954 bytes, sha256 e26a8677...; not published.
- [ ] Decide whether the temporary Test rep filter should stay visible to Rep accounts (it lets any signed-in user browse all reps' rows client-side).
- [x] Final accessibility pass: labelled main landmark ("Performance review workspace"); Playwright confirms labelled main landmark and Step 3 heading order; suite 16 passed; test report updated and published.
- [x] Re-ran five horde passes on production; updated reports (7 fixed, NB-02 not reproduced, open Low NB-01/AY-03/AY-04/MB-04); production Playwright 16 passed; published.

## Agent command entry point (2026-12-31)
- [x] Added Freebuff `agent-command` skill with the role map, start-to-finish workflow, model-tier switch prompts, state/handoff rules and `CARD.md`.
- [x] Added `.agents/skills/agent-command/scripts/agent_state.py` for `.agent-runs/<run-id>/` parameters, history, plan, checks and git branch/HEAD/dirty snapshots.
- [x] Packaged seven Copilot custom agents plus the mirrored skill and instructions under `agent-packs/copilot/`.
- [x] Added `tools/package_agent_command.py` sync/check; smoke-tested the helper in a temporary git repo; pack check passes.
- [x] Installed the Copilot pack under `.github/` (`agents/`, `skills/agent-command/`, `copilot-instructions.md`); the sync tool now checks the pack and the installed copy.
- [x] Published agent-command in commit `12839f54` to `origin/main`; raw GitHub files return 200 and GitHub Pages serves the skill and pack README. Copilot CLI loaded `Agent Command` and reported the resumed run state/drift; live helper validate/resume and roundtable checks pass.
- [x] Added repeatable `tests/test_agent_command.py`: helper lifecycle in a temporary git repo and pack/installed sync in a temporary copy (3 tests pass).

## BevLytiq Sales Hub UI/UX pass and local shelf refresh (2027-01-02)
- [x] Fixed Sales Hub data connection dialog: table roles, payload note only for `cr714_beveragelog`, thousands-separated counts, mapped native columns in the save note, and an `aria-label` on `#modal`.
- [x] Split Request type from Deal type (`cr714_typeofrequests` to `requestType`, Deal type filter lists only New / Enhancement / Win-Back); added Request column, sort, board pill, deal header and phone request label.
- [x] Showed Sale total in the deal rail and phone hero; call link uses the first number only; mapped phone extension (`cr714_whatisyourphoneextension`) and display; merged rep name aliases and fixed the selected rep label.
- [x] Rebuilt `BevLytiq_Sales_Hub.html` (232,574 bytes, sha256 `c517aa5b...490df`) and kept root and both release copies byte-identical; 55 Sales Hub Playwright tests passed twice; axe-core 0 serious/critical.
- [x] Updated `bevlytiq-sales-hub/README.md`, `FIELD-AUDIT.md`, `FIX-ORDER.md`; added 8 round-table entries and a tracker day; published the live snapshot and verified raw state and media.
- [x] Refreshed the local shelf: rebuilt all release packages, added Sales Hub (`sales-hub`) as live + package, refreshed ACT / Manager Console / Portal / Reporting builds and summaries, updated shelf checks and restarted the shelf (10 apps, 17 versions, 92 files, 0 missing).
- [x] Updated the older shelf checks: Action Tracker shelf link opens `?demo=1` and the label check matches `LOCAL DEMO DATA - NOT PRODUCTION`; Portal checks now test the current review form and Step 2 flow (demo loader was removed 2026-12-29). `node tools/check-local-apps.mjs`: 61/61 passed.
- [x] Made the round-table tracker day check month-independent: `chooseTrackerDay` selects December 2026 before `2026-12-11`, and December totals are used for KPI checks. `node tools/check-roundtable.mjs`: 312/312 passed; shelf server restarted.

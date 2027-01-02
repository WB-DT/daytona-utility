# BevLytiq Sales Hub (Dataverse-connected copy)

Single-file sales hub for W.B. Mason Beverage Service inside sales reps and managers, connected to Dataverse `org23279050.crm.dynamics.com`. The production app includes no sample data: when signed out it shows an empty workspace and a sign-in prompt.

## Files

- `release/daytona-utility-main/BevLytiq_Sales_Hub.html` — the app (one file, 232,574 bytes, sha256 `c517aa5baa646c0004dd6db55eb8974fcc394dfc494021fa6cb1561afcc490df`; build `1.0.0-dataverse-2026-12-18`; round 4, 2026-12-27; review pass and flag-fix pass 2026-12-28; publish pass 2026-12-28; sample-data removal 2026-12-28; live metadata, row-id, real column mapping, temporary rep filter, write-safe mappings and equipment pricing 2026-12-29; customer contact mapping and W.B. Mason submitter display, account number, service address and hours mapping, Sale totals in pipeline list and cards, native workflow columns and payload mapping 2026-12-30; loading screen, IndexedDB row cache and incremental modifiedon refresh, large-workspace offline edit cache, small-table incremental cache, board empty-search wording and Import Enter-key fixes 2026-12-30; UI/UX pass 2026-12-31: table roles and payload note in the data connection dialog, request type split from deal type, Sale totals in the deal header and phone hero, first-number call links and extension mapping, merged rep name variants and active rep label, named modal dialog)
- `BevLytiq_Sales_Hub.html` at the repo root — the published copy on `main` (GitHub Pages: `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html`), byte-identical to the release build
- `bevlytiq-sales-hub/src/01-dataverse.js`, `02-normalize.js`, `03-sync.js` — the Dataverse engine source (injected into the app)
- `bevlytiq-sales-hub/tools/build_app.py` — rebuilds the app from the source parts
- `bevlytiq-sales-hub/tools/add_dataverse_columns.ps1` — dry-run by default; with an admin token and `-Apply`, creates the recommended native columns and `cr714_payload` in `cr714_beveragelog`
- `bevlytiq-sales-hub/tools/make_fixture.py` — rebuilds the fake fixtures
- `bevlytiq-sales-hub/tools/guide.json` — tour spec for the guide deck and video
- `bevlytiq-sales-hub/mock-data.json`, `mock-data-logmode.json` — fake test data (deal mode and log mode)
- `tests/bevlytiq-sales-hub.spec.js`, `tests/helpers/bevlytiq-session.js` — Playwright suite (55 tests) with fake MSAL and fake Dataverse
- Guide outputs: `guide/bevlytiq/bevlytiq-guide.pptx` (25 slides), `guide/bevlytiq/preview.html`, `guide/bevlytiq/demo.webm`, `guide/bevlytiq/steps.json`, `guide/bevlytiq/sections.json`
- Reports: `TEST-REPORT.md`, `FIX-ORDER.md`, `DIRECTOR-LOG.md`, `RELEASE.md`, `security-report.md`, `threat-model.md`, `static-analysis.md`, `perf-report.md`, `a11y-report.md`, `signin-report.md`, `REGRESSION.md`, `fresh-eyes-report.md`, `power-user-report.md`, `chaos-report.md`, `mobile-report.md`, `PLAN.md`
- Round table: `test-results/bevlytiq-sales-hub/roundtable/` (`app.json`, `live-log.jsonl`, before/after screenshots)
- Release package: `release/bevlytiq-sales-hub-1.0.0-2026-12-18/` and `release/bevlytiq-sales-hub-1.0.0-2026-12-18.zip` (with `.sha256` sidecar and `MANIFEST.txt`)

## Loading, saved cache and incremental refresh (2026-12-30)

- First live load shows a full loading screen with staged progress (sign in, team/CRM lists, deals, save). Pages from `cr714_beveragelog` are written to IndexedDB as they arrive.
- After a full load, the app saves the raw rows, table metadata and the normalized workspace (`allOpps`, tasks, reps, identity) in IndexedDB under the signed-in account.
- Later visits open the saved workspace first, then run an incremental `modifiedon gt <cursor>` refresh (with a 5 minute overlap) and merge only changed rows. A schema change or missing `modifiedon` falls back to a full reload.
- The saved workspace also backs the offline/stale view when the silent token refresh fails. Sign out clears IndexedDB and localStorage.
- Edits made offline or in a large workspace (>2,500 visible deals, which skips the localStorage copy) are saved as pending edit records in IndexedDB. The cached view reapplies them, including task changes, on an offline reload. A confirmed Dataverse save removes the pending edit record.
- `cr714_employeeinformation1` and `cr714_employeetable_crm_sync` are also saved in IndexedDB after the first load and refreshed with `modifiedon gt <cursor>` on later visits.
- The Data connection dialog has `Refresh changed rows` (incremental) and `Reload all rows` (full rebuild).
- Live timing (2026-12-30, read-only copied Chrome session, local fixed build at the published origin): first visit 78.7 s, 27 GETs, 41,192 log rows + 579 roster rows + 8,615 sync rows saved in IndexedDB and a 41,192-deal view. Second visit opened the cached view in 0.86 s and reached `Dataverse live` in 4.4 s, 18 GETs, with only `modifiedon gt` requests for all three data tables. 0 writes, 0 errors.

## Review fixes (2026-12-30)

- Pipeline board: when a search or deal-type filter returns no deals, each empty column now says `No deals match` instead of `Drop a deal here`. Without a filter, the drop hint stays.
- Import dialog: Enter on the `Backup file` input no longer runs Merge and no longer shows the `Choose a file or paste the JSON first` toast. Enter still runs the primary action on text fields (New opportunity, Add task).
- Large workspace: added a test that an online edit saved only in the browser overlay (no payload column) survives an offline reload through the saved IndexedDB view.
- Build: 230,429 bytes, sha256 `35294f6e3a054696b2332879e408c9d5c4b4ed5e3e79887acd9690e54f022bc7`. Playwright suite: 52 passed (29.2 s), run twice.

## UI and UX pass (2026-12-31)

- Data connection dialog: `no payload column` now shows only on `cr714_beveragelog`. Each table shows its role (`deal data, deal mode`; `employee roster · identity and team scope`; `CRM sync list · not used for deals`), row counts use thousands separators, and the save note names the mapped native columns. The `#modal` dialog gets an `aria-label` from its heading, which clears the axe `aria-dialog-name` serious finding.
- Request type is separate from deal type: `cr714_typeofrequests` maps to the read-only `requestType` (Service, Cancellation, ETA, New BSA, Relocation, Cooler Swap), and only real deal-type columns map to `type` (New / Enhancement / Win-Back). The Deal type filter lists only deal types. The pipeline list has a Request column, board cards show a neutral request pill, and the deal header and phone hero show the request label. Cached workspaces from before the split move the old request label to `requestType` and reset the deal type to New on load.
- Sale (Own) deals show their sale total in the deal summary rail and the phone hero instead of `$0.00 /mo est.`; rental deals keep est. MRR.
- Phone: `telOf()` builds the call link from the first number only (so `Ext. 419` or a second office number no longer joins the digits), the full text stays visible, and `cr714_whatisyourphoneextension` maps to Ext (write-safe) and shows once when the phone text does not already include the extension.
- Rep names: source spelling variants merge to one rep (`Bella Sanatana` and `Bella Santanna` to `Bella Santana`, `Becky Puckedtt` to `Becky Puckett`, `Bella Landi - Jonathan Shorrock` to `Bella Landi`). Counts add up and the Test rep selector shows the chosen rep label instead of jumping back to All reps / My rows. `REP_ALIASES` in `bevlytiq-sales-hub/src/03-sync.js` holds the list.
- Build: 232,574 bytes, sha256 `c517aa5baa646c0004dd6db55eb8974fcc394dfc494021fa6cb1561afcc490df`; root `BevLytiq_Sales_Hub.html` is byte-identical. Playwright suite: 55 passed twice (37.8 s, 33.7 s). axe-core on the dialog, pipeline board, pipeline list and Sale deal (desktop and 390 px mobile): 0 serious or critical violations. Local only; not committed or pushed. Live tenant not exercised in this pass.
- Local shelf (2027-01-02): Sales Hub is on the shelf as `sales-hub` with two versions: Live source (`release/daytona-utility-main/BevLytiq_Sales_Hub.html`) and Release package (`release/packages/BevLytiqSalesHub/BevLytiq_Sales_Hub.html`, zip `release/packages/BevLytiqSalesHub.zip`). The shelf metadata also refreshes ACT Prerelease, Manager Console, Portal and Reporting. The shelf now lists 10 apps and 17 versions with 0 missing files.

## Origin and sign-in

- Sign-in only completes on the registered redirect URI (full app URL): `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html`
- Azure / Entra app registration: add `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html` as a **Single-page application** redirect URI on client `afe649b6-9c70-4b1a-8592-78588284c8ee` (tenant `9a7c474b-f702-4ae4-a2f9-b72a1e117401`). The repo-root Pages address alone is not enough because this app lives at that file; `DV_REDIRECT` in the app is the same full URL.
- Authority (tenant): `https://login.microsoftonline.com/9a7c474b-f702-4ae4-a2f9-b72a1e117401`
- Client ID: `afe649b6-9c70-4b1a-8592-78588284c8ee` (public browser app; no secret in the file)
- Scope: `https://org23279050.crm.dynamics.com/user_impersonation`
- Published (2026-12-28): `https://wb-dt.github.io/daytona-utility/BevLytiq_Sales_Hub.html` — `BevLytiq_Sales_Hub.html` at the root of `main` in `WB-DT/daytona-utility` (GitHub Pages serves the repo root). The workspace build is `release/daytona-utility-main/BevLytiq_Sales_Hub.html`.
- On a local server (`http://127.0.0.1:...`) the app starts signed out with an empty workspace, but Microsoft sign-in will not complete because that origin is not registered. The connection dialog says this.
- No env vars are needed; the app has no server side and no secrets to set.

## Live data check (2026-12-28)

Checked in live-stub mode (fake MSAL session; Dataverse Web API answered with the three table shapes in the fixtures):
- Deals and tasks: every field shown for a deal or task comes from `cr714_beveragelog` in live mode: the `cr714_payload` JSON (title, account, contact, stage, value, products, tasks, notes, dates and the other payload fields) plus the mapped native columns; a row without a payload keeps the mapped native columns.
- Identity and role: `cr714_employeeinformation1` supplies the signed-in user's name, email, role, flags and reporting line; role and rep scope (Rep sees own rows, Manager sees all) follow that table.
- `cr714_employeetable_crm_sync` is loaded and shown in the Data connection dialog and sync list only (display table; no deal fields come from it).
- Writes: mapped native columns are written; the payload column `cr714_payload` is saved when present.
- Not from Dataverse (app logic, not data fields): price book/catalog (`CAT`), guardrail rules (`RULES`), BSA text and the Flow 2 folder map, dropdown lists, and user UI settings kept in browser `localStorage`. The app has no built-in sample data. Signed out, it starts with an empty workspace, blocks edits, and removes the old `bevlytiq-sales-hub-v1` and `bevlytiq-sales-hub-ui` browser keys.
- No live tenant sign-in was possible here, so real column names and writes stay L1-L5 "Needs live test" (`TEST-REPORT.md`).

## Live check with the real account (2026-12-29, read-only)

- Signed in at the published origin with the user's existing Microsoft session (copied Chrome profile) and loaded the live tables, without writing to Dataverse.
- Before the fix: every `EntityDefinitions(...)/Attributes` call returned HTTP 400 in two ways: `MaxLength` is not a property of `Microsoft.Dynamics.CRM.AttributeMetadata`, and `OptionSet` is not either. The app took six 400s on each load, plus a `favicon.ico` 404. With attributes empty, option sets and string lengths were lost.
- Live tables: `cr714_beveragelog` 41,192 rows, `cr714_employeeinformation1` 579 rows, `cr714_employeetable_crm_sync` 8,615 rows. The real beverage log has 64 columns and no app payload column, so the "No app payload column" note stays and rich deal data stays in the browser overlay.
- Second live bug: `cr714_beveragelog` GUIDs created together share the last 12 hex digits. The app built row deal IDs from `slice(-12)`, so two rows for Matt Bleakley (`Matt Test` and `Chrysalis Center Real Estate dba Liberty Gardens`) collapsed into one deal.
- Fix: `dvAttributesFor` reads base attributes with valid fields, then reads `MaxLength` from the String and Memo casts and `OptionSet` from the Picklist cast and merges them by logical name. Row deal IDs use the full normalized GUID (`rowOppId`), and `nextOppId` only scans `OPP-26-<n>` IDs. A data-URI favicon removes the 404.
- After the fix, with the real account: 15 data GETs and 12 metadata GETs, all HTTP 200; 0 HTTP errors, 0 console errors, 0 failed requests; `Dataverse live`, 2 deals for Matt Bleakley. Playwright suite: 32 passed (includes tests for the metadata casts and the shared-suffix GUIDs).

## Real column mapping and temporary rep filter (2026-12-29)

- `cr714_beveragelog` has real request columns but no app payload column. Mapped into deal fields (read from the row when the generic candidate column does not exist): `cr714_name` -> contact name, `cr714_contactphonenumber` -> phone (`tele`), `cr714_fulldetaileddescriptionofissue` (fallback `cr714_etarequestnotes`) -> notes, `cr714_agreementstatus` -> agreement mode (`Rental` -> Rental, `Own` -> Sale), `cr714_typeofrequests` -> deal type (`Service`, `Cancellation`, `ETA`, ...).
- The deal `type` is no longer limited to the three app labels; real request labels load, show on the deal header and cards, and appear in the Pipeline "Deal type" filter.
- Temporary test filter for reps: the top bar (desktop) and the area under the header (mobile) have a **Test rep** dropdown with **My rows** (Rep) or **All reps** (Manager) plus every rep in the log with a row count. Pick a rep to show only that rep's rows. A banner shows the active test filter and resets it; the filter is in memory only and resets on reload. The Data connection dialog shows the active scope.
- Live check with the real account (read-only, copied Chrome session, local fixed file at the published origin): `Dataverse live`, 27 Dataverse responses (all GET), 0 HTTP errors, 0 console errors, 0 failed requests. Default view: 2 deals for Matt Bleakley with real contact, phone, notes, type (`Service`) and agreement (`Rental`); the Test rep dropdown had 1,622 rep options and showed 40 deals for George Rebisz with Service/ETA types and Rental/Sale agreements; reset returned to the 2 own rows. Playwright suite: 35 passed (3 new tests for the real-column mapping, the rep filter and the manager default).

## Write-safe mappings and equipment pricing (2026-12-29)

- Write-safe new columns: when a deal row is read, the app stores a snapshot (`_orig`) of the app values for the new native columns: contact name (`cr714_name`), phone (`cr714_contactphonenumber`), notes (`cr714_fulldetaileddescriptionofissue` / `cr714_etarequestnotes`), agreement (`cr714_agreementstatus`), request type (`cr714_typeofrequests`) and equipment (`cr714_mostcommonitemnumbers`). On save (`dvWriteBody`), a new column is written only when its app value changed since the load (or the last confirmed save). Unchanged fields are left out of the PATCH body.
  - Agreement `Own` (shown as mode `Sale`) is not written back as `Sale` on an unrelated edit.
  - Issue descriptions longer than the 4000-character app limit are not truncated in Dataverse by an unrelated edit; the full text stays.
  - Rows with an empty request type (shown as type `New`) do not get `New` written into `cr714_typeofrequests` on an unrelated edit.
  - Raw item text in `cr714_mostcommonitemnumbers` is not replaced by the formatted equipment text unless equipment lines change.
  - After a confirmed PATCH or POST, the snapshot refreshes to the saved values. Explicit edits still write the changed column (for example new notes, a new agreement mode, or added equipment). Old mapped columns keep the previous write behavior.
- Equipment mapping: `cr714_mostcommonitemnumbers` maps to the deal equipment lines. Each item is parsed by the existing catalog SKU/name match (`K1500 - KEUK1500S` -> Keurig K1500, `Oasis ... TPLBPO1SHS` -> Oasis Atlantis Cooler, and so on). When the item text names no price-book SKU, a fallback uses the item text and `cr714_equipmenttype` + `cr714_servicemachinetype` to pick the closest price-book item: water cooler (not plumbed -> Oasis Atlantis Cooler; plumbed -> Oasis Aquarius POU), POU/Artesian cooler -> Oasis Aquarius POU, Keurig model families/generic (plumbed -> Keurig K2500; not plumbed -> Keurig K1500; K4500/K3500 by model), DeJong Virtu -> DeJong Duke Virtu, Nespresso -> Zenius/Momento 100, Eccellenza/Starbucks -> matching item, Bean to Cup -> Eccellenza Touch. Newco/BUNN brewers, water filters and unknown items have no price-book match and stay $0.
- Sale (`Own`) parsed equipment lines use the app's sale price (`list x term`), so the deal shows a sale total and contract value instead of $0; the MRR column and card still show $0/mo for Sale deals because the app tracks monthly MRR for rentals only.
- Live check with the real account (read-only, copied Chrome session, local file at the published origin): `Dataverse live` in 69.6 s; 27 Dataverse GETs, 0 HTTP errors, 0 console errors, 0 failed requests. Default 2 deals: Matt Test $15.00/mo (TCV $180.00, Keurig K1500) and Chrysalis Center Real Estate dba Liberty Gardens $12.00/mo (TCV $144.00, Oasis Atlantis Cooler). Test rep filter, George Rebisz: 40 deals, 4 with $0.00 MRR (Newco/unknown equipment), 36 with MRR (for example $12.00, $35.00/mo). Playwright suite: 37 passed (2 new tests for write-safe edits and equipment pricing).

## Customer contact mapping and W.B. Mason submitter (2026-12-30)

- Live contact mapping changed: `contactName` now maps to `cr714_servicecontactsfirstandlastname` (fallback `cr714_contactname`, ...); `email` maps to `cr714_contactemailaddress` (fallback `cr714_contactemail`, `cr714_emailaddress`, `cr714_email`). `cr714_name` and `cr714_email` are no longer used as the customer contact.
- When the live customer contact columns exist, `cr714_name` and `cr714_email` are read as the W.B. Mason submitter (read-only). The deal Contact card shows a separate "W.B. Mason submitter" row with the name and mailto link; the phone deal Contact section shows a "Requested by (W.B. Mason)" line. The Pipeline list and Accounts show the customer contact.
- Contact name and email edits PATCH `cr714_servicecontactsfirstandlastname` and `cr714_contactemailaddress`. Both are in the write-safe snapshot, so unchanged values are not rewritten, and the app never writes the submitter columns.
- Playwright suite: 39 passed (2 new tests: customer contact and separate submitter on desktop and phone; contact/email edits save to the customer columns and leave `cr714_name` and `cr714_email` alone).

## Live account number, service address and hours mapping (2026-12-30)

- `cr714_customernumber` maps to Account # (`accountNumber`), so Accounts and the Agreement Account # show the live number.
- `cr714_servicefulladdressmustincludesuiteofficeandzipcode` is parsed into Shipping address, City, State and Zip. The parser handles commas and newlines, 5-digit or ZIP+4 codes, and 2-letter or full state names.
- `cr714_servicedaysandhoursofoperation` maps to Days and hours of operation (`hours`).
- Live deals now fill Account #, Shipping address, City, State, Zip and Hours in the Agreement. Billing address still has no live source column and stays missing.
- Account # and Hours edits PATCH `cr714_customernumber` and `cr714_servicedaysandhoursofoperation` and are write-safe. The combined service address column is read-only; its parsed fields stay in the browser overlay.
- Playwright suite: 42 passed (3 new tests: Account #/address/hours display and Agreement readiness; a newline/full-state-name address split; write-safe account/hours edits).

## Own/Sale deal totals in the pipeline (2026-12-30)

- Own (Sale) deals show their sale total in the pipeline board card, list row and phone pipeline card. They no longer show `$0/mo`.
- Rental deals still show MRR, with `/mo` on cards.
- The list column header is now `Est. MRR / Sale`. Sorting uses the shown value: sale total for Sale deals, MRR for other deals.
- Board column totals show MRR and sale totals separately when a stage has both.
- Playwright suite: 43 passed (1 new test covering board, list and phone cards).

## Native Dataverse columns for workflow and quote data (2026-12-30)

- Decision: save workflow fields in native `cr714_beveragelog` columns, and save nested quote lines, pricing, tasks and history in one `cr714_payload` Memo column as JSON. Dataverse has no array columns, and the app already reads and writes the payload object.
- Native columns recommended: `cr714_stage` (String 100), `cr714_stageat` (DateTime), `cr714_termmonths` (Integer, 1-120), `cr714_executedat` (DateTime), `cr714_signername` (String 120), `cr714_signertitle` (String 120), `cr714_approvaldecision` (String 40), `cr714_approvalby` (String 80), `cr714_approvalat` (DateTime), `cr714_approvalnote` (String 500), `cr714_lostreason` (String 100), `cr714_lostcompetitor` (String 120), `cr714_lostat` (DateTime), `cr714_lostnote` (String 500).
- Payload column: `cr714_payload` (Memo, 1,048,576 max). It stores quote lines (`equipment`, `pricing`), `tasks`, `history`, and the full app deal object, so tasks and quote lines survive reload and sign-in on another browser.
- The app engine now reads these native columns when the payload is empty, and writes them when the payload column is absent or with it: stage/term/stage time, signer and executed time, approval decision, and lost details. Clearing approval (quote edit) or lost details clears the native columns with `null`. Unchanged new columns are not written back.
- `tools/add_dataverse_columns.ps1` lists the columns in a dry run. It creates missing columns only with `-Apply` and an admin token (System Customizer). The columns are not created in production yet: that is a schema write and needs explicit approval and an admin session.
- Playwright suite: 46 passed (3 new tests: native read without payload; payload quote lines/tasks and native stage/term save and survive reload; approval/signer/lost writes and approval clear).

## Look changes approved in round 4 (2026-12-27)
The user approved T5-T7 from `FIX-ORDER.md`:
- The phone pill shows the visible connection status label in every state.
- (2026-12-28) The demo mode and its sample data were removed: the pill reads **Not connected** when signed out, and a banner offers **Sign in to Dataverse**.
- Phone touch targets are at least 44 x 44 px (pill, avatar, Back, Mark done, stage chips, Add/Edit, title buttons, stepper, price input, tel links; modal chips, inputs and buttons at <=600 px). Visual circles stay 30 px (avatar) and 24 px (Mark done). Settings role buttons and Guided switch, Quick add, New opportunity and Mark as lost sheets: 0 controls under 44 px at 390 px (flag-fix pass 2026-12-28).

The signed-out view is therefore not pixel-identical to the supplied HTML for these items. Everything else keeps the supplied look.

## Sample data removed (2026-12-28)

- The built-in fictional accounts, people, deals and tasks (`sample()`, `TEAM`, `F`, `mk`) are gone from the production file. No sample or demo records ship in the app.
- Signed out, the app shows an empty workspace, the pill reads **Not connected**, and a banner plus the Data connection and Settings dialogs offer **Sign in to Dataverse**. Edits and imports need a live or cached-live session.
- The role switch and name field in Settings were removed; role and name come from `cr714_employeeinformation1` after sign-in.
- Sign-out clears the live cache, outbox and overlay, and shows the empty signed-out workspace.
- The Playwright suite was updated: 32 tests, including checks that the production HTML has no sample data, no `Jordan Reyes`, no `function sample(` and no "Demo data" label.

## Dataverse tables (Power Query sources)

| Source | What the app does |
|---|---|
| `cr714_beveragelog` | Loads all rows. Detects deal rows (payload JSON) or activity-log rows grouped by account. Writes edits with PATCH; new deals with POST. |
| `cr714_employeeinformation1` | Resolves the signed-in user's role (manager/director/supervisor flags, title, or reporting lines). Reps see their own rows; managers see all rows. The temporary Test rep dropdown can show any rep from the log for testing. |
| `cr714_employeetable_crm_sync` | Loads the CRM sync roster and shows row count and status in the Data connection dialog. Display only: it does not set role or data scope. |

The real schema of `cr714_beveragelog` is not in this repo, so the engine asks Dataverse for entity metadata at run time: entity set name, writable attributes, option set labels to codes, max lengths, and a payload column (for example `cr714_payload`). It stores the full app deal object as JSON there and also fills mapped native columns. If no payload column exists, mapped native columns still save and other fields stay in a browser overlay. If metadata access is denied, candidate entity set names are tried and only the payload column is written.

## What the three tables must provide (mapping gaps)

The supplied data is three tables only. The app maps what it can to native columns and keeps the full deal as JSON in a payload column. Items marked **payload or overlay** have no native column that the app can rely on.

**cr714_beveragelog - deal rows**
- **Payload column** (detected by name, e.g. `cr714_payload`, `cr714_appjson`, ...; Memo/string, writable): stores the whole deal object: `type`, `parentId`, `mode`, `termMonths`, `stage`, `owner`, `created`, `updated`, `stageAt`, `f`, `equipment` (each line: id, qty, sku, desc, price, subsidized, install), `pricing` floors, `history`, `notes`, `signer`, `approval`, `lost`, `executedAt`, and the deal's `tasks` (id, kind, title, due, done, created, doneAt).
- **Mapped native columns** (written as well, and read when no payload exists): accountName, accountNumber, contactName, tele, email, repName, stage, mode, termMonths, type, notes, equipment (short text `name x qty; ...`). Candidate logical names are in `bevlytiq-sales-hub/src/02-normalize.js` (`LOG_FIELDS`); add the real names there if they differ. The real `cr714_` columns added for the live table (customer contact `cr714_servicecontactsfirstandlastname` and `cr714_contactemailaddress`, customernumber, phone, hours, notes, agreement, request type, item numbers) are write-safe: they are only written when the app value changed since load (see the write-safe section above). `cr714_name` and `cr714_email` are read as the separate W.B. Mason submitter when the live contact columns exist. The combined service address column is read-only and is split into Shipping address, City, State and Zip.
- **Payload or overlay only:** 17 more fields in `f` have no native column: `billingAddress, shippingAddress, city, state, zip, employees, ext, floor, room, hours, startDate, repPhone, branchManager, accountExec, ocsSpecialist, salesRep, csr`. The same applies to per-line equipment price/subsidized/install, `pricing`, `history`, `tasks`, `signer`, `approval`, `lost`, `executedAt`, `stageAt`, `parentId`.
- **Option columns:** `stage`, `mode` and `type` must be Choice columns whose labels match the app labels ("Lead, Quoting, Pending Approval, Sent for E-Sign, Closed-Won, Closed-Lost"; "Rental, Demo, Lease-Purchase, Sale"; "New, Enhancement, Win-Back"). If a label does not match, the native option value is skipped (the payload still saves). On read, unknown stage labels are keyword-mapped (for example "Quote in Progress" -> Quoting); labels with no match go to Lead and show a note.
- **Name guesses to confirm:** `cr714_status` is a candidate for `stage`; `cr714_type` for both deal `type` and `activityType`. If the table uses those columns for something else, remove them from the wrong list in `LOG_FIELDS`.
- **Activity-log shape** (table with no payload column, one row per activity): needs `activityType`, `note`, `activityDate`, `followUpDate`, `accountName`, `repName`. Rows group by account + rep; the latest row of a group is PATCHed on save. Rich fields stay in the browser overlay.
- **Without a payload column:** the overlay is browser-local (one device), is not shared between users, and is cleared on sign-out.

**cr714_employeeinformation1**
- Read for identity and role: `name` or `repName` (at least one is needed), `email` (needed to match the Microsoft sign-in reliably), `title`, `manager` / `supervisors` / `srManager`, flags `managerFlag`, `srManagerFlag`, `supervisorFlag`, `directorFlag`, `status`, and `statecode` (inactive rows are ignored).
- Role is Manager if a manager, director, senior manager or supervisor flag is set, the title contains manager/director/supervisor/lead/vp/president/head, or the person has direct reports by name; else Rep. If the signed-in user is not in the table, all rows show as a Rep with a scope note.

**cr714_employeetable_crm_sync**
- Display only: row count and status in the Data connection dialog. It does not set role or data scope. No fields are mapped or used.

**Data that has no table at all (stays in the app or the browser)**
- Price book and equipment catalog, tier/floor/bundle/min-spend rules, approval guardrails: hard-coded in the app.
- BSA Word template fields and the Flow 2 payload mapping: hard-coded in the app.
- User settings (help level, guided mode, view and list choices): browser localStorage. Name and role come from the employee table after sign-in.
- Accounts list and rollups are computed from deals (no account table). Tasks and history live in the deal payload. Import and Export work on the browser only.
- If any of these must be shared or editable by the team, they need new Dataverse tables or columns and a mapping change.

## Run locally

```bash
python -m http.server 4455 --bind 127.0.0.1 --directory release/daytona-utility-main
# open http://127.0.0.1:4455/BevLytiq_Sales_Hub.html
```

Or point any static server at `release/daytona-utility-main`. Signed-out views work at any static origin; sign-in completes only on the registered Pages URL. There is no payload asset (no `act-payload:` images); the app is one file.

## Test

```bash
npx playwright test tests/bevlytiq-sales-hub.spec.js --reporter=line
```

The suite starts its own local server, injects a fake MSAL session and answers Dataverse calls from the fixtures. It never calls the real tenant. Last result (sample-data removal build `0ef245da…`, 2026-12-28): **30 passed** (16.2 s), plus one run of the suite with the app file and spec unpacked from the release zip: 30 passed (19.5 s; see `REGRESSION.md`). Earlier on the round-4 build + review pass + flag-fix pass: 29 passed twice in a row (13.1 s, 13.7 s), plus one run with the app file and spec unpacked from the release zip: 29 passed (13.4 s). The 2026-12-28 review pass cut duplicate code and checks, fixed the modal textarea height rule, and replaced the old 27-test spec that the first round-4 zip had shipped. The 2026-12-28 flag-fix pass raised the Settings role buttons and Guided switch and the two dialog checkboxes to 44 px on phones. Review-pass build: 29 passed twice (16.7 s, 15.8 s) + unpacked run 29 passed (16.3 s). Round-3 build: 27 passed twice (16.0 s, 12.0 s); auditor re-run 27 passed (15.7 s). Red run on the round-3 build: 4 failed (old pill text, 24/30 px targets).

## Guide deck and video

```bash
python -m http.server 4477 --bind 127.0.0.1 --directory release/daytona-utility-main
GUIDE=bevlytiq-sales-hub/tools/guide.json node tools/guide_deck.mjs
python tools/build_guide_pptx.py guide/bevlytiq/steps.json
```

Captured in demo mode at 1500 x 950: 11 steps, 12 zoomed reference sections, `guide/bevlytiq/bevlytiq-guide.pptx` (25 slides, speaker notes on every slide), `guide/bevlytiq/preview.html` and `guide/bevlytiq/demo.webm`. Regenerated on 2026-12-27 from the round-4 build (the header pill reads "Demo data" in the captures).

## Rebuild the app after editing the engine

```bash
python bevlytiq-sales-hub/tools/build_app.py
python bevlytiq-sales-hub/tools/make_fixture.py   # only if the fixtures change
```

`build_app.py` replaces the engine block inside the current `BevLytiq_Sales_Hub.html` and writes the same bytes when the inputs are unchanged.

## Reports and release

- `TEST-REPORT.md` — merged persona findings, status and coverage.
- `FIX-ORDER.md` — fixed tasks (T1-T7: T1-T4 in round 3, T5-T7 in round 4 after the user said yes on 2026-12-27), later suggestions (T8-T14), live-test notes (L1-L5).
- `RELEASE.md` and `DIRECTOR-LOG.md` — release gate, package manifest/checksum, unpacked smoke test.
- `security-report.md`, `static-analysis.md`, `threat-model.md`, `perf-report.md`, `a11y-report.md`, `signin-report.md`, `REGRESSION.md`.

# BevLytiq Sales Hub — field and sample-data audit

Date: 2026-12-30 (read-only audit, no Dataverse writes)
App: `release/daytona-utility-main/BevLytiq_Sales_Hub.html` (local build `e26a8677…`, 196,954 bytes at audit time). Published URL still serves `8c5be9c4…` (same data mapping; the rep-selector fix is local only). Later local build 2026-12-31: 232,574 bytes, sha256 `c517aa5b…` (UI/UX pass; not yet published).
Signed in as: Matt Bleakley (role Rep from `cr714_employeeinformation1`).
Tables read: `cr714_beveragelog` (41,192 rows, 64 columns), `cr714_employeeinformation1` (579 rows, 111 columns), `cr714_employeetable_crm_sync` (8,615 rows, 126 columns).

## Snapshot from the live app

| Item | Count |
|---|---|
| Deals loaded (one per log row, deal mode) | 41,192 |
| Open deals / open MRR (estimated) / contract value | 41,192 / $1,368,207 per month / $18,350,309 |
| Rental / Sale (Own) | 39,585 (57 blank agreement default to Rental) / 1,607 |
| Stage Lead / Quoting / other | 41,191 / 1 (local browser overlay) / 0 |
| Accounts built from deals | 18,564 |
| Rep entries in the Test rep selector | 1,621 (1,620 named + unassigned) |
| Deals with at least one equipment line | 38,894 (one line 38,444, two or more 450) |
| Deals with no equipment line | 2,298 (Rental 2,221, Sale 77) |
| Rental deals with MRR over $0 | 37,364 |
| Sale deals with sale total over $0 | 1,530 (77 show $0) |
| Deals missing at least one required agreement field | 41,192 (all) |
| Deals with tasks / approvals / signer / closed outcome | 0 / 0 / 0 / 0 |
| Deals with history | 1 (local browser overlay only) |

## Findings

### High

**H1. The Contact card shows the W.B. Mason form submitter, not the customer contact.**
- `contactName` maps to `cr714_name` and `email` maps to `cr714_email` (`LOG_FIELDS` in `src/02-normalize.js`).
- `cr714_email` is a `@wbmason.com` address for all 41,192 rows. `cr714_name` matches the email local part in 41,182 rows and equals `cr714_salesrepname` in 21,110 rows. So the name/email pair is the W.B. Mason person who sent the form (a rep or an inside-sales/CSR submitter), not the customer.
- The real customer contact is `cr714_servicecontactsfirstandlastname` (41,135 filled; differs from `cr714_name` in 41,128 rows). The customer email is `cr714_contactemailaddress` (20,576 filled, customer domains, includes some "n/a").
- Example row: account Harkins Builders has `cr714_name` = Holly Evans, `cr714_email` = holly.evans@wbmason.com, service contact = Dawn Batzel.
- Suggested: map `contactName` → `cr714_servicecontactsfirstandlastname`, `email` → `cr714_contactemailaddress`; show the submitter separately as "Requested by" (or drop it); re-check `tele` ownership (`cr714_contactphonenumber`).
- **Status (2026-12-30): fixed.** `contactName` maps to `cr714_servicecontactsfirstandlastname`; `email` maps to `cr714_contactemailaddress`. `cr714_name` and `cr714_email` are read as the W.B. Mason submitter and shown separately (desktop "W.B. Mason submitter" row, phone "Requested by (W.B. Mason)" line). Contact and email edits write to the customer columns only and are write-safe. Playwright suite: 39 passed.
- Note: `emailaddress` is a second copy of `cr714_email` in all 41,192 rows; it is unmapped and not needed.

**H2. Account number, service address and hours are never mapped, so every live deal fails required-field checks.**
- `LOG_FIELDS.accountNumber` has no live column (`cr714_accountnumber` does not exist); the live column is `cr714_customernumber` (41,192 filled, for example C3314208). Accounts show "No account # yet" and the Agreement Account # is empty.
- `shippingAddress`, `city`, `state`, `zip` are empty for all 41,192 deals. The live column `cr714_servicefulladdressmustincludesuiteofficeandzipcode` is filled for 41,135 rows (single text field with street, city, state, zip).
- `hours` is empty for all 41,192 deals. The live column `cr714_servicedaysandhoursofoperation` is filled for 41,135 rows.
- Result: 41,192 of 41,192 deals are missing 6 required fields (Billing address, Shipping address, City, State, Zip, Hours). Tele is missing on 11. The Agreement tab shows "6 of 25 fields" on a live deal and every live deal shows "Finish the agreement details" as the next step. Billing address has no live source column.
- Suggested: map `cr714_customernumber` → accountNumber; map the full address to a service/shipping address (and split city/state/zip if separate fields are needed); map `cr714_servicedaysandhoursofoperation` → hours. Decide whether Billing address can default to Service address.
- **Status (2026-12-30): fixed for Account #, Shipping address, City, State, Zip and Hours.** `cr714_customernumber` maps to Account #; the service full address is split into Shipping address, City, State and Zip; `cr714_servicedaysandhoursofoperation` maps to Hours. Account # and Hours edits are write-safe. Billing address still has no live source column and remains missing. Playwright suite: 42 passed.

**H3. There are no native columns for stage, term, prices, tasks, history, signer, approval or loss, so those parts of the app are local-only for live deals.**
- Stage: no stage column exists. 41,191 deals are Lead; the single Quoting deal comes from one local browser overlay entry in this Chrome profile. Moving cards, Submit, Approve, Send for e-sign, Won and Lost change only the browser overlay (`rec:<record id>` in localStorage). No Dataverse column is written for stage.
- Term: no term column. All live deals use 12 months, which drives Sale totals and Lease-Purchase math.
- Quote: no price, install, subsidy, consumables or minimum-spend columns. Equipment prices come from the 12-item built-in price book and the type fallback; user-added consumables stay in the overlay.
- Tasks and history: no activity/task columns. "Log activity" and "Add task" stay in the browser overlay; 0 live tasks and 1 overlay history item. "Today" therefore shows "You are all caught up" and 0 next moves for Matt.
- Approval, e-sign, signer, executed date and lost reason are overlay-only, so Won last 30 days and Approvals are always 0 from live data.
- Payload: no payload column exists, so the whole rich deal (`oppPayload`) is saved in the browser overlay after any edit. It is not shared between browsers/devices and is cleared on Sign out.
- **Decision (2026-12-30):** make these fields native, not browser-only. Keep scalar workflow fields in native columns for views, filters and reporting. Keep the nested arrays and rich state (quote lines, pricing, tasks, history, full restore) in one `cr714_payload` Memo column as JSON. Dataverse has no array column, and the app already serializes `oppPayload`.
- **Recommended native columns:** `cr714_stage` (String 100), `cr714_stageat` (DateTime), `cr714_termmonths` (Integer 1-120), `cr714_executedat` (DateTime), `cr714_signername` (String 120), `cr714_signertitle` (String 120), `cr714_approvaldecision` (String 40), `cr714_approvalby` (String 80), `cr714_approvalat` (DateTime), `cr714_approvalnote` (String 500), `cr714_lostreason` (String 100), `cr714_lostcompetitor` (String 120), `cr714_lostat` (DateTime), `cr714_lostnote` (String 500). **Payload column:** `cr714_payload` (Memo 1,048,576).
- **Status (2026-12-30):** app engine now maps, reads and writes these columns when they exist; an approval or lost clear writes `null`; unchanged new columns are write-safe. `tools/add_dataverse_columns.ps1` is ready with a dry run and idempotent `-Apply`. The columns are not created in production yet: a schema write needs explicit approval and an admin token (System Customizer). Playwright suite: 46 passed. After creation, backfill `cr714_stage = Lead` and `cr714_termmonths = 12` for old rows only if reporting needs them.

**H4. 2,298 live deals (5.6%) still show $0 because no equipment line maps to the price book.**
- Rental: 2,221 deals at $0/mo. Sale: 77 deals at $0 sale total.
- Top equipment types with no mapped line: Newco/BUNN Brewer 512, Water Filter 194, Brewer 111, Newco 83, empty 56, brewer 40, BREWER,3BURNER,AUTO LOW PROF 36, NEWCACELP 27, NEWC782275 24, BREWER, TOUCH SCREEN,CX3,POD,NEWCO 24, NEWC782185 20, FRESH CUP 4 FK4 18.
- When item text has no catalog SKU, the app picks the nearest price-book item from the family keyword or equipment type (water cooler/POU, Keurig family, DeJong, Nespresso, Eccellenza, Starbucks, Bean to Cup). Those prices are estimates, not quoted prices from the source row.
- The 12-SKU price book (`CAT`), floors, minimum spend, install fees and terms are hard-coded in the HTML, not loaded from Dataverse. Confirm they match the current official price book.
- **Status (2026-12-30): fixed in the pipeline list, board cards and phone pipeline cards.** Sale (Own) deals show their sale total without `/mo`; rental deals still show MRR. The deal header/summary still shows est. MRR. Playwright suite: 43 passed.
- **Status (2026-12-31): fixed in the deal summary rail and the phone hero.** Sale (Own) deals show the sale total there too; rental deals keep est. MRR. Playwright suite: 55 passed twice.

### Medium

**M1. Other unmapped live columns that hold useful data.**
| Live column (display label) | Filled rows | In app today | Suggested use |
|---|---|---|---|
| `cr714_servicecontactsfirstandlastname` (Service - Contact's FIRST AND LAST Name) | 41,135 | Not mapped | Customer contact name |
| `cr714_contactemailaddress` (Contact Email Address) | 20,576 | Not mapped | Customer email (contains some "n/a") |
| `cr714_customernumber` (Customer Number) | 41,192 | Not mapped | Account # |
| `cr714_servicefulladdressmustincludesuiteofficeandzipcode` (Service - Full Address) | 41,135 | Not mapped | Shipping / service address |
| `cr714_servicedaysandhoursofoperation` (Service - Days and Hours of Operation) | 41,135 | Not mapped | Hours |
| `cr714_servicemachinelocationoriginal` (Service - Machine Location (Original)) | 31,783 | Not mapped | Room / location |
| `cr714_servicemachinelocationadditional` (Service - Machine Location (Additional)) | 8,937 | Not mapped | Room / location |
| `cr714_whatisyourphoneextension` (What is your Phone Extension #?) | 6,192 | Not mapped | Ext |
| `cr714_isittiedtoacostcenter` (Is it Tied to a Cost Center?) | 40,997 | No app field | Cost center flag |
| `cr714_entercostcenterbeingused` (Enter Cost Center being used) | 3,730 | No app field | Cost center |
| `cr714_isthisahospitaloruniversity` (Is this a hospital or university?) | 18,407 | No app field | Segment flag |
| `cr714_ifyesroomdepartment` (If yes, Room & Department) | 1,455 | No app field | Room / department |
| `cr714_etarequestnotes` (ETA Request Notes.) | 910 | Not read or written | Second notes field; 44 rows have only this note, so their app notes are empty |
| `cr714_starttime` / `cr714_completiontime` (Start time / Completion time) | 41,130 / 41,130 | Not mapped | Original request dates (for example 2021-10-18), while the app shows created/modified dates from the 2026-12-18 migration |
| `cr714_uploadnewbsa` (Upload New BSA) | 71 | Not mapped | SharePoint link to the BSA PDF |
| `cr714_id` (ID) | 41,192 | Not mapped | Source form ID; app shows OPP-LOG-<GUID> |
| `cr714_etainweeks` (ETA in Weeks) | 0 | Not mapped | Empty in all rows |
| `emailaddress` (Email Address) | 41,192 | Not mapped | Duplicate of `cr714_email`; ignore |

**M2. Phone values with text break the call link.**
- 6,824 of 41,181 `cr714_contactphonenumber` values contain letters, for example "Direct: 484-243-0147 - Office: 610-627-4945" or "802-886-4500 Ext 2190".
- `telOf()` strips non-digits, so those rows get one combined number in the `tel:` link (for example 48424301476106274945). Show the text as typed and build the link from the first number only; map the extension column to Ext.
- **Status (2026-12-31): fixed.** `telOf()` uses the first number only for the `tel:` link; the text shows as typed; `cr714_whatisyourphoneextension` maps to Ext (write-safe) and shows once when the phone text has no extension.

**M3. Request type is really a request category, with 29 values and some free text.**
- Top values: Service 30,225; Cancellation 9,954; ETA 910; New BSA 39; Relocation 32; empty 8 (app shows New); Cooler Swap 2; then 22 one-off values, including long free text ("Customer has been receiving $26.66 invoices for rental fees…").
- The app's deal types are New / Enhancement / Win-Back. `sanitizeOpp` keeps unknown values (cut to 60 characters) and the Pipeline Type filter lists them all, so the filter includes truncated free-text entries.
- Suggested: keep the request type separate from the deal type, or map the small set of real values and ignore free text in the filter.
- **Status (2026-12-31): fixed.** `cr714_typeofrequests` maps to read-only `requestType`; `type` comes only from deal-type columns and defaults to New. The Deal type filter lists only New / Enhancement / Win-Back. The pipeline list, board cards, deal header and phone hero show the request type as its own label. Cached workspaces migrate the old value on load.

**M4. Employee and CRM sync tables are mostly unused.**
- `cr714_employeeinformation1`: 111 columns, 12 mapped (name, rep name, email, title, manager, supervisors, sr manager, 4 flags, status). It is used only to find the signed-in person's role and rep scope. It does not fill the W.B. Mason team fields (rep phone, branch manager, account executive, OCS specialist, sales rep, CSR), which are empty for all 41,192 deals, even though the roster has CSR, manager and phone fields.
- `cr714_employeetable_crm_sync`: 8,615 rows, 126 columns, 0 mapped. The app downloads it on every load and only shows its row count in the Data connection dialog. The Help text says it loads "the CRM sync list". Either map it to what it is meant for or stop loading it (it adds load time).
- **Status (2026-12-31): dialog display cleaned only.** Each table now shows its role (`deal data`; `employee roster · identity and team scope`; `CRM sync list · not used for deals`), `no payload column` shows only on `cr714_beveragelog`, row counts use thousands separators, and the save note names mapped native columns. The sync table is still loaded and unused.

### Low / confirm

- **L1. No sample deals remain in the app.** The HTML and engine contain no fixture records or demo dataset ("No built-in records" at the end of the script). Signed out, the app shows an empty state with a sign-in prompt. Test fixtures (`mock-data.json`, `mock-data-logmode.json`) are only used by Playwright; the guide deck/video also use fake data but are not loaded by the app. The static content that remains is app configuration: the 12-SKU price book, guardrail rules, BSA legal text, SharePoint/Flow 2 constants (site, library, `WBMason_BevLytiq_BSA_Template-v3.docx`), folder names and mode descriptions. Confirm these are current.
- **L2. Dates:** all rows were created 2026-12-18 17:04–17:54 UTC (migration). The app "Updated 11 days ago" and "days here" come from that migration date, not the real request date (`cr714_starttime` / `cr714_completiontime`).
- **L3. One local overlay entry** exists in this Chrome profile: one deal shows Quoting and one history item. It is browser-local, not data from Dataverse.
- **L4. Rep names:** 1,621 selector entries for 41,192 rows; 9 rows have no rep name. Near-duplicates come from source typos (Becky Puckedtt, Bella Sanatana, Bella Santanna, Bella Landi - Jonathan Shorrock); case variants merge. **Status (2026-12-31):** known source typos merge through `REP_ALIASES` (Bella Sanatana / Bella Santanna to Bella Santana, Becky Puckedtt to Becky Puckett, Bella Landi - Jonathan Shorrock to Bella Landi); counts add up and the Test rep selector shows the active rep. Other near names are left unchanged.
- **L5. Notes:** 58 deals have empty notes (44 have only ETA request notes, 14 have no description). Longest notes value in live data is 2,570 characters; no live row is over 4,000 today, so the write-safe guard for long text is a safeguard for future rows, not a current truncation.
- **L6. Default view:** Matt Bleakley is a Rep in the employee table (title Rep, all manager flags N, manager John Diaz, senior manager Taylor Whitaker, 0 reports), so default scope is 2 own rows. The Test rep selector is visible to Rep accounts and lets any signed-in user browse any rep's rows (client-side filter only; all rows are already downloaded). **Status (2026-12-31):** selector now shows the active rep instead of jumping back to All reps / My rows. Visibility to Rep accounts is unchanged (temporary test filter).

## Suggested order of work

1. Fix H1 and H2 mappings (contact name/email, account number, service address, hours) and add a test with live-shaped rows. These are wrong or empty on every live row and block the Agreement flow.
2. Run `tools/add_dataverse_columns.ps1 -Apply` with an admin token to create the H3 native columns and `cr714_payload`, then verify one live deal moves stage and reloads on another browser without the overlay.
3. Complete H4: add the missing equipment families/prices after business confirmation; apply the Sale total display to the deal header/summary too.
4. Map M1/M2 fields (service contact, email, location, extension, cost center, ETA notes, original dates, BSA link, source ID) and clean the phone/type display.
5. Resolve M4 (map or stop loading the CRM sync table; fill team fields from the employee table) and confirm L1 static price book, guardrails and BSA template.

## Evidence

- Read-only Dataverse metadata and fill counts: 41,192 `cr714_beveragelog` rows, 64 columns, 11 mapped (accountName, contactName, tele, email, repName, mode, type, equipment, equipmentType, machineType, notes); 579 roster rows, 12 of 111 mapped; 8,615 sync rows, 0 of 126 mapped.
- Live app evaluation (local build `e26a8677…`, copied Chrome session, GET only) for stage/mode/type/equipment/MRR/missing-field/overlay counts and screen text; 0 console or page errors.
- Playwright suite: 37 passed (after the local rep-selector fix).

# Fresh-eyes report — Performance Review Portal (persona: app-horde-newbie)

- Target: `http://127.0.0.1:4414/PerformanceReviewPortal.html`
- Build: `v525.42-completed-review-id` · core `?v=525.46`
- Date: 2026-12-30
- Data: portal's built-in sample employees and demo prior review; Microsoft sign-in and PDF parsing stubbed. Read-only pass.
- Method: opened the signed-out screen, then the workspace with the test harness. Walked Step 1, Step 2, Step 3, Tools, Saved reviews and the empty states. No live data written.
- Production re-run: 2026-12-30 · `https://wb-dt.github.io/daytona-utility/PerformanceReviewPortal.html` · build `v525.42-completed-review-id` · core `?v=525.48` · CSS `?v=525.38` · v525 JS `?v=525.37`. Read-only pass; MSAL/PDF stubbed.

## What the app is and how a new person enters

- Signed-out screen: "Performance Portal — Sign in with Microsoft. The portal verifies this manager's Dataverse access before opening. Your session is reused until you sign out." One button: **Sign In and Verify Report Access**. Clear first step.
- Main task: pick review type, date, period and employee in **Review Setup**, then enter KPI values and ratings in **Review Content**, then check the preview and download or submit in **Final review**.
- First required action is obvious (required labels have `*`). Clicking Continue with blanks lists all missing items and moves focus to the first one.

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| NB-01 | Content | Low | Wording and help | 1. Open the app and sign in. 2. Look at the top status chips. 3. Go to Step 2 and read the line above the table. 4. Look for a Help or Guide control. | Status and helper text use words a new user knows, or a help control explains internal terms. | Header shows `Metrics: Flow waiting`; Step 2 says `Showing 13 KPI rows from parsed Flow data. The PDF viewer is optional.` "Flow" is not explained. Step 1 has 0 help buttons/links (only 2 `<details>` blocks and 56 title tooltips); short forms such as `SR MANAGER NAME` have no inline explanation. | `_screenshots/portal-horde-2026-12-30/desktop-panel1.png`, `03-panel2.png`; audit tags `NEWBIE_HELP`, `NEWBIE_TERMS_PANEL2` |
| NB-02 | UX | Low | KPI table empty state | 1. Open Step 2. 2. Click the Remove button on all 13 KPI rows. 3. Look at the table. | The table says why it is empty and what to do next. | Table rows are 0; the empty body has no message or next-step hint. Only the toolbar buttons `Add KPI Manually` and `Reset KPI rows` are available. | audit tag `CHAOS_REMOVE_ALL_ROWS` (`rows: 0`, `panelText: []`); `_screenshots/portal-horde-2026-12-30/desktop-panel2-no-rows.png` |

## Coverage

| Area / control | Tried | Result |
|---|---|---|
| Signed-out screen and Sign In button text | Yes | Pass — clear purpose and one action |
| Step 1 required labels, blank Continue | Yes | Pass — summary lists 4 missing items, focus goes to Review Type |
| Review Type options (EOM, EOQ, Annual) and EOQ wording | Yes | Pass (also covered by Playwright test) |
| Employee profile, supervisor, routing fields | Yes | Pass — labels, max lengths and placeholders present |
| Future hire date / tenure message | Yes | Pass (Playwright test) |
| Step 2 KPI table and hints | Yes | Pass, with NB-01 wording |
| Overall rating required before Step 3 | Yes | Pass — message `Choose the Performance Rating before continuing.`, focus on rating |
| Step 2 → Step 3 navigation | Yes | Pass — panel 2 hidden, panel 3 shown at scroll 0 |
| Saved reviews dialog (empty and with one draft) | Yes | Pass — clear text, search, status filter |
| Tools menu | Yes | Pass — named items |
| Remove all KPI rows | Yes | NB-02 |
| Restore rows | Yes | Pass — rows return |
| Complete & Submit Review | No | Not tested — would write a live Dataverse record |
| Real sign-in, real PDF parsing | No | Not tested — no Microsoft session or live data in this pass |

## Top 3 things that would confuse a new person

1. Internal wording in the header and Step 2 ("Flow", "Flow waiting") with no help control to explain it (NB-01).
2. Removing every KPI row leaves an empty table with no message (NB-02).
3. After a page reload, the saved review is not loaded back into the form; the person must find **Saved reviews → Continue editing** (see power-user report PW-01).

## Production re-run after fixes (2026-12-30)

### Fix status

| ID | Status | Evidence from the production re-run |
|---|---|---|
| NB-01 | **Open** | Header shows `Metrics: Flow waiting`; no Help or Guide control on screen (`helpControls: []`). Step 2 source line now reads "Loaded from the previous review. 13 KPI rows." instead of "parsed Flow data". |
| NB-02 | **Not reproduced (closed)** | Removing all 13 KPI rows now shows "No KPI rows are shown. Choose Reset KPI rows to reload the parsed set, or add a KPI manually."; the toolbar keeps both recovery buttons and Reset KPI rows restores 13 rows after the confirm prompt. No code change for this item in the fix batch; the first-pass finding was not seen on production. |
| PW-01 (power-user) | Fixed | One saved draft restored after reload (`AUTOSAVE-88` and `AUTOSAVE-99`) with the toast "Resumed Avery Abbott — November 2026." |
| MB-02 (mobile) | Fixed | **Start Over** is in the phone Tools menu (317 × 44 at 390 × 844) and opens the confirm prompt. |

### Remaining findings (open)

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| NB-01 | Content | Low | Wording and help | 1. Open the signed-in workspace. 2. Read the header status chips. 3. Look for a Help or Guide control. | Status and helper text use plain words, or a help control explains internal terms. | Header shows `Metrics: Flow waiting` with no explanation; no Help or Guide control is present. | probe `step1Empty.headerText`, `helpControls: []`, `step2Wording.headerHasFlow: true`; `_screenshots/portal-horde-2026-12-30/recheck-newbie-signedout.png` |

### Re-run coverage

| Area / control | Tried | Result |
|---|---|---|
| Signed-out screen | Yes | Pass — title "Performance Portal", clear one button "Sign In and Verify Report Access" |
| Blank Step 1 Continue | Yes | Pass — 4 fields marked invalid (`review-type`, `employee-name`, `manager-name`, `reviewer-name`), focus moves to Review Type, stays on Step 1 |
| Saved reviews empty state | Yes | Pass — clear text "No saved reviews yet. Use Save review in the top bar, or keep working — the portal saves your progress automatically." |
| Step 1 → Step 2 → Step 3 main task | Yes | Pass — preview loads, Step 3 says "Confirm, print, and submit" and the preview title says "Final review document" |
| Remove all KPI rows and restore | Yes | Pass — empty-state message and both recovery actions show; Reset KPI rows restores 13 rows |
| Internal words (NB-01) | Yes | Fail — NB-01 remains |

### What would still confuse a new person most

1. Internal wording `Metrics: Flow waiting` in the header with no help control (NB-01).
2. Nothing else in this pass: the empty KPI table now explains itself and how to recover, and a single saved draft resumes automatically after reload.

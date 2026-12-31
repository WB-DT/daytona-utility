# Performance Review Portal — app documentation

The Performance Review Portal is a single-page web app for managers. A manager uses it to prepare an employee's performance review for a month, quarter or year. The app compares the prior review with the current month, records ratings, builds the final review document and exports it as a Word file (`.docx`) or a printout.

## Entry points

| Path | Purpose |
| --- | --- |
| `PerformanceReviewPortal.html` (repo root) | Portal app, served at the live GitHub Pages site: `https://wb-dt.github.io/daytona-utility/PerformanceReviewPortal.html` |
| `index.html` (repo root) | Identical copy of the portal app |
| `release/daytona-utility-main/` | Release copy of the portal app and its support files |
| `release/packages/PerformanceReviewPortal/` | Packaged release copy (includes demo review files) |

Current labels in the files:

- Build: `v525.42-completed-review-id` (`<html data-build>`).
- Core script query: `performance-review-core.v524.js?v=525.64`.
- Components script query: `performance-review-components.v524.js?v=525.42`.
- Saved reviews, drafts and Sync script query: `performance-review-v525.js?v=525.40`.

## Sign-in and data

- Sign-in uses Microsoft (MSAL). The portal checks the manager's Dataverse access before it opens the workspace. The session is reused until the user signs out.
- The signed-out screen has one action: **Sign In and Verify Report Access**.
- The portal reads employees, prior reviews, archive items and completed reviews from Dataverse. When signed out, it keeps the working review in this browser only.
- No review is written to Dataverse until the user completes and submits a review.

## Workflow

The portal has three steps. The step title and the stepper stay at the top of the page.

### Step 1 — Review Setup

1. Choose the **Review Type**: End of Month (EOM), End of Quarter (EOQ) or Annual Review.
2. Set the **Date of Review** and the **Review Period (Month / Year)**.
3. Pick the **Employee Full Name**. The app fills the employee profile (ID, job title, manager, supervisor, department, reviewer, hire date, tenure, last review).
4. Optional: select a historical review to copy prior data from.
5. Select **Continue to Review Content**.

Required fields are marked with `*`. **Continue** checks the form, lists every missing item in a summary, and moves focus to the first field that needs a value. A future hire date shows a message in the Tenure field.

Header actions at this step:

- **Start Over** — clears the current review and starts a blank one (asks for confirmation). On phones the button is in the **Tools** menu.
- **Save Review to Continue** — saves the current review in this browser.
- **Saved reviews** — opens the local drafts list.
- **Completed reviews** — opens completed review files recorded in Dataverse (needs sign-in).

### Step 2 — Review Content

The Step 2 view changes with the review type. EOM and EOQ use the KPI comparison table; Annual Review shows the extended panel.

Main parts of Step 2:

- **Last Month vs Current Review** KPI table. Each row has an editable KPI name, last month value, last month rating, this month value, this month rating and a Remove button. The default rows are Optional KPI 1–3 plus the prior review's KPI rows (Outbound Calls, Average Talk Time, % Call Notes, Call Notes Invoices, Availability per Shift, Working Days / Hours, Auxiliary Accuracy, Average Break, Average Lunch, Average Personal).
- **Toolbar**: View Document Side-by-Side, Skip to This Month values, Add KPI Manually, Use Monthly Totals / Showing Daily Averages, Reset KPI rows, Export KPI Diagnostic (downloads `kpi-diagnostic-YYYY-MM-DD.json`).
- **Ratings**: **Monthly Performance Rating** (required) and **Attendance Rating** (optional). Values are Exceeds Expectations ▲ (EE), Meets Expectations ▶ (ME) and Below Expectations ▼ (BE).
- **Value rules**: a KPI value accepts any text, including numbers, times such as `1:42`, percentages such as `97%`, `N/A`, symbols, custom notes and values with a slash such as `42/50`. Values are stored and shown as typed; no validation rejects them. The Inbound/Outbound rows also keep typed slash text after blur and after an aggregation repaint. The default KPI columns stay in place.
- **Feedback fields**: Opportunities Last Month (parsed from the prior review when available), Opportunities This Month, Ongoing Opportunities, SMART Action Plan, Best Practices & Tips, EOM Employee Voice / Commitment.
- **Back** returns to Step 1. **Continue** validates the required overall rating, then opens Step 3.

Rating pill colors (preview and Word export):

| Code | Meaning | Background | Text |
| --- | --- | --- | --- |
| EE | Exceeds expectations | `#176B3A` | `#E8F7EE` |
| ME | Meets expectations | `#F2C96B` | `#4A3500` |
| BE | Below expectations | `#A83232` | `#FFFFFF` |

KPI scorecard text colors (preview and Word export):

| Code | Arrow | Text color |
| --- | --- | --- |
| EE | ▲ | `#14532D` |
| ME | ► | `#713F12` |
| BE | ▼ | `#7F1D1D` |

### Step 3 — Final review

1. Review the **Final review document** preview. It matches the reference form: top line (`WB Mason | Daytona One on One / End of Month Document`), uppercase title, identity table, centered navy subject band, **Summary of Expectations** box, KPI scorecard table, six feedback boxes (Opportunities Last Month, Opportunities This Month, Ongoing Opportunities, SMART Action Plan, Best Practices & Tips, EOM Employee Voice / Commitment), single-column **Overall Rating** and **Attendance Rating** boxes, **Statement of Understanding** box, signature table and supporting reports (Avaya Phone Activity Report, Login / Logout Report).
2. Optional actions: **Refresh Preview**, **Download Word Document** (`.docx`), **View Document Side-by-Side**, **Copy**, **Clear**.
3. Complete the acknowledgement and sign-off, then **Complete & Submit Review**. Submission writes the review to Dataverse and needs a signed-in session.
4. **Back to Review** returns to Step 2.

The side-by-side viewer keeps its close button inside the viewer panel header (right side on desktop, own row on phones), never floating over the page. The Page 3 preview sheet is up to 1320 px wide, with roomier padding. The KPI table follows the reference paper: for each period a full-width red period banner (`Last month - <month>` and `This month - <month>`), a navy header row of KPI names, then one data row. Each rated cell is one bold colored line with the value, a short thick arrow and the rating in brackets. The header rows repeat for both periods.

The exported `.docx` keeps the same structure and colors as the preview: the same top line, uppercase title, identity table, centered navy subject band, Summary of Expectations box, KPI scorecard table (red period banner rows, repeated navy header rows, centered cells with colored value lines, short thick arrows and the rating in brackets), six feedback boxes, single-column Overall and Attendance rating boxes with shaded EE/ME/BE pills, Statement of Understanding box, signature table and footer.

The Word file keeps the review in one portrait flow, then gives each Dataverse reporting table its own landscape page:

- Page 1 holds the reference-form flow: top line, uppercase title, identity table, centered navy subject band, **Summary of Expectations** box, the KPI scorecard table in the same period-banner style as the preview (red `Last month` / `This month` banner rows that span all KPI columns, repeated navy header rows, centered cells with 9.5 pt bold colored value lines, a 14 pt short thick arrow and the rating in brackets), six feedback boxes, single-column Overall and Attendance rating boxes with shaded pills, the Statement of Understanding box, the signature table and the footer. Page margins, gaps and cell padding are roomy; with long coaching text the statement and signature table can flow to page 2.
- Each Dataverse reporting table starts on its own landscape page: the Login / Logout Report table and the Avaya Phone Activity Report table.

The header has a **Help** button. Help explains Auth, Metrics, Archive, Saved in this browser, Dataverse, EE/ME/BE and the three steps in plain words. The portal also follows the system reduced-motion setting and removes transitions and animations.

## Drafts and local data

- **Save Review to Continue** stores the current review in this browser for the current calendar month. A toast says the review is saved locally and tells the user to sign in to sync to Dataverse.
- **Saved reviews** opens a dialog with a search box, a status filter (All / Draft / Submitted / Completed / Expired), and one row per draft with **Continue editing**, **Remove** and **Start next month**.
- Drafts stay in the browser until the end of the month. Submitting a review clears its draft.
- After a reload, the portal resumes the only saved draft automatically and shows a "Resumed" message. When more than one draft exists, the Saved reviews dialog opens so the user can pick one.
- **Reset local data** in the Tools menu clears local browser data.
- The status chip in the header shows whether changes are held in this browser session, saving, or saved.

## Tools menu

The **Tools** button (bottom right on desktop, top right of the header on phones) opens a menu with:

- Reset local data
- Form text size: A− / A+ / 100% (scales the form and updates the shown percentage)
- Review archive
- Theme switch: toggles dark and light only, and the button label updates to show the selected mode
- Start Over (phones only)
- Sign out

The menu closes on Escape, an outside click or the tools button. It also works with arrow keys.

## Support files

| File | Role |
| --- | --- |
| `performance-review-core.v524.js` | Main portal logic: workflow, KPI grid, ratings, drafts, DOCX export, print |
| `performance-review-template.v524.js` | HTML templates for the review panels and review document |
| `performance-review-components.v524.js` | Shared UI components |
| `performance-review-v525.js` | Page 3 / v525 helpers |
| `performance-review-portal.v524.css` (if present in the release copy) | Shared stylesheet |
| `demo-review-october-2026.json`, `demo-review-october-2026-review.html`, `demo-review-october-2026-review-final.docx` | Sample review used for demos |

The core file is identical in the repo root, `release/daytona-utility-main/` and `release/packages/PerformanceReviewPortal/`. Keep all three copies in sync when you change it.

## Run locally

From the repo root:

```text
node release/daytona-utility-main/tests/server.mjs 4414
```

Open `http://127.0.0.1:4414/PerformanceReviewPortal.html` (or `/index.html`).

To open the local shelf with all apps:

```text
node tools/local_apps_server.mjs
```

Then open `http://127.0.0.1:4440/`.

## Automated checks

The Playwright suite is `tests/performance-review-portal.spec.js`. It stubs Microsoft sign-in and PDF parsing, so it never signs in or writes live data. It covers validation, review types, ratings, KPI grid editing and inline errors, drafts, tools menu, light theme contrast, Help and plain wording, the empty KPI table message, Last Month/This Month field names, reduced motion, mobile layout, the main landmark label, Step 3 heading order, print/DOCX export, the DOCX rating pill match and the separate DOCX Dataverse report pages.

```text
bun x playwright test tests/performance-review-portal.spec.js
```

Last full run (2026-12-31): 27 passed; focused Reset KPI rows and parser run after the reset fix: 4 passed. The suite also checks that the side-by-side close button stays inside the panel header with no floating button, that the Tools menu has no duplicate Power BI Metrics item, that slash KPI values survive blur and aggregation repaint, that adjusted default KPI values survive page changes and reach the DOCX, that the preview/DOCX KPI table uses period banners, repeated headers, colored value lines with rating codes and larger arrows in the same colors, that DOCX KPI parsing keeps line breaks inside multiline KPI names, skips NA/dropdown columns, keeps occurrence values such as 21/17/2 and carries the line break into Step 2, Page 3 and the exported Word document, and that the PDF parser uses the header column grid when value cells are blank (keeping the same 9 named KPIs) and wraps multiline KPI names in Step 2 as well as Page 3. It also checks that Reset KPI rows restores the parsed October previous values, restores removed rows and keeps the live This Month values, labels and ratings, and keeps a manual KPI row.

The signed-in checklist in `docs/RATING-CHECKLIST.md` lists the checks that need a real Microsoft session and Dataverse access.

## Known limits and test reports

- The automated suite cannot sign in, parse a real PDF or write to Dataverse. Those paths need the signed-in checklist.
- The latest end-user test pass (five personas, read-only, local build) is in `docs/horde-2026-12-30/TEST-REPORT.md`.
- Release notes are in `docs/RELEASE.md`.

# Performance Review Portal + Reporting — video and deck script

Captured from `guide/performance-review/guide.json` on 2026-12-31. The captions in `demo.webm` and `demo.mp4` use the exact step and section titles and text below. The PPTX uses the same order.

## Steps

### Step 01 — Open the portal

The portal starts closed. The workspace stays hidden until a manager signs in with Microsoft and the portal verifies Dataverse access.

### Step 02 — Load the review form

The tour uses a local test session, so no real account or record is touched. The workspace opens on Review Setup with today as the review date.

Playwright action recorded in `steps.json`.

### Step 03 — Check the review date

The date defaults to today and cannot be earlier than 2000 or later than today. A review can start after the reviewed month ends, because it needs the full prior month of data.

Playwright action: `highlight #review-date`

### Step 04 — Confirm the employee and manager

Review type, employee, reviewer, manager and hire date are filled. A future hire date is blocked before the next step.

Playwright action: `highlight #employee-name`

### Step 05 — Open Review Content

Choose Continue to load the KPI comparison. The review period is the last completed month, November 2026 in this example.

Playwright action: `run window.goToPanel2?.();document.getElementById('page2-comparison-loading')?.remove();document.querySelectorAll('#toast-container .toast').forEach(t=>t.remove()); wait for tr[data-column-key]; highlight #page2-sbs-grid`

### Step 06 — Compare last month with this month

Each row shows the prior value, the prior rating, and the current-month field. The KPI name stays visible when the table scrolls sideways.

Playwright action: `highlight #page2-sbs-grid`

### Step 07 — Enter this month's value

Type the current value for the month. This example sets Outbound Calls to 50. Choose a rating in the next field when the review is ready.

Playwright action: `fill #page2-sbs-grid tr[data-column-key*="outbound"] .sbs-current-value with "50"; highlight tr[data-column-key="outbound calls"]`

### Step 08 — Open the side-by-side viewer

The pane places the previous review beside this month's entries. When the Word file cannot be reached, the Parsed fallback tab shows a demo table of the loaded parsed values. The Close button returns to the form.

Playwright action recorded in `steps.json`.

### Step 09 — Open the final review

Choose the overall and attendance ratings, then select Review & Confirm. The final document is built from the latest KPI values.

Playwright action recorded in `steps.json`.

### Step 10 — Review the final document

The preview matches the final Word document and stays connected to the KPI values. Use Refresh Preview to confirm the preview is current.

Playwright action: `click #btn-refresh-page3-preview; run document.getElementById('page3-actual-review-document')?.scrollIntoView({block:'start'}); highlight #page3-actual-review-document`

### Step 11 — Export the Word document

Download the final Word document from the same preview. The exported file carries the KPI table and ratings shown on screen.

Playwright action: `click #btn-export-review-docx-top; highlight #btn-export-review-docx-top`

### Step 12 — Acknowledge and check readiness

Check the acknowledgment. After the export, all readiness parts are present and Complete and Submit becomes available. This guide stops here; it does not submit to Dataverse.

Playwright action: `run (()=>{const a=document.getElementById('ack-checkbox');if(a){a.checked=true;a.dispatchEvent(new Event('change',{bubbles:true}));}})(); highlight #btn-submit-final`

### Step 13 — Find saved reviews

Saved reviews is a browser-local draft list. Drafts stay through the month, and submitting a review clears its draft. Search and status filters narrow the list.

Playwright action: `click #btn-nav-drafts-v525; highlight #drafts-modal-v525; after: click #drafts-close-v525; after: `

### Step 14 — Open completed reviews

Completed reviews reads Dataverse records and can attach a signed .docx or .pdf. The tour keeps this read-only with a local test session.

Playwright action: `click #btn-nav-completed-v525; highlight #completed-reviews-modal-v525; after: click #completed-reviews-close-v525; after: `

### Step 15 — Complete and Submit

Complete the review with local test stubs only. The success screen shows the confirmation number; no live Dataverse record is created.

Playwright action recorded in `steps.json`.

### Step 16 — Open Performance Review Reporting

Reporting is on the same static site as the Portal. It opens in demo mode with fictional team data, so this tour never signs in or writes to Dataverse.

Playwright action: `run window.location.href='/PerformanceReviewReporting.html'; wait for #review-timeline [data-review-id]; run window.scrollTo(0,0); highlight #panel-history`

### Step 17 — Read the shared review period

Each card shows the reviewed month instead of the submission date. The card, detail dialog and KPI scorecard use the same month labels as the Portal.

Playwright action: `highlight #review-timeline .review-card .review-meta`

### Step 18 — Open review detail with Portal feedback

Open a review to see the Portal feedback on the same record, with Job title, Department, Manager, Senior manager, and Portal approval status beside it.

Playwright action: `click #review-timeline [data-review-open]; wait for #review-dialog[open]; highlight [data-feedback="portal"]`

### Step 19 — Check Portal context and reviewer comments

The detail dialog separates Portal context from Reviewer comments. When reviewer comments are empty, Reporting shows a clear message and omits an empty Portal feedback section.

Playwright action: `highlight #review-dialog-body [data-field="approval-status"]; after: press Escape; after: `

### Step 20 — Search Portal feedback

Search reviews matches Portal feedback text as well as employee, reviewer and comments. A manager can find a phrase from the Portal without opening every card.

Playwright action: `fill #review-search with "review open quotes mid-week"; highlight #review-search; after: fill #review-search with ""; after: `

### Step 21 — Export CSV with feedback fallback

Export CSV keeps the standard columns. When Reviewer comments is empty, the Comments cell falls back to joined Portal feedback so the export still carries the Portal text.

Playwright action: `highlight #export-reviews`

### Step 22 — See live team activity

Live leaderboard shows today's team activity and ranking for the same scoped team. Pause or refresh the feed without changing the review history.

Playwright action: `click #tab-leaderboard; highlight #lb-feed`

### Step 23 — Open Zenith team dashboard

Zenith summarises review due dates, team members and the selected employee record. The team scope matches the Manager Console and Reporting history.

Playwright action: `click #tab-zenith; highlight #z-list`

## Reference sections

### Section S01 — Header and session status

The top bar shows the app name, workflow status chips, and header actions. Start Over, Save Review to Continue, Saved reviews, Completed reviews and Help stay visible, while the status chips show the current session state.

Fields: Brand: Performance Review Submission Portal; Status: Auth Connected, Metrics Connected, Archive Ready; Session: Changes held for this browser session; Header actions: Start Over, Save Review to Continue, Saved reviews, Completed reviews, Help; Role badge: SR Managers · Managers · Supervisors

### Section S02 — Review Setup fields

Review type, date, employee, reviewer and manager are required. A red summary lists every missing or invalid field before Continue.

Fields: Review Type: EOM, EOQ or Annual; Date of Review: today, 2000 to today; Employee, Reviewer, Manager: required; Hire Date: no future date; Last Review Completed: auto-filled from the archive

### Section S03 — KPI comparison table

The table compares the last completed month with this month. Use Reset KPI rows to return to parsed values, or Add KPI Manually for a custom row.

Fields: KPI name: sticky while the table scrolls; Last Month value and rating; This Month value and rating; Row actions: remove and add; Buttons: Add KPI Manually, Use Monthly Totals, Reset KPI rows, Export KPI Diagnostic

### Section S04 — One KPI row

Enter a number, a percentage, or an availability triplet. Text, negative values and numbers above one billion are restored to the last valid value.

Fields: Name: Outbound Calls; Last Month: parsed value and rating; This Month: editable value; Rating: EE, ME or BE; Remove: delete an optional row

### Section S05 — Final review document

The final preview is generated from the latest KPI values after Review & Confirm. It shows the employee and reviewer details, the KPI scorecard with Last month and This month labels, and the signature lines.

Fields: Final preview generated from the latest KPI values; Employee and reviewer details from Review Setup; KPI scorecard with Last month and This month columns; Ratings, comments and blank signature lines; Refresh Preview and Download Word Document controls

### Section S06 — Completion and submit

The completion card explains the final sequence: export the Word document, confirm the accuracy acknowledgment, and submit the review. The readiness line lists what is still needed.

Fields: Final step: Complete the review; Acknowledgment checkbox; Readiness status line; Download Review Only; Complete & Submit Review; Back to Review

### Section S07 — Saved reviews

Saved reviews is a browser-local list of drafts. In this guide session no draft is saved yet, so the dialog shows a clear empty state with Start next month and a status filter.

Fields: Search saved reviews; All statuses filter; Empty state: No saved reviews yet; Start next month; Close

### Section S08 — Completed reviews

Completed reviews reads Dataverse records and can attach a signed .docx or .pdf. In the offline guide session it shows a clear connection message instead of a raw token error.

Fields: Employee name in the subtitle; Refresh; Connection message replaces raw errors; Close; Read-only offline session

### Section S09 — Review archive

Review archive opens from the Tools menu. When SharePoint is connected it lists recent review files; in this offline guide session it explains that the archive is unavailable instead of showing an empty list.

Fields: Title: SharePoint Archive; Archive unavailable message; Close; Opens from the Tools menu; Read-only offline state

### Section S10 — Phone layout

At 390 px the Portal header wraps without clipping and the KPI table scrolls sideways inside its card while the KPI name column stays visible.

Fields: Header wraps without clipping; Tools stays available at the top right; KPI table scrolls sideways inside its card; KPI name column stays visible; Action buttons wrap above the table

### Section S11 — Reporting team history

Team review history combines Manager Console scope, KPI summary tiles, team members and review cards. The cards show the reviewed month, reviewer, type, status and the Portal feedback fallback when comments are empty.

Fields: Scope: 8 active members, 29 demo reviews on file; Team members list and department filter; KPI summary: rating mix and follow-up count; Tabs: Team review history, Live leaderboard, Zenith team dashboard; Links: Open Review Portal, Open Manager Console

### Section S12 — Review detail and Portal feedback

The review detail dialog shows the Portal context fields, the KPI scorecard with Last month and This month labels, the Portal feedback sections, and Reviewer comments with an explicit empty message.

Fields: Review period: month label from reviewperiodstart; KPI scorecard: Last month and This month labels; Portal feedback: opportunities, best practices, SMART action plan, employee voice; Portal context: job title, department, manager, senior manager, approval status; Reviewer comments: explicit empty message when none stored

### Section S13 — Reporting leaderboard

Live leaderboard ranks today's team activity and lists each action with rep, company, category and time. Filters and the detail dialog work on the scoped team only.

Fields: Today's activity counters; Team ranking with rep selection; Activity filters: rep, category, action, source; Pause and refresh controls; Feed item opens the activity detail dialog

### Section S14 — Zenith team dashboard

Zenith shows team summary KPIs, a searchable and filterable directory, and the selected employee record with review due dates. Only active team members in scope appear.

Fields: Team summary KPIs; Search and filters for the team directory; Review due and next review badges; Selected employee detail with review dates; Only active team members in scope appear

### Section S15 — Reporting phone layout

At 390 px Reporting stacks in one column: filters fill the width, KPI cells wrap, and review cards keep their actions inside the viewport without horizontal scrolling.

Fields: Review cards stack in one column; Filters and search fill the width; KPI summary tiles wrap inside the card; Review actions stay inside the card; No horizontal scrolling on the page

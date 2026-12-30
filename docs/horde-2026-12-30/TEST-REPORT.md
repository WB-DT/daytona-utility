# TEST-REPORT — Performance Review Portal end-user test pass (app-horde-lead)

- Date: 2026-12-30
- Target: `http://127.0.0.1:4414/PerformanceReviewPortal.html` (local server, repo root copy)
- Build: `v525.42-completed-review-id` · core `?v=525.46`
- Data: the portal's built-in sample employees and demo prior review; Microsoft sign-in (MSAL) and PDF parsing stubbed by the existing Playwright harness. Read-only pass; no Dataverse writes.
- Team: five persona passes run in order — `app-horde-newbie`, `app-horde-power`, `app-horde-chaos`, `app-horde-a11y`, `app-horde-mobile` — each with its own report in this folder.

## Playwright run

```text
npx playwright test tests/performance-review-portal.spec.js
```

Result: **12 passed (1.0m)**. Tests cover Step 1 validation and focus, review types (EOM/EOQ/Annual), rating naming and persistence, KPI bad-input rejection, overall rating requirement, preview refresh, KPI aggregation and manual rows, Reset KPI rows, Tools menu keyboard use, drafts (save, no-match, Start Over), mobile 390/320 layout, light theme contrast, print/DOCX export, and DOCX rating pill colors against the preview.

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| PW-01 | UX | Medium | Power / Draft resume | 1. Fill Step 1 or click **Save review**. 2. Reload the page. | Saved review loads automatically, or a clear resume prompt shows. | Form is blank while one draft exists; user must open **Saved reviews** and click **Continue editing**. Empty-state text says the portal saves progress automatically. | `_screenshots/portal-horde-2026-12-30/drafts-modal-desktop.png`; tags `POWER_REFRESH_UNSAVED`, `PROBE_DRAFT_SAVED_RELOAD`, `PROBE_AUTOSAVE_RELOAD` |
| AY-01 | A11y | Medium | A11y / Landmarks | 1. Open the workspace. 2. Check page landmarks. | Main content is in a `<main>` landmark. | `main` = 0, `nav` = 1, `header` = 2; main content is `div#main-app`. | tags `P3_CLEAN_A11Y`, `PROBE_PANEL1` |
| MB-01 | UI | Medium | Mobile / Floating Tools button (390 × 844) | 1. At 390 × 844 scroll Step 1 to Employee Full Name, Step 2 to the KPI help box, and Step 3 to feedback fields. | Floating Tools button does not cover fields or text. | 96 × 44 fixed Tools button covers the Employee Full Name select, the KPI help text, and the feedback textarea edge. | `mobile-panel1-390.png`, `mobile-panel2-390.png`, `mobile-panel3-390.png` |
| MB-02 | UX | Medium | Mobile / Start Over | 1. At 390 × 844 look at the header actions and the Tools menu. | **Start Over** is reachable on a phone. | `#ultra-start-over` is hidden; header has only Save review, Saved reviews, Completed reviews; Tools lists Reset local data but no Start Over. | tag `MOBILE_PANEL2_TOOLS_OVERLAP` (`startOverVisible:false`) |
| NB-01 | Content | Low | Newbie / Wording and help | 1. Open the signed-in workspace. 2. Read the header chips and Step 2 helper line. 3. Look for a help control. | Terms are plain or explained by a help control. | Header says `Metrics: Flow waiting`; Step 2 says `parsed Flow data`; Step 1 has 0 help buttons/links, only 2 `<details>` and title tooltips. | `desktop-panel1.png`, `03-panel2.png`; tags `NEWBIE_HELP`, `NEWBIE_TERMS_PANEL2` |
| NB-02 | UX | Low | Newbie / KPI table empty state | 1. Open Step 2. 2. Remove all 13 KPI rows. | Empty table states what happened and what to do next. | Table body is empty with no message; toolbar actions remain. | tag `CHAOS_REMOVE_ALL_ROWS`; `desktop-panel2-no-rows.png` |
| CH-01 | UI | Low | Chaos / Invalid KPI feedback | 1. In Outbound Calls This Month enter `abc`, `-5`, `9999999999999999999`, `<img src=x onerror=window.__xss=1>` quickly. | Error shown near the field, or one message at a time. | Old value is restored, but 4 error toasts stack in the top centre and cover toolbar/header until they fade. | `chaos-kpi-long-name.png`; tag `CHAOS_KPI_VALUES` |
| AY-02 | A11y | Low | A11y / Headings on Step 3 | 1. Continue to Final review. 2. Read the heading outline. | One H1 and logical levels. | Two visible H1s (portal and document); order jumps H3 → H1 → H2. | tag `P3_CLEAN_A11Y` (`visibleHeadings`) |
| AY-03 | A11y | Low | A11y / Field names | 1. Compare KPI table headers with field names in the accessibility tree. | Names match visible headers. | Inputs named `Previous value…` / `Current value…` while headers say `Last Month` / `This Month`; both rating selects share `Current rating for <KPI>`. | tags `A11Y_PANEL3`, `PANEL2 CONTROLS` |
| AY-04 | A11y | Low | A11y / Reduced motion | 1. Load with `prefers-reduced-motion: reduce`. 2. Check transitions. | Motion removed or reduced. | 1,315 elements keep a 0.07s transition; media query only stops the spinner and smooth scroll. | tag `A11Y_REDUCED_MOTION`; `PerformanceReviewPortal.html` line 2124 |
| MB-03 | UI | Low | Mobile / Saved reviews button | 1. At 390 × 844 open Saved reviews. 2. Measure buttons. | All buttons at least 44 px high. | Close is 61 × 44; **Start next month** is 160 × 39. | tag `MOBILE_DRAFTS_DIALOG`; `mobile-drafts-390.png` |

## Count per severity

| Severity | Count |
| --- | --- |
| Blocker | 0 |
| High | 0 |
| Medium | 4 |
| Low | 7 |
| **Total** | **11** |

## Coverage summary

| Area | Controls / flows tried | Passed | Failed | Not tested |
|---|---|---|---|---|
| Signed-out screen | Sign-in card and button text | Yes | — | Real Microsoft sign-in |
| Step 1 Review Setup | 23 controls: review type, date, period, employee, ID, job title, manager, supervisor, SR manager, department, reviewer, hire date, tenure, last review, View Archive, historical review, Continue, Tools menu, header actions | Validation, focus ring order, phone layout | NB-01 wording, MB-02 phone Start Over, MB-01 overlap | Real Dataverse employee lookup |
| Step 2 Review Content | KPI table (13 rows), all row inputs and selects, Add KPI Manually, aggregation toggle, Reset KPI rows, Export KPI Diagnostic, overall/attendance rating, feedback fields, Back/Continue, View Document Side-by-Side, Skip to This Month values | Bad input rejection, rating requirement, export JSON, rating persistence, mobile table scroll | NB-02 empty table, CH-01 toast stack, MB-01 overlap, AY-03 names | Real PDF parsing of a prior review |
| Step 3 Final review | Final document preview, rating pills, legend, Refresh Preview, Download Word Document, Back to Review, Complete & Submit Review | DOCX/print content and pill colors, 200% reflow | AY-02 headings, MB-01 overlap | Complete & Submit Review (live write), live sign-off |
| Drafts and local data | Save review, Saved reviews dialog (search, status filter, Continue editing, Remove, Start next month), Start Over | Save toast, dialog contents, fit on phone | PW-01 resume after reload, MB-03 target height | Reset local data |
| Tools menu | Text size A−/A+/100%, Power BI Metrics, Review archive, Reset local data, Theme, Sign out | Keyboard, phone fit, outside-tap close | — | Sign out, Reset local data, live Power BI page |
| Accessibility | Names, landmarks, headings, images, iframes, live regions, focus rings, validation focus, zoom reflow, reduced motion | Names, images, iframes, focus rings, validation focus, reflow | AY-01, AY-02, AY-03, AY-04 | Real screen reader (NVDA/VoiceOver) |
| Mobile | 390 × 844, 320 × 568, 844 × 390, rotation, touch targets, dialogs, sticky header/footer | Fits, table scroll, tools menu, rotation, target sizes | MB-01, MB-02, MB-03 | On-screen keyboard; text size 200% on phone |
| Chaos | Bad values, XSS text, long text, triple click, browser back, remove all rows | All bad values rejected and restored, XSS text inert, no duplicate navigation, back stays in app | NB-02 | Offline, double submit, two tabs, session timeout |

## Limitations

- Sign-in was stubbed and the auth gate was opened with the same helper the Playwright suite uses. The toast `No signed-in Microsoft account is available.` appears in the screenshots because of the stub; it is not an app finding.
- No live Dataverse reads or writes, no real prior-review PDF parsing, and no final submission were run.
- `_screenshots/portal-horde-2026-12-30/` holds the evidence. It is git-ignored.

## Top 3 fixes in order

1. **Keep Start Over reachable on phones** (MB-02) — put the same Start Over action back in the phone header or in the Tools menu with the same label and confirm flow.
2. **Stop the floating Tools button covering content on phones** (MB-01) — dock it in the header or move it so it never sits over fields, help text or textareas at 390 px.
3. **Restore the latest draft on load or ask to resume it** (PW-01) — avoid a blank form when a saved draft exists, or show a clear "Resume saved review" prompt.

Next follow-ups: address the remaining Low findings (NB-01, NB-02, AY-03, AY-04).

## Close

Tried: the full Step 1 → Step 2 → Step 3 flow, all visible controls on desktop, five persona passes, mobile at three viewports, keyboard-only focus path, zoom reflow, reduced motion, and the 12-test Playwright suite (all passed).

Could not try: real Microsoft sign-in, real PDF parsing, Dataverse writes, final submission, real screen reader, on-screen keyboard, offline mode, two tabs.

Counts: 11 findings — 0 Blocker, 0 High, 4 Medium, 7 Low.

## Fix status (2026-12-30, after the first publish)

All four Medium findings are fixed in the portal:

- **MB-02** — Start Over moves into the Tools menu on phones; the same label and confirm dialog apply.
- **MB-01** — the Tools button moves to the top right of the header band on phones, so it no longer covers fields, help text or textareas.
- **PW-01** — after a reload the only saved draft resumes automatically (toast "Resumed …"); with more than one draft the Saved reviews dialog opens.
- **AY-01** — `#main-app` is now a native `<main>` element (with `role="main"`) with the accessible name "Performance review workspace".

Validation: `bun x playwright test tests/performance-review-portal.spec.js` — **16 passed (1.4m)**, including tests for the labelled main landmark, Step 3 heading order, automatic draft resume and phone Tools / Start Over.

**MB-03 (Low)** is also fixed: the phone Saved reviews dialog now gives **Start next month** a 44 px minimum height, and the mobile Playwright test checks the button heights at 390 and 320 px.

**AY-02 (Low)** is fixed: the document title in the Step 3 preview is now an H2, so Step 3 has one H1 and no skipped heading level. **CH-01 (Low)** is fixed: an invalid KPI value shows one inline message below the edited field (with the restored value note), and no error toasts stack over the toolbar. Playwright checks the inline error placement and the Step 3 heading outline.

### Final accessibility pass (2026-12-30)

The main landmark has a clear accessible name, "Performance review workspace". The Playwright test **Step 3 exposes the labelled main landmark and a logical heading order** opens Step 3 and confirms:

- one main landmark (`<main id="main-app">`) with the accessible name "Performance review workspace", found by role;
- the main landmark contains Step 3;
- Step 3 has one H1 (the portal title), the document title is an H2, and no visible heading level is skipped in reading order.

Suite result: `bun x playwright test tests/performance-review-portal.spec.js` — **16 passed (1.4m)**.

The remaining Low findings (NB-01, NB-02, AY-03, AY-04) are open.

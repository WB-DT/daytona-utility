# Power-user report — Performance Review Portal (persona: app-horde-power)

- Target: `http://127.0.0.1:4414/PerformanceReviewPortal.html`
- Build: `v525.42-completed-review-id` · core `?v=525.46`
- Date: 2026-12-30
- Data: built-in sample employees and demo prior review; Microsoft sign-in and PDF parsing stubbed. Read-only pass.

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| PW-01 | UX | Medium | Draft resume after reload | 1. Fill Review Setup and enter Employee ID `AUTOSAVE-88` or click **Save review**. 2. Wait for the save indicator. 3. Reload the page. 4. Look at Review Setup. | The latest saved review is loaded automatically, or a clear prompt offers to resume it. | Review Setup is blank (`Employee ID` empty, employee shows `— Select Employee —`) while one draft exists in `ReviewDraftsV525`. Saved reviews does list the draft (`Avery Abbott — November 2026 … Continue editing`), so the user must open **Saved reviews** and click **Continue editing**. The Saved reviews empty-state text says "the portal saves your progress automatically", so a user can think the work is lost. | audit tag `POWER_REFRESH_UNSAVED` (`employeeId:"", draftCount:1`); `PROBE_DRAFT_SAVED_RELOAD`; `PROBE_AUTOSAVE_RELOAD`; `_screenshots/portal-horde-2026-12-30/drafts-modal-desktop.png` |

## Coverage

| Area / control | Tried | Result |
|---|---|---|
| Keyboard Tab order on Step 1 (12 stops) | Yes | Pass — header actions → Review Type → Date → Period → Employee → fields; every stop shows a 3px focus ring (`3px solid rgb(125, 187, 255)`) |
| Keyboard on Tools menu (arrow keys, Escape) | Yes | Pass (also covered by Playwright test) |
| Focus ring on inputs and buttons | Yes | Pass — visible outline on all tested controls with keyboard focus |
| Rating select persistence across Step 2 → Step 3 → Step 2 | Yes | Pass (Playwright suite + probes) |
| KPI values/ratings persist through export and refresh preview | Yes | Pass (Playwright suite) |
| Export KPI Diagnostic | Yes | Pass — downloads `kpi-diagnostic-2026-12-30.json` (2,014 bytes, includes build and rows) |
| Export Word document (`.docx`) | Yes | Pass (Playwright tests; 9 rating pills match preview) |
| Print document | Yes | Pass (Playwright test) |
| Export DOCX / print while dashboard hidden | Yes | Pass (Playwright test) |
| Refresh after saving a draft | Yes | Fail — PW-01 (draft exists, form not restored) |
| Autosave without clicking Save, then reload | Yes | Fail — same as PW-01 (draft kept, form blank) |
| Browser Back after Step 2 | Yes | Pass — single history entry, stays in Step 2 with state intact |
| Drafts: save, search, no-match message, Start Over clears drafts | Yes | Pass (Playwright suite) |
| Saved reviews: Continue editing | Yes | Dialog shows the draft with **Continue editing**; automatic restore is the gap in PW-01 |
| Reset KPI rows keeps a manual row | Yes | Pass (Playwright test) |
| Tools → Reset local data | No | Not tested — clears all local drafts and data |
| Complete & Submit Review | No | Not tested — writes a live Dataverse record |

## Top 3 changes that would save the most time

1. Load the latest draft into the form on page load, or show a clear "Resume saved review" prompt (PW-01).
2. Keep **Start Over** reachable on the phone header, where it is currently hidden (see mobile MB-02).
3. Keep the invalid-KPI message near the edited cell instead of stacked toasts over the page (see chaos CH-01).

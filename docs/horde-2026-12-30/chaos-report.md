# Chaos report — Performance Review Portal (persona: app-horde-chaos)

- Target: `http://127.0.0.1:4414/PerformanceReviewPortal.html`
- Build: `v525.42-completed-review-id` · core `?v=525.46`
- Date: 2026-12-30
- Data: built-in sample employees and demo prior review; Microsoft sign-in and PDF parsing stubbed. Read-only pass.
- Production re-run: 2026-12-30 · `https://wb-dt.github.io/daytona-utility/PerformanceReviewPortal.html` · build `v525.42-completed-review-id` · core `?v=525.48` · CSS `?v=525.38` · v525 JS `?v=525.37`. Read-only pass; MSAL/PDF stubbed.

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| CH-01 | UI | Low | Invalid KPI feedback | 1. Open Step 2. 2. In the Outbound Calls "This Month" field type `abc`, then `-5`, then `9999999999999999999`, then `<img src=x onerror=window.__xss=1>` quickly. 3. Look at the page. | Each error is shown next to the edited field, or only one message is visible. | Each bad value is rejected and the old value restored, but the error toasts stack in the top centre of the page (four at once in this run) and cover the toolbar and table header until they fade. | `_screenshots/portal-horde-2026-12-30/chaos-kpi-long-name.png`; audit tag `CHAOS_KPI_VALUES` |

## Inputs tried and results

| Input | Where | Result |
|---|---|---|
| `abc` | KPI This Month value | Rejected, value restored, `aria-invalid=true`, toast explains number/time/percentage/N/A rule |
| `-5` | KPI This Month value | Rejected, value restored, toast `Enter zero or more. Negative values are not allowed.` |
| `9999999999999999999` | KPI This Month value | Rejected, value restored, toast gives the maximum |
| `12.5` | KPI This Month value | Accepted |
| blank | KPI This Month value | Accepted |
| `<img src=x onerror=window.__xss=1>` | KPI This Month value | Rejected; no HTML inserted; `window.__xss` undefined |
| 500 × `K` | KPI name (typed cap 120) | Capped at 120 chars by `maxlength`; the table shows an ellipsis and keeps the full value in the input |
| 500 × `A` in Employee ID, Job Title, Manager, Department, Reviewer | Step 1 (script set `.value`) | `maxlength` attributes exist (40/120/120/80/120). Script assignment bypasses the attribute; normal typing is capped by the browser. No validation error appeared. |
| `<b>bold</b> & "quoted" 😀` | Job Title | Stored and shown as text; no HTML rendered; no page error |
| 3 quick clicks on Continue | Step 1 | Opens Step 2 once; no duplicate panels or records |
| Remove all 13 KPI rows | Step 2 | Table becomes empty with no empty-state message (logged as NB-02 in the fresh-eyes report); Reset KPI rows restores them |
| Browser Back after Step 2 | Step 2 | Stays in the app on Step 2; no state lost |
| `<w:document>` error check during above | Whole run | 0 page errors |

## Not tested

| Case | Reason |
|---|---|
| Offline / slow 3G | The app has no offline cache; reload while offline was not part of this read-only pass |
| Double submit of the final review | Complete & Submit Review would write to Dataverse; not clicked |
| Two tabs on the same review | Not run in this pass |
| Session timeout followed by click | Needs a real Microsoft session |

## Top 3 robustness fixes

1. Show validation errors inline at the field instead of stacking toasts (CH-01).
2. Add an empty-table message with the two recovery actions (NB-02).
3. Keep validation on the server/Dataverse boundary tested in the signed-in checklist; none of the write paths could be tried here.

## Production re-run after fixes (2026-12-30)

### Fix status

| ID | Status | Evidence from the production re-run |
|---|---|---|
| CH-01 | **Fixed** | Baseline value `42`. Inputs `abc`, `-5`, `9999999999999999999` and `<img src=x onerror=window.__xss=1>` each restore `42`. One inline error appears directly below the edited field in the same cell, with `role="alert"` and `aria-describedby="kpi-value-error-v528"`, and no KPI error toasts appear (only the harness sign-in stub toast shows on the first two steps). Error text clears on `12.5`. No HTML was inserted (`window.__xss` is undefined). |
| NB-02 | **Not reproduced (closed)** | Removing all 13 rows shows "No KPI rows are shown. Choose Reset KPI rows to reload the parsed set, or add a KPI manually." |

### Remaining findings (open)

None in the chaos pass. The next four inputs were checked on production again:

| Input | Where | Re-run result |
|---|---|---|
| `abc` | KPI This Month value | Rejected; restored `42`; inline error "KPI value: Enter a number, a time such as 1:42, a percentage such as 95%, or N/A. The value was restored." |
| `-5` | KPI This Month value | Rejected; restored `42`; inline error "Enter zero or more. Negative values are not allowed. The value was restored." |
| `9999999999999999999` | KPI This Month value | Rejected; restored `42`; inline error "Enter a value no larger than 1,000,000,000. The value was restored." |
| `<img src=x onerror=window.__xss=1>` | KPI This Month value | Rejected; restored `42`; inline error "Use numbers or standard values only. The value was restored."; `window.__xss` undefined |
| `12.5` | KPI This Month value | Accepted; error clears (`aria-invalid="false"`, error element removed) |
| blank | KPI This Month value | Accepted; `aria-invalid="false"` |
| 500 × `K` in a KPI name | KPI name input | Capped at 120 characters by `maxlength` |
| 3 quick clicks on Continue | Step 1 | Single Step 2 panel, no duplicate grid, active page 2 |
| Remove all 13 KPI rows | Step 2 | Empty-state message shown, page still works |

No page errors occurred in the production re-run; console fetch errors came only from aborted external requests (SharePoint, Flow/Power Platform, Font Awesome CDN).

### Top robustness items after re-run

1. Inline KPI errors (CH-01) and the empty-table message (NB-02) are verified on production; there are no open chaos findings.
2. Server/Dataverse boundary validation still needs the signed-in checklist; no write path was tried.
3. Offline, double submit, two tabs and session timeout are still not covered in this read-only pass.

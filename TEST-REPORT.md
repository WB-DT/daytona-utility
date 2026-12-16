# ACT test report — round 1

> **Current status:** see `TEST-REPORT-round2.md`. This round 1 report is kept as history.


- Target: `https://WB-DT.github.io/daytona-utility/ACTPrerelease.html`
- Build: `6.10.26-act44-cache-hardening-1`
- Date: 2026-12-10
- Data: `mock-data.json` (41 accounts, fake names), served in place of Dataverse
- Session: fake MSAL account `Test Rep`; no Microsoft sign-in
- UI checks: 17 run, 14 pass, 3 fail, plus 1 product check
- Security: 5 findings — 0 Critical, 0 High, 3 Medium, 2 Low. Full detail in `security-report.md`.
- Performance: 3 findings — 1 High, 1 Medium, 1 Low. Full detail in `perf-report.md`.
- Gate: **FAIL** — two High findings are open (F1, P1)
- Eval run, same day: 7 cases, 41 records, 31 cards; two runs agree. It adds F7 to F10. Evidence: `test-results/evals/evals.md`.

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| F1 | Bug | High | Sales data | Open any account and wait for the sales block | Sales rows load | `400 WorkflowTriggerIsNotEnabled`; the flow is disabled, so no sales data | `test-results/director/run.log` |
| F2 | UI | Medium | Email assets | Load the app | All email images show | 2 images blocked by CSP: `act-payload:act-email-asset-10` and `-11`; `img-src` has no `act-payload:` | console log in `run.log` |
| F3 | Bug | Medium | Account select | Click one account card | Read-only selection | App sends a Masonville create call, then logs "no valid sales-call GUID" and a failed note sync | `round.json` console, account `C9100036` |
| F4 | UI | Low | Account header | Select `Blue Legal LLC` (LB) | Intro shows Yes or — | Header shows the bare word `true` after the address | `#display-intro` = `true`; `desktop-detail.png` |
| F5 | Content | Low | Account list | Load the list with no filters | One count that matches the rows | Header says "30 of 41 visible", VIEW says 41, and the list holds 31 cards | `round.json` |
| F6 | UX | Medium | Account list | Load the list with no filter chip on | All 41 accounts, or a visible reason for a subset | 10 accounts are missing and no active filter explains it | `round.json`, `gallery` screenshot from the proof run |
| F7 | A11y | Medium | Header and toolbar | Load the app and list every visible control | Each control has a name | 9 have none at first paint: `#theme-toggle-btn`, `#cache-clear-btn`, `#diagnostics-export-btn` and 3 plain buttons; the same check after a reload found none | `test-results/evals/coverage.md`, `evals.md` |
| F8 | Bug | Low (withdrawn) | Account list | Load the list, tick No Notes, then Has Notes | Only the matching accounts | The filter works: `currentFilteredList` is 41 with no filter, 4 with No Notes and 37 with Has Notes; the clear button shows when a filter is on. The 31 cards drawn is a list ceiling, not a filter fault (see F5, F6) | `test-results/evals/hasnotes.json` |
| F9 | A11y | Medium | Text contrast | Load the app and score each text colour against its background | Small text 4.5:1, large text 3:1 | 25 of 47 scored blocks are under the ratio: `#masonville-queue-count` 1.00, `#connection-status-text` 1.93, `#filter-reset-toolbar-btn` fails; 258 blocks on a gradient or image are not scored | `test-results/evals/evals.md` |
| F10 | A11y | Low | Motion | Ask for reduced motion and load the app | Motion stops or is short | No `prefers-reduced-motion` rule; 8 transitions run over 0.1 s, longest 0.15 s on `#act-so-clear-btn` | `test-results/evals/evals.md` |

## Security and performance findings

| ID | Type | Severity | Area | Finding |
|---|---|---|---|---|
| S1 | Security | Medium | Supply chain | 74 external scripts, 0 with `integrity` or `crossorigin` |
| S2 | Security | Medium | CSP | `script-src` has `unsafe-inline`, `unsafe-eval` and any `https:` host |
| S3 | Security | Medium | XSS sinks | 159 `innerHTML` (140 writes) and 3 `insertAdjacentHTML` in the deployed copy; 2 unescaped values: rep name (line 6786), load error (line 6797). Recount with `tools/count_sinks.py` |
| S4 | Security | Low | Token storage | MSAL tokens in `localStorage` |
| S5 | Security | Low | CSP assets | `img-src` has no `act-payload:` (same root as F2) |
| P1 | Perf | High | First paint | 6.36 s to first paint; 74 script tags; 0.58 s with those hosts blocked |
| P2 | Perf | Medium | Page weight | 1.93 MB transferred; 1.26 MB HTML |
| P3 | Perf | Low | Main thread | One 85 ms long task on load |

Methods and raw data: `security-report.md`, `perf-report.md`, `test-results/security/scan.json`, `test-results/perf/perf.json`.

## What passed

- 41 records load from the fixture across all five lists.
- Search `Granite` returns 5 matching cards; no card lacks the word.
- Empty search shows "No records found."
- Has Notes filter returns 31; No Notes returns 4; reset returns 31.
- Detail panel shows the fixture contact `Frankie Calloway` and phone `(555) 820-1642`.
- Timeline renders 80 note cards.
- 390 x 844: no sideways scroll (390 = 390).
- 200% text zoom: no sideways scroll.
- Buttons in the account list have names; 9 controls outside it have none at first paint (F7).

## Not tested

- Real Microsoft sign-in, token refresh and sign-out.
- Saving a note, sending email, exports, print.
- Real Dataverse reads and writes.
- SharePoint panels (hosts blocked in this run).

## Notes on the harness

- The page was served live; only Dataverse, Graph and login calls were stubbed.
- Every other host was blocked, including Power Automate and SharePoint.
- The fixture notes were changed to the app's `Modified On:` / `Modified By:` block format. Before that, the app ignored them and the note filters did not work.

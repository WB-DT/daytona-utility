> Historical round 2 (2026-12-11). See `TEST-REPORT-round3.md` for the current status on 2026-12-15.

# ACT and Manager Console — round 2

- Date: 2026-12-11
- Build: `6.10.26-act44-cache-hardening-1`
- Data: `mock-data.json` (41 ACT accounts, fake names)
- Session: fake MSAL account `Test Rep`; no Microsoft sign-in and no real write

## Result

- 20 Playwright checks pass: 18 ACT and Manager checks, 2 docx checks.
- ACT axe-core: 0 violations, 30 rules passed.
- Manager Console axe-core: 0 violations.
- ACT at 390 × 844: total 41, 30 cards, 30 visible, first card opens, list height 333.56.
- Card eval: 7 of 7 cases pass; no unknown console lines.
- The Manager Console queue, filters, reports, help modal, note save, timeline choice and 390 px layout pass.
- Guide decks and videos were captured again: ACT 29 slides and 114 s; Manager 23 slides and 78 s. The email modal now shows the template image.

## Fixed in this round

| Item | Result |
|---|---|
| F1 fallback | The sales block detects `WorkflowTriggerIsNotEnabled`. It shows a clear queue warning, keeps the update for **Retry Now**, and creates the sales call straight in Dataverse when the rep name is available. The fallback does not set `overriddencreatedon`, and a created record with no readable GUID is not retried. Four tests cover the fallback, the queued-retry state, the user save path and the no-GUID guard. |
| F2 | Added `act-payload:` to `img-src`. The ACT101 payload is now beside the app; all 12 assets match the loader manifest. |
| F3 | Browsing an account is read-only. The automatic missing-note sender is removed. A visible **Send to Masonville** button now sends one note on request. |
| F4 | A boolean `true` intro shows `Yes`; `false` clears the badge. |
| F5/F6 | The list shows 30 of 41 with a scroll indicator. The other 11 load as the list scrolls; no account is silently hidden. |
| F7/F9/F10 | Controls have names; the scored contrast failure is fixed; reduced motion passes. |
| Manager | Help notifications open the help modal. “Add this note to the ACT timeline” now controls the timeline POST. The notification count is in the button name. |
| Accessibility | Account cards open with Enter or Space. The account-list scroll region has keyboard access. |

## Still outside the app

- **F1 sales flow:** the live Power Automate workflow is still disabled. The app now handles that state, but an administrator must enable the flow or point the app at an enabled one for normal queue delivery.
- **Security follow-ups:** external scripts still lack subresource integrity, and the CSP still allows inline script and `unsafe-eval`. These need a separate, tested change.
- **Real services:** real sign-in, token refresh, Dataverse writes, Graph mail and Power Automate were not exercised.

Round 1 evidence remains in `TEST-REPORT.md`, `FIX-ORDER.md` and `DIRECTOR-LOG.md`; this file is the current status.

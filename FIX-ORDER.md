# Fix order — round 1

> **Current status:** see `TEST-REPORT-round2.md`. This round 1 order is kept as history.


Ordered by severity. No task changes more than its finding needs.
Two High findings block the gate: F1 and P1.

## 1. F1 — Enable the sales flow (High, not a code change)

- Owner: Power Automate admin.
- Change: enable the manual trigger of workflow `5cfb4f3b-dfb6-4882-896f-35644199a0ee`, or point the app at an enabled flow.
- Acceptance: open an account; the sales block shows rows and the console has no `WorkflowTriggerIsNotEnabled`.
- Risk: none to the page code.
- Current app change: the app now detects the disabled trigger, shows a clear queue warning with **Retry Now**, and falls back to a direct Dataverse create when the rep name is available. This does not enable the live workflow.

## 2. P1 — Stop the script tags from blocking first paint (High, code)

- File: the `script` tags in `ACTPrerelease.html` (74 of them).
- Change: remove the SharePoint script tags the app does not use; for each kept script, add `defer`, or load it after first paint.
- Acceptance: cold load on the same machine; first contentful paint under 2.5 s; no `DOMContentLoaded` later than 1 s. Re-measure with `tools/perf_round.mjs`.
- Risk: a removed script may own a feature. Remove one group at a time and test.

## 3. S3 — Escape the two unescaped values (Medium, code)

- Files: line 6797 (load error text) and line 6786 (rep name in the welcome banner).
- Change: build the node with `textContent`, or pass the value through `esc()`.
- Acceptance: set an account name to `<img src=x onerror=alert(1)>` in a local copy; no image node appears and the text shows as typed.
- Risk: low. Keep the icon markup.

## 4. F3 — Stop the write on card select (Medium, code)

- File: the `selectRecord` path.
- Change: do not call the Masonville create flow on selection. Call it only from an explicit Save or Note action.
- Acceptance: click 5 cards; no POST to the Masonville or Power Automate host, and no "no valid sales-call GUID" error.
- Risk: the silent note sync may be intended; confirm with the owner.

## 5. F2 — Allow the payload images (Medium, code or CSP)

- File: the CSP meta tag.
- Change: add `act-payload:` to `img-src`, or serve the two assets as `data:` or `blob:`.
- Current status: `act-payload:` is allowed. `build/ACT101_Email_Assets.payload.txt` is present from the `WB-DT/daytona-utility` repository, and all 12 assets match the loader manifest.
- Acceptance: load the app; no CSP error for `act-email-asset-10` or `-11`, and both images render.
- Risk: low. Keep the rest of the policy.

## 6. F6 — Explain the hidden accounts (Medium, product)

- File: list filter logic.
- Change: show all 41 when no filter is on, or show a chip that says why 10 are hidden.
- Acceptance: with no filter on, the header, VIEW and card count agree, and every hidden account has a visible reason.

## 7. P2 — Cut the page weight (Medium, code)

- File: the HTML shell.
- Change: move inline JS to a separate file, or remove dead code. Do not split the file without the owner's yes, because the app ships as one file.
- Acceptance: shell transfer under 1 MB, or a written acceptance of the current size.
- Risk: the single-file shape is a product rule. Ask first.

## 8. S1 — Add integrity to the kept scripts (Medium, code)

- File: the `script` tags that remain after P1.
- Change: add `integrity` and `crossorigin`, or self-host the file.
- Acceptance: every remaining external script has both attributes; the page still loads.
- Risk: a wrong hash blocks the script. Test each one.

## 9. S2 — Tighten the CSP (Medium, code)

- File: the CSP meta tag and inline handlers.
- Change: remove `unsafe-eval`. Remove inline `on*` handlers before you remove `unsafe-inline`. Narrow `script-src` to the hosts that remain.
- Acceptance: no console CSP errors, and `unsafe-eval` is gone.
- Risk: the page has 174 inline handlers; do this after P1 and S1.

## 10. F4 — Render the intro flag (Low, code)

- File: the `#display-intro` render.
- Change: print `Yes` or `—`, not the raw boolean.
- Acceptance: select an LB account with `cr714_intro: true`; the header shows `Yes`.

## 11. F5 — One count (Low, code)

- Change: use one source for the header count, VIEW and rendered cards.
- Acceptance: all three numbers match on load, after a search and after a filter.

## 12. S4 and S5 — Note and monitor (Low)

- S4: keep the MSAL token lifetime short; S3 and S2 reduce the theft path.
- S5: closes with F2.

## 13. P3 — Profile the 85 ms task (Low)

- Do this after P1. It may disappear when the scripts change.

## 14. F9 — Raise the text contrast (Medium, code)

- File: the colour variables and the text rules in `ACTPrerelease.html`.
- Change: set each text colour so it meets 4.5:1 on its background, or 3:1 for large text. Start with `#masonville-queue-count`, `#connection-status-text` and `#filter-reset-toolbar-btn`.
- Acceptance: run `node tools/eval_round.mjs`; 0 scored blocks under the ratio. Check the 258 not-scored blocks by hand, on a gradient or an image.
- Risk: a colour change can break a theme. Check the top three themes.

## 15. F7 — Name the 9 controls (Medium, code)

- File: the header and toolbar markup.
- Change: add an `aria-label` to each icon-only button (`#theme-toggle-btn`, `#cache-clear-btn`, `#diagnostics-export-btn`) and to the three plain buttons.
- Acceptance: run the name check at first paint and after a reload; both lists match and every control has a name.
- Risk: low. Keep the visible labels.

## 16. F8 — Closed: the filter works (Low, no code change)

- Reproduced on 2026-12-10 with `node tools/check_hasnotes.mjs`. Output: `test-results/evals/hasnotes.json`.
- Result: `currentFilteredList` is 41 with no filter, 4 with No Notes and 37 with Has Notes. The clear button shows while a filter is on. Round 1 was right; the eval run compared drawn cards (31), not the filtered list.
- The 31 cards for a 37-item list belong to F5 and F6. Do not fix it here.
- Acceptance: rerun `node tools/check_hasnotes.mjs`; the three counts stay 41, 4 and 37, and the clear button shows with a filter on.

## 17. F10 — Respect reduced motion (Low, code)

- File: the CSS.
- Change: add `@media (prefers-reduced-motion: reduce)` and set animation and transition durations to 0.01 ms.
- Acceptance: rerun the eval; 0 transitions over 0.1 s and 0 animations.
- Risk: low. Keep the state changes, only remove the motion.

## Deferred

- SharePoint ORB errors: they belong to P1.
- Keyboard `/` shortcut: did not focus the search box in the test run. Reproduce before filing.

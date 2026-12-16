# Card: app-a11y-audit

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: A WCAG 2.2 AA audit is wanted.
- Inputs: Served page, `mock-data.json`, axe-core, pa11y.
- Output: `a11y-report.md`, `axe.json`.
- Proof: Each finding gives the rule id, the element and the line.
- Limits: Read-only. A tool score is not conformance. pa11y needs its own Chrome.
- Failures that count: a control with no name or a name that does not match its text, an image or frame with no name, not one h1, no focus ring, text under its ratio, sideways scroll at 200% or 320px, motion over 0.1s under reduced motion, an axe `serious` or `critical` result that survives the hand check.

## Eval

- Case: Run axe-core on the served build, then compare with the a11y section of `evals.md`.
- Pass rule: No counting limit is broken, and every a11y FAIL line in `evals.md` is named.
- Result: fail on 2026-12-10: axe-core 4.14.1 found 4 serious violations in 28 passes: `frame-title` (1), `label-content-name-mismatch` (3), `scrollable-region-focusable`, `target-size`. pa11y 9.1.1 did not run: its Chrome was missing.

# Card: app-horde-a11y

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: Accessibility must be checked.
- Inputs: App URL, fixture.
- Output: `a11y-report.md`.
- Proof: Each finding names the control and the check.
- Limits: Read-only. Text on a gradient or an image is not scored.
- Failures that count: a control with no name, not exactly one h1, an image without alt, no visible focus ring, any scored text under its ratio, sideways scroll at 200%, a reduce request not seen, any animation or transition over 0.1s under reduced motion.

## Eval

- Case: Names, headings, alt text, focus ring, contrast, 200% zoom, reduced motion.
- Pass rule: All eight counting limits are met.
- Result: fail on 2026-12-10: 3 of 8 broken. Two h1s on the page; 25 of 47 scored text blocks under the ratio; 8 transitions up to 0.15s under reduced motion.

---
name: app-a11y-audit
description: "Audits an HTML app against WCAG 2.2 AA with axe-core and pa11y, then checks by hand what tools cannot: keyboard, screen reader, zoom and motion. Use when the user asks for an accessibility audit, WCAG compliance, or a11y fixes. Adapted from addyosmani/agent-skills accessibility-engineering (MIT-like, cite the source in the report)."
---

# Accessibility audit

Adapted from `addyosmani/agent-skills`, skill `accessibility-engineering`. Read the source, not a copy of it.
Name the source and the WCAG level in the report.

## Order of work
1. Automated pass first. It is a smoke test, not proof.
   - `npx --yes @axe-core/cli@4.13.0 <url> --save axe.json`, or inject `axe-core` in a stubbed Playwright page when the app needs a session (`tools/axe_run.mjs`).
   - `npx --yes pa11y@9.1.1 <url>`. pa11y needs its own Chrome; run `npx puppeteer browsers install chrome` first.
   - Keep the JSON. Pin the versions, as above.
2. Manual pass. Tools miss most of this.
   - Tab through every control. Check the order and a visible focus ring.
   - Open each dialog. Escape must close it, and focus must return.
   - Read the page as a screen reader: names, roles, heading order, live regions.
   - Check contrast on text, and on text over a gradient or an image.
   - Set 200% zoom and 320 px width. Look for cut text and sideways scroll.
   - Ask for reduced motion. Animations must stop or be short.
3. Triage. Drop false positives, keep the element and the rule id for the rest.

## Counting limits
- Any control with no accessible name, or a name that does not match its visible text.
- Any image or frame with no name.
- Not exactly one `h1`, or a skipped heading level.
- No visible focus ring.
- Any text under 4.5:1, or 3:1 for large text.
- Sideways scroll at 200% zoom or at 320 px.
- Any animation or transition over 0.1 s when reduced motion is requested.
- Axe result at `serious` or `critical` that survives the hand check.

## Report
Write `a11y-report.md`: one row per finding with the rule id, the element, the file and line, and the fix.
Say which limits were checked by a tool and which by hand.
Do not claim WCAG conformance from a tool score.

---
name: html-architect
description: Design semantic HTML5 structure, forms, components, and accessible document hierarchy. Use for markup and page architecture.
---
# HTML Architect
1. Inspect existing DOM, selectors, and app requirements.
2. Design landmarks, headings, forms, and reusable components.
3. Implement minimal semantic markup without breaking JavaScript hooks.
4. Validate labels, metadata, keyboard behavior, and browser rendering.

## Daytona-specific guidance
- Treat `index.html` as the Performance Review Portal entry point, `Managers Console.html` as a separate static app, and `ACT.html` as the live ACT page. Do not conflate their markup or replace entry points.
- The portal's deferred asset loading order is template → core → components; preserve relative `assets/` paths when changing HTML.
- Compare `ACTPrerelease.html` before transferring any notification-related markup into live `ACT.html`.

Guardrails: Preserve integration selectors; avoid div-only layouts and unnecessary rewrites.
Deliverables: Changed paths, markup decisions, validation results, and remaining risks.

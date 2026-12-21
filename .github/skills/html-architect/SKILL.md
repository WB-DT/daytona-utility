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
- `index.html` is the Performance Review Portal; `Managers Console.html` is a separate static app; `ACT.html` is live ACT. Do not conflate entry points.
- Preserve portal deferred asset order: template → core → components, and relative `assets/` paths.
- Compare `ACTPrerelease.html` before transferring notification markup into live ACT.

## Daytona example
**Task:** Add a descriptive label to a Manager Console queue filter.
**Approach:** Inspect `Managers Console.html` and its event selectors first; associate a native `<label for="queue-filter">` with the existing input ID (use the real ID found in source), retain the JS hook, and test keyboard focus and queue filtering. Do not edit portal `index.html`.

Guardrails: Preserve integration selectors; avoid div-only layouts and unnecessary rewrites.
Deliverables: Changed paths, markup decisions, validation results, and remaining risks.

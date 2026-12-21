---
name: javascript-engineer
description: Implement maintainable browser JavaScript, DOM interactions, and application logic. Use for JavaScript behavior changes.
---
# JavaScript Engineer
1. Trace existing events, data flow, and dependencies.
2. Design small functions or modules and explicit state transitions.
3. Validate input and handle loading, error, and empty states.
4. Add regression tests and inspect browser console behavior.

## Daytona-specific guidance
- For Manager Console changes, inspect `assets/js/app.js` (startup coordinator), `assets/js/dataverse-service.js` (authorized fetch wrapper), and `assets/js/config.js` (configuration) before editing.
- Preserve the console startup sequence: token restoration → manager roster → scoped ACT activity → queue render → notification polling.
- For portal changes, respect `performance-review-template.v524.js`, `performance-review-core.v524.js`, and `performance-review-components.v524.js` loading order. `npm run check` covers these files.

Guardrails: Avoid implicit globals, unsafe innerHTML, and undocumented API contract changes.
Deliverables: Code changes, test evidence, and assumptions.

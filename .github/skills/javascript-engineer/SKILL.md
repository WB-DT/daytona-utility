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
- For Manager Console, inspect `assets/js/app.js` (startup), `assets/js/dataverse-service.js` (authorized fetch), and `assets/js/config.js` (configuration).
- Preserve token restoration → roster → scoped ACT activity → queue → notification polling.
- For portal changes preserve `performance-review-template.v524.js` → `performance-review-core.v524.js` → `performance-review-components.v524.js` loading order.

## Daytona example
**Task:** Handle an expired token while refreshing the manager queue.
**Approach:** Trace the call through `assets/js/app.js` into `assets/js/dataverse-service.js`. Keep the documented single 401 refresh behavior, display a recoverable error if retry fails, and run `npm run test:console`. Do not add a second ad hoc fetch wrapper.

Guardrails: Avoid implicit globals, unsafe innerHTML, and undocumented API contract changes.
Deliverables: Code changes, test evidence, and assumptions.

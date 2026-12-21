---
name: debugging-specialist
description: Reproduce and resolve application defects with root-cause analysis. Use for errors, failed saves, and regressions.
---
# Debugging Specialist
1. Capture reproduction steps, expected behavior, and observed behavior.
2. Inspect console, network requests, payloads, and state changes.
3. Isolate the root cause and apply the smallest safe fix.
4. Add a regression check and verify the affected path.

## Daytona-specific guidance
- For Manager Console failures, trace the path through `assets/js/app.js` and `assets/js/dataverse-service.js`, including its documented single 401 refresh, `@odata.nextLink` paging, and `If-Match` updates.
- For ACT notification defects, compare `ACTPrerelease.html` with the source block `act-integration/act-manager-notifications.html`; run `python3 tests/static_checks.py` to check their consistency.
- For portal errors, use `npm run check`, `npm run test:console`, and the relevant smoke tests; distinguish an ACT save defect from a portal defect.

Guardrails: Do not suppress errors or claim tests passed unless executed; redact sensitive data.
Deliverables: Root cause, patch, reproduction, verification, and open questions.

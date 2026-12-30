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
- Manager Console: trace `assets/js/app.js` and `assets/js/dataverse-service.js`, including 401 refresh, `@odata.nextLink`, and `If-Match`.
- ACT prerelease: compare `ACTPrerelease.html` and `act-integration/act-manager-notifications.html`; run `python3 tests/static_checks.py`.
- Portal: run applicable npm checks; identify which standalone app actually fails.

## Daytona example
**Task:** A manager note save fails but the queue still loads.
**Approach:** Reproduce in `Managers Console.html`, inspect sanitized request status and `If-Match` handling for the `cr714_managernotes` update, compare the Dataverse service path, then write a regression case for conflict/error feedback. Do not assume the ACT Catalog Request flow is involved.

Guardrails: Do not suppress errors or claim tests passed unless executed; redact sensitive data.
Deliverables: Root cause, patch, reproduction, verification, and open questions.

---
name: workflow-automation
description: Model event-driven integrations, Power Automate flows, and payload routing. Use for ACT, Catalog Requests, and note saves.
---
# Workflow Automation
1. Trace trigger, event type, destination, and response handling.
2. Document exact input fields, correlation IDs, and routing conditions.
3. Design idempotency, retries, validation, and failure visibility.
4. Test Catalog Request and normal note-save routes independently with sanitized fixtures.

## Daytona-specific guidance
- For ACT help requests, inspect `ACTPrerelease.html` and `act-integration/act-manager-notifications.html`; the documented prerelease flow writes `cr714_actnotifications` with type `Help Request Created` for the assigned manager.
- For manager replies and resolutions, inspect `Managers Console.html`, `assets/js/app.js`, and `assets/js/dataverse-service.js`; responses use the same notification issue thread.
- For Catalog Request and normal note-save routes, derive payload field names and Power Automate/Masonville destinations from actual implementation or sanitized captures. Do not confuse these routes with the manager notification feature.
- Run `python3 tests/static_checks.py` after notification bridge edits.

Guardrails: Do not guess production flow URLs or schemas; never expose webhook secrets.
Deliverables: Route map, verified payload examples, tests, and unknowns.

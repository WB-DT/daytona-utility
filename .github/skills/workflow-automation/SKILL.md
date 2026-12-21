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
- ACT prerelease help requests write `cr714_actnotifications` type `Help Request Created` for the assigned manager, per README.
- Manager replies and resolutions use the same notification issue thread; inspect console and Dataverse service.
- Keep Catalog Request, normal note save, and manager notification routes distinct. Verify real Power Automate/Masonville contracts before implementation.
- Run `python3 tests/static_checks.py` after notification bridge edits.

## Daytona example
**Task:** Investigate a Catalog Request that creates a link but does not save a note.
**Approach:** Trace the two ACT actions independently from click handler to sanitized payload, destination, response, and user feedback. Record only verified field names and URL components; test with mocked endpoints and do not replay a production request. Separately verify that manager notifications are unrelated unless source proves otherwise.

Guardrails: Do not guess production flow URLs or schemas; never expose webhook secrets.
Deliverables: Route map, verified payload examples, tests, and unknowns.

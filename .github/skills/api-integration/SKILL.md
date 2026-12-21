---
name: api-integration
description: Integrate REST endpoints and JSON request/response contracts safely. Use for API calls, payloads, and webhooks.
---
# API Integration
1. Verify real endpoint, method, authentication, and field schema.
2. Document request and response examples with sanitized values.
3. Implement validation, serialization, timeouts, and non-2xx handling.
4. Test success, failure, retry, and duplicate-submission scenarios.

## Daytona-specific guidance
- Manager Console API calls use `assets/js/dataverse-service.js`; preserve its one-401-refresh, `@odata.nextLink`, and `If-Match` behavior.
- Distinguish `cr714_dt_act_fctbls`, `cr714_managernotes`, and `cr714_actnotifications` operations.
- Derive ACT Catalog Request and normal note-save schemas from actual source or sanitized captures; do not invent Masonville link parameters.

## Daytona example
**Task:** Compare Catalog Request and normal note-save submissions.
**Approach:** Locate both ACT event handlers and capture sanitized `{method, destinationType, fieldNames, responseStatus}` for each. Create two separate contract fixtures only after verification. Test missing fields and failed responses without posting to production flows.

Guardrails: Never invent endpoints; keep credentials server-side.
Deliverables: Contract, changed code, tests, and unresolved fields.

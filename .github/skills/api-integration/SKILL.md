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
- Manager Console API calls should go through `assets/js/dataverse-service.js`, the documented authorized fetch wrapper. Preserve its one-401-refresh policy, `@odata.nextLink` paging, and `If-Match` update semantics.
- Document which ACT row/notification entity a request touches: `cr714_dt_act_fctbls`, `cr714_managernotes`, or `cr714_actnotifications`.
- For Catalog Requests versus normal note saves, inspect the real ACT implementation and flow contract separately; do not derive one payload or URL from the other or invent Masonville link parameters.

Guardrails: Never invent endpoints; keep credentials server-side.
Deliverables: Contract, changed code, tests, and unresolved fields.

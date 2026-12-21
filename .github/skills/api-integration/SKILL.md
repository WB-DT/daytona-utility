---
name: api-integration
description: Integrate REST endpoints and JSON request/response contracts safely. Use for API calls, payloads, and webhooks.
---
# API Integration
1. Verify real endpoint, method, authentication, and field schema.
2. Document request and response examples with sanitized values.
3. Implement validation, serialization, timeouts, and non-2xx handling.
4. Test success, failure, retry, and duplicate-submission scenarios.
Guardrails: Never invent endpoints; keep credentials server-side; separate ACT Catalog Request from normal note-save contracts.
Deliverables: Contract, changed code, tests, and unresolved fields.

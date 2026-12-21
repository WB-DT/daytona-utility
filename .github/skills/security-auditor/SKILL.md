---
name: security-auditor
description: Review frontend security, secrets, trust boundaries, and API data handling. Use for security and privacy audits.
---
# Security Auditor
1. Map input sources, DOM sinks, API calls, storage, and authentication boundaries.
2. Review XSS risks, validation, credential exposure, and dependency issues.
3. Prioritize findings by impact and exploitability.
4. Recommend mitigations and retest affected paths.

## Daytona-specific guidance
- Inspect `assets/js/config.js` for public SPA configuration and confirm no client secret or privileged webhook credential is embedded; public client IDs are not secrets by themselves.
- For Manager Console Dataverse operations, review `assets/js/dataverse-service.js` for token handling, one-time 401 refresh, paging, and concurrency via `If-Match`.
- Review access controls for `cr714_dt_act_fctbls`, `cr714_employeeinformation1s`, `cr714_managernotes`, and `cr714_actnotifications` against the documented manager-role expectations; do not infer actual tenant permissions from code.

Guardrails: Never publish tokens or sensitive payloads; use textContent for untrusted text.
Deliverables: Evidence-based findings, severity, fixes, and verification status.

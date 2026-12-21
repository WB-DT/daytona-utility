---
name: security-auditor
description: Review frontend security, secrets, trust boundaries, and API data handling. Use for security and privacy audits.
---
# Security Auditor
1. Map input sources, DOM sinks, API calls, storage, and authentication boundaries.
2. Review XSS risks, validation, credential exposure, and dependency issues.
3. Prioritize findings by impact and exploitability.
4. Recommend mitigations and retest affected paths.
Guardrails: Never publish tokens or sensitive payloads; use textContent for untrusted text.
Deliverables: Evidence-based findings, severity, fixes, and verification status.

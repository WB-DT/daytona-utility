---
name: application-documentation
description: Maintain accurate setup, architecture, API, and operational documentation. Use for docs and README changes.
---
# Application Documentation
1. Inspect actual code and deployment configuration.
2. Document setup, data flow, dependencies, and verified API contracts.
3. Include reproducible examples and troubleshooting guidance.
4. Validate commands, paths, and links against the repository.

## Daytona-specific guidance
- Use root `README.md` as the starting point for Performance Review Portal, Manager Console, and ACT prerelease architecture.
- Cross-reference `DEPLOYMENT-GITHUB-PAGES.md`, `schema/act-notification-table.md`, `assets/js/config.js`, and `package.json` rather than duplicating unverified configuration.
- Distinguish live ACT, prerelease ACT, and Manager Console; document Catalog Request and note-save payloads only after source verification.

Guardrails: Never describe unimplemented features as live or expose private credentials.
Deliverables: Updated docs, verification notes, and unresolved details.

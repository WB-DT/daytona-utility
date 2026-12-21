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
- Use root `README.md` for portal, Manager Console, and ACT prerelease architecture.
- Cross-reference `DEPLOYMENT-GITHUB-PAGES.md`, `schema/act-notification-table.md`, `assets/js/config.js`, and `package.json`.
- Keep live ACT, prerelease ACT, and Manager Console clearly distinct.

## Daytona example
**Task:** Document the Manager Console notification flow.
**Approach:** Trace `assets/js/app.js` startup, `assets/js/dataverse-service.js` reads/writes, and `cr714_actnotifications` schema; document 15s visible / 60s hidden polling as described in README, and label environment-specific permissions as prerequisites rather than verified facts.

Guardrails: Never describe unimplemented features as live or expose private credentials.
Deliverables: Updated docs, verification notes, and unresolved details.

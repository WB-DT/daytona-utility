---
name: application-state-manager
description: Design predictable UI state transitions and persistence boundaries. Use for state management.
---
# Application State Manager
1. Identify authoritative state sources and derived values.
2. Define events, transitions, and state invariants.
3. Implement deterministic updates and view synchronization.
4. Test reload, concurrency, failures, and stale data.

## Daytona-specific guidance
- In Manager Console, trace startup state through `assets/js/app.js`: token restoration, manager roster, scoped ACT activity, queue rendering, and polling.
- Notifications use `cr714_actnotifications`; distinguish unread/read state, toast visibility, and issue-thread resolution from persisted Dataverse state.
- Keep ACT prerelease polling behavior (20s visible / 90s hidden per README) separate from Manager Console polling (15s / 60s).

Guardrails: Avoid duplicated sources of truth and hidden mutations.
Deliverables: State schema, transition tests, and edge cases.

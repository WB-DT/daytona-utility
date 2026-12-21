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
- Manager Console startup state follows token restoration → manager roster → ACT activity → queue → polling.
- `cr714_actnotifications` is authoritative for notifications; distinguish read state, toast visibility, and issue resolution.
- ACT prerelease polls 20s visible / 90s hidden; Manager Console polls 15s / 60s.

## Daytona example
**Task:** Prevent duplicate notification toasts after tab visibility changes.
**Approach:** Define notification identity and last-seen state from verified `cr714_actnotifications` fields, model transitions for visible/hidden polling, and test that an unread item remains in the drawer while duplicate toasts are suppressed. Do not fabricate a persisted status field.

Guardrails: Avoid duplicated sources of truth and hidden mutations.
Deliverables: State schema, transition tests, and edge cases.

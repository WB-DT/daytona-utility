---
name: data-management
description: Manage browser data models, persistence, migrations, and synchronization. Use for localStorage, IndexedDB, and schemas.
---
# Data Management
1. Inventory data shapes, ownership, and retention requirements.
2. Select persistence appropriate to volume and sensitivity.
3. Design schema versioning, migrations, and corruption recovery.
4. Test reload, quota, synchronization, and deletion behavior.

## Daytona-specific guidance
- Manager Console reads ACT activity from `cr714_dt_act_fctbls`, stores manager notes in `cr714_managernotes` on ACT rows, and tracks responses/resolutions in `cr714_actnotifications` issue threads, per `README.md`.
- Preserve server-side Dataverse as the authoritative source; do not silently replace it with browser storage.
- For notification schema changes, review `schema/act-notification-table.md` and keep `features.notifications` disabled until the table exists in the target environment.

Guardrails: Do not store secrets in localStorage; minimize personal data.
Deliverables: Schema, migration plan, validation, and recovery notes.

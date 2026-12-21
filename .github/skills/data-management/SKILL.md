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
- Manager Console uses `cr714_dt_act_fctbls` for ACT activity, `cr714_managernotes` for manager notes, and `cr714_actnotifications` for notification issue threads, per README.
- Dataverse remains authoritative; do not replace it with browser storage.
- Review `schema/act-notification-table.md` and keep `features.notifications` off until the table exists.

## Daytona example
**Task:** Add a read/unread filter to Manager Console notifications.
**Approach:** Identify the existing persisted notification read field in `cr714_actnotifications`, derive the filtered view without duplicating server truth, and test that a reload reflects Dataverse state. Do not invent a new localStorage read flag.

Guardrails: Do not store secrets in localStorage; minimize personal data.
Deliverables: Schema, migration plan, validation, and recovery notes.

# Performance Review Portal v524

Deploy the complete folder. Open `index.html`; preserve the `assets` directory and relative paths. Deferred loading order is template, core, components.

## ACT Manager Console (`Managers Console.html`)

The manager console is a separate, dependency-free static app served from `Managers Console.html` (the portal is `index.html`), with its assets in `assets/` and deferred modules in `modules/`.

- `assets/js/app.js` is the single startup coordinator: restore/silent Microsoft token → resolve manager roster → load scoped ACT activity → render queue → notification polling.
- `assets/js/dataverse-service.js` is the only authorized fetch wrapper (one 401 refresh, paging via `@odata.nextLink`, `If-Match` on updates).
- Account data comes from the same `cr714_dt_act_fctbls` rows ACT reads; manager notes write `cr714_managernotes` on the ACT row, and manager responses/resolutions use the `cr714_actnotifications` issue thread.
- Notifications poll every 15s (visible) / 60s (hidden) and raise a toast with an Open action; the drawer keeps unread items until marked read.
- Reporting, administration and exports live in `modules/` and are not part of startup.

Configuration is in `assets/js/config.js` (client ID, authority, Dataverse base URL, entity/field names, feature flags). Before deploying:

1. Add the deployed page URL as a single-page application redirect URI on the Entra app registration.
2. Confirm the manager role can read `cr714_dt_act_fctbls` and `cr714_employeeinformation1s` and update `cr714_managernotes`.
3. Create the notification table from `schema/act-notification-table.md`; keep `features.notifications` false until it exists.

Checks: `python3 tests/static_checks.py`, `npm run test:console` (stubbed auth/Dataverse), and the portal suite `npm run test:smoke`.

## ACT prerelease lane (`ACTPrerelease.html`)

`ACTPrerelease.html` is the current `ACT.html` build plus the Manager Console notification bridge, so it can be
tested before the live ACT page changes:

- A representative's help request writes a `cr714_actnotifications` row (`cr714_type` Help Request Created,
  recipient = the assigned manager) with the same issue-thread fields the console writes back.
- ACT polls that table for unread rows addressed to the signed-in representative and raises an actionable toast
  (Open account marks the row read) every 20s visible / 90s hidden.
- The block is inlined from `act-integration/act-manager-notifications.html`; `tests/static_checks.py` asserts the
  inlined copy still matches that source file.
- `ACT.html` is unchanged and the console's ACT link still points at `ACT.html` until the prerelease is signed off.

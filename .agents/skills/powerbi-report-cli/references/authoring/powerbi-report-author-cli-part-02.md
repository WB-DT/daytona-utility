# `powerbi-report-author` CLI Reference - Part 2

## Contents

- [Fallback: the `powerbi-desktop` bridge CLI](#fallback-the-powerbi-desktop-bridge-cli)

Continuation of `powerbi-report-author-cli.md`. Open directly from skill reference index.

## Fallback: the `powerbi-desktop` bridge CLI

2 CLIs drive Desktop; names easily confused:

| | Package | Command | Role |
|---|---|---|---|
| Primary | `@microsoft/powerbi-report-authoring-cli` | `powerbi-report-author` | `preview --host desktop` — every Desktop operation |
| Direct | `@microsoft/powerbi-desktop-bridge-cli` | `powerbi-desktop` | direct Desktop Bridge automation |

Bridge ≠ legacy: `powerbi-report-author` depends on it; every Desktop preview op runs through it. Difference = level: `preview --host desktop` = authored, guard-railed surface; `powerbi-desktop` = same bridge raw. Choosing → `powerbi-report-author`.

This section = **only** skill guidance allowed to use `powerbi-desktop` directly. Use only when `powerbi-report-author preview` cannot complete task at all: capability no preview host exposes, or bridge-level `status`/`manifest` detail needed to understand Desktop. NOT such a case: terminally failed preview command (terminal, not licence to switch surfaces); several windows w/ same report (`preview` reports `details.candidatePids` for user to resolve).

State which preview command fell short + why; return to `powerbi-report-author preview` for everything else. Do not install or use as primary path.

Install only when fallback needed:

```bash
npm install -g @microsoft/powerbi-desktop-bridge-cli@latest
powerbi-desktop --version
```

Bridge commands — read-only diagnostics first; mutating forms below documented for recognition only, not to work around preview failure:

```bash
powerbi-desktop status
powerbi-desktop status --pid <pid>
powerbi-desktop manifest --pid <pid>
powerbi-desktop open "<path.pbip>"
powerbi-desktop reload --pid <pid>
powerbi-desktop screenshot <page-id> --pid <pid> --output "<validation-screenshot-dir>\page.png"
powerbi-desktop screenshot-all --pid <pid> --output-dir "<validation-screenshot-dir>"
```

Unsaved-changes gate never needs bridge. Run `powerbi-report-author preview <folder> --host <desktop|service> [service
binding] --status` before selected-host open/attach or reload. Desktop status must report `details.hasUnsavedChanges` = explicit boolean `false` before either op; service status has no unsaved-state field → its availability result controls op. Structured `HOST_UNAVAILABLE` permits open/attach (no matching live instance → no unsaved changes); terminal for reload. Explicit boolean `true` blocks automatic open/reload on any host. Never run this preflight before screenshot. Full rule: preview.md (see `preview.md`). Do not use `powerbi-desktop reload --pid` or `screenshot --pid` to work around preview failure or gate.

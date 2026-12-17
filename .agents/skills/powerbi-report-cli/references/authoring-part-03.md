# powerbi-report-cli authoring mode -- Power BI Report Authoring (PBIR/PBIP) - Part 3

## Contents

- [Authoring Metadata & Validation CLI](#authoring-metadata--validation-cli)
  - [Validation result handling](#validation-result-handling)
- [Visual Capability Guardrails](#visual-capability-guardrails)
  - [Prefer modern visual types](#prefer-modern-visual-types)
  - [Instance Selectors](#instance-selectors)
  - [Custom visuals (AppSource / organizational / private `.pbiviz`)](#custom-visuals-appsource--organizational--private-pbiviz)
- [Edit → Validate → Preview → Review](#edit--validate--preview--review)
  - [Mandatory Screenshot Review](#mandatory-screenshot-review)
- [Validation](#validation)


Continuation of `authoring.md`. Open directly from skill reference index.

## Authoring Metadata & Validation CLI

`powerbi-report-author` = source of truth (not examples/memory) for visual
types, roles, formatting objects, props, enums, selectors, expression/value
encodings, validation.

| Command | Purpose | When to use |
|---------|---------|-------------|
| `catalog list` | List all built-in visual types (+ deprecated entries) | Choosing visual type |
| `catalog describe <type>` | Roles, formatting keys, cardinality | Before creating/editing visual |
| `formatting list-objects <type>` | Valid `objects.*` keys + VCO keys; flags objects needing id selectors | Before applying formatting |
| `formatting describe-object <type> <object>` | Prop names, types, enum values, descriptions; `_selectorHint` when id selector required | Exact prop names + allowed values |
| `formatting describe-property <type> <object> <prop>` | Focused single-prop lookup | Object known, want one prop |
| `formatting search <type> <regex>` | Regex search across all formatting objects + VCOs | **When you don't know which object a property belongs to** |
| `formatting list-vcos` | Enumerate shared visualContainerObjects | Auditing chrome/container formatting surface |
| `scaffold <output-dir> --name <ReportName>` | Minimal valid PBIP shell; fetches latest `$schema` versions from public mirror (`--offline` uses pinned) | **Creating a brand-new report** — see **Greenfield: creating a brand-new report** in `authoring-part-02.md` |
| `pack <folder> [--mode update\|create] [--display-name <name>] [--description <text>] [--raw]` | Serialize PBIR `.Report` folder → Fabric report-definition payload; deep semantics in CLI reference (see `authoring/powerbi-report-author-cli.md`) | Local→Fabric transport; switch to management mode (see `management.md`), not authoring |
| `unpack <folder> [--input <file>] [--force]` | Rebuild PBIR `.Report` folder from Fabric `getDefinition` response; no-clobber default, `--force` opt-in; details in CLI reference (see `authoring/powerbi-report-author-cli.md`) | Fabric→local transport; switch to management mode (see `management.md`), not authoring |
| `validate <path>` | Full validation of `.pbip` or `.Report` dir: JSON Schema, structure, IDs, formatting props, enum values, nesting, layout bounds, theme | **After every batch of changes** |
| `preview <folder> --host desktop\|service [options]` | Rendered inspection via supported host | After validation for rendered-output changes |
| `preview-* <path> [--with-derived]` | Read-only PBIR inspection: `preview-visuals`, `preview-pages`, `preview-filters`, `preview-themes` | Auditing report content w/o rendering |

More commands: `powerbi-report-author-cli.md` (see `authoring/powerbi-report-author-cli.md`).

### Validation result handling

`powerbi-report-author validate <path-to-.Report-dir>` per logical batch.

- `failed` / non-zero exit: fix all errors before preview (host may
  reject/misrender).
- `succeededWithWarnings`: review first. Unknown visual types/theme visual keys
  usually = typo unless intentional custom `.pbiviz`.
- Diagnostics give file + JSON paths → jump to broken node.
- Large output: `--pretty` readable, `--out <file>` to file.

## Visual Capability Guardrails

Always confirm exact roles, objects, props, enums, selectors w/
`powerbi-report-author` before editing.

### Prefer modern visual types

Never create legacy types. Repairing legacy visual → migrate to modern type,
rebuild roles/formatting from CLI metadata.

| Do not create | Use instead |
|---|---|
| `card` | `cardVisual` |
| `multiRowCard` | `cardVisual` — multi-value `cardVisual` (multiple projections in `Data`) for multiple KPIs |
| `table` | `tableEx` |
| `matrix` | `pivotTable` |
| `map`, `filledMap` | `azureMap` |

### Instance Selectors

Some formatting objects need `{ id: ... }` selectors. Run `formatting
list-objects` + `formatting describe-object`; follow `_selectorHint` +
dual-entry pattern in `references/authoring/formatting.md`.

### Custom visuals (AppSource / organizational / private `.pbiviz`)

Not in CLI catalog; each kind registers differently in `report.json`.
`references/authoring/custom-visuals.md` (see `authoring/custom-visuals.md`):
3 kinds, GUID discovery, registration JSON, binding, Desktop verification.

## Edit → Validate → Preview → Review

Mandatory loop for every rendered-output change (accept or explicitly discard at end):

```text
1. Edit PBIR files
2. Validate             -> errors? fix and return to 1
3. Load latest PBIR     -> follow the selected host's open/reload routing flow
4. Screenshot/review    -> capture every affected page; issues? return to 1
5. If host is service   -> after review passes, open/attach visibly
6. Accept               -> commit locally only after approval
7. Publish              -> only after explicit remote-write approval
8. Close headless host  -> leave the final visible service preview open
```

**Rules:**

- Edit-review: validate `.Report` dir before preview. Don't prepend validation
  to an explicit single Desktop attach/reload/screenshot request.
- Rendered inspection only via `powerbi-report-author preview` + explicit
  `--host desktop|service`.
- Never stop after structural validation or open/reload; capture + review every
  affected page before completion.
- All service screenshots pass → auto-display same report in visible service
  preview (part of workflow, no separate request): status w/o `--headless`,
  then open/attach w/o `--headless` if status permits; keep folder, `--group`,
  `--dataset`. No screenshot rerun just to display. Desktop: skip; unchanged.
- Load + screenshot = separate invocations; never `--reload` + `--screenshot`
  together (30-second command timeout).
- Derive `--host` + args from request, conversation, report context. Desktop +
  op already selected → run now under Critical Notes protocol.
- Service needs both `--group <workspace-guid>` + `--dataset <semantic-model-guid>`;
  never infer either tenant-scoped ID.
- Plain Desktop preview = open/attach, resolved from `<folder>`; never closes
  user's Desktop. Instance holds report → attach + re-read PBIR into window.
  Internal layout sync ≠ agent-requested `--reload`.
- `--headless` for agent-mode service preview. Service reload + screenshot =
  separate ops; screenshot doesn't re-read PBIR.
- Keep service instance mode on reload/screenshot: headless instance →
  `--headless` (e.g. `--headless --reload`). Reload → `HOST_UNAVAILABLE` →
  report no matching instance; never claim success or silently open new one.
- Before first mandatory capture: screenshot artifact + cleanup lifecycle in
  `references/authoring/preview.md`. Supplied location by intent:
  save/export/keep/retain = retained output, never temp parent or cleanup
  target; only explicit temp-validation location replaces Local Application
  Data parent. Don't ask for location/permission for default. Risky
  user-supplied paths → lifecycle warning + explicit confirmation. One
  workflow-owned temp child across review iterations; delete only it after
  workflow.
- Structured selected-host response = truth for availability + errors; never
  change requested host or op.
- Desktop screenshot: `--screenshot <path>` + optional `--page <id>`,
  `--all-pages`, `--scale <1-3>`; never `--pid`, never reloads PBIR → fresh
  on-disk edits need separately requested `--reload` first. Service: same
  options; PNG for default/`--page <id>`, directory for `--all-pages`.
- Service preview renders local edited PBIR against published model's live
  data; no report ID; doesn't publish or persist edits.
- Desktop availability/capabilities depend on CLI, bridge, Desktop build, live
  instance; preview response = truth; never bypass w/ direct host CLI.
  Local commit approval ≠ publish approval. Never publish/overwrite remote
  until user explicitly permits; unclear or unsure → keep local. Discard only
  on explicit request.
- Desktop command shapes (all w/ `--host desktop`, instance from `<folder>`,
  never `--pid`): attach/open = no op flag (never `--reload`); report reload =
  only `--reload`; report+model = only `--reload-with-model`; screenshot =
  `--screenshot <path>` (path = its value, never positional) + only requested
  page/all-pages/scale.
- Direct routing: service `--close` only on explicit request. Full workflow:
  after final service review, leave visible preview open; headless validation
  instance may close when no more iteration. Never close user's Desktop.

**Preview commands:**

| Command | Purpose |
|---|---|
| `powerbi-report-author preview <folder> --host desktop` | Open/attach Desktop preview resolved from report folder; no lifecycle flag |
| `powerbi-report-author preview <folder> --host desktop --status` | Inspect Desktop instance resolved from report folder |
| `powerbi-report-author preview <folder> --host desktop --reload` | Reload edited PBIR into Desktop instance resolved from report folder |
| `powerbi-report-author preview <folder> --host desktop --reload-with-model` | Load edited PBIR + TMDL into Desktop; then semantic-model workflow processes live model before screenshot validation |
| `powerbi-report-author preview <folder> --host desktop --screenshot "<validation-screenshot-dir>\<name>.png"` | Capture one Desktop page |
| `powerbi-report-author preview <folder> --host desktop --screenshot "<validation-screenshot-dir>" --all-pages` | Capture all Desktop pages |
| `powerbi-report-author preview <folder> --host service --group <workspace-guid> --dataset <semantic-model-guid> [--headless]` | Open service preview for local layout + live semantic model |
| `powerbi-report-author preview <folder> --host service --group <workspace-guid> --dataset <semantic-model-guid> --status` | Inspect service preview instance |
| `powerbi-report-author preview <folder> --host service --group <workspace-guid> --dataset <semantic-model-guid> [--headless] --reload` | Reload edited PBIR into live service instance; preserve its mode |
| `powerbi-report-author preview <folder> --host service --group <workspace-guid> --dataset <semantic-model-guid> --screenshot "<validation-screenshot-dir>\<name>.png" [--page <id>] [--scale <1-3>] [--headless]` | Capture default or selected service page; match existing instance mode |
| `powerbi-report-author preview <folder> --host service --group <workspace-guid> --dataset <semantic-model-guid> --screenshot "<validation-screenshot-dir>" --all-pages [--scale <1-3>] [--headless]` | Capture all service pages into directory |
| `powerbi-report-author preview <folder> --host service --group <workspace-guid> --dataset <semantic-model-guid> --close` | Close service preview |

`preview.md` (see `authoring/preview.md`): args, instance lifecycle, required
`Calculate` / targeted Import `Full` / storage-mode-specific model-processing
decision, troubleshooting.

**Critical Notes** Desktop protocol overrides all references; never open
troubleshooting reference after selected Desktop command fails.

### Mandatory Screenshot Review

Every rendered-output edit: capture affected pages (report-wide → all) +
independent review before completion. Read
`screenshot-review.md` (see `authoring/screenshot-review.md`): layout, data
rendering, formatting/theme, slicers, common failure modes; fix PBIR, loop
until clean.

---

## Validation

`<path>`: prefer `.Report` dir; also `.pbip` file or project root w/ single
`.Report`. Errors block preview; warnings → fix unless clear reason not to
(see §Validation result handling).

Schema pass ≠ terminal: always continue → load, capture affected pages,
review. Screenshot validation can't run → report schema passed, screenshot
blocked; task not complete.

Validator = offline preflight (structure, JSON/schema, cross-file refs,
IDs/names, visual types, role bindings, filters, formatting
objects/props/enums/selectors, VCOs, theme registration, layout bounds, known
Desktop/rendering failure patterns). Doesn't replace preview + screenshot
review.

---

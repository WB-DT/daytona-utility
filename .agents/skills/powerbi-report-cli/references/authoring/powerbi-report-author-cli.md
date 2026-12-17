# `powerbi-report-author` CLI Reference

## Contents

- [Command catalog](#command-catalog)
- [Rendering preview vs PBIR inspection commands](#rendering-preview-vs-pbir-inspection-commands)
- [Validation result handling](#validation-result-handling)
- [Preview result handling](#preview-result-handling)
  - [Screenshot options](#screenshot-options)


Use when root command table not enough. CLI = source of truth for visual roles, formatting objects, prop names, enum vals, selectors, expr/value encodings, PBIR validation.

## Command catalog

| Command | Purpose | When to use |
|---|---|---|
| `--help` / `<command> --help` | Syntax + flags | Before unfamiliar non-preview command or before preview host/op selected; never before explicit Desktop op |
| `catalog list` | All built-in visual types + deprecated entries | Choosing visual type |
| `catalog describe <type>` | Roles, formatting keys, cardinality | Before creating/editing visual |
| `formatting list-objects <type>` | Valid `objects.*` + VCO keys; flags objects needing id selectors | Before applying formatting |
| `formatting describe-object <type> <object>` | Prop names, types, enums, descriptions; `_selectorHint` when id selector req | Exact prop names + allowed vals |
| `formatting describe-property <type> <object> <prop>` | Single-prop lookup | Object known, want one prop |
| `formatting search <type> <regex>` | Regex across formatting objects + VCOs | Owning object unknown |
| `formatting list-vcos` | Shared visualContainerObjects | Auditing container formatting surface |
| `formatting effective-properties <type>` | Flat visual objects + shared VCOs | One-shot snapshot of all formatting surfaces |
| `expr encode --kind <t> <v> [percent]` | Correct PBIR value encoding | Writing formatting vals |
| `expr decode '<json>'` | PBIR expr → plain val | Inspecting existing vals |
| `theme encode --kind <t> <v>` | Plain-JSON val for theme file | Editing theme JSON |
| `theme shade-color <hex> <percent>` | ThemeDataColor shadeColor adjustment | Previewing tinted/shaded theme colors |
| `text measure "<label>" [--font <name>] [--size <pt>] [--px] [--bold] [--italic] [--weight <kw>] [--icon] [--hpad <px>] [--margin <frac>] [--font-file <path>]` | Label rendered width from installed font's real advance widths (font missing → labeled per-char approximation) + recommended button width | Sizing text-bearing visuals (buttons) so labels don't clip — not flat char-count estimate |
| `scaffold <output-dir> --name <ReportName> [--model-path ../<Model>.SemanticModel] [--page-name <name>] [--offline] [--force]` | Minimal valid PBIP shell; fetches latest `$schema` versions live from public `microsoft/json-schemas` mirror (fallback pinned; `--offline` forces pinned), then self-validates offline | Brand-new (greenfield) report |
| `pack <folder> [--mode update\|create] [--display-name <name>] [--description <text>] [--raw]` | Serialize PBIR report (`.pbip`, `.Report` dir, or dir containing `definition/`) → Fabric report-definition payload; default `{data:...}` envelope, `--raw` = raw body for pipes. Collects only qualifying PBIR parts, no format check → legacy `.Report` still w/ `definition.pbir` packs partial payload instead of failing; caller must confirm modern `definition/` layout before packing | Pipe- or file-based transport of report definition |
| `unpack <folder> [--input <file>] [--force]` | Rebuild PBIR `.Report` folder from Fabric `getDefinition` response (stdin or `--input`); default no-clobber, `--force` stages then swaps overwrites; PBIR-only, rejects PBIR-Legacy w/ `UNPACK_FORMAT_UNSUPPORTED` | Restoring .Report from getDefinition response |
| `validate <path>` | Full validation of `.pbip` or `.Report` dir | After every batch of PBIR edits |
| `preview --list-hosts` | Rendering hosts + capabilities | Preview availability/capability unknown |
| `preview <folder> --host service --group <id> --dataset <id> --status` | Service preview status, no screenshot | Before service open/reload; when user explicitly requests status |
| `preview <folder> --host service --group <id> --dataset <id> --screenshot "<validation-screenshot-dir>\<name>.png" [--page <id>] [--scale <1-3>] [--headless]` | Capture default/selected service page into workflow-owned validation dir | After validation + reload for rendered-output changes |
| `preview <folder> --host service --group <id> --dataset <id> --screenshot "<validation-screenshot-dir>" --all-pages [--scale <1-3>] [--headless]` | Capture all service pages into workflow-owned validation dir | Full-report rendered validation |
| `preview <folder> --host desktop` | Open/attach Desktop instance resolved from report folder; no lifecycle flag | Req owning `.pbip` |
| `preview <folder> --host desktop --status` | Inspect resolved Desktop instance; reports `details.hasUnsavedChanges` | Instance state unclear; preflight before any `--reload`, `--reload-with-model`, or bare `preview` |
| `preview <folder> --host desktop --reload` | Reload latest PBIR layout into Desktop | After editing report definition |
| `preview <folder> --host desktop --reload-with-model` | Load latest PBIR layout + on-disk semantic-model definition; does not process live model | After validating local TMDL change; then Semantic-model reload workflow (see `preview-part-04.md`, section `semantic-model-reload-workflow`) |
| `preview <folder> --host desktop --screenshot "<validation-screenshot-dir>\<name>.png" [--page <id>] [--scale <1-3>]` | Capture one Desktop page into workflow-owned validation dir | After latest layout loaded |
| `preview-visuals <path> [--with-derived]` | Every visual w/ stable summary fields + JSON path | Auditing visuals |
| `preview-pages <path> [--with-derived]` | Page metadata summary | Quick page overview |
| `preview-filters <path>` | Report/page/visual filters | Filter audit |
| `preview-themes <path> [--with-derived]` | Registered custom theme summary | Theme audit |
| `doctor` | Env self-check | First-run setup / troubleshooting |

## Rendering preview vs PBIR inspection commands

`preview` = **rendering** command. Both hosts: preview, `--status`, `--reload`, screenshot; service also `--close`. Compatible Desktop hosts also `--reload-with-model`; service reports `modelDefinitionReload: false`. Both hosts: `--screenshot <path>` + optional `--page`, `--all-pages`, `--scale` (service also default-page). Desktop screenshot = warm capture, no PBIR reload.

`preview-visuals`, `preview-pages`, `preview-filters`, `preview-themes` (despite prefix) = read-only PBIR metadata inspection of on-disk definitions; no Desktop/service contact, no screenshots.

User selected host + requested attach/open, reload, or screenshot → run only matching host-specific command. Do not precede w/ `--help`, `--list-hosts`, validation, or another lifecycle op. Only call preceding open/attach or reload = selected-host `--status`; never before screenshot. Status `details.hasUnsavedChanges: true` → do not run open/reload automatically. Structured `HOST_UNAVAILABLE` also permits open/attach, not reload. Host not currently exposing unsaved state → interpret per its availability response. Otherwise report safety-gate failure + stop, w/o asking whether automatic open/reload should proceed anyway. See preview.md (see `preview.md`). After op runs, failure w/o explicit machine-readable `correction` object = terminal: no further tool calls. Error text, hints, usage output, unknown-option responses, suggestions to run help ≠ structured corrections. Object present → change only its named val; keep op, host, folder, screenshot destination, all other args. Terminal rule overrides all discovery, status, troubleshooting guidance.

Every Desktop command explicitly has `--host desktop`. Public command resolves Desktop instance from `<folder>`; no `--pid`. Desktop screenshot has `--screenshot "<path>"`; output path = its val.

Screenshot request → every executed command keeps selected host's exact screenshot syntax + destination. Patch allowed retry from original command; do not run attach, reload, status, close, help, or discovery instead.

Requested host + op immutable, incl. corrected retry. Never switch Desktop → service or substitute another lifecycle op. Keep host-specific screenshot destination, supported modifiers, service bindings, headless mode exactly.

Attach/open/connect/show → plain Desktop command; do not append `--reload`. `--reload` only for explicit report reload/refresh request. `--reload-with-model` only when local TMDL changed + both report and semantic-model definitions must load.

```bash
powerbi-report-author preview --list-hosts
```

Desktop direct operations:

```bash
powerbi-report-author preview "<folder>" --host desktop
powerbi-report-author preview "<folder>" --host desktop --status
powerbi-report-author preview "<folder>" --host desktop --reload
powerbi-report-author preview "<folder>" --host desktop --reload-with-model
powerbi-report-author preview "<folder>" --host desktop --screenshot "<validation-screenshot-dir>\page.png"
powerbi-report-author preview "<folder>" --host desktop --screenshot "<validation-screenshot-dir>\page.png" --page "<page-id>"
powerbi-report-author preview "<folder>" --host desktop --screenshot "<validation-screenshot-dir>" --all-pages
```

Service operations:

```bash
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --headless
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --headless --reload
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --headless --screenshot "<validation-screenshot-dir>\page.png"
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --headless --screenshot "<validation-screenshot-dir>\page.png" --page "<page-id>" --scale 2
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --headless --screenshot "<validation-screenshot-dir>" --all-pages --scale 2
powerbi-report-author preview "<folder>" --host service --group "<workspace-guid>" --dataset "<semantic-model-guid>" --close
```

Service preview renders local edited PBIR layout against live service data of published semantic model `--dataset` in workspace `--group`; does not publish/persist local report edits; no report ID needed. Never infer either tenant-scoped ID. `REPORT_NOT_PUBLISHED` = semantic model unavailable → resolve/publish prerequisite via owning report-management workflow only when explicitly authorized; never publish local report WIP as preview side effect. Desktop availability + capabilities depend on installed CLI, bridge, Desktop build, matching live instance. Plain Desktop preview = open/attach op, issued only after strict status preflight passes w/ boolean `false`; never closes Desktop. Separately requested reload → report layout only. `--reload-with-model` → report layout + asks Desktop to reload on-disk semantic-model definition; does not refresh model data or prove freshness. After success → Semantic-model reload workflow (see `preview-part-04.md`, section `semantic-model-reload-workflow`): `Calculate` for metadata + calculated-object changes, targeted `Full` for changed/new imported columns + import partitions, storage-mode-specific workflow for non-Import models. Structured preview response = source of truth; do not bypass preview w/ direct host command. Always pass `--host` (never rely on default). Keep `--headless` consistent between open and screenshot/reload → CLI preserves service instance mode. Screenshot on either host → requested command = first and only command unless its result supplies structured correction. Open/attach + either reload form → selected-host `--status` preflight first. Host reports unsaved state → proceed only when `details.hasUnsavedChanges` is boolean `false`; structured `HOST_UNAVAILABLE` also permits open/attach, not either reload form. Corrected retry keeps every non-corrected arg unchanged. Mandatory authoring validation → resolve every screenshot destination via external workflow-owned lifecycle in preview.md (see `preview.md`). One `<validation-screenshot-dir>` per report; never current-dir-relative or PBIP-local path. Host + arg selection: preview.md (see `preview.md`).

## Validation result handling

Run `powerbi-report-author validate <path-to-.Report-dir>` after every logical batch of PBIR edits.

- Fix every error before rendered preview.
- Review warnings before proceeding. Unknown visual types / theme visual keys usually = typo, unless report intentionally uses custom `.pbiviz`.
- Diagnostics include file + JSON paths → jump to broken node.
- Large diagnostics → `--pretty` (readable) or `--out <file>` (full result to file).

## Preview result handling

### Screenshot options

`--screenshot <path>` = capture op; destination = flag val. `--page`, `--all-pages`, `--scale` **gated on it**, not siblings. No `preview screenshot …` subcommand; every capture = `preview` invocation w/ `--screenshot`.

```text
--screenshot <path>                 the capture operation; <path> is its destination
├── <file>.png                      destination for a default-page or --page capture
├── <directory>                     destination for an --all-pages capture
├── (page selection)                OPTIONAL — at most one of the two
│   ├── --page <id>                 one page, by page ID or display name
│   └── --all-pages                 every page, one PNG each, into the directory
└── --scale <1-3>                   OPTIONAL — both hosts; host default 2
```

No page selection → default page. Violations = structured errors, not free text: screenshot-only option w/o `--screenshot`, empty `--screenshot ""` destination, `--page` + `--all-pages` → each `INVALID_OPTION` w/ `correction` object naming offending param; `--scale` outside 1-3 → `PARAMETER_FORMAT_INVALID`. `--screenshot` w/ no value = parser error `INVALID_USAGE`, no correction → terminal.

Service preview also req `--group <workspaceId>` + `--dataset <datasetId>` + signed-in Azure CLI. Either ID missing → ask immediately, w/o searching project files, running `--list-hosts`, or invoking preview. `powerbi-report-author preview` = intended interface for every Desktop op, incl. reading Desktop's unsaved-changes flag (`--status` → `details.hasUnsavedChanges`). No `--pid` needed: resolves instance from passed report folder → several windows w/ *different* reports matched correctly. Only unresolvable shape: ≥2 windows w/ *same* report folder → refuses to guess, fails `HOST_UNAVAILABLE` ("Several Power BI Desktop instances have this report open.") w/ candidate pids in `details.candidatePids` (bridge not needed to identify windows). Resolution = user's call: show candidates, ask user to close others so exactly one window holds report. Never close/kill one yourself. No preview/bridge command closes user's Desktop; discarded window may hold unsaved work. Once exactly one window remains → return to `preview` for the op.

Direct bridge fallback isolated in `powerbi-report-author-cli-part-02.md`. Do not open it for normal Desktop ops or after terminal preview failure.

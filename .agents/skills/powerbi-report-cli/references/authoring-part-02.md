# powerbi-report-cli authoring mode -- Power BI Report Authoring (PBIR/PBIP) - Part 2

## Contents

- [Topic Files and Examples](#topic-files-and-examples)
  - [Greenfield / Design Handoff](#greenfield--design-handoff)
  - [Large Build Execution](#large-build-execution)
- [CLI Setup](#cli-setup)
- [PBIR File Layout](#pbir-file-layout)
  - [Key Files](#key-files)
  - [Greenfield: creating a brand-new report](#greenfield-creating-a-brand-new-report)


Continuation of `authoring.md`. Open directly from skill reference index.

## Topic Files and Examples

Pick topic file(s) by intent before editing:

| File | When to read |
|------|-------------|
| `authoring-workflows.md` (see `authoring/authoring-workflows.md`) | Pages, visuals, drillthrough, interactions — full JSON examples |
| `model-binding.md` (see `authoring/model-binding.md`) | Create/repoint/repair `definition.pbir` — `byPath` vs live-Desktop `byConnection` vs API `byConnection`, full connection-string fields, Desktop connection-error fixes |
| `preview.md` (see `authoring/preview.md`) | Desktop/service preview — routing, args, status, screenshots, lifecycle, errors |
| `screenshot-review.md` (see `authoring/screenshot-review.md`) | Screenshot review checklist + render troubleshooting |
| `formatting-overview.md` (see `authoring/formatting-overview.md`) | **Read first for appearance changes** — cascade model, encoding rules, selectors, routing to other formatting files |
| `formatting.md` (see `authoring/formatting.md`) | `visual.json` appearance — selectors, VCOs, encoding, background-image routing, cascade |
| `color-strategy.md` (see `authoring/color-strategy.md`) | Data point colors — theme `dataColors` vs `dataPoint.defaultColor` vs `dataPoint.fill` + selectors; cross-visual measure colors |
| `conditional-formatting.md` (see `authoring/conditional-formatting.md`) | Data-driven formatting — field-value contracts + guardrails, gradients (FillRule), rules, icon sets, data bars, web URLs, field colors, images, totals/subtotals |
| `page-formatting.md` (see `authoring/page-formatting.md`) | `page.json` appearance — canvas background, wallpaper, background images |
| `filter-pane.md` (see `authoring/filter-pane.md`) | Filter pane (`outspacePane`) + card (`filterCard`) chrome — Applied/Available styling, width, search/checkbox colors |
| `theming.md` (see `authoring/theming.md`) | `theme.json` — dataColors, textClasses, visualStyles, presets, ThemeDataColor |
| `re-theming.md` (see `authoring/re-theming.md`) | **Switching themes on a report with existing visuals** — color mapping + bulk sweep, dark mode checklist, dark↔light polarity. Pair w/ `theming.md` when per-visual overrides exist. |
| `expressions.md` (see `authoring/expressions.md`) | Field refs (Column, Measure, Aggregation, Hierarchy), visual calcs, sort |
| `filters.md` (see `authoring/filters.md`) | Filters — full JSON examples |
| `slicers.md` (see `authoring/slicers.md`) | **Read first** for slicers/selections — workflow, JSON templates, selection config |
| `field-parameters.md` (see `authoring/field-parameters.md`) | Slicer-driven "metric selector" / "dynamic view" / "view by" visuals — field parameter use, target projection encoding |
| `bookmark.md` (see `authoring/bookmark.md`) | Bookmarks — metadata/index files, saved state, visibility toggles, groups, button actions, validation, Desktop check |
| `cartesian.md` (see `authoring/cartesian.md`) | Bar, column, line, scatter/bubble — families, roles, query patterns (multi-measure, drill/date hierarchy, scatter grouping), formatting |
| `map.md` (see `authoring/map.md`) | Maps — template, roles, geocoding, render failures |
| `card.md` (see `authoring/card.md`) | KPI/card — `cardVisual`, id selectors, callout/value sizing, accent bars |
| `kpi.md` (see `authoring/kpi.md`) | `kpi` visuals (Indicator + Trend axis + Target) — field combos, blank-visual fixes, query templates |
| `button.md` (see `authoring/button.md`) | Buttons — `actionButton`, actions (Back, PageNavigation, WebUrl, Bookmark, Q&A), state selectors, dual-entry pattern |
| `table.md` (see `authoring/table.md`) | Tables/matrices — `tableEx`, `pivotTable`, grow-to-fit columns, row banding |
| `image.md` (see `authoring/image.md`) | Images — local, URL, data-bound, ImageUrl validation/refusal; chart plot-area background images |
| `shape.md` (see `authoring/shape.md`) | Shapes — containers, dividers, backgrounds, reference matching |
| `textbox.md` (see `authoring/textbox.md`) | Textboxes — paragraphs, runs, bound expressions |
| `version-control.md` (see `authoring/version-control.md`) | Git branch/commit/revert, safe rollback |
| `custom-visuals.md` (see `authoring/custom-visuals.md`) | AppSource, org, private `.pbiviz` — GUID discovery, `report.json` registration (`publicCustomVisuals` / `OrganizationalStoreCustomVisual` `_OrgStore` package / `resourcePackages`), `CustomVisuals/` layout, data binding, freemium licensing |

### Greenfield / Design Handoff

> Owns concrete PBIR mechanics (page/visual JSON, bindings, filters, slicers,
> themes, formatting, navigation, bookmarks, validation, previews, screenshots).
>
> New report/dashboard, requirements, dependencies, approval, build sequencing →
> `planning` first. Open-ended design, restyle, brand/theme, chart choice,
> layout critique → `design`. Return w/ approved spec/brief or concrete edit
> (Quick Start step 0).

### Large Build Execution

Full builds: do **not** delegate whole PBIP generation to a subagent — owner
coordinates brief, model inventory, cross-page consistency, validation,
preview.

Context/repetition limits → deterministic Node.js generator (brief → PBIR
JSON). Delegating anyway → split by page/visual family; give brief excerpt,
exact fields/measures, layout contract; get back scoped JSON/patch for owner to
integrate + validate.

## CLI Setup

**Prerequisite: Node.js 20 or later.** Check `node --version`. Missing/older →
install from [nodejs.org](https://nodejs.org/) or package manager — Windows:
`winget install OpenJS.NodeJS.LTS`; macOS: `brew install node`;
Linux: distro package or [nodesource](https://github.com/nodesource/distributions).

Per session, ensure latest:

```bash
npm install -g @microsoft/powerbi-report-authoring-cli@latest
```

> **Public install channel:** `@latest` for users. Repo-eval pinned prereleases
> = test-only; never put in user install guidance.

Confirm on `PATH`:

```bash
powerbi-report-author --version
```

## PBIR File Layout

PBIP project on disk:

```text
<Report>.pbip                              # Project manifest
├── <Report>.Report/
│   ├── .platform                          # Fabric metadata (type, logicalId)
│   ├── definition.pbir                    # Report → SemanticModel binding
│   ├── definition/
│   │   ├── version.json                   # Format version (e.g. "2.0.0")
│   │   ├── report.json                    # Report-level: themes, settings, resources
│   │   └── pages/
│   │       ├── pages.json                 # Page order + active page name
│   │       └── <pageId>/
│   │           ├── page.json              # Page: displayName, size, type, filters
│   │           └── visuals/
│   │               └── <visualId>/
│   │                   └── visual.json    # Visual: type, position, query, formatting
│   ├── CustomVisuals/                     # Private .pbiviz packages (also need a report.json resourcePackages entry — see references/authoring/custom-visuals.md)
│   └── StaticResources/
│       ├── SharedResources/BaseThemes/    # Built-in base themes
│       └── RegisteredResources/           # User images, custom theme JSON
└── <Report>.SemanticModel/                # OUT OF SCOPE
```

### Key Files

| File | Purpose | Agent rule |
|------|---------|------------|
| `.platform` | Fabric/PBIP report item metadata | Keep w/ `.Report` folder |
| `definition.pbir` | Report → semantic model binding via `byPath` or `byConnection` | Preserve schema/version unless intentionally migrating; create/repoint/repair binding → `model-binding.md` (see `authoring/model-binding.md`) |
| `version.json` | PBIR format metadata | Preserve full scaffolded file incl. `$schema` |
| `report.json` | Report-level settings, themes, resources | Edit via references; validate after changes |
| `pages.json` | Page order + active page | Add every new page to `pageOrder`; preserve `activePageName` |
| `page.json` | Page metadata, size, filters | Preserve dimensions unless resize approved |
| `visual.json` | Visual type, position, query, formatting | Validate roles + formatting w/ CLI metadata |
| `localSettings.json` | User-local settings | Don't commit or rely on it |

Schemas under `developer.microsoft.com/json-schemas/fabric/…`;
**different PBIR files use different schema families** — `item/report/definition/`
only inside `definition/`, not `.pbip`/`definition.pbir`:

| File | Schema family (URL after `…/fabric/`) | Example (versions at time of writing) |
|------|----------------------------------------|----------------------------------------|
| `<Report>.pbip` | `pbip/pbipProperties` | `pbip/pbipProperties/1.0.0/schema.json` |
| `definition.pbir` | `item/report/definitionProperties` | `item/report/definitionProperties/2.0.0/schema.json` |
| `version.json` | `item/report/definition/versionMetadata` | `…/definition/versionMetadata/1.0.0/schema.json` |
| `pages.json` | `item/report/definition/pagesMetadata` | `…/definition/pagesMetadata/1.1.0/schema.json` |
| `page.json` | `item/report/definition/page` | `…/definition/page/2.1.0/schema.json` |
| `report.json` | `item/report/definition/report` | `…/definition/report/3.3.0/schema.json` |
| `visual.json` | `item/report/definition/visualContainer` | `…/definition/visualContainer/2.9.0/schema.json` |

Versions bump most Desktop releases (e.g. `visualContainer/2.9.0`,
`page/2.1.0`, `report/3.3.0` now; newer may appear). Editing → **always
preserve existing `$schema` value**; new file → copy `$schema` from same-type
file in same report. Never bump; validate w/ `powerbi-report-author validate`.

### Greenfield: creating a brand-new report

**Brand-new report has no existing file to copy `$schema` from** → do **not**
hand-author project-shell files (`.pbip`, `.platform`, `definition.pbir`,
`version.json`, `report.json`, `pages.json`, first `page.json`) from memory.
Two failure modes from guessing `$schema`:

| Desktop error | Cause |
|---------------|-------|
| `UnrecognizedSchemaVersion` | Wrong **family/path** — e.g. `.pbip` whose `$schema` points at `item/report/…` URL instead of `pbip/pbipProperties` |
| *"This version of Power BI does not support the version you have provided in `<file>`"* | Right family, but **version number** installed build doesn't recognize (usually guessed too new) |

**Primary path — scaffold the project with the CLI (no Desktop required):**

```bash
powerbi-report-author scaffold <output-dir> --name <ReportName> \
  [--model-path ../<Model>.SemanticModel] [--page-name "Page 1"] [--force] [--offline]
```

Writes valid shell (`.pbip`, `.platform`, `definition.pbir`, `version.json`,
`report.json` w/ real base theme, `pages.json`, one empty `page.json`), then
self-validates offline. Use for **every** new report; then edit -> validate ->
preview -> review loop.

- **`--model-path`** — relative path (from `.Report` dir) to co-located semantic
  model, e.g. `../Sales.SemanticModel`. Omitted → placeholder binding
  (`../<ReportName>.SemanticModel`); CLI flags it as placeholder; binding must be
  repointed (see `model-binding.md` (see `authoring/model-binding.md`))
  before report opens in Desktop.
- **Schema versions** — default: CLI fetches latest published `$schema` version
  per family from public `microsoft/json-schemas` mirror at scaffold time
  (response `schema.source` = `github`). Family can't be fetched (offline,
  rate-limited) → per-family fallback to CLI-pinned versions (`schema.source` =
  `pinned`/`mixed`, `schema.fallbacks` lists fallbacks). **`--offline`** skips
  network, uses pinned versions. Pinned = older-but-valid; Desktop + Fabric
  service accept + silently upgrade on first save/publish.
- Scaffolded file triggers *"does not support the version you have provided
  in `<file>`"* on **older** Desktop build (live-fetched version newer than build
  supports) → re-scaffold w/ **`--offline`** (older-but-valid pinned versions;
  Desktop accepts + upgrades in place).

---

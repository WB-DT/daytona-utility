# Re-theming & Dark Mode — Workflow Reference - Part 2

## Contents

- [Re-theming an Existing Report](#re-theming-an-existing-report)
  - [Why Theme Changes Don't Fully Propagate](#why-theme-changes-dont-fully-propagate)
  - [Re-theming Workflow](#re-theming-workflow)
  - [Preventive Authoring: Theme-Adaptive Visuals](#preventive-authoring-theme-adaptive-visuals)


Continuation of `re-theming.md`. Open directly from skill reference index.

## Re-theming an Existing Report

New theme (esp. light ↔ dark): editing `theme.json` alone **not sufficient** if visuals have per-visual `objects` / `visualContainerObjects` color props → they override cascade, stay unchanged.

### Why Theme Changes Don't Fully Propagate

Cascade (formatting-overview.md):

```
Priority 1: Conditional formatting        ← highest, always wins
Priority 2: Per-visual objects             ← overrides theme
Priority 3: Visual container objects (VCO) ← overrides theme
Priority 4: Page objects
Priority 5: Theme visualStyles[type]       ← only applies if no per-visual override
Priority 6: Theme visualStyles["*"]
Priority 7: Base theme
Priority 8: System defaults
```

**Any** explicit `objects` / `visualContainerObjects` color prop beats new theme → visual looks unchanged.

**Key insight**: `objects` group w/ even ONE explicit prop (e.g. `columnAdjustment: 'growToFit'`) → ALL color props in that group stop inheriting. Must add/update explicit colors for every prop in that group (prefer `ThemeDataColor` → stays adaptive).

### Re-theming Workflow

> **⚠️ POLARITY CHANGE GATE — Read this FIRST:**
> Determine if switch changes polarity (dark → light / light → dark). Polarity change → foreground/text colors MUST flip too:
>
> - **Dark → Light**: Light text (`#F9FAFB`, `#E6EDF3`, `#FFFFFF`) → dark
>   text (`#1F2937`, `#252423`, `#333333`)
> - **Light → Dark**: Dark text (`#1F2937`, `#252423`, `#333333`) → light
>   text (`#F9FAFB`, `#E6EDF3`, `#FFFFFF`)
>
> Foreground colors hardcoded as `Literal` on shapes, textboxes, slicer items/headers, card values, nav buttons; cascade does NOT override. **Omit foreground from mapping + sweep → invisible text** (light-on-light / dark-on-dark).
>
> Same polarity (dark → dark, light → light): may share foreground; still map them when they differ (more cohesive). Accent/background sweep ALWAYS needed — shapes, nav buttons, accent bars, chart borders often hardcode `dataColors[0]` + other accent hex as Literal fills/outlines; no auto-resolve via cascade.

#### Step 0: Build a color mapping table

Before touching files: extract all hex from **old** theme JSON → map each to replacement in **new** theme. Include ALL categories:

- **Foreground/text** (`foreground`, `firstLevelElements`, `secondLevelElements`, `textClasses` colors) — critical for polarity (visibility); include for same polarity too when new text shades differ
- Structural (`background`, `secondaryBackground`, `thirdLevelElements`)
- `dataColors` array (index-by-index) — **CRITICAL even for same polarity.** Shapes, nav buttons, accent bars, chart borders hardcode `dataColors[0..N]` as Literal fills/outlines; NOT auto-resolved via `ThemeDataColor` or cascade. Grep `definition/` for every old `dataColors` value.
- `tableAccent`, `good`/`neutral`/`bad`, `maximum`/`center`/`minimum`
- `visualStyles` colors (borders, gridlines, accents, backgrounds)
- **⚠️ Page-level background/outspace** — NOT in theme file; hardcoded in `page.json`. Polarity switch either way → page keeps old color (dark→light: e.g. `#1A1A2E` remains; light→dark: e.g. `#FFFFFF` remains). **Grep all `page.json` for current `background` + `outspace` values; add to mapping.** 2nd most-missed category after foreground text.
- **⚠️ Slicer `items.background` and `header.background`** — polarity change: dropdown backgrounds = hardcoded Literal at Priority 2. Light→dark: set dark. Dark→light: set light/white.
  **⚠️ Slicer header.background requires SEMANTIC mapping, not accent mapping:** dark themes → accent header bar (e.g. `#3730A3`) + white text; light themes → **white/transparent** header + dark text, NOT new accent. Naive old-header→new-accent = heavy colored bar, wrong in light. Dark→light: map `header.background` → `#FFFFFF` (or remove prop to inherit).
- **⚠️ Azure Map basemap style** — `azureMap.objects.mapControls.defaultStyle` = hardcoded enum, not hex → bulk color replace never updates it. Light→dark: `night`, `grayscale_dark`, or `high_contrast_dark`; dark→light: `road` or `grayscale_light`.

```
Old hex    → New hex    Category
#1F2937    → #F9FAFB    FOREGROUND
#0F172A    → #FFFFFF    BACKGROUND
#1E293B    → #F8FAFC    SECONDARY BG
#3B82F6    → #2563EB    ACCENT (dataColors[0])
#312E81    → #FFFFFF    VISUAL CARD BG (semantic: cards are white in light themes)
#3730A3    → #FFFFFF    SLICER HEADER BG (semantic: no colored bar in light themes)
#6366F1    → #BBF7D0    BORDER (semantic: soft/muted border for light themes)
```

Use actual hex from old + new theme JSON. Every differing color = one row, incl. foreground.

> **⚠️ SEMANTIC ROLE AWARENESS — critical for polarity changes:**
> Not all colors map 1:1; some structural roles change meaning across polarity:
>
> - **Colored header/accent backgrounds** (slicer headers, solid-fill table column headers): dark = mid-tone accent bars for separation; light = white/transparent, accent moves to borders/text. Dark→light → `#FFFFFF`.
> - **Visual card backgrounds**: dark = dark fills; light = `#FFFFFF`, NOT new theme `background` (that's page canvas, not cards).
> - **Border/accent colors**: dark = bright borders for contrast; light = soft/muted (e.g. light green `#BBF7D0` vs saturated `#16A34A`).
>
> Mapping **target** = **semantic role** in new polarity, not index-match old→new theme props.

#### Step 1: Update theme JSON AND bulk-replace all old colors (single atomic step)

> **Do NOT preview until this entire step is complete.**

**1a. Update custom theme JSON by writing a new GUID-suffixed file** — ANY change to active `StaticResources/RegisteredResources/<CustomThemeName>-<guid>.json` (colors, fonts, `visualStyles`, metadata, schema, whitespace, anything) req new GUID. Do not edit existing GUID-suffixed file in place keeping same filename.
**Keep the same `<CustomThemeName>`** — rotate only GUID suffix per theming.md GUID convention (see `theming.md`, section `theme-name-guid-convention-cache-busting`). Do NOT rename `<CustomThemeName>` (e.g. `DarkCoral` stays `DarkCoral` even if new palette = light green) unless user explicitly asks.
Update all `report.json` refs to new GUID. Dark themes → update ALL structural colors together (see § Structural Colors above).

**1b. Bulk-replace old-theme hex across entire `definition/`** using Step 0 mapping.

**Sweep category checklist — include ALL applicable rows from Step 0:**

- [ ] Background colors (page canvas, card/VCO backgrounds)
- [ ] Secondary/tertiary background colors
- [ ] Border/divider/gridline colors
- [ ] Accent/data colors
- [ ] **Foreground/text colors** — MANDATORY for polarity changes (dark↔light).
      Inline `fontColor`, `text.fontColor`, `labelColor`, `textRuns[].textStyle.color` on shapes, slicers, cards, textboxes, nav buttons. Omit → guaranteed invisible text.
- [ ] **Slicer `items.background` and `header.background`** — MANDATORY for
      polarity changes. Hardcoded Literal, no theme inheritance. Light→dark: dark. Dark→light: light.
      **`header.background`**: dark→light → `#FFFFFF` (not new accent); see § Semantic Role Awareness above.
- [ ] **`#FFFFFF` VCO backgrounds on all visuals** — MANDATORY for light→dark.
      `#FFFFFF` dual role in light themes (card bg AND text on colored shapes) → exclude from bulk sweep; handle per § 1b-extra-2 below.
- [ ] **Azure Map `mapControls.defaultStyle`** — MANDATORY for polarity
      changes. Enum (`night`, `road`, `grayscale_dark`, etc.), missed by hex sweeps.

**1b-extra. Pages without explicit `objects.background` (polarity changes):**

Page w/ **no** `objects.background` → system default white regardless of theme `background`; hex sweep can't fix (nothing to replace). After sweep: scan all `page.json` for missing `objects.background` → add one w/ new theme `background`. JSON structure: formatting-overview.md § Page Objects (see `formatting-overview.md`).

**1b-extra-2. Remaining `#FFFFFF` VCO backgrounds (light→dark):**

Light themes use `#FFFFFF` for **both** card/VCO backgrounds (→ must go dark) **and** text on colored shapes/title bars (→ must stay white). Sweep can't distinguish → exclude `#FFFFFF` from main sweep.

After sweep: scan all `visual.json` for `#FFFFFF` in `visualContainerObjects.background.color` → replace w/ new card bg (e.g. `#312E81`). Applies to **all** visual types (donut, bar, column, line, pie, area, cards, tables, maps, any w/ explicit white VCO bg).

Do **NOT** replace `#FFFFFF` in text contexts (need white vs colored fills):
- `objects.text.fontColor` (shape visuals)
- `objects.general.paragraphs[].textRuns[].textStyle.color` (textboxes)
- `visualContainerObjects.title.fontColor` (when title sits on a colored bar)

> **Why commonly missed:** theme wildcard `visualStyles["*"]["*"].background` sets card bg only for inheriting visuals. **Any** explicit `visualContainerObjects.background` prop (even just `show: true` or `transparency`) → stops inheriting, keeps its `color` — in light themes almost always `#FFFFFF`.

```bash
# Grep the report definition tree for ALL old-theme hex values (including foreground!)
grep -rn "<old.background>\|<old.secondaryBg>\|<old.border>\|<old.accent>\|<old.foreground>" <report>.Report/definition/

# Replace systematically (prefer JSON-aware tooling or edit tool over regex):
# For each old_hex → new_hex pair in the mapping, replace across all JSON files
# in definition/ — this covers pages, visuals, and VCOs in one sweep.
```

**1c. Confirm zero old-theme colors remain:**

```bash
grep -rn "#EDE9FE\|#F5F3FF\|..." <report>.Report/definition/
# Expected: no matches
```

Proceed to Step 2 only after zero matches.

#### Step 2: Audit per-visual formatting for gaps

Catches what sweep can't: visuals **lacking** a color prop (theme inheritance may now be wrong) or needing new props.

> **Bulk hex-replacement insufficient** when color prop absent. Shape `text` objects often omit `fontColor` → find-replace misses them. After sweep: find shapes w/ `text.show: true` + no explicit `fontColor` → add one.

**Quick-reference — properties to audit per visual type:**

| Visual Type | Key color properties to check | Details |
|---|---|---|
| `tableEx` / `pivotTable` | `columnHeaders.fontColor/backColor`, `values.fontColorPrimary/Secondary`, `values.backColorPrimary/Secondary`, `rowTotal.fontColor/backColor`, `columnTotal.fontColor/backColor` | table.md (see `table.md`) |
| `cardVisual` | `value.fontColor`, `label.fontColor`, `fillCustom` (all need `{ id: "default" }`) | card.md (see `card.md`) |
| Bar/column/line charts | `categoryAxis.labelColor`, `valueAxis.labelColor`, `labels.color`, `gridlineColor` | cartesian.md (see `cartesian.md`) |
| `azureMap` | `mapControls.defaultStyle` (enum), marker/bubble colors | map.md (see `map.md`) |
| `slicer` / `filterSlicer` / `advancedSlicerVisual` | `header.fontColor/background`, `items.fontColor/background` | slicers.md (see `slicers.md`) |
| `textbox` | `textRuns[].textStyle.color` inside `paragraphs` array | textbox.md (see `textbox.md`) |
| `shape` | `fill.color`, `line.color`, `text.fontColor` (**must be explicit** if `text.show: true`) | shape.md (see `shape.md`) |

**VCO props to check on every visual** (any type):
`background.color`, `border.color`, `title.fontColor`, `title.background`,
`subTitle.fontColor`, `divider.color`, `dropShadow.color`,
`visualHeader.background/foreground`.

**CLI commands for discovery:**

```bash
powerbi-report-author formatting list-objects <visualType>
powerbi-report-author formatting describe-object <visualType> <objectName>
```

Props w/ `type: "fill"` = ones needing color adjustment.

> **Critical for tables/matrices**: custom row colors → MUST also set `stylePreset` = `'None'`, else default preset overrides. See table.md § Style Presets (see `table.md`, section `style-presets-for-tables`).

#### Step 3: Ensure contrast and visibility

Every visual w/ explicit formatting → verify fg/bg contrast:

- Dark bg → light text; light bg → dark text
- Chart axis labels/legend contrast w/ VCO bg (or page canvas)
- Slicer items contrast w/ slicer body bg
- Series colors (`dataPoint.fill` / `dataColors`) saturated/vivid — dark/muted blend into dark bg → bars/lines invisible

#### Step 4: Validate and verify

Standard edit -> validate -> preview -> screenshot review loop in preview.md (see `preview.md`).

### Preventive Authoring: Theme-Adaptive Visuals

Minimize future re-theming:

1. **Minimize explicit color properties** — cascade handles defaults.
2. **Use `ThemeDataColor` references** for adaptive colors:
   `{ "ThemeDataColor": { "ColorId": 0, "Percent": 0.4 } }`
3. **Set table/chart colors via theme `visualStyles`** when possible.
4. **Document your color mapping** for future switches.

> **Use `ThemeDataColor`** for: VCO `background`, `border`, `title.fontColor`,
> `values.backColorPrimary/Secondary`, `columnHeaders.backColor/fontColor`.
>
> **Use `Literal` hex** for: `dataPoint.fill` with `metadata` selectors,
> `FillRule` gradient stops (ThemeDataColor silently breaks these).

> Existing `objects` group → no color inheritance in that group (see § Why Theme Changes Don't Fully Propagate, Key insight).

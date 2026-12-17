# Formatting Patterns

> **Read first:** `formatting-overview.md` (see `formatting-overview.md`) — cascade + encoding. Related: `authoring-workflows.md` (see `authoring-workflows.md`) full visual JSON examples; `theming.md` (see `theming.md`) theme.json; `conditional-formatting.md` (see `conditional-formatting.md`) data-driven formatting.

> **⚠️ CLI = source of truth for prop names + enum vals.** Patterns show structure; prop names vary by visual type. Confirm before applying:
>
> | Use case | Command |
> |---|---|
> | Props + enums of one object | `powerbi-report-author formatting describe-object <type> <object>` |
> | One prop | `powerbi-report-author formatting describe-property <type> <object> <property>` |
> | Search by name across all objects of visual | `powerbi-report-author formatting search <type> <regex>` |
> | Flat (object, property) list across `objects` + VCOs | `powerbi-report-author formatting effective-properties <type>` |

> Examples use illustrative `<table>.<measure>` ids — substitute own.

## Contents

- [Formatting JSON Structure](#formatting-json-structure)
- [Literal Values](#literal-values)
- [Solid Color Fill](#solid-color-fill)
- [Theme Data Color Reference](#theme-data-color-reference)
- [Selectors](#selectors-targeting-specific-data)
- [Visual Container Objects (VCO)](#visual-container-objects-vco)
- [Color Strategy & Patterns](#color-strategy--patterns) → `color-strategy.md` (see `color-strategy.md`)
- [Conditional Formatting](#conditional-formatting) → `conditional-formatting.md` (see `conditional-formatting.md`)
- Shape Visual Formatting (continued in `formatting-part-02.md`) → `shape.md` (see `shape.md`)
- Line & Marker Formatting (continued in `formatting-part-02.md`) → `cartesian.md` (see `cartesian.md`)
- Row Banding (Table & Matrix) (continued in `formatting-part-02.md`) → `table.md` (see `table.md`)
- Page-Level Formatting (continued in `formatting-part-02.md`) → `page-formatting.md` (see `page-formatting.md`)
- Background Images — Routing (continued in `formatting-part-02.md`) → `image.md` (see `image.md`), `page-formatting.md` (see `page-formatting.md`)
- References (continued in `formatting-part-02.md`)

## Formatting JSON Structure

All formatting props in `visual.json` → `objects` or `visualContainerObjects` keys inside `visual`. Every object = **array of property sets**, even w/ one entry.

```text
visual.json
└── visual
    ├── objects              ← chart-specific formatting
    │   └── <objectName>     ← array of { properties, selector? }
    │       └── [{ "properties": { "prop1": <expr>, ... }, "selector": ... }]
    └── visualContainerObjects  ← container formatting (title, background, …)
        └── <objectName>
            └── [{ "properties": { "prop1": <expr>, ... } }]
```

**Rules:**
1. Each object name (e.g. `dataPoint`, `categoryAxis`, `title`) holds **array** — `[{ "properties": { ... } }]`, not bare properties object.
2. Entry = `{ "properties": { <propertyName>: <value-expression> } }`.
3. Optional `"selector"` beside `"properties"` — which objects req/accept selectors + shape: [Selectors](#selectors-targeting-specific-data).
4. `objects` = chart-specific (axes, data colors, legend, labels).
5. `visualContainerObjects` = container (title, background, border, shadow). See VCO section.
6. Discover valid object + prop names:
   `powerbi-report-author formatting list-objects <visualType>`
   `powerbi-report-author formatting describe-object <visualType> <objectName>`

## Literal Values

Most props use `Literal` wrapper:
```json
{
  "expr": {
    "Literal": { "Value": "<typedValue>" }
  }
}
```

**Value type suffixes:**
| Suffix | Type | Example |
|--------|------|---------|
| `D` | Double/decimal | `"11D"`, `"0.8D"`, `"80D"` |
| `L` | Long/integer | `"1L"`, `"1000000L"` |
| (none) | Boolean | `"true"`, `"false"` |
| `'...'` | String (single-quoted) | `"'Left'"`, `"'Center'"`, `"'Top'"` |
| `'#...'` | Color hex (single-quoted) | `"'#118DFF'"`, `"'#f6c7b9'"` |

## Solid Color Fill
```json
{
  "solid": {
    "color": {
      "expr": {
        "Literal": { "Value": "'#118DFF'" }
      }
    }
  }
}
```

> **Color name → hex:** user names color (e.g. "green", "red", "blue") w/o hex → use **standard CSS/HTML named-color hex**. Common:
>
> | Name | Hex | | Name | Hex |
> |------|-----|-|------|-----|
> | red | `#FF0000` | | green | `#008000` |
> | blue | `#0000FF` | | yellow | `#FFFF00` |
> | orange | `#FFA500` | | purple | `#800080` |
> | black | `#000000` | | white | `#FFFFFF` |
> | gray / grey | `#808080` | | lime | `#00FF00` |
>
> CSS "green" = `#008000`, **not** `#00FF00` ("lime").

## Theme Data Color Reference
Color from active theme palette:
```json
{
  "solid": {
    "color": {
      "expr": {
        "ThemeDataColor": {
          "ColorId": 4,
          "Percent": 0.6
        }
      }
    }
  }
}
```
- `ColorId`: 0-based index into theme `dataColors`.
- `Percent`: lightness. 0 = base, + = lighter, − = darker.

## Selectors (Targeting Specific Data)

Each object array entry may have optional `selector` → targets specific data points.

### Selector Types and Precedence

Resolution order (highest → lowest):

| Priority | Type | Syntax | Use Case |
|----------|------|--------|----------|
| 1 | **data** (scope identity) | `"data": [{"scopeId": {Comparison...}}]` | Color specific category val (charts only) |
| 2 | **data** (wildcard) | `"data": [{"dataViewWildcard": {"matchingOption": N}}]` | Instances, totals, or both |
| 3 | **metadata** | `"metadata": "Table.Field"` | Specific measure/column |
| 4 | **id** | `"id": "default"` | User-defined instance (cards, filter cards) |
| 5 | **none** (static) | *(no selector)* | Base/fallback for selector objects; only mode for visual-wide objects (axes, legend, VCOs) |

Within each priority row, **first match in array order wins**.

### No Selector (Static / Base)

```json
{ "properties": { "show": true } }
```

Base for all data points; any other selector overrides.

### Metadata Selector

```json
{
  "properties": { "fill": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FF0000'" } } } } } },
  "selector": { "metadata": "financials.Revenue" }
}
```

Targets field by queryName (`Table.Field` or `Sum(Table.Field)`). Common for per-series colors in `dataPoint.fill`.

### DataViewWildcard Selector

```json
{
  "properties": { "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#333'" } } } } } },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }]
  }
}
```

**`matchingOption` values:**

| Value | Constant | Meaning |
|-------|----------|---------|
| `0` | InstancesAndTotals | Data rows + subtotal/total rows |
| `1` | InstancesOnly | Data instances only (no subtotals) |
| `2` | TotalsOnly | Subtotal + grand total rows only |

**`highlightMatching`** (optional, on selector):

| Value | Meaning |
|-------|---------|
| `0` | ValuesOnly — non-highlighted only (default) |
| `1` | ValuesAndHighlight — both |
| `2` | HighlightsOrValues — highlighted if exists, else non-highlighted |

### Scope Identity Selector

Targets specific data point val (e.g. "Electronics" in Category). Chart visuals only (bar, column, pie, donut, line, area, scatter, treemap, funnel).

```json
{
  "properties": { "fill": { "solid": { "color": { "expr": { "Literal": { "Value": "'#E66C37'" } } } } } },
  "selector": {
    "data": [{
      "scopeId": {
        "Comparison": {
          "ComparisonKind": 0,
          "Left": { "Column": { "Expression": { "SourceRef": { "Entity": "Product" } }, "Property": "Category" } },
          "Right": { "Literal": { "Value": "'Electronics'" } }
        }
      }
    }]
  }
}
```

> ⚠️ **Only `ComparisonKind: 0` (Equal) honored.** Kinds 1–4 pass schema validation but silently ignored at render. ≥ 5 → schema validation errors. Compound conditions → rules-based `Conditional.Cases[]` (see `conditional-formatting.md` Type 2).

Highest priority among data selectors; per-category color assignment.

### ID Selector (Instance Selector)

```json
{
  "properties": { "fontSize": { "expr": { "Literal": { "Value": "28D" } } } },
  "selector": { "id": "default" }
}
```

User-defined instance id. Several visual types req id selectors for formatting to take effect. `powerbi-report-author formatting list-objects <type>` annotates objects needing selectors inline.

**Common id values by visual type:**

| Visual Type | ID Values | Objects Affected |
|---|---|---|
| `cardVisual` | `"default"` | outline, accentBar, fillCustom, shape, label, value, layout, spacing, padding, divider, image, shadowCustom, glowCustom, referenceLabelTitle/Value/Detail |
| `pageNavigator` / `bookmarkNavigator` / `actionButton` | `"default"`, `"hover"`, `"selected"`, `"disabled"` | fill, outline, text, icon, shadow, glow, accentBar, image, value, label, background, padding |
| `advancedSlicerVisual` | `"default"`, `"hover"`, `"press"`, `"selected"`, `"mixed"` | fill, outline, text, accentBar, background, label, padding, spacing, selectionIcon, expansionIcon |
| `pivotTable` | `"Row"`, `"Column"` | subTotals |
| `filterCard` (page-level) | `"Available"`, `"Applied"` (PascalCase required) | filterCard |

> CLI: `powerbi-report-author formatting describe-object <type> <object>` shows `_selectorHint` when object req id selectors.

#### Dual-Entry Pattern

Objects w/ `id` selectors always req at least the `id`-selector entry. `actionButton`, `pageNavigator`, `bookmarkNavigator` req **two** entries — static (no selector) + `id` selector. `cardVisual` + `shape` objects: `id` entry alone sufficient (static redundant but harmless).

**Example: actionButton fill (dual entry required)**

```json
"fill": [
  {
    "properties": {
      "show": { "expr": { "Literal": { "Value": "true" } } }
    }
  },
  {
    "properties": {
      "fillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#00FF00'" } } } } },
      "transparency": { "expr": { "Literal": { "Value": "0D" } } }
    },
    "selector": { "id": "default" }
  }
]
```

> **Entry 1 (no selector):** toggle props (`show`) → ALL states.
> **Entry 2 (state selector):** styling props → that state.
> Do NOT combine `show` + styling in one entry — formatting silently fails.

**Example: cardVisual accentBar (single entry sufficient)**

```json
"accentBar": [
  {
    "properties": {
      "show": { "expr": { "Literal": { "Value": "true" } } },
      "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FF0000'" } } } } },
      "transparency": { "expr": { "Literal": { "Value": "0L" } } }
    },
    "selector": { "id": "default" }
  }
]
```

> ⚠️ **W/o `id` selector, prop overrides silently dropped.** Object renders w/ default theme look, no error. Formatting no effect → check `powerbi-report-author formatting describe-object <type> <object>` for `_selectorHint`.

### Which Objects Support Selectors?

| Object | Supports | Selector Types |
|--------|----------|---------------|
| `dataPoint` | ✅ | `metadata`, `data` (wildcard + scope identity) |
| `labels` | ✅ | `data`, `metadata` |
| `columnFormatting` | ✅ | `metadata` |
| `values` | ✅ | `metadata`, `data` |
| `filterCard` | ✅ | `id` (`"Applied"`, `"Available"`) |
| cardVisual objects (16) | ✅ | `id` (`"default"`) — see table above |
| navigator/button objects (12) | ✅ | `id` (4 states) — see table above |
| slicer objects | ✅ | `id` (5 states) — see table above |
| shape objects | ✅ | `id` (`"default"`) — single entry sufficient |
| `legend` | ❌ | **none** — omit `selector` |
| `categoryAxis` / `valueAxis` | ❌ | **none** — omit `selector` |
| `title`, `background`, `border` (VCO) | ❌ | **none** — omit `selector` |

**Rule**: data-bound objects → `metadata`/`data` selectors. Tile-based visuals (cardVisual, shape, navigators, slicers) → `id` selectors. Visual-wide (axes, legends, VCOs) → no selectors.

## Visual Container Objects (VCO)

Format container itself (not chart data). Located **inside `visual`**, sibling of `objects` — NOT top-level prop of visual.json root.

```text
visual.json root
├── name, position
└── visual
    ├── visualType, query
    ├── objects              ← chart-specific formatting
    └── visualContainerObjects  ← container formatting (title, background, etc.)
```

### Per-Visual Requirements

Must set **per-visual** (no reliable cascade from theme `visualStyles`):

- `border` (incl. `radius`) — rounded corners
- `background` (show, color, transparency)
- `padding` — must accompany any other VCO override
- Card-specific: `accentBar`, `outline`, `layout` (req `selector: { id: "default" }`)

**Rule**: setting any `visualContainerObjects` per-visual → always set `background`, `border` (w/ `radius`), `padding`, `visualHeader` together. Partial VCO overrides → PBI resets omitted props to system defaults.

### Auto-Generated Subtitles

Setting VCO `title` on chart → PBI auto-generates **subtitle** from bound field names (e.g. "Sales and Profit by Date"). Set subtitle state in same pass as title. Subtitle repeating title / exposing raw field names = noise. Keep/author subtitle when it adds context title can't carry (time window, active filter, units, comparison baseline, caveat); hide when redundant.

```json
"visualContainerObjects": {
  "title": [{ "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "text": { "expr": { "Literal": { "Value": "'Revenue by Region'" } } }
  }}],
  "subTitle": [{ "properties": {
    "show": { "expr": { "Literal": { "Value": "false" } } }
  }}]
}
```

> ⚠️ Duplicate titles in screenshots (custom title + auto field-name subtitle below) → set `subTitle.show` false or replace w/ hand-authored contextual subtitle.

### Page Objects vs Visual Container Objects

Page objects (`page.json → objects`) + VCOs (`visual.json → visualContainerObjects`) share some names but **different valid props**:

| Object | Page (`page.json`) | VCO (`visual.json`) |
|--------|--------------------|---------------------|
| `background` | `color`, `image`, `transparency` — **NO `show`** | `show`, `color`, `transparency` |
| `outspace` | `color`, `image`, `transparency` | *(not a VCO)* |
| `outspacePane` | 12 filter pane properties | *(not a VCO)* |
| `filterCard` | 8 properties per Applied/Available state | *(not a VCO)* |
| `title` | *(not a page object)* | `show`, `text`, `fontColor`, `fontSize`, etc. |
| `border` | *(not a page object)* | `show`, `color`, `radius`, `width` |

Do not mix page + VCO prop lists; `powerbi-report-author validate` catches mismatches (`PBIR_FORMATTING_OBJECT_UNKNOWN`, `PBIR_FORMATTING_PROP_UNKNOWN`).

### VCO Property Reference

**15 VCO keys**, shared by all visual types: title, subTitle, divider, spacing, background, padding, lockAspect, general, border, dropShadow, visualLink, visualTooltip, stylePreset, visualHeader, visualHeaderTooltip.

List: `powerbi-report-author formatting list-vcos`. Prop details → CLI table in preamble.

## Color Strategy & Patterns

Chart data-point color overrides (when to use theme `dataColors`, `dataPoint.defaultColor`, per-series `dataPoint.fill` w/ `metadata` selectors, cross-visual measure-color consistency) → `color-strategy.md` (see `color-strategy.md`).

## Conditional Formatting

Data-driven formatting (FillRule gradients, rules-based, icon sets, data bars, web URLs, field values; incl. `expr` wrapper rule in FillRule color stops + `dataViewWildcard` selector for table/matrix CF) → `conditional-formatting.md` (see `conditional-formatting.md`).

# Conditional Formatting Patterns - Part 3

## Contents

  - [Buttons and shapes](#buttons-and-shapes)
- [Selector summary by visual type](#selector-summary-by-visual-type)
- [Driving field vs. target field](#driving-field-vs-target-field)
- [Aggregation: columns vs. measures](#aggregation-columns-vs-measures)
- [Color value results (hex)](#color-value-results-hex)


Continuation of `conditional-formatting.md`. Open directly from skill reference index.

### Buttons and shapes

Buttons (`actionButton`) + shapes (`shape`): data-driven **color** on every color prop + data-driven **text label**; also data-driven **Web URL action target**.

- **Field value** (measure returning color/label string) → Type 6: Field-Driven Color
- **Rules** (`Conditional.Cases[]`) → Type 2: Rules-Based Formatting
- **Gradient** (`FillRule` / `linearGradient2|3`; stop `color` takes `Literal` directly, never wrapped in `expr`) → Type 1: Color Gradient (FillRule)
- **Dual-entry + state selectors** → *Selector requirements* below

> **Bound measure must exist in model + return val valid for target prop** — text color (e.g. `"#107C10"`) for color props, caption string for text label, URL string for Web URL target. Field missing/in error → Desktop errors visual (grey "See details" ⊗ overlay) + warning icon in visual header. Treat as **missing/invalid field** state, **not** unsupported binding. Bind existing measure returning correct type. Do not swap to another field unless it already exists + returns valid val. No suitable measure or wrong type → delegate model-side change to `powerbi-semantic-model` skill / Power BI Modeling MCP (out of scope here), or ask user to add/fix measure.

**What can be data-driven**

| Property | Object.property | Button | Shape | Field value | Rules | Gradient |
|---|---|:--:|:--:|:--:|:--:|:--:|
| Fill color | `fill.fillColor` | ✅ | ✅ | ✅ | ✅ | ✅ |
| Outline/border color | `outline.lineColor` | ✅ | ✅ | ✅ | ✅ | ✅ |
| Text/font color | `text.fontColor` | ✅ | ✅ | ✅ | ✅ | ✅ |
| Text label (string) | `text.text` | ✅ | ✅ | ✅ | — | — |
| Icon color | `icon.lineColor` | ✅ | — | ✅ | ✅ | ✅ |
| Shadow color | `shadow.color` | ✅ | ✅ | ✅ | ✅ | ✅ |
| Glow color | `glow.color` | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Web URL action target** | `visualLink.webUrl` | ✅ | ✅ | ✅ | — | — |

Field value/rules/gradient apply uniformly to **every** color prop. Text label + Web URL target = **field value only**. **Shape CF geometry-independent** — works same on any `tileShape` (rectangle, oval, hexagon, triangle, …).

**Selector requirements (buttons + shapes).** Typed `id`-selectors, not `metadata`/`dataViewWildcard`:

- **Binding must live in `id`-selected entry** (`"selector": { "id": "<state>" }`). Binding in no-selector entry (or omitted `id`) → **silently fails to render**.
- **Buttons — separate `show` entry.** Each object = **two entries**: bare entry (no selector) w/ `show` + state-`id` entry w/ binding.
- **Shapes — object-specific Show placement.** Data-bound vals in `{ "id": "default" }` entry. `fill` + `outline`: `show` in that selected entry. `text`, `shadow`, `glow`: `show` in selectorless entry, bound/style props in selected entry; Desktop ignores `text.show` stored only in selected entry.
- **State selectors (buttons):** `id` = `default`, `hover`, `selected`, or `disabled`. Bind each state's entry independently.
- **Shapes single-state:** `{ "id": "default" }` only; no hover/selected/disabled.

| State `id` | Button | Shape |
|---|:--:|:--:|
| `default` | ✅ | ✅ |
| `hover` | ✅ | — |
| `selected` | ✅ | — |
| `disabled` | ✅ | — |

**Text label.** `text.text` accepts measure returning caption string (e.g. `Btn Label = "Rev YoY: " & FORMAT([Revenue YoY %], "0.0%")`). Only **field value** drives label; rules/gradients drive **colors**, not string.

**Cannot be authored (button/shape CF limits)**

- **`shadow`/`glow`: only `color` data-driven.** Numeric params (`shadowBlur`, `shadowDistance`, `angle`, glow blur) = static `Literal`s, not bindable.
- **Icons: only `icon.lineColor` data-driven.** Glyph (`icon.shapeType`), size, placement static — can't bind icon shape. **Shapes have no `icon` object.**
- **Buttons + shapes support data-driven Web URLs** via selectorless `visualLink` VCO contract. Shapes still lack button state variants (hover, selected, disabled).
- **Label string can't use rules/gradients** — only field-value measure returns text. Web URL target likewise field-value only (URL string).
- **`disabled` renders when button action unavailable.** E.g. `Drillthrough` button w/ no data point selected; `DataFunction` button w/ invalid item reference or required parameter binding.

**Field-value example — formatting.** Bind color prop to color measure.

*Button* — two entries: `show` in Entry 1, binding in `default` state entry:

```json
"fill": [
  { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
  { "properties": { "fillColor": { "solid": { "color": { "expr": { "Measure": { "Expression": { "SourceRef": { "Entity": "Metrics" } }, "Property": "Btn Color" } } } } } }, "selector": { "id": "default" } }
]
```

*Shape* — Show toggle selectorless, binding in `{ "id": "default" }` entry:

```json
"fill": [
  { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
  { "properties": { "fillColor": { "solid": { "color": { "expr": { "Measure": { "Expression": { "SourceRef": { "Entity": "Metrics" } }, "Property": "Btn Color" } } } } } }, "selector": { "id": "default" } }
]
```

Same binding works on `outline.lineColor`, `text.fontColor`, `icon.lineColor` (buttons), `shadow.color`, `glow.color`. `Btn Color` must return valid text color, e.g. `Btn Color = IF([Revenue YoY %] >= 0, "#107C10", "#D13438")`. **Column** → same, wrapped in `Aggregation` (see Type 6). **Rules**/**gradients** → same color slot w/ `Conditional`/`FillRule` from Type 2 / Type 1 — one rule-bound entry per state to react to hover/selected; shapes → `default` entry only. Measure missing/non-color → visual error + field-error indicator → restore/repair measure.

**Field-value example — action (Web URL).** Buttons + shapes: set `visualLink.type` = `'WebUrl'`, bind `webUrl` to measure returning URL string. `visualLink` under `visualContainerObjects` (not `objects`), **no `id` selector**:

```json
"visualLink": [
  { "properties": {
      "show": { "expr": { "Literal": { "Value": "true" } } },
      "type": { "expr": { "Literal": { "Value": "'WebUrl'" } } },
      "webUrl": { "expr": { "Measure": { "Expression": { "SourceRef": { "Entity": "Metrics" } }, "Property": "Btn URL" } } }
  } }
]
```

Same selectorless contract for `actionButton` + `shape`. Bound measure must return URL string; mark `dataCategory: WebUrl` in model, e.g. `Btn URL = "https://learn.microsoft.com/power-bi/create-reports/desktop-buttons"`.

## Selector summary by visual type

| Visual type | CF type | Object/property | Selector |
|-------------|---------|-----------------|----------|
| Tables/matrices | Data bars | `columnFormatting.dataBars` | `metadata` only |
| Tables/matrices | Background / font color | `values.backColor` / `values.fontColor` | `dataViewWildcard + metadata` |
| Tables/matrices | Icons | `values.icon` | `dataViewWildcard + metadata` |
| Tables/matrices | Web URL (differing field) | `values.webURL` | `dataViewWildcard + metadata` (displayed column) |
| Tables/matrices | Image alt text | `accessibility.altTextColumns` | `dataViewWildcard (matchingOption 0) + metadata` (image column) |
| Single-series chart data points | Gradient / rules / field color | Direct target from matrix | `dataViewWildcard` w/ `matchingOption: 1` |
| Category-driven colors | Gradient / rules / field color | Direct target from matrix | Role wildcard for category role, e.g. `{ "data": [{ "roles": ["Category"] }] }` |
| Single-series line markers by category | Gradient / rules / field color | `dataPoint.fill` | `{ "data": [{ "roles": ["Category"] }] }`; omit `lineStyles.markerColor` |
| Dynamic legend series | Gradient / rules / field color | Usually `dataPoint.fill` | `{ "data": [{ "roles": ["Series"] }], "hierarchyMatching": 1 }` |
| Chart data labels | Gradient / rules / field color | `labels.color` | `dataViewWildcard` w/ `matchingOption: 1`; keep series `metadata` selector when targeting one measure |
| Card (`cardVisual`) | Callout / label font color | `value.fontColor` / `label.fontColor` | `{ "id": "default" }` |
| KPI (`kpi`) | Indicator / goal / distance / date font color | `indicator.fontColor`, `goals.*FontColor`, `lastDate.lastDateFontColor` | No selector |
| Azure Maps (`azureMap`) layer fill | Gradient / rules / field color | Icon marker: `bubbleLayer.fillColor`; 3D column / choropleth: `dataPoint.fill`; image marker: unsupported | `{ "data": [{ "dataViewWildcard": { "matchingOption": 1 } }] }`; all-series Legend CF req Desktop build exposing all-series `fx`. Static marker settings in separate unselected `bubbleLayer` entry |
| Azure Maps (`azureMap`) marker rotation | Field value (degrees) | `bubbleLayer.markerRotation` | `{ "data": [{ "dataViewWildcard": { "matchingOption": 1 } }] }` |
| Button (`actionButton`) | Field value / rules / gradient color (fill, outline, text, icon, shadow, glow) + field-value text label + field-value Web URL action target | e.g. `fill.fillColor`, `text.text`, `visualLink.webUrl` | `{ "id": "<state>" }` per color state; `visualLink` no selector |
| Shape (`shape`) | Field value / rules / gradient color (fill, outline, text, shadow, glow) + field-value text label + field-value Web URL action target | e.g. `fill.fillColor`, `text.text`, `visualLink.webUrl` | `{ "id": "default" }` for formatting; selectorless `visualLink` |

> Table = **value-driven CF**. **Static** per-series color (fixed hue per series) → `metadata` selector; see color-strategy.md § Per-Series Colors (see `color-strategy.md`, section `pattern-per-series-colors`).

## Driving field vs. target field

One flow; input + output references independent:

`driver expression` → `FillRule` / `Conditional` → `target selector` → `target property`

E.g. color **Revenue** cell by **Profit %**: Profit % expression in `Input` or `Left`, Revenue via `selector.metadata`, rule on `values.backColor`. Driver = target field → still author both references. Wrong driver/selector → formatting silently dropped; use [selector summary](#selector-summary-by-visual-type).

## Aggregation: columns vs. measures

Driving (or color-source) field must resolve to **one val per formatted cell/point**. Choose expression in order:

1. Driver already a visual query selection → `SelectRef` w/ exact `ExpressionName`.
2. Else DAX measure directly → `Measure`.
3. Else wrap raw column → `Aggregation(Column, Function)`.

| Driver kind | How to reference it | Aggregation wrapper |
|-------------|---------------------|---------------------|
| **Existing visual query selection** | `SelectRef { ExpressionName }` | Use selection as authored; no extra wrapper. |
| **Measure** (DAX) | Directly — `Measure { Expression: SourceRef, Property }` | ❌ None — already aggregated. Wrapping in `Aggregation` invalid. |
| **Column** | `Aggregation { Expression: { Column: {...} }, Function: N }` | ✅ Required — raw `Column` breaks visual. |

`Function` (`N`) = semantic-query `QueryAggregateFunction` enum:

| Function | Meaning | Typical CF use |
|----------|---------|----------------|
| 0 | Sum | Numeric magnitude columns → gradient/rule |
| 1 | Average | Rate / ratio columns |
| 2 | Count (distinct) | Occurrence counts |
| 3 | Min | **Text / color / URL / image** source columns (field-driven) |
| 4 | Max | Text / color columns; "highest wins" |
| 5 | Count (non-null) | Non-null occurrence counts |

> 6–8 (Median, StandardDeviation, Variance) exist but rarely fit CF drivers. **Text/color/URL** source column → `Min` (3) or `Max` (4) (no numeric Sum/Average on text). **Numeric** driving column → `Sum` (0) or `Average` (1), matching visual aggregation. No `First` function; "first/last" text → `Min`/`Max`.

✅ **Correct — measure driver (no wrapper):**
```json
"Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "Profit %" } }
```

✅ **Correct — column driver (Sum-wrapped):**
```json
"Left": {
  "Aggregation": {
    "Expression": { "Column": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "Discount" } },
    "Function": 0
  }
}
```

❌ **Wrong — raw column, no aggregation (breaks visual):**
```json
"Left": { "Column": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "Discount" } }
```

❌ **Wrong — aggregating a measure (already aggregated):**
```json
"Left": { "Aggregation": { "Expression": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "Profit %" } }, "Function": 0 } }
```

Applies identically to gradient `Input`, rule `Left`, field-driven color sources.

## Color value results (hex)

Every authored color literal (gradient stops, rule `Value`, `DefaultValue`, null-strategy `color`) + every hex a **field-driven** source returns = valid hex string, single-quote-wrapped inside `Literal` `Value`:

```json
{ "Literal": { "Value": "'#RRGGBB'" } }
```

| Form | Example | Where valid |
|------|---------|-------------|
| `#RRGGBB` (6-digit) | `"'#118DFF'"` | ✅ Everywhere — gradient stops, rules, field values. **Preferred.** |
| `#RGB` (3-digit shorthand) | `"'#09F'"` | ✅ Parsed (expands to `#0099FF`), incl. gradient stops. |
| `#RRGGBBAA` (8-digit + alpha) | `"'#118DFF80'"` | ⚠️ **Not** accepted in **gradient stops** (client parser reads only `#RGB`/`#RRGGBB` → 8-digit stop breaks interpolation; `validate` flags `PBIR_FILLRULE_STOP_COLOR_INVALID`). May render for **solid** rule/field-value colors via DAX color path — verify in Desktop; prefer prop's transparency setting for opacity. |

Rules:
- Always leading `#` **and** single-quote wrapper inside double quotes: `"'#RRGGBB'"`.
- Hex digits case-insensitive.
- **Field-driven** color (Type 6): source column/measure itself must return an accepted form.

❌ **Invalid hex results** (render black / default / drop format):
- `"'118DFF'"` — missing `#`.
- `"'#12'"`, `"'#1234'"`, `"'#12345'"`, `"'#1234567'"` — wrong length.
- `"'#GGGGGG'"` / `"'#xxxxxx'"` — non-hex chars.
- `"118DFF"` — missing single-quote wrapper.

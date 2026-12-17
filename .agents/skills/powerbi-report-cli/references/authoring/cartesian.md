# Cartesian Visuals (Bar, Column, Line, Scatter)

## Contents

- [Visual Type Families](#visual-type-families)
  - [Column/Bar Family](#columnbar-family)
  - [Line Family](#line-family)
- [Roles & Cardinality](#roles--cardinality)
- [Query Patterns](#query-patterns)
  - [Y Binding — Measure vs Aggregation](#y-binding--measure-vs-aggregation)
  - [Multiple Y Measures](#multiple-y-measures)
  - [Category Drill Hierarchy](#category-drill-hierarchy)
  - [Date Hierarchy Binding](#date-hierarchy-binding)
  - [Sort Definition](#sort-definition)
- [Scatter / Bubble Charts (scatterChart)](#scatter--bubble-charts-scatterchart)
  - [One bubble per group — the single-point pitfall](#one-bubble-per-group--the-single-point-pitfall)
  - ["Remove Values to display x-and-y-axis pairs" error](#remove-values-to-display-x-and-y-axis-pairs-error)
- [Formatting Patterns](#formatting-patterns)
  - [Per-Series Metadata Selector Pattern](#per-series-metadata-selector-pattern)
  - [dataPoint — Color Assignment](#datapoint--color-assignment)


> Examples use illustrative `<table>.<measure>` IDs; substitute your own.

<!-- TOC -->
- [Visual Type Families](#visual-type-families)
  - [Column/Bar Family](#columnbar-family)
  - [Line Family](#line-family)
- [Roles & Cardinality](#roles--cardinality)
- [Query Patterns](#query-patterns)
  - [Y Binding — Measure vs Aggregation](#y-binding--measure-vs-aggregation)
  - [Multiple Y Measures](#multiple-y-measures)
  - [Category Drill Hierarchy](#category-drill-hierarchy)
  - [Date Hierarchy Binding](#date-hierarchy-binding)
  - [Sort Definition](#sort-definition)
- [Scatter / Bubble Charts (scatterChart)](#scatter--bubble-charts-scatterchart)
  - [One bubble per group — the single-point pitfall](#one-bubble-per-group--the-single-point-pitfall)
  - ["Remove Values to display x-and-y-axis pairs" error](#remove-values-to-display-x-and-y-axis-pairs-error)
- [Formatting Patterns](#formatting-patterns)
  - [Per-Series Metadata Selector Pattern](#per-series-metadata-selector-pattern)
  - [dataPoint — Color Assignment](#datapoint--color-assignment)
  - Conditional Colors (continued in `cartesian-part-02.md`)
  - labels — Data Labels (continued in `cartesian-part-02.md`)
  - legend (continued in `cartesian-part-02.md`)
  - categoryAxis / valueAxis (continued in `cartesian-part-02.md`)
    - Invert Axis (`invertAxis`) (continued in `cartesian-part-02.md`)
    - Log Scale (`logAxisScale`) (continued in `cartesian-part-02.md`)
  - layout — Gap & Series Order (continued in `cartesian-part-02.md`)
  - ribbonBands — Stacked Charts (continued in `cartesian-part-02.md`)
  - totals — Stacked Charts (continued in `cartesian-part-02.md`)
  - zoom — Slider Controls (continued in `cartesian-part-02.md`)
  - lineStyles — Line Specific (continued in `cartesian-part-02.md`)
  - markers — Marker Styling (continued in `cartesian-part-02.md`)
  - seriesLabels — End-of-Line Labels (continued in `cartesian-part-02.md`)
  - y2Axis — Secondary Axis (continued in `cartesian-part-03.md`)
  - smallMultiplesLayout — Rows Role (continued in `cartesian-part-03.md`)
- Minimal Examples (continued in `cartesian-part-03.md`)
  - Bar Chart (Minimal) (continued in `cartesian-part-03.md`)
  - Clustered Bar Chart (with Per-Series Color) (continued in `cartesian-part-03.md`)
- Complete Examples (continued in `cartesian-part-03.md`)
  - Clustered Bar Chart with Per-Measure Colors (continued in `cartesian-part-03.md`)
  - Stacked Column Chart with Ribbons and Totals (continued in `cartesian-part-04.md`)
  - Line Chart with Y2 Secondary Axis and Per-Series Styling (continued in `cartesian-part-04.md`)
<!-- /TOC -->

Axis-based charts (category + value axes). Bar/column/line share `Category` + `Y` role pattern; differ in orientation, stacking, line/marker support. `scatterChart` uses different role model (X + Y both aggregates, grouping from `Category`/*Details*); see [Scatter / Bubble Charts](#scatter--bubble-charts-scatterchart).

> **Schema version rule:** copy `$schema` URL from existing `visual.json` in same report. None → fall back to `https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json`.
> Editing existing visuals → **preserve existing schema version**; don't upgrade unless task explicitly requires.

## Visual Type Families

### Column/Bar Family

| PBIR `visualType` | Orientation | Stacking |
|---|---|---|
| `columnChart` | Vertical | Stacked |
| `barChart` | Horizontal | Stacked |
| `clusteredColumnChart` | Vertical | Clustered (side-by-side) |
| `clusteredBarChart` | Horizontal | Clustered (side-by-side) |

### Line Family

| PBIR `visualType` | Fill |
|---|---|
| `lineChart` | Line only |

## Roles & Cardinality

`powerbi-report-author catalog describe <type>` → exact roles, display names, kind (Grouping/Measure), cardinality:

```bash
powerbi-report-author catalog describe barChart
powerbi-report-author catalog describe lineChart
```

`catalog describe lineChart` output:

```json
{
  "requiredRoles": ["Category", "Y"],
  "optionalRoles": ["Series", "Y2", "Rows", "Tooltips"],
  "maxPerRole": { "Series": 1 },
  "roles": {
    "Category":  { "displayName": "Axis",             "kind": "Grouping" },
    "Series":    { "displayName": "Legend",            "kind": "Grouping" },
    "Y":         { "displayName": "Values",            "kind": "Measure"  },
    "Y2":        { "displayName": "Secondary values",  "kind": "Measure"  },
    "Rows":      { "displayName": "Small multiples",   "kind": "Grouping" },
    "Tooltips":  { "displayName": "Tooltips",          "kind": "Measure"  }
  },
  "formattingObjects": [
    "categoryAxis", "dataPoint", "labels", "legend", "lineStyles",
    "markers", "plotArea", "seriesLabels", "smallMultiplesLayout",
    "valueAxis", "y2Axis", "zoom", ...
  ]
}
```

**Key differences:** line → `Y2` (secondary axis), no `Gradient`. Column/bar → `Gradient`, no `Y2`.

## Query Patterns

### Y Binding — Measure vs Aggregation

`Y` accepts both:

- **`Measure`**: authored semantic-model measure (DAX, defined in TMDL):
  ```json
  "field": {
    "Measure": {
      "Expression": { "SourceRef": { "Entity": "<Table>" } },
      "Property": "<MeasureName>"
    }
  }
  ```
  `queryRef`: `"<Table>.<Measure>"`, `nativeQueryRef`: `"<Measure>"`

- **`Aggregation`**: raw column + aggregation function (Sum, Avg, Count, etc.):
  ```json
  "field": {
    "Aggregation": {
      "Expression": {
        "Column": {
          "Expression": { "SourceRef": { "Entity": "<Table>" } },
          "Property": "<Column>"
        }
      },
      "Function": 0
    }
  }
  ```
  `queryRef`: `"Sum(<Table>.<Column>)"`, `nativeQueryRef`: `"Sum of <Column>"`

  Function vals: `0`=Sum, `1`=Avg, `2`=Count, `3`=Min, `4`=Max, `5`=CountNonNull, `6`=Median, `7`=StandardDeviation, `8`=Variance

> **⚠️ nativeQueryRef format:** Aggregation projections req `"Sum of <Column>"` (not `"<Column>"`); raw column name → blank visual, no error. Details: `references/authoring/expressions.md`.

### Multiple Y Measures

Two ways to get multiple series:

1. **Series role**: grouping column (e.g. `Sub-Category`) in `Series` → one measure split per distinct val; each val = own line/bar color; legend mirrors series identity.
2. **Multiple Y projections**: several measures (e.g. Sales, Profit) in `Y` → each = own series; no `Series` needed.

> **Clustered bar/column rule:** distinct color per bar group → per-series `dataPoint.fill` selectors or theme `dataColors`. Do **not** use `defaultColor` on clustered charts → forces every bar + legend entry to same color.

Approach 2 = multiple `Y` projections:

```json
"Y": {
  "projections": [
    {
      "field": { "Aggregation": { "Expression": { "Column": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "Revenue" } }, "Function": 0 } },
      "queryRef": "Sum(Sales.Revenue)",
      "nativeQueryRef": "Sum of Revenue"
    },
    {
      "field": { "Aggregation": { "Expression": { "Column": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "Cost" } }, "Function": 0 } },
      "queryRef": "Sum(Sales.Cost)",
      "nativeQueryRef": "Sum of Cost"
    }
  ]
}
```

### Category Drill Hierarchy

Multiple `Category` fields (e.g. Year → Quarter → Month) = **drill hierarchy**; chart starts at top level, users drill interactively.

`active` = levels **visible on load** (saved drill state):

- **Top level only** (default): `active: true` on first projection only
- **Drilled to a level**: `active: true` on all levels up to + incl. visible level

```json
"Category": {
  "projections": [
    {
      "field": { "Column": { "Expression": { "SourceRef": { "Entity": "Product" } }, "Property": "Category" } },
      "queryRef": "Product.Category",
      "nativeQueryRef": "Category",
      "active": true
    },
    {
      "field": { "Column": { "Expression": { "SourceRef": { "Entity": "Product" } }, "Property": "SubCategory" } },
      "queryRef": "Product.SubCategory",
      "nativeQueryRef": "SubCategory",
      "active": true
    }
  ]
}
```

Both levels `active: true` → loads drilled to SubCategory.

> **Cartesian charts only.** `active` is specific to cartesian Category drill hierarchies. Do **not** set `active` on tableEx/pivotTable projections → triggers drill, columns disappear (see SKILL.md anti-patterns).

### Date Hierarchy Binding

Date column w/ model `variation` (auto date hierarchy) → Category uses `PropertyVariationSource` → `Hierarchy` → `HierarchyLevel` nesting; one projection per level:

```json
"Category": {
  "projections": [
    {
      "field": {
        "HierarchyLevel": {
          "Expression": {
            "Hierarchy": {
              "Expression": {
                "PropertyVariationSource": {
                  "Expression": { "SourceRef": { "Entity": "<Table>" } },
                  "Name": "Variation",
                  "Property": "<DateColumn>"
                }
              },
              "Hierarchy": "Date Hierarchy"
            }
          },
          "Level": "Year"
        }
      },
      "queryRef": "<Table>.<DateColumn>.Variation.Date Hierarchy.Year",
      "nativeQueryRef": "<DateColumn> Year",
      "active": true
    },
    {
      "field": {
        "HierarchyLevel": {
          "Expression": {
            "Hierarchy": {
              "Expression": {
                "PropertyVariationSource": {
                  "Expression": { "SourceRef": { "Entity": "<Table>" } },
                  "Name": "Variation",
                  "Property": "<DateColumn>"
                }
              },
              "Hierarchy": "Date Hierarchy"
            }
          },
          "Level": "Quarter"
        }
      },
      "queryRef": "<Table>.<DateColumn>.Variation.Date Hierarchy.Quarter",
      "nativeQueryRef": "<DateColumn> Quarter",
      "active": false
    }
  ]
}
```

Levels: `Year`, `Quarter`, `Month`, `Day`. `active: true` on starting drill level, `false` on deeper.

### Sort Definition

Default sort → `sortDefinition` at `query` level (sibling of `queryState`):

```json
"query": {
  "queryState": { /* ... */ },
  "sortDefinition": {
    "sort": [
      {
        "field": {
          "Aggregation": {
            "Expression": {
              "Column": {
                "Expression": { "SourceRef": { "Entity": "<Table>" } },
                "Property": "<Column>"
              }
            },
            "Function": 0
          }
        },
        "direction": "Descending"
      }
    ],
    "isDefaultSort": true
  }
}
```

Direction: `"Ascending"` | `"Descending"`.

## Scatter / Bubble Charts (scatterChart)

≠ bar/column/line: **X + Y both `GroupingOrMeasure`** (aggregate per bubble); grouping from **`Category`** (labeled *Details*) or `Series`. Full roles: `powerbi-report-author catalog describe scatterChart`; only non-obvious rules here.

### One bubble per group — the single-point pitfall

Bubble count = distinct vals of **grouping role** (`Category` or `Series`). No effective grouping → X/Y aggregated **once over whole table** → **one point**. Two causes, identical on screen:

- **Mode A — no grouping.** `Category` (+ `Series`) missing/empty → single grand-total row → one real bubble. `validate` emits `PBIR_SCATTER_NO_GROUPING` (warning).
- **Mode B — grouping present, X/Y filter doesn't propagate.** `Category` bound → N rows, but grouping table's filter never reaches X/Y measure table → each group aggregated over **entire** table → identical X/Y → N bubbles stacked on one coordinate. Causes: **inactive relationship**, **wrong cross-filter direction**, **no relationship path** between grouping column's table and X/Y column's table. Fix model relationship (or point X/Y at table grouping actually filters).

> **Not an aggregation-function problem.** `Avg` over per-group Category does **not** collapse groups; one val *per group*, like `Max`. If Avg→Max seems to "fix" it, real change was grouping/relationship. Choose aggregation for meaning, not as workaround.

Mode A vs B: click dot → cross-highlights **all** items = N overlapping bubbles (Mode B); visual's data-point count also shows true row count.

### "Remove Values to display x-and-y-axis pairs" error

Fires when `X` or `Y` bound to **plain Column ref** (grouping field) while measure role like `Size` present. Scatter X/Y MUST each be single aggregate per bubble → **`Aggregation`** (e.g. `Function: 1` = Avg) or **`Measure`**, never raw `Column`. See [Y Binding — Measure vs Aggregation](#y-binding--measure-vs-aggregation) + `nativeQueryRef` rule (`"Sum of <Column>"`) above; same rules for X/Y.

## Formatting Patterns

Discover objects + props:

```bash
powerbi-report-author formatting list-objects <visualType>
powerbi-report-author formatting describe-object <visualType> <object>
powerbi-report-author formatting search <visualType> <regex>
```

> **Prop names vary by visual type.** Always confirm w/ `powerbi-report-author formatting describe-object <type> <object>`.

### Per-Series Metadata Selector Pattern

Multiple Y measures → metadata selectors target specific measure. Selector `metadata` **MUST = projection `queryRef`** (e.g. `"Sum(OrderBreakdown.Profit)"`), not `nativeQueryRef` (e.g. `"Sum of Profit"`):

```json
"dataPoint": [
  {
    "properties": {
      "fill": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 9, "Percent": -0.25 } } } } },
      "fillTransparency": { "expr": { "Literal": { "Value": "18D" } } }
    },
    "selector": {
      "metadata": "Sum(OrderBreakdown.Profit)"
    }
  }
]
```

Applies to `dataPoint`, `labels`, `lineStyles`, `ribbonBands`; sections below note when needed.

### dataPoint — Color Assignment

> **⚠️ Multi-visual pages:** charts sharing measures → define **measure→color mapping before creating any visuals**, apply to every chart; else same measure gets different colors. Full pattern: `color-strategy.md`, section `pattern-cross-visual-measure-color-consistency`.

Per-measure colors via metadata selectors. **Always `Literal` hex** (not `ThemeDataColor`) for explicit colors: `ThemeDataColor` + metadata selectors can silently resolve wrong (white, black).

> **⚠️ Background contrast:** bar/line/point colors MUST contrast w/ page + VCO background. White canvas/card → avoid light/desaturated; pick saturated mid-to-dark hues.

```json
"dataPoint": [
  {
    "properties": {
      "fill": { "solid": { "color": { "expr": { "Literal": { "Value": "'#2E86AB'" } } } } }
    },
    "selector": {
      "metadata": "Sum(OrderBreakdown.Sales)"
    }
  },
  {
    "properties": {
      "fill": { "solid": { "color": { "expr": { "Literal": { "Value": "'#E6553A'" } } } } }
    },
    "selector": {
      "metadata": "Sum(OrderBreakdown.Profit)"
    }
  }
]
```

> **Note:** prop names differ by type (e.g. `fillTransparency` on bar/column vs `transparency` on lineChart). Always verify w/ `powerbi-report-author formatting describe-object <type> dataPoint`.

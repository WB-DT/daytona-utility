# Cartesian Visuals (Bar, Column, Line, Scatter) - Part 2

## Contents

  - [Conditional Colors](#conditional-colors)
  - [labels — Data Labels](#labels--data-labels)
  - [legend](#legend)
  - [categoryAxis / valueAxis](#categoryaxis--valueaxis)
  - [layout — Gap & Series Order](#layout--gap--series-order)
  - [ribbonBands — Stacked Charts](#ribbonbands--stacked-charts)
  - [totals — Stacked Charts](#totals--stacked-charts)
  - [zoom — Slider Controls](#zoom--slider-controls)
  - [lineStyles — Line Specific](#linestyles--line-specific)
  - [markers — Marker Styling](#markers--marker-styling)
  - [seriesLabels — End-of-Line Labels](#serieslabels--end-of-line-labels)


Continuation of `cartesian.md`; open directly from skill reference index.

### Conditional Colors

Routing: `formatting-overview.md` (any appearance change) → this guide (chart family, roles, bindings involved) → `conditional-formatting.md` (exact target, selector, expr). Existing chart, bindings unchanged → skip straight from overview to conditional-formatting.

Data-driven gradients, rules, field-value colors → target matrix + expr patterns in `conditional-formatting-part-02.md`, section `chart-target-capability-matrix`.

Quick routing:

| Visual result | Object/property |
|---------------|-----------------|
| Bar/column or scatter color | `dataPoint.fill` |
| Full non-combo line/area series color | `dataPoint.fill` |
| Single-series non-combo marker color by category | `dataPoint.fill` |
| Single-series non-combo line segment color | `lineStyles.strokeColor` |
| Data-label color | `labels.color` |

Selector by what rule repeats over:

- Single-series data points:
  `{ "data": [{ "dataViewWildcard": { "matchingOption": 1 } }] }`
- Categories, line segments, per-category line markers:
  `{ "data": [{ "roles": ["Category"] }] }`
- Dynamic legend series:
  `{ "data": [{ "roles": ["Series"] }], "hierarchyMatching": 1 }`

Role names vary by type → `catalog describe`; preserve Desktop-authored `metadata` selector when rule targets one measure's labels.

Line charts → prefer inheritance over duplicate rules:

- `legend.matchLineColor: true` → legend symbols = line color.
- `seriesLabels.seriesMatchColor: true` → end labels = series color.
- `lineStyles.areaMatchStrokeColor: true` → shaded area = line color.

Conditional line-segment coloring: single line series only, `lineStyles.strokeColor` + category-role selector. Categorical legend → multiple series → disables segment formatting. Full-series line color on non-combo → historical `dataPoint.fill` path.

Combo charts expose `dataPoint.fill` (line-series color) + `lineStyles.markerColor` (marker), but do not use Gradient, Rules, Field Value conditional formatting on them; static combo-series styling only (see capability matrix).

Marker reqs + anti-patterns → `conditional-formatting-part-07.md`, section `line-marker-legend-and-series-label-consistency`.

Scatter `categoryLabels.color` = one static color for all category labels; no per-label match to bubble.

### labels — Data Labels

Basic labels, all series (barChart reference visual):

```json
"labels": [
  {
    "properties": {
      "show": { "expr": { "Literal": { "Value": "true" } } }
    }
  },
  {
    "properties": {
      "enableTitleDataLabel": { "expr": { "Literal": { "Value": "true" } } },
      "titleBold": { "expr": { "Literal": { "Value": "true" } } },
      "enableBackground": { "expr": { "Literal": { "Value": "true" } } },
      "backgroundColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 2, "Percent": 0.4 } } } } },
      "labelContentLayout": { "expr": { "Literal": { "Value": "'MultiLine'" } } },
      "horizontalAlignment": { "expr": { "Literal": { "Value": "'center'" } } }
    },
    "selector": {
      "metadata": "Sum(OrderBreakdown.Profit)"
    }
  }
]
```

Entry 1 (no selector) = labels on globally. Entry 2 (metadata selector) = one measure: title, bold, background, multi-line.

**Dynamic label title/detail**: bind label content to aggregation exprs w/ `dataViewWildcard` selector (clusteredBarChart reference visual):

```json
"labels": [
  {
    "properties": {
      "show": { "expr": { "Literal": { "Value": "true" } } },
      "labelPosition": { "expr": { "Literal": { "Value": "'InsideCenter'" } } },
      "labelOverflow": { "expr": { "Literal": { "Value": "true" } } },
      "optimizeLabelDisplay": { "expr": { "Literal": { "Value": "true" } } },
      "labelContainerMaxWidth": { "expr": { "Literal": { "Value": "174D" } } },
      "enableTitleDataLabel": { "expr": { "Literal": { "Value": "true" } } },
      "titleContentType": { "expr": { "Literal": { "Value": "'Custom'" } } },
      "enableDetailDataLabel": { "expr": { "Literal": { "Value": "true" } } },
      "detailColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 2, "Percent": 0.6 } } } } },
      "detailTransparency": { "expr": { "Literal": { "Value": "20D" } } },
      "enableBackground": { "expr": { "Literal": { "Value": "true" } } },
      "backgroundColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 2, "Percent": 0 } } } } },
      "backgroundTransparency": { "expr": { "Literal": { "Value": "40D" } } },
      "labelContentLayout": { "expr": { "Literal": { "Value": "'MultiLine'" } } }
    }
  },
  {
    "properties": {
      "dynamicLabelTitle": {
        "expr": {
          "Aggregation": {
            "Expression": { "Column": { "Expression": { "SourceRef": { "Entity": "ListOfOrders" } }, "Property": "State" } },
            "Function": 3
          }
        }
      },
      "dynamicLabelDetail": {
        "expr": {
          "Aggregation": {
            "Expression": { "Column": { "Expression": { "SourceRef": { "Entity": "ListOfOrders" } }, "Property": "Ship Mode" } },
            "Function": 3
          }
        }
      }
    },
    "selector": {
      "data": [{ "dataViewWildcard": { "matchingOption": 1 } }],
      "highlightMatching": 1
    }
  }
]
```

`dataViewWildcard` + `matchingOption: 1` → all data point instances. `Function: 3` = Min. All props: `powerbi-report-author formatting describe-object <type> labels`.

### legend

Bar/column (clusteredBarChart reference visual):

```json
"legend": [{
  "properties": {
    "position": { "expr": { "Literal": { "Value": "'TopCenter'" } } },
    "titleText": { "expr": { "Literal": { "Value": "'Sales for Categories'" } } }
  }
}]
```

Line chart w/ marker rendering (lineChart reference visual):

```json
"legend": [{
  "properties": {
    "legendMarkerRendering": { "expr": { "Literal": { "Value": "'lineAndMarker'" } } },
    "labelColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 6, "Percent": -0.25 } } } } },
    "titleText": { "expr": { "Literal": { "Value": "'Line Chart'" } } },
    "bold": { "expr": { "Literal": { "Value": "false" } } },
    "italic": { "expr": { "Literal": { "Value": "true" } } },
    "underline": { "expr": { "Literal": { "Value": "true" } } }
  }
}]
```

All props + enums: `powerbi-report-author formatting describe-object <type> legend`.

### categoryAxis / valueAxis

categoryAxis (clusteredBarChart reference visual):

```json
"categoryAxis": [{
  "properties": {
    "fontFamily": { "expr": { "Literal": { "Value": "'Georgia'" } } },
    "labelColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 5, "Percent": 0 } } } } },
    "titleText": { "expr": { "Literal": { "Value": "'Category'" } } },
    "titleColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 6, "Percent": 0 } } } } },
    "innerPadding": { "expr": { "Literal": { "Value": "26L" } } },
    "maxMarginFactor": { "expr": { "Literal": { "Value": "24L" } } }
  }
}]
```

valueAxis (clusteredBarChart reference visual):

```json
"valueAxis": [{
  "properties": {
    "start": { "expr": { "Literal": { "Value": "0D" } } },
    "labelDisplayUnits": { "expr": { "Literal": { "Value": "1000D" } } },
    "labelPrecision": { "expr": { "Literal": { "Value": "2L" } } },
    "gridlineStyle": { "expr": { "Literal": { "Value": "'dashed'" } } },
    "gridlineColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 5, "Percent": 0 } } } } },
    "gridlineThickness": { "expr": { "Literal": { "Value": "4D" } } }
  }
}]
```

All props + enums: `powerbi-report-author formatting describe-object <type> categoryAxis` / `powerbi-report-author formatting describe-object <type> valueAxis`.

#### Invert Axis (`invertAxis`)

Reverses axis order.

- **categoryAxis**: category order (e.g. Z→A, or bottom-to-top on bar charts).
- **valueAxis**: numeric direction (e.g. values grow right-to-left on bar charts).

> **User asks to "invert" bar/column chart** → `invertAxis: true` on **both** `categoryAxis` + `valueAxis` unless user explicitly names one axis. Category alone = reorder only; value alone = flip direction only; both = full inversion.

```json
"categoryAxis": [{
  "properties": {
    "invertAxis": { "expr": { "Literal": { "Value": "true" } } }
  }
}],
"valueAxis": [{
  "properties": {
    "invertAxis": { "expr": { "Literal": { "Value": "true" } } }
  }
}]
```

#### Log Scale (`logAxisScale`)

> **⚠️ Confirm w/ user before setting `logAxisScale: true`** if any bound measure/column can be zero or negative (log undefined). Desktop silently falls back to linear w/ warning:
> *"The axis changed to a linear scale to accommodate both positive and negative values."*
>
> **Workflow before enabling `logAxisScale`:**
> 1. Inspect axis-bound columns/measures: zero/negative possible? (e.g. Profit, Discount, Net Change often negative)
> 2. If yes → **warn user before applying log scale** (undefined for ≤0; PBI silently falls back to linear). Use `ask_user` tool to present alternatives, let user choose:
>    - Filter out zero/negative vals (visual- or page-level filter)
>    - Switch to always-positive column/measure (e.g. Sales, Quantity)
>    - DAX measure w/ `ABS()` (req semantic model change)
>    - Keep linear + `labelDisplayUnits` for readability
> 3. Apply `logAxisScale: true` only after user resolves negatives via an alternative above, or confirms all vals positive.

```json
"valueAxis": [{
  "properties": {
    "logAxisScale": { "expr": { "Literal": { "Value": "true" } } }
  }
}]
```

### layout — Gap & Series Order

Clustered charts:

```json
"layout": [{
  "properties": {
    "seriesOrderSorted": { "expr": { "Literal": { "Value": "true" } } },
    "seriesOrderReversed": { "expr": { "Literal": { "Value": "false" } } },
    "clusteredGapSize": { "expr": { "Literal": { "Value": "16D" } } }
  }
}]
```

Stacked (`barChart`, `columnChart`) use different props (e.g. `stackedGapSize` not `clusteredGapSize`). Per type: `powerbi-report-author formatting describe-object <type> layout`.

### ribbonBands — Stacked Charts

Ribbons link same-series segments across categories. `barChart` + `columnChart`.

```json
"ribbonBands": [
  {
    "properties": {
      "show": { "expr": { "Literal": { "Value": "true" } } }
    }
  },
  {
    "properties": {
      "fillTransparency": { "expr": { "Literal": { "Value": "7D" } } },
      "borderShow": { "expr": { "Literal": { "Value": "true" } } },
      "borderColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 5, "Percent": 0.2 } } } } },
      "borderSize": { "expr": { "Literal": { "Value": "4D" } } }
    },
    "selector": {
      "metadata": "Sum(OrderBreakdown.Profit)"
    }
  }
]
```

Entry 1: static `show` toggle. Later entries: per-measure styling via metadata selectors. All props: `powerbi-report-author formatting describe-object <type> ribbonBands`.

### totals — Stacked Charts

Total labels on stacked bars/columns. `barChart` + `columnChart`.

W/ background + per-instance color:

```json
"totals": [
  {
    "properties": {
      "show": { "expr": { "Literal": { "Value": "true" } } },
      "backgroundColor": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 4, "Percent": -0.5 } } } } },
      "backgroundTransparency": { "expr": { "Literal": { "Value": "68D" } } }
    }
  },
  {
    "properties": {
      "color": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 4, "Percent": -0.25 } } } } }
    },
    "selector": {
      "data": [{ "dataViewWildcard": { "matchingOption": 1 } }]
    }
  }
]
```

All props: `powerbi-report-author formatting describe-object <type> totals`.

### zoom — Slider Controls

```json
"zoom": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "showOnValueAxis": { "expr": { "Literal": { "Value": "true" } } },
    "showLabels": { "expr": { "Literal": { "Value": "true" } } },
    "showTooltip": { "expr": { "Literal": { "Value": "true" } } }
  }
}]
```

All props: `powerbi-report-author formatting describe-object <type> zoom`.

### lineStyles — Line Specific

Line width, style, interpolation, markers; metadata selectors for per-series. Full props + enums: `powerbi-report-author formatting describe-object lineChart lineStyles`.

**Types w/ `lineStyles`:** areaChart, lineChart, stackedAreaChart, lineStackedColumnComboChart, lineClusteredColumnComboChart, hundredPercentStackedAreaChart.

**Key props:**

| Property | Type | Description |
|----------|------|-------------|
| `strokeShow` | bool | Show/hide line |
| `strokeWidth` | numeric (D) | Line width px |
| `strokeColor` | fill/color | Line color |
| `strokeTransparency` | numeric (D) | Transparency (0–100) |
| `lineStyle` | enum | `'solid'`, `'dashed'`, `'dotted'`, `'custom'` |
| `strokeDashCap` | enum | `'none'`, `'round'`, `'square'` |
| `strokeLineJoin` | enum | Line join style |
| `showMarker` | bool | Show data-point markers |
| `markerShape` | enum | `'circle'`, `'square'`, `'diamond'`, `'triangle'`, `'x'`, `'shortDash'`, `'longDash'`, `'plus'` |
| `markerSize` | numeric (D) | Marker size px |
| `markerColor` | fill/color | Marker fill color |
| `lineChartType` | enum | Interpolation: `'linear'`, `'smooth'`, `'step'` |

```json
"lineStyles": [
  {
    "properties": {
      "strokeWidth": { "expr": { "Literal": { "Value": "5D" } } },
      "lineChartType": { "expr": { "Literal": { "Value": "'step'" } } },
      "interpolationStep": { "expr": { "Literal": { "Value": "'after'" } } },
      "showMarker": { "expr": { "Literal": { "Value": "true" } } },
      "markerShape": { "expr": { "Literal": { "Value": "'diamond'" } } },
      "markerSize": { "expr": { "Literal": { "Value": "9D" } } },
      "strokeLineJoin": { "expr": { "Literal": { "Value": "'bevel'" } } }
    },
    "selector": {
      "metadata": "Sum(OrderBreakdown.Profit)"
    }
  },
  {
    "properties": {
      "lineStyle": { "expr": { "Literal": { "Value": "'dashed'" } } },
      "strokeWidth": { "expr": { "Literal": { "Value": "4D" } } },
      "lineChartType": { "expr": { "Literal": { "Value": "'smooth'" } } },
      "interpolationSmooth": { "expr": { "Literal": { "Value": "'cardinal'" } } },
      "strokeTransparency": { "expr": { "Literal": { "Value": "11D" } } }
    },
    "selector": {
      "metadata": "Sum(OrderBreakdown.Quantity)"
    }
  },
  {
    "properties": {
      "areaShow": { "expr": { "Literal": { "Value": "true" } } },
      "showMarker": { "expr": { "Literal": { "Value": "true" } } }
    }
  }
]
```

Static entry (no selector) = defaults for all series; metadata-selector entries override specific measures.

### markers — Marker Styling

Marker appearance independent of `lineStyles.showMarker`. All line/area types **+ scatterChart**.

| Property | Type | Description |
|----------|------|-------------|
| `transparency` | numeric (D) | Marker transparency (0–100) |
| `rotation` | numeric (D) | Rotation angle |
| `borderShow` | bool | Show marker border |
| `borderWidth` | numeric (D) | Border width |
| `borderColorMatchFill` | bool | Match border to fill color |
| `borderColor` | fill/color | Marker border color |
| `borderTransparency` | numeric (D) | Border transparency |

### seriesLabels — End-of-Line Labels

Labels at end of each line series (lineChart only). All props: `powerbi-report-author formatting describe-object lineChart seriesLabels`.

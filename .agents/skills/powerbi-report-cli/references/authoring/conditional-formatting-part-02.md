# Conditional Formatting Patterns - Part 2

## Contents

  - [Chart target capability matrix](#chart-target-capability-matrix)
  - [Card](#card)
  - [KPI](#kpi)
  - [Azure Maps layers](#azure-maps-layers)


Continuation of `conditional-formatting.md`. Open directly from skill reference index.

### Chart target capability matrix

Pick formatting object + prop here. Confirm prop against installed CLI before authoring:

```bash
powerbi-report-author formatting describe-object <visualType> <objectName>
```

| Visual family | Direct conditional-color target | Gradient | Rules | Field value | Notes |
|---------------|---------------------------------|----------|-------|-------------|-------|
| Bar/column, stacked, clustered, 100% stacked, ribbon | `dataPoint.fill` | Yes | Yes | Yes | Bar/column/ribbon category or series color. |
| Full line/area series (non-combo) | `dataPoint.fill` | Yes | Yes | Yes | Historical PBIR path for full line path + per-series line color. |
| Combo-chart line series | `dataPoint.fill` | No* | No* | No* | Static series styling. Category-level conditional expressions resolve one color for full line series. |
| Segments within one non-combo line/area series | `lineStyles.strokeColor` | Yes | Yes | Yes | Per-category segment color only. Categorical legend disables segment formatting. |
| Line/area markers (single-series non-combo) | `dataPoint.fill` | Yes | Yes | Yes | Category-role selector; omit `lineStyles.markerColor`. Set `lineStyles.strokeColor` separately if line must stay static. |
| Combo-chart markers | `lineStyles.markerColor` | No* | No* | No* | Static series styling. Category-level conditional expressions resolve one marker color for full series. |
| Scatter/bubble | `dataPoint.fill` | Yes | Yes | Yes | Bubble fill; marker border = separate static/inherited prop. |
| Pie/donut | `dataPoint.fill` | Yes | Yes | Yes | Slice + matching legend-symbol color. |
| Treemap | `dataPoint.fill` | Yes | Yes | Yes | Rectangle/category color. |
| Funnel | `dataPoint.fill` | Yes | Yes | Yes | Funnel stage color. |
| Map, filled map, shape map | `dataPoint.fill` | Yes | Yes | Yes | Bubble, region, or shape fill. |
| Chart data labels | `labels.color` | Yes | Yes | Yes | Bar/column, line/area, combo, pie/donut, treemap families. |
| Scatter category labels | `categoryLabels.color` | No* | No* | No* | One holistic static label color only, not per-bubble/per-category CF. |

*`No*` = value-driven CF unsupported → static styling; see combo limitation below + scatter-label row.

> **Metadata boundary:** CLI type `fill` proves PBIR path + value shape, not that Power BI UI offers CF **fx** button for that prop. Use matrix for documented chart targets only; do not generalize to other `fill` props (axes, reference lines, visual-container colors).

> **Combo limitation:** Gradient, Rules, Field Value unsupported for combo lines + markers → static per-series styling.

> **Line-path routing:** full line path → `dataPoint.fill`; per-category segmented coloring → `lineStyles.strokeColor`. Do not move full-series line rule to `lineStyles.strokeColor`.

### Card

- Rule-based callout + label font colors → `Conditional.Cases[]` structure from Type 2: Rules-Based Formatting.
- Constant → `Literal` color expression.
- `value.fontColor` + `label.fontColor` both `ConstantOrRule`; either accepts constant or rule.
- Both req `selector: { "id": "default" }`. Omitted → can validate but card silently unchanged.
- No gradients; do not use `FillRule` or `linearGradient*`.

### KPI

- Rule-based indicator, goal, distance, date font colors → `Conditional.Cases[]` structure from Type 2: Rules-Based Formatting.
- Constant → `Literal` color expression.

Each prop `ConstantOrRule`, independently constant or rule:

| Property | Use when |
|----------|----------|
| `indicator.fontColor` | Main KPI indicator val, no `Goal` projection bound. |
| `goals.goalFontColor` | Goal/target text; `Goal` projection bound + `goals.showGoal` enabled. Label from `goals.goalText`. |
| `goals.distanceFontColor` | Distance-to-goal text; `Goal` projection bound + `goals.showDistance` enabled. `goals.distanceLabel` = `Value`, `Percent`, or `Value, percent`. |
| `lastDate.lastDateFontColor` | Latest trend-axis date below KPI when `lastDate.show` enabled. Use when KPI has `TrendLine` date/time field. |

- KPI formatting objects use no selector.
- No gradients; do not use `FillRule` or `linearGradient*`.
- `indicator.fontColor` only when KPI has no `Goal` projection. Goal bound → KPI status behavior + supported `goals` color props.

### Azure Maps layers

Azure Maps (`visualType: "azureMap"`) CF on: **icon-marker fill color**, **3D-column fill color**, **choropleth fill color**, **marker rotation**. Image markers: no fill-color CF; use rotation for data-driven image-marker formatting. **Measure-driven magnitude** (marker size, 3D-column height, heat-map weight) driven only by **Size** measure role. Marker border, heat-map color ramp, baseline intensity, radius, transparency: no CF (no ƒx) → static literals.

Conditional fill per target layer:

| Layer | Fill-CF object | Static color property |
|---|---|---|
| Icon marker | `bubbleLayer.fillColor` | `bubbleLayer.fillColor` |
| Image marker | Not supported | Image content from `bubbleLayer.imageData` / `bubbleLayer.imageUrl` |
| 3D column | `dataPoint.fill` | `barChart.defaultColor` (static-only) |
| Choropleth (filled map) | `dataPoint.fill` | `filledMap.defaultColor` (static-only) |

Set `bubbleLayer.markerType` = `"icon"` before marker fill CF. CF expression on `bubbleLayer.fillColor` in wildcard-selected `bubbleLayer` entry. `show`, `sizeByValue`, radius, marker shape, other static marker props → separate unselected `bubbleLayer` entry.

`markerType` = `"image"` → do not add marker fill CF; Desktop disables whole marker Fill group.

Editing older Desktop-authored marker rule → preserve `dataPoint.fill` (current custom-marker builds read it as backward-compat fallback). Do not migrate or dual-write unless target Desktop build tested w/ that shape.

3D-column + choropleth conditional fill only on `dataPoint.fill`; static colors on `barChart.defaultColor` / `filledMap.defaultColor`.

Fill color sources:

- **Field value** (measure/column returning color) → Type 6: Field-Driven Color
- **Rules** (`Conditional.Cases[]`) → Type 2: Rules-Based Formatting
- **Gradient** (`FillRule` / `linearGradient2|3`) → Type 1: Color Gradient (FillRule)

**Summarization (input field aggregation)** — Rules/Gradient `Input` (or `Comparison.Left`) + Field-value column input must resolve to one scalar per location: reference **measure** directly, or wrap **column** in `Aggregation` whose `Function` = format pane *Summarization* dropdown. JSON shape + full `Function` enum → expressions.md § Aggregation Expression (see `expressions.md`, section `aggregation-expression`).

Choropleth (filled map) layer **mutually exclusive w/ `Size` role** — any field on `Size` → Filled map layer disabled, won't render. Leave `Size` projection empty for choropleth.

**Marker rotation** — bind `bubbleLayer.markerRotation` to field producing angle in degrees, under wildcard selector. Measure → direct `Measure`. Column → wrap in `Aggregation` w/ Desktop-selected summarization; do not emit raw `Column`. Rotation entry separate from unselected static marker entry. Rotation CF dialog = **Field value** only; no `FillRule` or `Conditional`. Renders only on directional icon/image markers, not symmetric dots.

**Selector** — fill CF + rotation: `{ "data": [ { "dataViewWildcard": { "matchingOption": 1 } } ] }` (format pane *Apply settings to → Locations: All*). Do not use role selector (`{ "roles": ["Category"] }`); doesn't round-trip.

`Legend` (Series) bound + target Desktop build exposes all-series `fx` → same wildcard selector for all-series rule. Not exposed → remove Legend for value-driven fill, or static per-series `metadata` colors (see color-strategy.md § Per-Series Colors (see `color-strategy.md`, section `pattern-per-series-colors`)).

**Conditional-formatting support by layer**

Rows = CF-capable props + accepted CF styles. Non-CF props (Size-role magnitude, static-only) → map.md § Layers (see `map.md`, section `layers`).

| Layer | CF property | Target object | Field value | Rules | Gradient |
|---|---|---|:--:|:--:|:--:|
| Icon marker | Fill color | `bubbleLayer.fillColor` | ✅ | ✅ | ✅ |
| Icon or image marker | Rotation | `bubbleLayer.markerRotation` | ✅ | — | — |
| Image marker | Fill color | Not supported | — | — | — |
| 3D column | Column fill color | `dataPoint.fill` | ✅ | ✅ | ✅ |
| Choropleth (filled map) | Region fill color | `dataPoint.fill` *(requires empty `Size` role)* | ✅ | ✅ | ✅ |

**Magnitude + static props ≠ CF.** Marker size, 3D-column height, heat-map intensity ← **`Size`** measure role (toggles `bubbleLayer.sizeByValue` / `barChart.heightByValue` / `heatMapLayer.heatMapUseSize`); marker shape/border, heat-map radius, transparency, heat-map color ramp = static `Literal`. None accept `ƒx` (`Conditional` / `FillRule`) → map.md § Layers (see `map.md`, section `layers`).

**Example — gradient fill on icon marker**:

```json
"objects": {
  "bubbleLayer": [
    {
      "properties": {
        "show": { "expr": { "Literal": { "Value": "true" } } },
        "markerType": { "expr": { "Literal": { "Value": "'icon'" } } }
      }
    },
    {
      "properties": {
        "fillColor": {
          "solid": {
            "color": {
              "expr": {
                "FillRule": {
                  "Input": {
                    "Measure": { "Expression": { "SourceRef": { "Entity": "Metrics" } }, "Property": "Revenue YoY %" }
                  },
                  "FillRule": {
                    "linearGradient2": {
                      "min": { "color": { "Literal": { "Value": "'#D13438'" } } },
                      "max": { "color": { "Literal": { "Value": "'#107C10'" } } },
                      "nullColoringStrategy": { "strategy": { "Literal": { "Value": "'asZero'" } } }
                    }
                  }
                }
              }
            }
          }
        }
      },
      "selector": { "data": [{ "dataViewWildcard": { "matchingOption": 1 } }] }
    }
  ]
}
```

Rules → swap `FillRule` input for `Conditional.Cases[]` (Type 2); field-driven → field-value measure/column (Type 6). Enabled 3D-column/choropleth → same expression on `dataPoint.fill`. Never put 3D-column/choropleth CF on `barChart.defaultColor` or `filledMap.defaultColor` (static only).

```json
"dataPoint": [
  {
    "properties": {
      "fill": {
        "solid": {
          "color": {
            "expr": {
              "FillRule": {
                "Input": {
                  "Measure": { "Expression": { "SourceRef": { "Entity": "Metrics" } }, "Property": "Revenue YoY %" }
                },
                "FillRule": {
                  "linearGradient2": {
                    "min": { "color": { "Literal": { "Value": "'#D13438'" } } },
                    "max": { "color": { "Literal": { "Value": "'#107C10'" } } },
                    "nullColoringStrategy": { "strategy": { "Literal": { "Value": "'asZero'" } } }
                  }
                }
              }
            }
          }
        }
      }
    },
    "selector": { "data": [{ "dataViewWildcard": { "matchingOption": 1 } }] }
  }
]
```

**Marker rotation** = Field-only, separate wildcard-selected `bubbleLayer` entry. Direct measure:

```json
"markerRotation": { "expr": { "Measure": { "Expression": { "SourceRef": { "Entity": "Metrics" } }, "Property": "Heading °" } } }
```

Column → Desktop-selected summarization:

```json
"markerRotation": {
  "expr": {
    "Aggregation": {
      "Expression": {
        "Column": {
          "Expression": { "SourceRef": { "Entity": "Routes" } },
          "Property": "Heading"
        }
      },
      "Function": 0
    }
  }
}
```

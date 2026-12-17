# Conditional Formatting Patterns - Part 4

## Contents

- [Type 1: Color Gradient (FillRule)](#type-1-color-gradient-fillrule)
  - [Choose gradient colors by measure meaning](#choose-gradient-colors-by-measure-meaning)
  - [SelectRef Expression](#selectref-expression)


Continuation of `conditional-formatting.md`. Open directly from skill reference index.

## Type 1: Color Gradient (FillRule)

Data-driven color gradients via `linearGradient2` (2-stop) or `linearGradient3` (3-stop).

> ⚠️ **Do not omit `mid` from `linearGradient3`.** Must include all three stops `min`, `mid`, `max`. Two stops → `linearGradient2`; deleting `mid` from `linearGradient3` can cause Desktop render errors or blank table/matrix body.

### Choose gradient colors by measure meaning

Do **not** default to red/white/green for every numeric measure. Scale by measure meaning:

| Measure meaning | Use | Example measures | Color pattern |
|-----------------|-----|------------------|---------------|
| **Magnitude**: "how much?", "more vs less" | Single-hue `linearGradient2` | Sales, Revenue, Units, Gross Margin %, Count, COGS | Light tint of one theme `dataColors[N]` → base/saturated theme color |
| **Sentiment / variance**: "good vs bad?", negative vs positive, performance vs target | Divergent `linearGradient3` | Profit variance, MoM %, YoY %, vs target, budget variance | Bad color → neutral midpoint → good color |

**Rule of thumb:** "low → high" → light-to-dark of one color. "bad → good" w/ meaningful neutral (usually zero or target) → divergent red/neutral/green.

Examples:
- `Sales`, `Units`, `Gross Margin %` as absolute magnitude → `#DEEFFF` → `#118DFF` (or other light-to-dark pair from one theme `dataColors` entry).
- `Units MoM %`, `Profit variance`, `Actual vs Target %` → divergent only when negative = bad, positive = good.

> ⚠️ **No sentiment colors for pure magnitude.** Red/green implies judgment; low Sales ≠ "bad" unless user asked for performance/target/variance semantics.

**Supported chart targets:**

- `dataPoint.fill`: bar/column, ribbon, combo-column, scatter, pie/donut, treemap, funnel, map families.
- `dataPoint.fill`: full line/area series color.
- `dataPoint.fill`: per-category markers on single-series non-combo line/area; omit `lineStyles.markerColor`.
- `lineStyles.strokeColor`: segments within one non-combo line/area series.
- `labels.color`: supported chart data labels.

Outer prop changes; nested `solid.color.expr.FillRule` stays same. Use capability matrix above, don't copy `dataPoint.fill` to every chart.

**Tables/matrices:** add entry to `values` object array (NOT `columnFormatting`) with:
- `selector` w/ `data: [{ dataViewWildcard: { matchingOption: 1 } }]` + `metadata` = measure's queryRef.
- `FillRule` whose `Input` follows driver-expression decision path: `SelectRef` if driver = existing visual query selection; else `Measure` or `Aggregation(Column, Function)`.

### SelectRef Expression

`SelectRef` references existing visual query selection by expression name:

```json
{
  "SelectRef": {
    "ExpressionName": "metrics.NetIncome"
  }
}
```

Referenced selection must exist + return val compatible w/ target prop. Do not invent `ExpressionName`; no matching selection → `Measure` or `Aggregation(Column, Function)` per decision path.

> ⚠️ **Do NOT use `columnFormatting`** for table/matrix CF, except data bars (Type 4). `columnFormatting` = static styling (alignment, display units, etc.). Desktop writes other CF via "cell elements" to `values` array. Gradient FillRule under `columnFormatting` → `validate` error `PBIR_CF_GRADIENT_IN_COLUMN_FORMATTING`.

> 🔴 **Outer color uses `expr`; gradient-stop colors do not.**
>
> ```text
> Correct:   outer color → expr → FillRule → stop color → Literal
> Incorrect: outer color → expr → FillRule → stop color → expr → Literal
> ```
>
> Double-wrapped stop can break query rebuilding report-wide + crash Desktop's FillRule visitor. `powerbi-report-author validate` → `PBIR_FILLRULE_STOP_DOUBLE_WRAP`; still verify gradients after Desktop reload.

> ℹ️ `FillRule` gradients also work on **`fontColor`** (not just `backColor`) — identical structure under `values[].properties.fontColor.solid.color.expr.FillRule`.

**Pivot table / matrix magnitude gradient example** (entry in `values` array inside `objects`):

```json
{
  "properties": {
    "backColor": {
      "solid": {
        "color": {
          "expr": {
            "FillRule": {
              "Input": {
                "SelectRef": { "ExpressionName": "metrics.NetIncome" }
              },
              "FillRule": {
                "linearGradient2": {
                  "min": {
                    "color": { "Literal": { "Value": "'#DEEFFF'" } }
                  },
                  "max": {
                    "color": { "Literal": { "Value": "'#118DFF'" } }
                  },
                  "nullColoringStrategy": {
                    "strategy": { "Literal": { "Value": "'noColor'" } }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }],
    "metadata": "metrics.NetIncome"
  }
}
```

`metadata` + `ExpressionName` must match measure's `queryRef` from visual's `queryState`.

**Pivot table / matrix sentiment or variance gradient example** (entry in `values` array inside `objects`):

```json
{
  "properties": {
    "backColor": {
      "solid": {
        "color": {
          "expr": {
            "FillRule": {
              "Input": {
                "SelectRef": { "ExpressionName": "metrics.NetIncome" }
              },
              "FillRule": {
                "linearGradient3": {
                  "min": {
                    "color": { "Literal": { "Value": "'#FF0000'" } },
                    "value": { "Literal": { "Value": "-5000000D" } }
                  },
                  "mid": {
                    "color": { "Literal": { "Value": "'#FFFFFF'" } },
                    "value": { "Literal": { "Value": "0D" } }
                  },
                  "max": {
                    "color": { "Literal": { "Value": "'#00FF00'" } },
                    "value": { "Literal": { "Value": "5000000D" } }
                  },
                  "nullColoringStrategy": {
                    "strategy": { "Literal": { "Value": "'asZero'" } }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }],
    "metadata": "metrics.NetIncome"
  }
}
```

**Chart vs table/matrix CF:**
| Aspect | Charts (`dataPoint`) | Pivot Tables (`values`) |
|--------|---------------------|------------------------|
| Object | `dataPoint` | `values` |
| Property | `fill` | `backColor` or `fontColor` |
| Input ref | `Measure` + `SourceRef` (DAX measures) or `Aggregation` (columns) | `SelectRef` + `ExpressionName` |
| Selector | Instance wildcard or category/series role wildcard; per-measure labels can keep `metadata` | `data: [{ dataViewWildcard }]` + `metadata` |
| `matchingOption` | `1` when `dataViewWildcard` used | `1` |

Value-driven CF: never attach `metadata` to `dataPoint.fill` → silent failure. `metadata` still valid for static per-measure `Literal` fills + `labels.color` targeting one measure.

**3-color sentiment / variance gradient** (linearGradient3) — only when negative/positive = bad/good:

```json
{
  "solid": {
    "color": {
      "expr": {
        "FillRule": {
          "Input": {
            "Measure": {
              "Expression": { "SourceRef": { "Entity": "metrics" } },
              "Property": "GrossMargin"
            }
          },
          "FillRule": {
            "linearGradient3": {
              "min": {
                "color": { "Literal": { "Value": "'#FF0000'" } },
                "value": { "Literal": { "Value": "-0.01D" } }
              },
              "mid": {
                "color": { "Literal": { "Value": "'#FFFF00'" } },
                "value": { "Literal": { "Value": "0D" } }
              },
              "max": {
                "color": { "Literal": { "Value": "'#00FF00'" } },
                "value": { "Literal": { "Value": "0.01D" } }
              },
              "nullColoringStrategy": {
                "strategy": { "Literal": { "Value": "'asZero'" } }
              }
            }
          }
        }
      }
    }
  }
}
```

**2-color gradient** (linearGradient2) — omit `mid`:

```json
{
  "fillRule": {
    "linearGradient2": {
      "min": { "color": { "Literal": { "Value": "'#DEEFFF'" } } },
      "max": { "color": { "Literal": { "Value": "'#118DFF'" } } },
      "nullColoringStrategy": {
        "strategy": { "Literal": { "Value": "'noColor'" } }
      }
    }
  }
}
```

Stop `value` omitted → PBI auto-calculates from data range.

> **Optional midpoint / split scales (`linearGradient3`).** `mid` **color** required (see warning above); `mid` **`value`** optional:
> - Omit **all** three `value`s → `min`→`mid`→`max` spread evenly over auto min/max (one continuous scale).
> - Set **only** `mid.value` (min/max auto) → **two independent scales**: `min`→`mid` below midpoint, `mid`→`max` above, each scaled vs actual data min/max → off-center midpoint (e.g. `0` for variance) honored exactly. Use for "diverging around fixed pivot" (variance vs target, YoY around zero).
> - `linearGradient2` has **no** midpoint → fixed pivot requires `linearGradient3`.

> ⚠️ **Stop colors must be `#RGB` or `#RRGGBB`.** Client parser (`isHexString`) accepts only 3/6-digit hex; anything else (8-digit `#RRGGBBAA`, named/theme color, quote-corrupted string) dropped by `filterToHex` → stop renders wrong + Desktop CF dialog can't reload it. `validate` → `PBIR_FILLRULE_STOP_COLOR_INVALID`. (*Structurally* malformed stop — `expr` wrapper — = different, harder failure: see report-wide `PBIR_FILLRULE_STOP_DOUBLE_WRAP` note above.)

> ⚠️ **FillRule stops must use `Literal` hex** — `ThemeDataColor` silently renders black inside `linearGradient2` / `linearGradient3` stops. Theme-aware → read `dataColors[N]` from theme file, compute lighter tint (blend 40-60% toward `#FFFFFF`) for min stop.

**Single-series bar/column charts** (most common): value-gradient, highest bar darkest, lowest lightest:

```json
"dataPoint": [{
  "properties": {
    "fill": {
      "solid": {
        "color": {
          "expr": {
            "FillRule": {
              "Input": {
                "Measure": {
                  "Expression": { "SourceRef": { "Entity": "<table>" } },
                  "Property": "<measure>"
                }
              },
              "FillRule": {
                "linearGradient2": {
                  "min": { "color": { "Literal": { "Value": "'#D0E8F5'" } } },
                  "max": { "color": { "Literal": { "Value": "'#56B4E9'" } } },
                  "nullColoringStrategy": {
                    "strategy": { "Literal": { "Value": "'noColor'" } }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }]
  }
}]
```

Key reqs:
- **`Input`** → Y-axis measure (Measure or Aggregation field)
- **`selector`** must be `data: [{ dataViewWildcard: { matchingOption: 1 } }]` — w/o it gradient doesn't render
- **Min color**: light tint of base (blend ~50% toward white)
- **Max color**: base at full saturation (never darker — avoid black)
- ⚠️ **Stops use `Literal` directly (no `expr` wrapper)** — see 🔴 warning under [Type 1](#type-1-color-gradient-fillrule) (prevents Desktop crash `visitFillRuleStop`).

**Null coloring strategies:**

| Strategy | Behavior |
|----------|----------|
| `"asZero"` | Nulls = zero → matching gradient color |
| `"noColor"` | No color (transparent/default) |
| `"specificColor"` | `color` prop from strategy object |

`specificColor` **requires** sibling `color` node; other two must **not** carry one:

✅ **Correct — `specificColor` w/ color:**
```json
"nullColoringStrategy": {
  "strategy": { "Literal": { "Value": "'specificColor'" } },
  "color": { "Literal": { "Value": "'#CCCCCC'" } }
}
```

❌ **Wrong — `specificColor` w/o `color`** (nulls → no color; `validate` → `PBIR_FILLRULE_NULL_STRATEGY_COLOR_MISSING`):
```json
"nullColoringStrategy": { "strategy": { "Literal": { "Value": "'specificColor'" } } }
```

❌ **Wrong — unknown strategy string** (only three literals above valid):
```json
"nullColoringStrategy": { "strategy": { "Literal": { "Value": "'transparent'" } } }
```

`nullColoringStrategy` optional; omit node → nulls unformatted.

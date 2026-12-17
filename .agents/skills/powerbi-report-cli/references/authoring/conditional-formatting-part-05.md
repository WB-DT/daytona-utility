# Conditional Formatting Patterns - Part 5

## Contents

- [Type 2: Rules-Based Formatting](#type-2-rules-based-formatting)
  - [Number vs percent thresholds (and percentile)](#number-vs-percent-thresholds-and-percentile)
  - [Rule bounds: one-sided vs two-sided ranges](#rule-bounds-one-sided-vs-two-sided-ranges)


Continuation of `conditional-formatting.md`. Open directly from skill reference index.

## Type 2: Rules-Based Formatting

Colors by value conditions via `Conditional.Cases[]` inside color prop. Same structure for charts (`dataPoint.fill`) + tables/matrices (`values.backColor` / `values.fontColor`).

> ⚠️ No `backColorRule` / `fontColorRule` prop — don't exist. Rules = `Conditional.Cases[]` inside standard color path (`backColor.solid.color.expr.Conditional`).

> **`fontColor` skipped on sparkline columns.** `backColor`/`fontColor` rule works on ordinary columns; `fontColor` rule on sparkline column ignored (`backColor` still applies).

> ⚠️ **Every color band users must edit in Desktop = explicit `Cases[]` entry.** Desktop renders `DefaultValue` but CF dialog doesn't expose it as editable rule row. Do not encode intended low/red band only as `DefaultValue`; add explicit comparison (e.g. `< 1000000`), reserve `DefaultValue` for blanks/unmatched. May repeat lowest-band color when safest fallback.

**Table/matrix example** (entry in `values` array):

```json
{
  "properties": {
    "backColor": {
      "solid": {
        "color": {
          "expr": {
            "Conditional": {
              "Cases": [
                {
                  "Condition": {
                    "Comparison": {
                      "ComparisonKind": 2,
                      "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                      "Right": { "Literal": { "Value": "500D" } }
                    }
                  },
                  "Value": { "Literal": { "Value": "'#1AAB40'" } }
                },
                {
                  "Condition": {
                    "Comparison": {
                      "ComparisonKind": 2,
                      "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                      "Right": { "Literal": { "Value": "0D" } }
                    }
                  },
                  "Value": { "Literal": { "Value": "'#FFFFFF'" } }
                },
                {
                  "Condition": {
                    "Comparison": {
                      "ComparisonKind": 3,
                      "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                      "Right": { "Literal": { "Value": "0D" } }
                    }
                  },
                  "Value": { "Literal": { "Value": "'#D64554'" } }
                }
              ]
            }
          }
        }
      }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }],
    "metadata": "Sum(Sales.TotalProfit)"
  }
}
```

> Three ordered cases cover every val (`>= 500` green, `>= 0` white, `< 0` red) → no `DefaultValue` needed; each = editable dialog rule.

**Chart example** (entry in supported chart object array):

```json
{
  "properties": {
    "<colorProperty>": {
      "solid": {
        "color": {
          "expr": {
            "Conditional": {
              "Cases": [
                {
                  "Condition": {
                    "Comparison": {
                      "ComparisonKind": 2,
                      "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                      "Right": { "Literal": { "Value": "500D" } }
                    }
                  },
                  "Value": { "Literal": { "Value": "'#1AAB40'" } }
                },
                {
                  "Condition": {
                    "Comparison": {
                      "ComparisonKind": 3,
                      "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                      "Right": { "Literal": { "Value": "500D" } }
                    }
                  },
                  "Value": { "Literal": { "Value": "'#118DFF'" } }
                }
              ]
            }
          }
        }
      }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }]
  }
}
```

Replace `<colorProperty>` + containing object per capability matrix, e.g.:

| Result | Object | Replace `<colorProperty>` with |
|--------|--------|--------------------------------|
| Bar/column/slice/rectangle/bubble color | `dataPoint` | `fill` |
| Full line/area series color | `dataPoint` | `fill` |
| Single-series line/area marker color by category | `dataPoint` | `fill` |
| Single-series line segment color | `lineStyles` | `strokeColor` |
| Data-label color | `labels` | `color` |

**Key rules:**

- All keys **PascalCase**: `Conditional`, `Cases`, `Condition`, `Comparison`, `ComparisonKind`, `Value`, `DefaultValue`.
- Operator = **`Comparison`** (not `Compare`).
- `Left` must self-aggregate: `Measure` (already aggregated) or `Column` wrapped in `Aggregation { Expression: Column, Function: N }`. Raw `Column` in `Left` breaks visual. Full `Function` enum + valid/invalid examples → Aggregation: columns vs. measures.
- `DefaultValue` = fallback color when no case matches.
- "Not equal" → `Not { Expression: { Comparison: { ComparisonKind: 0, ... } } }`; no `NotEqual` `ComparisonKind`.

**Selector requirements (critical — wrong selector silently drops all formatting):**

| Visual type | Required selector | Notes |
|-------------|-------------------|-------|
| Tables/matrices | `{ "data": [{ "dataViewWildcard": { "matchingOption": 1 } }], "metadata": "<queryRef>" }` | Both `data` AND `metadata` req — either alone fails |
| Single-series chart points | `{ "data": [{ "dataViewWildcard": { "matchingOption": 1 } }] }` | Matches identity-bearing instances, excludes totals |
| Category-role chart rules | `{ "data": [{ "roles": ["Category"] }] }` | Replace `Category` w/ visual's actual category role name |
| Dynamic legend-series rules | `{ "data": [{ "roles": ["Series"] }], "hierarchyMatching": 1 }` | `hierarchyMatching: 1` = Partial; enables per-series evaluation |

**`ComparisonKind` values:**

| Value | Operator | Meaning |
|-------|----------|---------|
| 0 | `==` | Equal |
| 1 | `>` | Greater Than |
| 2 | `>=` | Greater Than or Equal |
| 3 | `<` | Less Than |
| 4 | `<=` | Less Than or Equal |

### Number vs percent thresholds (and percentile)

Threshold = `Right` operand of each `Comparison`. Desktop rules dialog: per-boundary **Number / Percent** dropdown — only two kinds, encoded differently:

| Threshold kind | Meaning | `Right` encoding |
|----------------|---------|------------------|
| **Number** (default) | Fixed absolute cutoff | `Literal` — `{ "Literal": { "Value": "500D" } }` |
| **Percent** | Percent **of based-on field's min→max range**; recomputed as data changes | `RangePercent` (see below) |
| **Percentile** | *Not a CF threshold kind* | — unsupported; see note |

> 📊 **Percent kind availability (tables/matrices *and* charts):** any Type-2 rules visual w/ category grouping — table/matrix rows or chart **Category/Axis**. Desktop preconditions (`disableAutoRange = !hasGrouping || totalMatchingOption.disableAutoRange`):
> - **Grouping req.** No grouping (e.g. single-value card) → **Number only**.
> - **Instances, not totals.** Rule must target instances via `matchingOption: 1` (`InstancesOnly`). `InstancesAndTotals` (`0`, default) or `TotalsOnly` (`2`) → Desktop **disables** Percent, boundary falls back to Number.

**Number thresholds on percentage-valued measure.** Based-on field itself a percentage (e.g. `Margin %` stored `0.25` for 25%) → Number threshold = **actual decimal**: `0.25D`, never `25D` (matches Desktop guidance: *Number*, not *Percent*, w/ decimals). *Percent* kind = different concept (percent of value range, not field units).

> 🟢 **Detect percentage field before authoring Number threshold.** Read based-on field (rule's `Left`) in **semantic model**, inspect `formatString` (TMDL `measure`/`column` line, or `formatString` in `model.bim`). Look for **active `%` token** — `%` **not** escaped as `\%` and **not** inside quoted literal (`"…"`).
> - Active `%` (e.g. `0.0%`, `#,0.0%;-#,0.0%`, `0.0%;-0.0%;0.0%`) → stored as **decimal**, PBI ×100 for display → **Number** `Literal` w/ decimal (`0.25D` for 25%).
> - **Escaped/quoted** `%` (`0\%`, `0"%"`) → literal `%` **w/o** ×100; stored = displayed → type as-is (`25` displays `25%` → author `25D`).
> - Unsure → compare stored vals vs display: `0.0%` storing `0.25` shows `25%` (author `0.25`); `0\%` storing `25` shows `25%` (author `25`).
> - No active `%` → type val as-is.
>
> `validate` is structural on PBIR only, does **not** read model → can't enforce; agent must check (needs local `.pbip` semantic model or live model via Modeling MCP). Do **not** use *Percent* (`RangePercent`) just because field is a percentage.

**Percent-of-range thresholds (`RangePercent`).** Not static: Desktop resolves vs current **min + max of based-on field** → cutoff moves w/ data range (e.g. "top 25% of range"). Encode `Right` as `RangePercent` w/ `Min`/`Max` = global aggregate min/max of based-on field:

- `Percent` = fraction **0–1** (Desktop shows 0–100; ÷100 — `25` → `0.25`).
- `Min` / `Max` wrap based-on field: `ScopedEval` → `Aggregation` (`Function` **3 = Min**, **4 = Max**) → `ScopedEval` w/ `AllRolesRef` scope. Field inside `Min`/`Max` must = **same** field as rule's `Left`.

```json
{
  "Condition": {
    "Comparison": {
      "ComparisonKind": 2,
      "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
      "Right": {
        "RangePercent": {
          "Percent": 0.25,
          "Min": {
            "ScopedEval": {
              "Expression": {
                "Aggregation": {
                  "Expression": {
                    "ScopedEval": {
                      "Expression": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                      "Scope": [{ "AllRolesRef": {} }]
                    }
                  },
                  "Function": 3
                }
              },
              "Scope": []
            }
          },
          "Max": {
            "ScopedEval": {
              "Expression": {
                "Aggregation": {
                  "Expression": {
                    "ScopedEval": {
                      "Expression": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } },
                      "Scope": [{ "AllRolesRef": {} }]
                    }
                  },
                  "Function": 4
                }
              },
              "Scope": []
            }
          }
        }
      }
    }
  },
  "Value": { "Literal": { "Value": "'#1AAB40'" } }
}
```

`Min`/`Max` shape = fixed boilerplate; only inner based-on field + `Percent` val change. Both boundaries **within one rule** same kind (both Number or both Percent) — see [Rule bounds: one-sided vs two-sided ranges](#rule-bounds-one-sided-vs-two-sided-ranges).

**Charts: identical `RangePercent` encoding.** Not table/matrix-only — same `Right` `RangePercent` block in chart color object (e.g. `dataPoint.fill`; object/prop per visual → [Type 2 chart example](#type-2-rules-based-formatting) + capability matrix), w/ chart **instances-only** selector `{ "data": [{ "dataViewWildcard": { "matchingOption": 1 } }] }` (no `metadata`). `Min`/`Max` inner field still = rule's based-on `Left`; same grouping/instances preconditions (Category/Axis = grouping).

> ⚠️ **Percentile thresholds unsupported** in CF on **any** visual (tables, matrices, charts). Dialog offers only *Number* + *Percent*; no percentile kind, no expression encodes one. (`Percentile { Expression, K, Exclusive }` = DAX aggregation for **summarizing a field**, not CF threshold.) Approximate → measure computing percentile (e.g. `PERCENTILEX.INC`), compare based-on field vs that measure or absolute Number.

> ℹ️ **Gradient stops not percent/percentile either.** `FillRule` `min`/`mid`/`max` stop = **auto** (omit `value` → data lowest/highest) or **absolute custom number** (`value` `Literal`). Never put `RangePercent` in gradient stop — percent = *rules-only*. See Type 1.

### Rule bounds: one-sided vs two-sided ranges

One-sided `Cases[]` entries (single `Comparison`, as above) **valid + render correctly**. Use freely; do **not** pad w/ synthetic sentinel bounds to force closed range. Every color band incl. default/"else" = explicit `Cases[]` entry, not `DefaultValue` (see [Type 2: Rules-Based Formatting](#type-2-rules-based-formatting)).

Two-sided `Condition.And` only for **interior** bands needing floor + ceiling. **Outermost** bands open-ended (single `Comparison`) → full domain covered; do **not** add sentinel outer bounds unless verified business-domain limits (sentinel leaves vals beyond it uncovered). Both `Comparison`s in interior band use **same threshold kind** on `Right` (both `Literal` Number or both `RangePercent`):

```json
"Cases": [
  {
    "Condition": { "Comparison": { "ComparisonKind": 2, "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } }, "Right": { "Literal": { "Value": "500D" } } } },
    "Value": { "Literal": { "Value": "'#1AAB40'" } }
  },
  {
    "Condition": {
      "And": {
        "Left":  { "Comparison": { "ComparisonKind": 2, "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } }, "Right": { "Literal": { "Value": "0D" } } } },
        "Right": { "Comparison": { "ComparisonKind": 3, "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } }, "Right": { "Literal": { "Value": "500D" } } } }
      }
    },
    "Value": { "Literal": { "Value": "'#FFFFFF'" } }
  },
  {
    "Condition": { "Comparison": { "ComparisonKind": 3, "Left": { "Measure": { "Expression": { "SourceRef": { "Entity": "Sales" } }, "Property": "TotalProfit" } }, "Right": { "Literal": { "Value": "0D" } } } },
    "Value": { "Literal": { "Value": "'#D64554'" } }
  }
]
```

**Rules:**

- `And { Left, Right }` + `Comparison { ComparisonKind, Left, Right }` **PascalCase** (matches Desktop serializer).
- Every `Comparison` in rule: **same `Left`** (based-on field); both bounds of interior `And` band: **same threshold kind** on `Right`.
- Desktop canonical operators: lower **`>=` (2)**, upper **`<` (3)** — keep ordering → contiguous `[min, max)` bands, no gaps/overlaps.
- Cases evaluate top-down (first match wins); order so intended band reached first.
- Outermost bands open-ended; interior `And` band only where color needs floor + ceiling.

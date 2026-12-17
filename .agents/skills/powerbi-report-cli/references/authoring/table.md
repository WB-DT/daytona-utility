# Table & Matrix Visual Authoring Guide

## Contents

- [Default Rule — Grow to Fit](#default-rule--grow-to-fit)
- [Table (`tableEx`)](#table-tableex)
- [Matrix (`pivotTable`)](#matrix-pivottable)
- [Theme Approach](#theme-approach)
- [Row Banding (Table & Matrix)](#row-banding-table--matrix)
  - [Values Object Properties](#values-object-properties)
  - [Table/Matrix Formatting Regions](#tablematrix-formatting-regions)
  - [Style Presets for Tables](#style-presets-for-tables)
  - [`backColor` vs `backColorPrimary` — Different Purposes](#backcolor-vs-backcolorprimary--different-purposes)
  - [`fontColor` vs `fontColorPrimary` — Different Purposes (pivotTable)](#fontcolor-vs-fontcolorprimary--different-purposes-pivottable)
  - [Full Table Example with Custom Styling](#full-table-example-with-custom-styling)
- [Conditional Formatting](#conditional-formatting)
- [Column width (static)](#column-width-static)
- [References](#references)


Tables (`tableEx`) and matrices (`pivotTable`) in PBIR format.

## Default Rule — Grow to Fit

**Always** set both in `columnHeaders` unless user explicitly opts out:

| Property | Value | Effect |
|----------|-------|--------|
| `autoSizeColumnWidth` | `true` | Auto column sizing |
| `columnAdjustment` | `growToFit` | Columns fill visual width (`fitToContent` = shrink-wrap) |

Already in templates below. Report-wide via theme → [Theme Approach](#theme-approach).

---

## Table (`tableEx`)

Flat tabular data; columns bound to `Values` role.

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 20, "y": 20, "z": 1000, "height": 400, "width": 700, "tabOrder": 1000 },
  "visual": {
    "visualType": "tableEx",
    "query": {
      "queryState": {
        "Values": {
          "projections": [
            {
              "field": { "Column": { "Expression": { "SourceRef": { "Entity": "<Table>" } }, "Property": "<Column1>" } },
              "queryRef": "<Table>.<Column1>",
              "nativeQueryRef": "<Column1>"
            },
            {
              "field": { "Column": { "Expression": { "SourceRef": { "Entity": "<Table>" } }, "Property": "<Column2>" } },
              "queryRef": "<Table>.<Column2>",
              "nativeQueryRef": "<Column2>"
            }
          ]
        }
      }
    },
    "objects": {
      "columnHeaders": [{
        "properties": {
          "columnAdjustment": {
            "expr": { "Literal": { "Value": "'growToFit'" } }
          },
          "autoSizeColumnWidth": {
            "expr": { "Literal": { "Value": "true" } }
          }
        }
      }]
    }
  }
}
```

---

## Matrix (`pivotTable`)

Row grouping, column grouping, value aggregation. **User asks for "matrix" → this template.**

| Role | Purpose |
|------|---------|
| `Rows` | Row grouping (hierarchy levels) |
| `Columns` | Column grouping |
| `Values` | Aggregated measures |

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<20hexchars>",
  "position": { "x": 20, "y": 20, "z": 1000, "height": 400, "width": 700, "tabOrder": 1000 },
  "visual": {
    "visualType": "pivotTable",
    "query": {
      "queryState": {
        "Rows": {
          "projections": [{
            "field": { "Column": { "Expression": { "SourceRef": { "Entity": "<Table>" } }, "Property": "<RowField>" } },
            "queryRef": "<Table>.<RowField>",
            "nativeQueryRef": "<RowField>"
          }]
        },
        "Values": {
          "projections": [{
            "field": { "Measure": { "Expression": { "SourceRef": { "Entity": "<Table>" } }, "Property": "<Measure>" } },
            "queryRef": "<Table>.<Measure>",
            "nativeQueryRef": "<Measure>"
          }]
        }
      }
    },
    "objects": {
      "columnHeaders": [{
        "properties": {
          "columnAdjustment": {
            "expr": { "Literal": { "Value": "'growToFit'" } }
          },
          "autoSizeColumnWidth": {
            "expr": { "Literal": { "Value": "true" } }
          }
        }
      }]
    },
    "expansionStates": [/* see expressions.md — "roles": ["Rows"]; only for hierarchy visuals */]
  }
}
```

---

## Theme Approach

Grow-to-fit on **every** table + matrix → add to theme `visualStyles` (plain JSON values, not PBIR `expr` wrappers):

```json
"visualStyles": {
  "tableEx": {
    "*": {
      "columnHeaders": [{
        "autoSizeColumnWidth": true,
        "columnAdjustment": "growToFit"
      }]
    }
  },
  "pivotTable": {
    "*": {
      "columnHeaders": [{
        "autoSizeColumnWidth": true,
        "columnAdjustment": "growToFit"
      }]
    }
  }
}
```

> ⚠️ Do NOT use `"*"` as visual type key — `columnHeaders` is table/matrix-specific; may break other types.
>
> Visual-level `objects` override theme `visualStyles`. Full cascade: `references/authoring/formatting-overview.md`.

---

## Row Banding (Table & Matrix)

`tableEx` + `pivotTable` alternate rows via **Primary/Secondary color pair**.

### Values Object Properties

```json
"values": [{
  "properties": {
    "backColorPrimary": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
    "backColorSecondary": { "solid": { "color": { "expr": { "Literal": { "Value": "'#F5F5F5'" } } } } },
    "fontColorPrimary": { "solid": { "color": { "expr": { "Literal": { "Value": "'#333333'" } } } } },
    "fontColorSecondary": { "solid": { "color": { "expr": { "Literal": { "Value": "'#333333'" } } } } }
  }
}]
```

| Property | Applied To |
|----------|-----------|
| `backColorPrimary` | Odd rows (1st, 3rd, 5th…) |
| `backColorSecondary` | Even rows (2nd, 4th, 6th…) |
| `fontColorPrimary` | Text on odd rows |
| `fontColorSecondary` | Text on even rows |

When Primary ≠ Secondary → banding visible. When equal → no banding.

### Table/Matrix Formatting Regions

| Region | Object Name | Key Properties |
|--------|-------------|---------------|
| Data cells + row headers | `values` | `backColorPrimary/Secondary`, `fontColorPrimary/Secondary` |
| Column headers | `columnHeaders` | `fontColor`, `backColor`, `outline`, `outlineColor`, `autoSizeColumnWidth`, `columnAdjustment` |
| Row headers (matrix) | `rowHeaders` | `fontColor`, `backColor` |
| Total label (matrix) | inherits from `rowHeaders` | `fontColor` |
| Row totals (bottom row values) | `rowTotal` | `fontColor`, `backColor`, `applyToHeaders` (bool) |
| Column totals ("Total" column) | `columnTotal` | `fontColor`, `backColor`, `applyToHeaders` (bool) |
| Subtotals | `subTotals` | `fontColor`, `backColor` |

> ⚠️ **`pivotTable` has `rowTotal` and `columnTotal` — not just `total`.**
> `total` exists but its `fontColor` = CF slot (like `values.fontColor`). Static matrix total colors → `rowTotal` + `columnTotal`.

Matrix extra: `bandedRowHeaders` (bool) → bands row headers.

### Style Presets for Tables

`stylePreset` VCO → built-in formatting bundles:

```json
"visualContainerObjects": {
  "stylePreset": [{
    "properties": {
      "name": { "expr": { "Literal": { "Value": "'AlternatingRows'" } } }
    }
  }]
}
```

**9 built-in presets**: `None`, `Minimal`, `BoldHeader`, `AlternatingRows`,
`ContrastAlternatingRows`, `FlashyRows`, `BoldHeaderFlashyRows`, `Sparse`, `Condensed`.

New table visual (`tableEx`) also: `Default`, `AlternatingRowsNew`.

> ⚠️ **Critical: Style presets OVERRIDE `objects`-level formatting.** No `stylePreset` VCO → default preset auto-applies; its white row/header bgs override `backColorPrimary`, `backColorSecondary`, `columnHeaders.backColor` in `objects`.
>
> **You MUST set `stylePreset` to `'None'` when using custom row/header colors:**
>
> ```json
> "visualContainerObjects": {
>   "stylePreset": [{
>     "properties": {
>       "name": { "expr": { "Literal": { "Value": "'None'" } } }
>     }
>   }]
> }
> ```
>
> Omit → custom colors silently fail (no error/warning, white bgs). #1 dark-mode table bug.

### `backColor` vs `backColorPrimary` — Different Purposes

Both valid `fill` props on `values` in CLI; different roles:

| Property | Purpose | Use Case |
|----------|---------|----------|
| `backColorPrimary` | **Static** odd-row background | Base row banding |
| `backColorSecondary` | **Static** even-row background | Base row banding |
| `backColor` | **Conditional formatting** slot | FillRule gradients, rules-based, field-value |

**Base row colors → always `backColorPrimary` / `backColorSecondary`.** `backColor` = CF prop Desktop writes for data-driven cell coloring (gradients, rules, field values).

### `fontColor` vs `fontColorPrimary` — Different Purposes (pivotTable)

Both valid `fill` props on `values` in CLI; different roles:

| Property | Purpose | Use Case |
|----------|---------|----------|
| `fontColorPrimary` | **Static** odd-row text color | Base text coloring |
| `fontColorSecondary` | **Static** even-row text color | Base text coloring |
| `fontColor` | **Conditional formatting** slot | Rules-based, field-value text coloring |

**Static data cell text → always `fontColorPrimary` / `fontColorSecondary`.** Static `values.fontColor` has NO effect → text inherits theme `foreground`. #1 cause of invisible text on dark matrices.

> ⚠️ **Applies only to `values` and `total` on `pivotTable`.** Other objects (`columnHeaders`, `rowHeaders`, `rowTotal`, `columnTotal`, `subTotals`) → `fontColor` = normal static color. `tableEx` doesn't expose `fontColor` on `values` at all — only `fontColorPrimary`/`Secondary`.

**Scope of `values.fontColorPrimary`/`Secondary`:** data cells AND row header labels. "Total" row label inherits `rowHeaders.fontColor` instead.

### Full Table Example with Custom Styling

```json
{
  "visual": {
    "visualType": "pivotTable",
    "objects": {
      "columnHeaders": [{
        "properties": {
          "fontColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
          "backColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#2B579A'" } } } } },
          "columnAdjustment": { "expr": { "Literal": { "Value": "'growToFit'" } } },
          "autoSizeColumnWidth": { "expr": { "Literal": { "Value": "true" } } }
        }
      }],
      "rowHeaders": [{
        "properties": {
          "fontColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
          "backColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#1A1F27'" } } } } }
        }
      }],
      "values": [{
        "properties": {
          "fontColorPrimary": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
          "fontColorSecondary": { "solid": { "color": { "expr": { "Literal": { "Value": "'#E0E0E0'" } } } } },
          "backColorPrimary": { "solid": { "color": { "expr": { "Literal": { "Value": "'#14181E'" } } } } },
          "backColorSecondary": { "solid": { "color": { "expr": { "Literal": { "Value": "'#1A1F27'" } } } } }
        }
      }],
      "rowTotal": [{
        "properties": {
          "fontColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
          "backColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#1B3A5C'" } } } } }
        }
      }],
      "columnTotal": [{
        "properties": {
          "fontColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
          "backColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#1B3A5C'" } } } } }
        }
      }]
    },
    "visualContainerObjects": {
      "stylePreset": [{
        "properties": {
          "name": { "expr": { "Literal": { "Value": "'None'" } } }
        }
      }]
    }
  }
}
```

> **`stylePreset: 'None'`**: req on every `tableEx`/`pivotTable` w/ custom row/header/total colors (see § Style Presets for Tables).

---

## Conditional Formatting

Data-driven table/matrix formatting (gradients, rule colors, icon sets, data bars, web-URL links, field-driven colors, image field values, totals/subtotal targeting) → conditional-formatting.md (see `conditional-formatting.md`). Full menu of CF types, objects, selectors: Tables/matrices formatting options (see `conditional-formatting.md`, section `tablesmatrices`).

**Static** total/subtotal colors → `rowTotal` / `columnTotal` / `subTotals` per [Table/Matrix Formatting Regions](#tablematrix-formatting-regions) above.

## Column width (static)

Column width = **static layout value, not CF** — no measure-driven/conditional width in PBI (no **fx** / "Format by field value" / rules / gradient for width on `tableEx` or `pivotTable`). Two states only: **authored literal** px width, or **Desktop default** (auto-fit / grow-to-fit) when unset. No "width scales with the data" state.

Per-column widths → **`columnWidth`** object: one entry per column, numeric `value` + **`metadata`** selector = column projection queryRef. Auto-sizing must be **off** → explicit opt-out from [Default Rule — Grow to Fit](#default-rule--grow-to-fit) above; only when user explicitly wants fixed widths.

```json
"objects": {
  "columnHeaders": [{
    "properties": {
      "columnAdjustment": { "expr": { "Literal": { "Value": "'fixedWidth'" } } },
      "autoSizeColumnWidth": { "expr": { "Literal": { "Value": "false" } } }
    }
  }],
  "columnWidth": [
    {
      "properties": { "value": { "expr": { "Literal": { "Value": "180D" } } } },
      "selector": { "metadata": "Sum(Sales.Amount)" }
    },
    {
      "properties": { "value": { "expr": { "Literal": { "Value": "240D" } } } },
      "selector": { "metadata": "Product.Category" }
    }
  ]
}
```

- **`columnWidth.value`** — numeric, decimal-suffixed (`180D`); one entry per pinned column. Fixed mode: column w/ **no** entry → **not** content-sized, falls back to **default fixed width (90px)** → pin every column whose width matters. Static `Literal` only — data-bound expr (`Measure`/`Column`/`Aggregation`/`Conditional`/`FillRule`) rejected by `powerbi-report-author validate` w/ **`PBIR_COLUMN_WIDTH_DATA_BOUND_UNSUPPORTED`** (Desktop can't resolve px width from data → reverts to default).
- **Selector** — `{ "metadata": "<column queryRef>" }` (e.g. `Sum(Sales.Amount)` measure column, `Product.Category` column). `metadata`-only — **no** `dataViewWildcard`.
- **`autoSizeColumnWidth` must be `false`** — `true` (grow-to-fit default) → Desktop recomputes widths, discards `columnWidth`.
- **`columnHeaders.columnAdjustment` must be `'fixedWidth'`** — valid: `fitToContent`, `growToFit`, `fixedWidth`; only `fixedWidth` honors per-column `columnWidth`. (`validate` rejects other strings, e.g. `'none'`, w/ `PBIR_FORMATTING_ENUM_INVALID`.)
- **`columnHeaders.defaultColumnWidth`** → one fixed width for *all* columns (static fallback), independent of per-column `columnWidth`.

User asks for data-dependent widths ("make the column wider when the value is large") → tell them PBI doesn't support conditional column width; offer: static per-column widths (above), grow-to-fit auto-sizing, or in-cell data bar (see `conditional-formatting-part-06.md`, section `type-4-data-bars`) for magnitude in fixed-width column.

**Measure-driven cell text** ≠ CF either: text-returning measure (e.g. `IF(...,"On track","At risk")`) → bind as normal **Values** projection; no `objects`/selector.

## References

- formatting.md (see `formatting.md`) — selectors, encoding, conditional formatting, VCO cascade
- theming.md § Visual Styles (see `theming.md`, section `6-visual-styles-visualstyles`) — theme-level defaults
- `powerbi-report-author formatting list-objects tableEx` — discover all formatting objects
- `powerbi-report-author formatting describe-object tableEx columnHeaders` — inspect column header properties

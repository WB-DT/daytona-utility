# Conditional Formatting Patterns - Part 7

## Contents

- [Type 6: Field-Driven Color](#type-6-field-driven-color)
  - [Contract](#contract)
  - [Aggregation Function values](#aggregation-function-values)
  - [Selector](#selector)
  - [Applies to tables and matrices](#applies-to-tables-and-matrices)
  - [Chart field-value color](#chart-field-value-color)
- [Type 7: Image Field Values](#type-7-image-field-values)
- [Totals, subtotals, and the matrix `total` slot](#totals-subtotals-and-the-matrix-total-slot)
- [Column width — not conditionally formattable](#column-width--not-conditionally-formattable)
- [Chart color inheritance](#chart-color-inheritance)
  - [Line, marker, legend, and series-label consistency](#line-marker-legend-and-series-label-consistency)
  - [Category consistency across visuals](#category-consistency-across-visuals)
  - [Line segment limitation](#line-segment-limitation)


Continuation of `conditional-formatting.md`. Open directly from skill reference index.

## Type 6: Field-Driven Color

Color from hex vals stored in data column. No special `fieldValue` prop — pattern = `Aggregation` expression (referencing color column) inside any standard color slot (`backColor`, `fontColor`, `foreColor`, etc.).

### Contract

```json
{
  "properties": {
    "backColor": {
      "solid": {
        "color": {
          "expr": {
            "Aggregation": {
              "Expression": {
                "Column": {
                  "Expression": { "SourceRef": { "Entity": "Colors" } },
                  "Property": "Color"
                }
              },
              "Function": 3
            }
          }
        }
      }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 1 } }],
    "metadata": "Sum(OrderBreakdown.Sales)"
  }
}
```

### Aggregation Function values

**Color source column** → `Aggregation` w/ `Min` (3) or `Max` (4) (text/color column has no numeric Sum/Average):

| Function | Meaning |
|----------|---------|
| 3 | Min |
| 4 | Max |

Full `Function` enum + measure-vs-column rule → Aggregation: columns vs. measures (color-returning **measure** referenced directly, no `Aggregation` wrapper).

### Selector

`metadata` queryRef = **column being colored** (measure/column whose cells get color), not color source column.

| `matchingOption` | Meaning |
|------------------|---------|
| 0 | All data points including totals |
| 1 | Values only (excludes totals) |

### Applies to tables and matrices

`backColor` + `fontColor`. Source column must hold valid color strings (e.g. `#FF6B35`) — accepted forms + `#RRGGBBAA` caveat → Color value results (hex).

### Chart field-value color

Charts: color-returning `Measure` or aggregated text `Column` in supported chart color prop. Pick instance, category-role, or series-role selector matching what color repeats over; don't default every chart to one wildcard shape.

Single-series non-combo line chart, markers vary by category → this pattern; do not also set `lineStyles.markerColor`:

```json
"dataPoint": [
  {
    "properties": {
      "fill": {
        "solid": {
          "color": {
            "expr": {
              "Measure": {
                "Expression": {
                  "SourceRef": { "Entity": "Sales" }
                },
                "Property": "Marker Color"
              }
            }
          }
        }
      }
    },
    "selector": {
      "data": [{ "roles": ["Category"] }]
    }
  }
]
```

Only markers vary → add static `lineStyles.strokeColor`. Segments + markers match → same conditional source on `lineStyles.strokeColor` + `dataPoint.fill`.

Measure must return supported color: hex, CSS color name, RGB/RGBA, HSL/HSLA, or report-theme color name. Prefer text-typed DAX measure; calculation groups or mixed return types → variant-typed measure, field-value formatting won't render.

Color column → `Aggregation` w/ `Function: 3` (Min) or `Function: 4` (Max), as table/matrix. Swap `dataPoint.fill` for another supported direct target from chart capability matrix as needed.

## Type 7: Image Field Values

Images in table/matrix cells from field of image URLs — **"Field value"** CF style (data-driven, like [Type 6: Field-Driven Color](#type-6-field-driven-color)). Unlike color/icon CF, **no `objects` rule to author**: enabled by field **Data Category**. Any field w/ **"Image URL"** (TMDL `dataCategory: ImageUrl`) → `<img>` in every data cell. Refined by `grid` (size) + `accessibility.altTextColumns` (alt text).

> Standalone image **visuals** (canvas, not cell) → image.md (see `image.md`).

**Prereq — field must be Image URL data-category.** Inspect TMDL first:
- **Has** `dataCategory: ImageUrl` → place in visual; cells auto-render images.
- **Lacks** category → cells show raw URL **text**. Warn user; offer ImageUrl field or set category on column/measure holding valid image URLs.
- URLs must be valid, publicly reachable image URLs (HTTPS preferred). Invalid → blank/broken.

**Column vs measure placement:**
- **Table** (`tableEx`): ImageUrl **column** → `Values`.
- **Matrix** (`pivotTable`): `Values` = **measure-only** role; raw column fails validation (`PBIR_ROLE_KIND_MISMATCH`, *"use Measure or
  Aggregation"*). Column images in matrix `Values` → wrap in `Aggregation` (e.g. `Function: 3` = Min) or expose as measure; raw column otherwise allowed in matrix `Rows` / `Columns` (grouping roles).
- ImageUrl **measure** = value, not grouping field → `Values` only. Measure in `Rows` / `Columns` fails validation (`PBIR_ROLE_KIND_MISMATCH`, grouping-only role).
- **Total-cell rule:** returns URL in **every** context (**measure**, or **Aggregation-wrapped column** in matrix `Values`) → **image** in total cell. Plain **column** (table `Values`, matrix `Rows` / `Columns`) → own total cell **blank** (no val at total grain); word **"Total"** only in first / left-most row-label column.

**Image size — `grid.imageHeight` / `grid.imageWidth`** (shared by all image columns in visual):

```json
"grid": [{
  "properties": {
    "imageHeight": { "expr": { "Literal": { "Value": "75D" } } },
    "imageWidth": { "expr": { "Literal": { "Value": "120D" } } }
  }
}]
```

| Property | Default | Notes |
|----------|---------|-------|
| `imageHeight` | `75` | Height px for image cells |
| `imageWidth` | *(auto)* | Width px; omit → keep source aspect ratio. `imageHeight` always honored. |

**Alt text — `accessibility.altTextColumns`.** Bind text field/measure per image column (same field-value shape as [Type 6: Field-Driven Color](#type-6-field-driven-color)), `metadata` = **image field's** projection queryRef, `matchingOption: 0` (InstancesAndTotals). queryRef matches projection: plain column → `Table.Column`; Aggregation-wrapped column in matrix `Values` → `Min(Table.Column)`; measure → `Table.Measure`. Works for image fields on `Rows` / `Columns` / `Values`:

```json
{
  "properties": {
    "altTextColumns": {
      "expr": {
        "Aggregation": {
          "Expression": { "Column": { "Expression": { "SourceRef": { "Entity": "Products" } }, "Property": "ProductName" } },
          "Function": 3
        }
      }
    }
  },
  "selector": {
    "data": [{ "dataViewWildcard": { "matchingOption": 0 } }],
    "metadata": "Products.ImageUrl"
  }
}
```

**Clickable images.** Pair image column w/ `webURL` rule (Type 5) or place in Web URL data-category column → image = link. Web URL data-category val on same cell not double-linked (phishing guard).

Image diagnostics:

| Symptom | Cause | Fix |
|---------|-------|-----|
| URL text, not images | Field not `dataCategory: ImageUrl` | Set Image URL data category in semantic model |
| Blank / broken image | URL invalid, not public, or not direct image link | Absolute, publicly reachable image-file URLs (HTTPS) |
| Images too small / cropped | Default `imageHeight` (75) too small or `imageWidth` distorting | Set `grid.imageHeight`; omit `imageWidth` for aspect ratio |
| Screen reader reads URL | No alt text bound | Add `accessibility.altTextColumns` for image column |
| "Total" instead of image | Grand-total row of image **column** | Expected; image measure if total should show image |

## Totals, subtotals, and the matrix `total` slot

`data` selector `dataViewWildcard.matchingOption` = **which cells** a value rule (`backColor`, `fontColor`, `icon`, `webURL`) targets:

| `matchingOption` | Name | Targets |
|------------------|------|---------|
| `1` | InstancesOnly | Data cells only (**default** for `tableEx` / `pivotTable`; excludes totals) |
| `0` | InstancesAndTotals | Data cells **and** total / subtotal cells |
| `2` | TotalsOnly | Total / subtotal cells only |

- `1` (default) for ordinary cell formatting; `0` / `2` extend/restrict to totals — honored only on `tableEx` / `pivotTable`.
- Rule w/ `matchingOption: 1` does **not** color totals; add second rule (or switch to `0`) if totals must match.
- **Matrix**: `total` object's `fontColor` = CF slot itself (like `values.fontColor`). Static total colors → `rowTotal` / `columnTotal` (+ `subTotals`) — see table.md § Table/Matrix Formatting Regions (see `table.md`, section `tablematrix-formatting-regions`).

## Column width — not conditionally formattable

**No conditional/measure-driven column width in Power BI.** Width = static layout val, not CF target — no **fx** ("Format by field value" / rules / gradient) for width on `tableEx` or `pivotTable`; not one of seven CF types. `powerbi-report-author validate` rejects data-bound expression in `columnWidth.value`.

Static per-column width shape + alternatives → table.md § Column width (static) (see `table.md`, section `column-width-static`). Magnitude in fixed-width column → data bar.

## Chart color inheritance

Do not duplicate conditional expression when visual can inherit conditionally formatted series color.

### Line, marker, legend, and series-label consistency

Line/area charts:

- `dataPoint.fill` = direct full-series line-color target.
- Category-role selector on single-series non-combo chart → `dataPoint.fill` also = per-category marker-color target (gradients, rules, field-value colors). Set `lineStyles.strokeColor` independently if line must stay static.
- `lineStyles.strokeColor` = per-category line-segment target for single non-combo line series.
- `lineStyles.markerColor` = static marker styling. Omit when using per-category marker colors via `dataPoint.fill`.
- Markers should follow one conditionally formatted full-series line color → omit separate marker formatting, use visual's match/inherit behavior.
- `legend.matchLineColor: true` → legend symbol follows line, not marker.
- `seriesLabels.seriesMatchColor: true` → end-of-line series labels follow series color.
- `lineStyles.areaMatchStrokeColor: true` → shaded area follows conditionally formatted line.

**Avoid:**

- Per-category marker CF in `lineStyles.markerColor` → use Category-scoped `dataPoint.fill`.
- `lineStyles.markerColor` alongside Category-scoped `dataPoint.fill` (explicit marker color overrides per-category colors).
- `dataViewWildcard` for per-category markers → use `{ "data": [{ "roles": ["Category"] }] }`.
- Per-category marker pattern on combo charts, multiple Y measures, or categorical legend.

```json
"legend": [
  {
    "properties": {
      "matchLineColor": {
        "expr": { "Literal": { "Value": "true" } }
      }
    }
  }
],
"seriesLabels": [
  {
    "properties": {
      "seriesMatchColor": {
        "expr": { "Literal": { "Value": "true" } }
      }
    }
  }
],
"lineStyles": [
  {
    "properties": {
      "areaMatchStrokeColor": {
        "expr": { "Literal": { "Value": "true" } }
      }
    }
  }
]
```

Legend `labelColor` = legend **text**, not category identity. No second conditional rule on `legend.labelColor` to sync categories.

### Category consistency across visuals

Same category color across bar/column, line, pie/donut, treemap:

1. One text measure/column returning color for current category.
2. Same field-value expression on each visual's direct color target.
3. Same category/legend field across visuals.
4. Legend symbol inherits resulting data/series color.

= data-driven category consistency. Static per-measure colors → `metadata` selectors; see color-strategy.md (see `color-strategy.md`, section `pattern-cross-visual-measure-color-consistency`).

### Line segment limitation

Conditional line-segment coloring = single line series, category-role selector:

```json
"selector": {
  "data": [{ "roles": ["Category"] }]
}
```

Categorical legend → multiple line series → segment formatting disabled. Multiple series → full-series color on `dataPoint.fill` w/ series-role selector:

```json
"selector": {
  "data": [{ "roles": ["Series"] }],
  "hierarchyMatching": 1
}
```

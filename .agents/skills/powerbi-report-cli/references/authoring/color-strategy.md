# Color Strategy & Patterns

Color overrides on chart data points: when each pattern is safe; same measure = same hue across visuals.

> **Prereq:** `formatting.md` § Selectors (see `formatting.md`, section `selectors-targeting-specific-data`) — dual-entry pattern, metadata selectors, selector precedence assumed. Palette authoring → `theming.md` § Data Colors (see `theming.md`, section `1-data-colors-datacolors`).

> Examples use `financials.Revenue` / `financials.Profit` etc. as `queryRef` values — substitute own `<table>.<measure>`.

## Contents

- [Color Strategy Quick Reference](#color-strategy-quick-reference)
- [Pattern: Per-Series Colors](#pattern-per-series-colors)
- [Pattern: Single-Series Default Color](#pattern-single-series-default-color)
- [Pattern: Cross-Visual Measure-Color Consistency](#pattern-cross-visual-measure-color-consistency)
- [Pattern: Different Formatting for Totals vs Data](#pattern-different-formatting-for-totals-vs-data)

## Color Strategy Quick Reference

Pick approach by **scope** + **series count**:

| User intent | Approach | Where to edit |
|-------------|----------|---------------|
| **Palette across all visuals** | Theme `dataColors` | `theme.json` — theming.md § Data Colors (see `theming.md`, section `1-data-colors-datacolors`) |
| **Same measure = same color everywhere** | measure→color map; explicit `dataPoint.fill`/`defaultColor` per visual | `visual.json → visual.objects.dataPoint` per visual — [Cross-Visual Measure-Color Consistency](#pattern-cross-visual-measure-color-consistency) |
| **Single-series chart** (one measure, no Series role) | `dataPoint.defaultColor` | `visual.json → visual.objects.dataPoint` |
| **Override specific series** on one visual | `dataPoint.fill` + `metadata` selector per series | `visual.json → visual.objects.dataPoint` |
| **Change all colors, keep series differentiation** | Theme `dataColors` — do **NOT** use `defaultColor` | `theme.json` |

> **⚠️ Critical:** `defaultColor` = **one uniform color** for every bar/column/point → all series/categories same color, no differentiation. **Never use `defaultColor` on charts w/ Series role or multiple Y measures.**
>
> Clustered bar/column/combo: each legend entry → own `dataPoint.fill` selector. All bars + legend one color → used `defaultColor` or missed per-series selector.
>
> **⚠️ Palette vs identity:** theme `dataColors` assigns by **index position** in each visual's projection order, not measure identity. Visual A `[MeasureA, MeasureB]`, Visual B `[MeasureB, MeasureA]` → `MeasureA` = `dataColors[0]` in A, `dataColors[1]` in B. Identity-level consistency → explicit per-measure overrides.

## Pattern: Per-Series Colors

```json
"dataPoint": [
  {
    "properties": {
      "fill": { "solid": { "color": { "expr": { "ThemeDataColor": { "ColorId": 0, "Percent": 0 } } } } }
    }
  },
  {
    "properties": {
      "fill": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FF6B35'" } } } } }
    },
    "selector": { "metadata": "financials.Revenue" }
  },
  {
    "properties": {
      "fill": { "solid": { "color": { "expr": { "Literal": { "Value": "'#00A878'" } } } } }
    },
    "selector": { "metadata": "financials.Profit" }
  }
]
```

> **Compat:** per-series `dataPoint.fill` w/ `metadata` selectors works on cartesian (bar, column, line, area, combo). Non-cartesian (pie, donut, scatter, treemap, funnel) → `metadata` selectors silently ignored; use `scopeId` selectors per category value. Confirm `dataPoint` listed via `powerbi-report-author formatting list-objects
> <type>` before adding overrides.

## Pattern: Single-Series Default Color

One Y measure **and no Series role** (e.g. Revenue by Month, one color) → `defaultColor`, not `fill` + metadata selector. Overrides theme auto-color for all points:

```json
"dataPoint": [
  {
    "properties": {
      "defaultColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FF6B35'" } } } } }
    }
  }
]
```

Multi-series (multiple Y measures or Series role) → per-measure `fill` + `metadata` selectors (§Per-Series Colors) or theme `dataColors`.

> Confirm `defaultColor` availability: `powerbi-report-author formatting describe-object <visualType> dataPoint`.

> **⚠️ `fill` vs `defaultColor` trap:** `dataPoint.fill` w/o selector → bars/columns invisible (data present, tooltips work, nothing renders). Single-series → always `defaultColor`. `fill` only w/ `metadata` selector for per-series.

## Pattern: Cross-Visual Measure-Color Consistency

Multiple visuals sharing measures → **always assign consistent colors, same measure = same hue everywhere.** Theme `dataColors` alone can't (index-based; see [Color Strategy Quick Reference](#color-strategy-quick-reference)).

**Rule:** before creating visuals, define **measure→color mapping** keyed by `queryRef` (metadata identity used in selectors); apply to every visual referencing those measures.

**Step 1 — Define mapping** (before writing visual JSON). One color per shared measure. **Key by `queryRef` / metadata identity** (e.g. `financials.Revenue`), not display name — `metadata` selectors match `queryRef`.

**Example mapping:**

| Measure (`queryRef`) | Color | Notes |
|----------------------|-------|-------|
| `financials.Revenue` | `#118DFF` | Theme `dataColors[0]` |
| `financials.Profit` | `#E66C37` | Theme `dataColors[2]` |
| `financials.Cost` | `#D64554` | Theme `dataColors[7]` |

**Step 2 — Multi-measure charts:** `dataPoint.fill` + `metadata` selectors. **Always `Literal` hex** — `ThemeDataColor` w/ metadata selectors can silently resolve wrong (white, black):

> **⚠️ Background contrast:** colors must be saturated + contrast w/ page/VCO background. White bg → avoid light/desaturated; pick mid-to-dark saturated.

```json
"dataPoint": [
  {
    "properties": {
      "fill": { "solid": { "color": { "expr": { "Literal": { "Value": "'#118DFF'" } } } } }
    },
    "selector": { "metadata": "financials.Revenue" }
  },
  {
    "properties": {
      "fill": { "solid": { "color": { "expr": { "Literal": { "Value": "'#E66C37'" } } } } }
    },
    "selector": { "metadata": "financials.Profit" }
  }
]
```

**Step 3 — Single-measure charts:** `dataPoint.defaultColor`:

```json
"dataPoint": [
  {
    "properties": {
      "defaultColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#118DFF'" } } } } }
    }
  }
]
```

> **Non-cartesian (pie, donut, scatter, treemap, funnel):** see §Per-Series Colors compat note — use `scopeId` selectors.

## Pattern: Different Formatting for Totals vs Data

```json
"labels": [
  {
    "properties": {
      "show": { "expr": { "Literal": { "Value": "true" } } }
    }
  },
  {
    "properties": {
      "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#333333'" } } } } }
    },
    "selector": { "data": [{ "dataViewWildcard": { "matchingOption": 1 } }] }
  },
  {
    "properties": {
      "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#000000'" } } } } },
      "bold": { "expr": { "Literal": { "Value": "true" } } }
    },
    "selector": { "data": [{ "dataViewWildcard": { "matchingOption": 2 } }] }
  }
]
```

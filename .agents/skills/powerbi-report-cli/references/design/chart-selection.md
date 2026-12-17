# Chart Selection Decision Framework

## Contents

- [Core Principle](#core-principle)
- [Primary Decision Matrix](#primary-decision-matrix)
- [Secondary Selection Filters](#secondary-selection-filters)
- [Power BI Visual Type Crosswalk](#power-bi-visual-type-crosswalk)
- [Archetype Applicability](#archetype-applicability)
- [Decision Checklist](#decision-checklist)
- [Quick-Reference: FT Visual Vocabulary Mapping](#quick-reference-ft-visual-vocabulary-mapping)
- [Cardinality Limits by Visual Type](#cardinality-limits-by-visual-type)
- [Encoding Accuracy Hierarchy](#encoding-accuracy-hierarchy)
- [Series Count Decision Tree](#series-count-decision-tree)
- [Edge Cases & Exceptions](#edge-cases--exceptions)


## Core Principle

Match chart to **question**, not data type. Questions: comparison, composition, distribution, relationship, trend, ranking, deviation, flow, status. Identify question first → pick most direct chart.

> Sources: Abela's Chart Chooser, FT Visual Vocabulary, Schwabish taxonomy.

---

## Primary Decision Matrix

| Purpose | Primary Choice | Use When | Alternative | Avoid |
|---|---|---|---|---|
| **Comparison** | Horizontal bar | ≥7 items or long labels | Clustered bar, dot plot | Pie, donut, 3D bars |
| **Composition** | 100% stacked bar, treemap | Parts of whole | Waterfall (additive breakdown) | Pie w/ >5 slices |
| **Distribution** | Histogram, box plot | Spread shape matters | Violin, strip/jitter plot | Single bar showing mean |
| **Relationship** | Scatter plot | Correlation / clusters | Bubble (3rd variable) | Dual-axis line |
| **Trend** | Line chart | Continuous time axis, ≥7 points | Column chart (≤6 periods) | Smoothed line hiding volatility |
| **Ranking** | Sorted horizontal bar | Top-N / bottom-N emphasis | Lollipop, bump chart | Unsorted bars |
| **Deviation** | Diverging bar | +/− variance from reference | Bullet graph, waterfall | Bar w/ arbitrary baseline |
| **Flow** | Sankey | Redistribution across stages | Funnel (monotone shrinkage) | Sankey for tiny flows |
| **Single KPI** | Compact card + sparkline/context | Exec glance metric | Bullet graph (vs target) | Gauge or oversized bare-card hero |
| **Geospatial** | Symbol/choropleth map (`azureMap`) | Location/spatial distribution carries message | Sorted bar if question = pure country/region ranking | Legacy maps or bubble maps w/o size legend |

---

## Secondary Selection Filters

Apply after primary decision to refine/override:

| Filter | Rule |
|---|---|
| **Precision vs pattern** | Exact values → table/matrix. Shape/trend → chart. |
| **Cardinality** | >15 categories → group/filter or small multiples. Never plot 40 bars. |
| **Part-to-whole cardinality** | ≤5 → donut, 6–15 → sorted bar, >15 → treemap |
| **Magnitude span** | >100× range → log scale or separate charts. No one bar dominating. |
| **Mixed units** | Revenue ($) vs count (#) → separate visuals. Never dual-axis to merge. |
| **Audience tolerance** | Exec: cards + 1 hero chart. Analyst: scatter, box plot OK. |
| **Data density** | Sparse → dot plot, strip. Dense → histogram, hex-bin scatter. |
| **Comparison mode** | Absolute → bar. Relative share → 100% stacked. Rate of change → line. |

---

## Power BI Visual Type Crosswalk

| Purpose | Native PBI Visual | Notes |
|---|---|---|
| Comparison | `barChart` (horizontal) | Set `orientation: horizontal` |
| Comparison (clustered) | `clusteredBarChart` | Limit 2-3 series |
| Composition | `hundredPercentStackedBarChart`, `treemap` | Treemap for hierarchical |
| Distribution | `histogram` (via binning on column chart) | No native box plot → custom visual |
| Relationship | `scatterChart` | `play axis` for time animation |
| Trend | `lineChart` | `lineChart` not `areaChart` for precision |
| Trend (few periods) | `columnChart` | ≤6 discrete time periods only |
| Ranking | `barChart` sorted desc | Top N filter or sortBy |
| Deviation | `waterfallChart`, `barChart` with reference line | Diverging bar needs CF |
| Flow | `decompositionTreeVisual` | Native Sankey limited → consider custom |
| Single KPI | `cardVisual` | Pair card w/ `lineChart` sparkline |
| Geospatial | `azureMap` | Prefer for location/spatial distribution; sorted `barChart` if geography only ranked category |
| Table/detail | `tableEx`, `pivotTable` | When precision > pattern |

---

## Archetype Applicability

| Archetype | Preferred Charts | Acceptable | Avoid |
|---|---|---|---|
| **Executive** | Card, KPI, single hero line/bar, bullet | Waterfall, treemap | Scatter, box plot, histogram, matrix |
| **Operational** | Card + trend sparkline, table, RAG indicators | Bar, funnel | Scatter, Sankey, violin |
| **Analytical** | Scatter, histogram, box plot, small multiples, matrix | Any chart w/ clear purpose | Gauge, 3D, pie |
| **Narrative** | Annotated line, waterfall, before/after bar | Slope chart | Cluttered multi-series |
| **Comparative** | Small multiples, grouped bar, slope chart | Scatter (group color) | Stacked bar for comparison |

---

> Anti-patterns: see references/design/anti-patterns.md

---

## Decision Checklist

Before committing visual type:

1. **What question does chart answer?** — state as sentence.
2. **Most direct encoding for answer?** — check matrix above.
3. **Cardinality fits?** — bars ≤15, pie ≤5, lines ≤5 series, scatter up to hundreds.
4. **Baseline honest?** — bars start at 0. Lines may break axis only if clearly marked.
5. **Simpler chart works?** — card answers → keep compact; never give bare single-value card hero/largest region.
6. **Archetype allows it?** — executive pages reject scatter; analytical pages reject gauges.
7. **Decodable in <5 seconds?** — no → simplify or split.

---

## Quick-Reference: FT Visual Vocabulary Mapping

| FT Category | Recommended PBI Visuals |
|---|---|
| Deviation | Diverging bar (cond. format), waterfall |
| Correlation | Scatter, bubble |
| Ranking | Sorted bar, lollipop (custom) |
| Distribution | Histogram (binned column), strip (custom) |
| Change over time | Line, column, area (sparingly) |
| Part-to-whole | Treemap, 100% stacked bar, donut (≤5 slices only) |
| Magnitude | Bar, paired bar, lollipop |
| Spatial | `azureMap` symbol/choropleth map; sorted bar if only ranking locations |
| Flow | Sankey (custom), funnel, decomposition tree |

---

## Cardinality Limits by Visual Type

| Visual Type | Max Categories | Max Series | Behavior When Exceeded |
|---|---|---|---|
| Horizontal bar | 15–20 | 1 (best), 2–3 clustered | Scroll or "Other" bucket beyond limit |
| Clustered bar | 10 | 2–3 | >3 series → small multiples |
| Line chart | n/a (continuous axis) | 5 lines max | >5 → spaghetti |
| Pie / donut | 5 max | 1 | >5 → unreadable slices |
| Scatter | n/a (hundreds OK) | 3–5 color groups | >5 groups → facets |
| Treemap | 20–30 tiles | 1–2 levels | Deep nesting unreadable |
| Small multiples | 4–16 panels | 1 per panel | >16 → overload |
| Table / matrix | Unlimited rows | 5–8 columns visible | Scroll; hide low-value columns |
| Card | 1 | 1 | One value per card by design |
| Map | 200–500 points | 1 measure | >500 → aggregate to regions |

---

## Encoding Accuracy Hierarchy

Cleveland & McGill perceptual experiments, most → least accurate:

| Rank | Encoding | Accuracy | Best For |
|---|---|---|---|
| 1 | Position on common scale | ★★★★★ | Bar chart, dot plot, scatter |
| 2 | Position on non-aligned scale | ★★★★ | Small multiples (shared axis) |
| 3 | Length | ★★★★ | Bar chart (length = value) |
| 4 | Direction / slope | ★★★ | Line chart (trend direction) |
| 5 | Angle | ★★ | Pie chart — why pies imprecise |
| 6 | Area | ★★ | Bubble chart, treemap |
| 7 | Volume | ★ | 3D charts — never use |
| 8 | Color saturation / hue | ★ | Heatmap (pattern, not precision) |

**Implication**: precision matters → bars + dots (position). Pattern/shape matters → heatmaps, area charts OK.

---

## Series Count Decision Tree

```text
How many data series?
├── 1 series
│   ├── Single value → Card
│   ├── Over time → Line chart
│   └── Across categories → Sorted bar
├── 2–3 series
│   ├── Same unit → Clustered bar or multi-line
│   └── Different units → Separate charts (NOT dual axis)
├── 4–5 series
│   ├── Comparison focus → Small multiples
│   └── Composition focus → Stacked bar (100%)
└── 6+ series
    ├── Group into "Top 5 + Other"
    └── Or use small multiples grid
```

---

## Edge Cases & Exceptions

| Scenario | Default Rule | Exception | Condition |
|---|---|---|---|
| Bar chart baseline | Always 0 | Non-zero OK | Only line/dot plots where relative change matters |
| Pie chart | Avoid | Acceptable | ≤5 slices, exact % labeled, composition is question |
| Area chart | Avoid (implies volume) | Acceptable | Stacked area for composition over time, ≤3 series |
| Dual axis | Never | Acceptable w/ caution | Only if both series share same unit (e.g., $ vs $) |
| 3D | Never | No exceptions | — |
| Sorted bars | Always sort by value | Alphabetical OK | Category order inherently meaningful (months, stages) |
| Smoothed lines | Avoid | Acceptable | Moving average overlay (labeled as such) alongside raw data |

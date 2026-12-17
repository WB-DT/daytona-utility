# Executive Summary Dashboard

## Contents

- [Job To Be Done](#job-to-be-done)
- [Core Principles](#core-principles)
- [Layout Variants](#layout-variants)
  - [Variant A — Hero-Right (default)](#variant-a--hero-right-default)
  - [Variant B — KPI-Strip](#variant-b--kpi-strip)
  - [Variant C — Headline-Hero](#variant-c--headline-hero)
- [Chart Selection](#chart-selection)
  - [Use](#use)
  - [Do NOT Use](#do-not-use)
- [Color & Typography](#color--typography)
- [Interaction Design](#interaction-design)
  - [Do NOT Use](#do-not-use)
- [PBI Formatting Reference](#pbi-formatting-reference)
  - [Card / CardVisual](#card--cardvisual)
  - [Sparkline (lineChart)](#sparkline-linechart)
  - [Variance Bar (barChart)](#variance-bar-barchart)
  - [Page & Navigation](#page--navigation)
- [Decision Checklist](#decision-checklist)


> **Archetype**: Executive Summary
> **Theme**: generated → keep `references/design/assets/base.json` safeguards, adapt `dataColors` to domain; brownfield → keep existing theme unless swap requested
> **Canvas**: greenfield default FHD 1920 x 1080; brownfield → keep size unless resize approved · `pageAlignment: Middle`
> **Scan-time target**: ≤ 10 seconds to comprehension

---

## Job To Be Done

| Dimension | Value |
|-----------|-------|
| Primary user | CEO, GM, VP; time-poor decision-maker |
| Session trigger | Monday-morning skim before leadership standup |
| Core question | "Is the business on or off track, and why?" |
| Success metric | State comprehension in ≤ 10 s |
| Failure signal | Viewer opens 2nd artifact to understand status |
| Design implication | Beyond headline + KPIs → behind drill-through |

---

## Core Principles

| # | Principle | Rationale |
|---|-----------|-----------|
| 1 | **Descriptive title** = thesis sentence, not label ("Revenue is 4 % above plan" not "Executive Dashboard Q3") | Removes interpretation step |
| 2 | **3–6 KPI hard cap** | Miller's 7 ± 2; >6 → comprehension collapses |
| 3 | **Period-over-period context mandatory** | Absolute + delta + direction arrow on every KPI |
| 4 | **Sparklines over full trend charts** | Trajectory w/o consuming scan budget |
| 5 | **One hero chart proving the headline** | Anchors the "why" |
| 6 | **3-color semantic palette** | Green / Red / Neutral + grey; nothing else |
| 7 | **Drill-through for all detail** | Clean surface; depth 1 click away |

---

## Layout Variants

Pick ONE variant by data shape (Step 0). Do NOT mix. Default **A** only on genuine tie; record driving data signal in `variant_rationale`.

| Signal (from semantic model + brief) | Variant |
|---|---|
| 3–4 KPIs **and** ONE clear hero metric w/ meaningful trend/chart | **A. Hero-Right** |
| 5–6 KPIs of comparable importance, no single hero | **B. KPI-Strip** |
| 1–2 KPIs **and** strong narrative chart (waterfall, decomp, big trend) | **C. Headline-Hero** |

---

### Variant A — Hero-Right (default)

KPI cards left, hero chart right; classic executive Z-pattern. Hero = explanatory chart, not blown-up single card.

```text
┌──────────────────────────────────────────────────────────┐
│  TITLE BAR (h=48)                         [date slicer] │  ← thesis sentence
│  subtitle / as-of date (h=24)                           │
├────────┬────────┬────────┬────────┬──────────────────────┤
│ KPI 1  │ KPI 2  │ KPI 3  │ KPI 4  │   HERO CHART        │  h=160
│ +spark │ +spark │ +spark │ +spark │   (bar / line)       │
├────────┴────────┴────────┴────────┼──────────────────────┤
│  VARIANCE SNAPSHOT                │  RISK / EXCEPTION    │  h=240
│  (ranked bar, top-5 movers)       │  LIST (table, ≤8)    │
├───────────────────────────────────┴──────────────────────┤
│  source · refresh · active filters · [drill buttons]     │  h=32
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Title bar | 48 px | Descriptive title + subtitle |
| KPI row + hero | 160 px | 4 cards (sparklines on) + 1 hero chart |
| Analysis row | 240 px | Variance snapshot + risk/exception list |
| Footer | 32 px | Source, refresh, filter state, drill buttons |

> KPI cards = left ~830px (4 × 200 + gaps); hero = right ~400px. Sparklines → trajectory; hero proves headline.

---

### Variant B — KPI-Strip

Full-width KPI row on top, dual analysis charts below. No single hero; KPI row IS the message.

```text
┌──────────────────────────────────────────────────────────┐
│  TITLE BAR (h=48)                         [date slicer] │
├──────┬──────┬──────┬──────┬──────┬──────────────────────┤
│KPI 1 │KPI 2 │KPI 3 │KPI 4 │KPI 5 │ KPI 6 (optional)    │  h=120
│value │value │value │value │value │ value               │
│ +Δ   │ +Δ   │ +Δ   │ +Δ   │ +Δ   │ +Δ                  │
├──────┴──────┴──────┴──────┼──────┴──────────────────────┤
│  TREND — last 6 periods   │  TOP MOVERS — ranked bar    │  h=300
│  (line, multi-measure)    │  (top-5 by Δ%)              │
├───────────────────────────┴──────────────────────────────┤
│  source · refresh · filters · [drill buttons]            │  h=32
└──────────────────────────────────────────────────────────┘
```

Callout row conditional (see §Variant C — Headline-Hero).

| Zone | Height | Content |
|------|--------|---------|
| Title bar | 48 px | Descriptive title + subtitle |
| KPI strip | 120 px | 5–6 equal-width cards across full canvas |
| Analysis row | 300 px | Multi-measure trend + ranked top movers |
| Footer | 32 px | Source, refresh, filter state, drill buttons |

> **Sparklines OFF** on cards here: strip already conveys breadth; sparklines would compete w/ trend chart. Cards lose ~24px value-area.

---

### Variant C — Headline-Hero

1–2 KPI cards stacked left, single dominant narrative chart right. Use when headline IS the chart (waterfall, decomp, big annotated trend). KPI cards may be larger than strip cards but = context panels; hero stays the chart.

```text
┌──────────────────────────────────────────────────────────┐
│  TITLE BAR (h=48)                         [date slicer] │
├────────────┬─────────────────────────────────────────────┤
│            │                                             │
│  KPI 1     │  HERO CHART                                 │
│  (large)   │  (waterfall / decomp / annotated trend)     │  h=400
│            │                                             │
│  KPI 2     │  Annotations and reference lines            │
│  (large)   │  carry the explanation                      │
│            │                                             │
├────────────┴─────────────────────────────────────────────┤
│  CALLOUT — thesis sentence supporting the chart          │  h=80
├──────────────────────────────────────────────────────────┤
│  source · refresh · filters · [drill buttons]            │  h=32
└──────────────────────────────────────────────────────────┘
```

Callout row conditional: thesis sentence, variance summary, exception note, or dynamic narrative explaining hero chart. Do not fill w/ bare card repeating a measure already visible in hero chart or KPI strip.

| Zone | Height | Content |
|------|--------|---------|
| Title bar | 48 px | Descriptive title + subtitle |
| Hero block | 400 px | 1–2 large KPI cards (left ~280px) + dominant chart (right) |
| Callout | 80 px | Textbox: 1-sentence interpretation of hero |
| Footer | 32 px | Source, refresh, filter state, drill buttons |

> Hero annotations > KPI count. Reference lines, shaded periods, or arrow shapes → point at the decisive moment.

---

## Chart Selection

### Use

| Visual type | Role | Sizing / Notes |
|-------------|------|----------------|
| `cardVisual` | KPI (value + delta + label) | 1 per metric |
| `lineChart` (sparkline) | Inline trend on KPI cards | 120 × 48 px, all chrome off |
| `barChart` | Ranked variance (top movers) | Sort desc by absolute delta |
| `actionButton` | Drill-through nav | 1 per target page |

### Do NOT Use

| Visual type | Reason |
|-------------|--------|
| `scatterChart` | Interpretation time > 10 s |
| `treemap` | Area encoding unreliable at small size |
| `histogram` | Statistical; wrong audience |
| `pivotTable` / `matrix` | Detail → behind drill-through |
| `gauge` | Space-hungry, low density |
| `donutChart` | Part-to-whole ≠ the question |

---

## Color & Typography

| Element | Spec | Token |
|---------|------|-------|
| Descriptive title | 20–24 pt SemiBold | `foreground` |
| KPI value | 28–36 pt Bold | `foreground` |
| KPI label | 10–11 pt Regular | `secondaryForeground` |
| Delta / change | 12 pt SemiBold | Semantic color (green ↑ / red ↓) |
| Body text | 11 pt Regular | `foreground` |

**Palette (3 + grey)**

| Role | Hex | Usage |
|------|-----|-------|
| Positive | `#107C10` | Delta up, on-track KPI |
| Negative | `#D13438` | Delta down, off-track KPI |
| Neutral | `#605E5C` | Flat / within tolerance |
| Chrome / baseline | `#E1DFDD` | Grid lines, borders, backgrounds |

> **Numeral rule**: always tabular/lining figures; proportional misaligns columns.

---

## Interaction Design

| Pattern | Implementation | Notes |
|---------|---------------|-------|
| Drill-through from KPI | `actionButton` w/ `drillthrough` action + `altText` | 1 button per detail page |
| Page tooltip on KPI card | Tooltip page 320 × 240, `tooltipType: ReportPage` | 24 h sparkline + context |
| Period toggle | Bookmarks: vs-week / vs-plan | ONE toggle, not N slicers |
| Date filter | Single date picker, top-right | Max ONE slicer on page |

**Navigation model**: executive → **minimal** nav; prefer auto **Page Navigator** (or 1–2 drill-through buttons), never dense custom button bar. See interactivity.md § Navigation Model Decision (see `../interactivity.md`, section `navigation-model-decision`).

### Do NOT Use

| Anti-pattern | Why |
|--------------|-----|
| Slicer panels / filter pane | Config tax; scan-time > 10 s |
| Cross-filter webs | Unpredictable state on passive page |
| Multiple slicer combos | Cognitive load incompatible w/ ≤ 10 s goal |

---

> Anti-patterns: see references/design/anti-patterns.md

---

## PBI Formatting Reference

### Card / CardVisual

| Property path | Value | Purpose |
|---------------|-------|---------|
| `calloutValue > fontSize` | `36` | KPI prominence |
| `categoryLabel > show` | `true` | Metric name below value |
| `referenceLabel > show` | `true` | Delta / PoP |
| `visualHeader > show` | `false` | Clean surface |
| `border > show` | `false` | Borderless |

### Sparkline (lineChart)

| Property path | Value | Purpose |
|---------------|-------|---------|
| `categoryAxis > show` | `false` | No X labels |
| `valueAxis > show` | `false` | No Y labels |
| `labels > show` | `false` | No data labels |
| `markers > show` | `false` | Line only |
| Size | 160 × 48 px | Inline w/ KPI card |

### Variance Bar (barChart)

| Property path | Value | Purpose |
|---------------|-------|---------|
| `fillRule` (CF) | Diverging at zero | Green positive / red negative |
| `sortByColumn` | Desc by absolute delta | Worst first |

### Page & Navigation

| Property path | Value | Purpose |
|---------------|-------|---------|
| `page > width` | `1920` for greenfield | FHD default unless user requests other size |
| `page > height` | `1080` for greenfield | 16:9 |
| `pageAlignment` | `Middle` | Centered |
| `actionButton > action` | `Drillthrough` | Go to detail |
| `actionButton > altText` | Descriptive label | Accessibility |
| Page tooltip canvas | 320 × 240 | Compact context tooltip |
| `tooltipType` | `ReportPage` | Custom tooltip page |

---

## Decision Checklist

Verify every row before shipping:

| # | Check | Pass? |
|---|-------|-------|
| 1 | Title = thesis sentence, not label | ☐ |
| 2 | KPI count ≤ 6 | ☐ |
| 3 | Every KPI: absolute + delta + direction | ☐ |
| 4 | One hero chart directly supports headline | ☐ |
| 5 | Palette = exactly 3 semantic colors + grey | ☐ |
| 6 | All detail behind drill-through | ☐ |
| 7 | Scans in ≤ 10 s (test w/ colleague) | ☐ |
| 8 | Max ONE slicer visible | ☐ |
| 9 | Visual headers hidden on all cards | ☐ |
| 10 | Footer: data source + refresh timestamp | ☐ |

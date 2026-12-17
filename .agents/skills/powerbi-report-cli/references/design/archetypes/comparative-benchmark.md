# Comparative / Benchmark Dashboard

## Contents

- [Job To Be Done](#job-to-be-done)
- [Core Principles](#core-principles)
- [IBCS Primer](#ibcs-primer)
  - [When to Use IBCS](#when-to-use-ibcs)
- [Layout Variants](#layout-variants)
  - [Variant A — Side-by-Side (default, small multiples + headline)](#variant-a--side-by-side-default-small-multiples--headline)
  - [Variant B — Stacked-Pairs](#variant-b--stacked-pairs)
- [Callout Evidence Rule](#callout-evidence-rule)
  - [Variant C — Slope-Graph-First](#variant-c--slope-graph-first)
- [Chart Selection](#chart-selection)
  - [Use](#use)
  - [Do NOT Use](#do-not-use)
- In `comparative-benchmark-part-02.md`:
  - Variance Encoding Standards
  - Color & Typography: Diverging Palette, IBCS Purist Palette, Typography
  - Interaction Design (Moderate): Sort Toggle Implementation
  - PBI Formatting Reference: Comparison Charts, Variance Formatting, Navigation & State, Known Gaps
  - Decision Checklist


> **Archetype**: Comparative / Benchmark
> **Theme**: generated → keep `references/design/assets/base.json` safeguards, adapt `dataColors` to domain; brownfield → keep existing theme unless swap requested
> **Canvas**: greenfield default FHD 1920 x 1080; brownfield → keep size unless resize approved
> **Core question**: "Relative to what?"

---

## Job To Be Done

| Dimension | Value |
|-----------|-------|
| Primary user | FP&A analyst, regional manager, product owner |
| Core question | "Relative to what?" → rank, pair, or benchmark 2+ entities |
| Typical queries | "Which region overperforms plan?" "Did Product B close the gap to A YoY?" |
| Success metric | Differences instantly visible: deltas, %, rank shifts, gap-to-benchmark |
| Failure signal | Viewer does mental arithmetic |
| Design implication | Pre-compute every comparison; show absolute AND relative variance |

---

## Core Principles

| # | Principle | Rationale |
|---|-----------|-----------|
| 1 | **Shared scales** across every small multiple | Independent Y axes silently lie |
| 2 | **Diverging palette centered at zero** | Variance direction instantly visible |
| 3 | **Consistent ordering** | Sort by recent value or variance desc; NEVER alphabetical (unless lookup) |
| 4 | **Absolute AND relative variance** | Both when scales differ; Δ + Δ% side by side |
| 5 | **Align pairs, don't stack** | Clustered bars / dumbbells, NOT stacked |
| 6 | **Every comparison has a baseline — draw it** | Reference line, constant line, or dedicated series |
| 7 | **IBCS where audience is trained** | Finance → full; elsewhere cherry-pick notation |

---

## IBCS Primer

| Concept | Description |
|---------|-------------|
| **SUCCESS** | Say, Unify, Condense, Check, Express, Simplify, Structure |
| **Visual vocabulary** | Filled = Actual (AC), Outlined = Prior Year (PY) / Budget (BU), Hatched = Forecast (FC) |
| **Variance columns** | Δ absolute + Δ% side by side |
| **Category axis** | Left-aligned text |
| **Time axis** | Always horizontal |

### When to Use IBCS

| Context | Recommendation |
|---------|---------------|
| Finance/controlling, IBCS-trained | Full visual vocabulary |
| Mixed audience | Cherry-pick: variance columns + Δ/Δ% notation |
| Consumer-facing / marketing | Skip IBCS; standard charting |

> **Caution**: IBCS = coherent system; partial adoption confuses viewers expecting full vocabulary.

---

## Layout Variants

Pick ONE variant by comparison shape (Step 0). Do NOT mix. Default **A** only on genuine tie; record driving signal in `variant_rationale`.

| Signal (from semantic model + brief) | Variant |
|---|---|
| 4–6 entities, one metric over time (AC vs PY trend per entity) | **A. Side-by-Side** |
| 2–4 paired comparisons (AC vs Plan, TY vs LY); pair-wise framing | **B. Stacked-Pairs** |
| Ranking 8+ entities on one metric; rank shift/position = point | **C. Slope-Graph-First** |

---

### Variant A — Side-by-Side (default, small multiples + headline)

Headline variance chart left, optional big-idea callout right, small-multiples trellis below. Callout only if it adds derived insight (variance %, delta, gap-to-benchmark, rank shift, exception threshold, generated text). If only value = same absolute measure already in headline chart → skip callout; expand variance chart, add compact detail table, or use space for filter/context notes.

```text
┌──────────────────────────────────────────────────────────┐
│  PAGE TITLE + comparison dimension + period              │  h=56
├──────────────────────────────┬───────────────────────────┤
│                              │                           │
│  HEADLINE VARIANCE           │  OPTIONAL CALLOUT         │
│  (tornado / ranked Δ bar)    │  "EMEA is 12% below plan" │  h=200
│  sorted by abs(Δ) desc       │                           │
│                              │                           │
├──────────────────────────────┴───────────────────────────┤
│  SMALL MULTIPLES (4–6 panels, shared Y axis)             │
│  ┌─Ent A─┐ ┌─Ent B─┐ ┌─Ent C─┐ ┌─Ent D─┐ ┌─Ent E─┐    │  h=260
│  │ AC|PY │ │ AC|PY │ │ AC|PY │ │ AC|PY │ │ AC|PY │    │
│  │ Δ%:+4%│ │ Δ%-12%│ │ Δ%:+1%│ │ Δ%:-3%│ │ Δ%:+8%│    │
│  └───────┘ └───────┘ └───────┘ └───────┘ └───────┘    │
├──────────────────────────────────────────────────────────┤
│  methodology · outlier notes · refresh · source          │  h=40
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Title | 56 px | Title + comparison dimension + period selector |
| Headline variance | 200 px | Ranked Δ bar or tornado + optional derived-insight callout |
| Small multiples | 260 px | 4–6 panels, shared Y, AC \| PY per panel, Δ% annotation |
| Footer | 40 px | Methodology, outlier notes, refresh timestamp |

---

### Variant B — Stacked-Pairs

One paired comparison per row: entity (or measure) vs its baseline. Use when comparison is pair-wise and entities aren't peers.

```text
┌──────────────────────────────────────────────────────────┐
│  PAGE TITLE + period + scenario [AC ▼] [vs PY ▼]         │  h=56
├──────────────────────────────────────────┬───────────────┤
│  PAIR 1 — Revenue: AC vs Plan            │ Δ: +$4.2M     │  h=140
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ AC          │ Δ%: +6%       │
│  ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒ Plan          │ ↑ favorable    │
├──────────────────────────────────────────┼───────────────┤
│  PAIR 2 — Margin %: AC vs Plan           │ Δ: -1.4 pp    │  h=140
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ AC               │ Δ%: -7%       │
│  ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒ Plan            │ ↓ unfavorable  │
├──────────────────────────────────────────┼───────────────┤
│  PAIR 3 — Orders: AC vs PY               │ Δ: +1,240     │  h=140
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ AC                │ Δ%: +9%       │
│  ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒ PY                   │ ↑ favorable    │
├──────────────────────────────────────────┴───────────────┤
│  PAIR 4 — (similar)                                       │  h=140
├──────────────────────────────────────────────────────────┤
│  methodology · outlier notes · refresh · source          │  h=40
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Title | 56 px | Title + period + scenario toggle (AC / PY / BU / FC) |
| Pair row 1–N | 140 px each | Bar pair (left ~960px) + variance summary (right ~272px) |
| Footer | 40 px | Methodology, outlier notes, refresh timestamp |

> Each row = complete comparison w/ own variance summary: Δ absolute, Δ%, directional arrow. **Maximum 4 pair rows** per page; more → split pages or switch to A.

---

## Callout Evidence Rule

Callouts are conditional. Each callout placement must name its `callout_value_basis` in design brief:

| Acceptable basis | Example |
|---|---|
| Absolute + relative variance | `Sales vs Plan: -$1.2M (-8.4%)` |
| Rank shift | `Region moved from #5 to #2 YoY` |
| Gap-to-benchmark | `Margin trails peer median by 3.1 pp` |
| Threshold exception | `3 segments below SLA target` |
| Dynamic narrative measure | `Top driver text` measure generated from model logic |

Impl: textbox, compact KPI/context tile, or Smart Narrative (`aiNarratives`). Smart Narrative only if summary must respond dynamically to filters AND `authoring` mode verifies formatting/query mechanics for target report version.

Do **not** create callout whose only value = same absolute measure as adjacent bar/line/table. E.g. plain `Total Sales` card next to `Total
Sales by Region` chart = redundant.

---

### Variant C — Slope-Graph-First

Slope graph (or dot plot) ranking many entities dominates. Position on shared scale IS the point → who moved up/down at a glance. Supporting bar shows current absolute values.

```text
┌──────────────────────────────────────────────────────────┐
│  PAGE TITLE + comparison dimension + period              │  h=56
├──────────────────────────────────────────────────────────┤
│                                                          │
│  SLOPE GRAPH — entity rank/position, period A → period B │
│                                                          │
│  Ent01 ●─────────────────────────────● Ent01             │  h=420
│  Ent02 ●╲           ╱──────────────● Ent03               │
│  Ent03 ●─╲─────────╱──────────────●  Ent02              │
│  Ent04 ●──╲───────╱────────────────● Ent04               │
│  Ent05 ●───╲─────╱─────────────────● Ent06               │
│  Ent06 ●────╲───╱──────────────────● Ent05               │
│  ...                                                     │
│        period A                          period B        │
├──────────────────────────────────────────────────────────┤
│  SUPPORTING — current-period ranked bar, all entities    │  h=200
│  Ent01 ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓                            │
│  Ent03 ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓                                │
│  Ent02 ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓                                 │
├──────────────────────────────────────────────────────────┤
│  methodology · refresh · source                          │  h=40
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Title | 56 px | Title + comparison dimension + period selector |
| Slope graph | 420 px | All entities; position = metric at start/end period; crossings = rank shifts |
| Supporting bar | 200 px | Same entities ranked by current-period absolute value |
| Footer | 40 px | Methodology, refresh, source |

> No native PBI slope graph → simulate w/ `lineChart` (categorical X: period A, period B). Gainers + losers in 2 distinct colors; rest grey. Supporting bar gives absolute scale slope graph hides.

---

## Chart Selection

### Use

| Visual type | Role | Best for |
|-------------|------|----------|
| Paired / clustered bar | AC vs PY side by side | Direct entity comparison |
| Dumbbell plot (simulated) | Gap = variance | Before/after, actual vs target |
| Variance column | Standalone Δ bars diverging at zero | Deviation magnitude + direction |
| Small multiples trellis | Shared Y, 1 panel/entity | Time trend across entities |
| Ranked horizontal bar | Sorted by metric desc | Performance ranking |
| Tornado / butterfly | Back-to-back bars | Two-entity head-to-head |
| `waterfallChart` | Additive contribution | Budget → actual bridge |
| Dot plot / barbell | Position on shared scale | Many entities, one axis |

### Do NOT Use

| Visual type | Reason |
|-------------|--------|
| Stacked bar | Obscures per-segment comparison; inner segments lack common baseline |
| `pieChart` / `donutChart` | Can't show variance/deviation |
| `gauge` | Single-entity; no comparison affordance |
| Radar / spider | Area encoding distorts magnitude |

---

# Narrative / Data Story

## Contents

- [Job To Be Done](#job-to-be-done)
- [Core Principles](#core-principles)
- [Structural Patterns (Segel & Heer)](#structural-patterns-segel--heer)
  - [Decision Table: Which Pattern?](#decision-table-which-pattern)
- [Layout Variants](#layout-variants)
  - [Variant A — 7/5 Split (default, balanced argument)](#variant-a--75-split-default-balanced-argument)
  - [Variant B — Single-Column-Scroll](#variant-b--single-column-scroll)
  - [Variant C — Annotated-Hero](#variant-c--annotated-hero)
- [Chart Selection](#chart-selection)
  - [Choosing the Anchor Chart](#choosing-the-anchor-chart)
  - [Do NOT Use](#do-not-use)
- [Annotation Techniques](#annotation-techniques)
  - [Annotation Z-Order](#annotation-z-order)
- [Color & Typography](#color--typography)
  - [Highlight + Grey Context Palette](#highlight--grey-context-palette)
  - [Typography](#typography)
- [Interaction Design](#interaction-design)
  - [Do NOT Use on Narrative Pages](#do-not-use-on-narrative-pages)
- [PBI Formatting Reference](#pbi-formatting-reference)
  - [Text & Annotation Visuals](#text--annotation-visuals)
  - [Navigation](#navigation)
  - [Narrative Intelligence](#narrative-intelligence)
  - [Page-Level](#page-level)
- [Decision Checklist](#decision-checklist)


> **Archetype**: Narrative / Data Story
> **Theme**: generated → keep `references/design/assets/base.json` safeguards, adapt `dataColors` to domain; brownfield → keep existing theme unless swap requested
> **Canvas**: greenfield default FHD 1920 x 1080; brownfield → keep size unless resize approved · 7/5 asymmetric layout
> **Success metric**: Reader can restate the argument in one sentence

---

## Job To Be Done

| Dimension | Value |
|-----------|-------|
| Primary user | Board member, senior stakeholder, external audience |
| Session trigger | CFO presents: "Revenue missed $42M. Here are three drivers. Here's the plan." |
| Mode | Author-driven argument; reader convinced, not exploring |
| Structure | Multi-page, paced, annotation-rich |
| Success metric | Reader restates argument in 1 sentence |
| Failure signal | Reader asks "so what?" after viewing |
| Design implication | Minimal interactivity; content curated, not generated on the fly |

---

## Core Principles

| # | Principle | Rationale |
|---|-----------|-----------|
| 1 | **Thesis in the title** | "Q3 revenue missed $42M, driven by EMEA enterprise", not "Revenue Overview" |
| 2 | **Annotations carry the argument** | Arrows, callouts, reference lines, shaded periods explain |
| 3 | **One anchor chart per page** | Single visual proving page thesis |
| 4 | **Reveal pacing** | Bookmarks or page sequence control what reader sees when |
| 5 | **Highlight + grey context** | Hero data brand color, rest grey |
| 6 | **Reader interactivity minimal** | No slicers on main narrative path |
| 7 | **Chart chosen for the point** | Slope → rank change, waterfall → bridge, dumbbell → before/after |

---

## Structural Patterns (Segel & Heer)

| Pattern | Flow | PBI implementation |
|---------|------|--------------------|
| **Martini glass** | Linear narrative → open exploration at end | Pages 1–N guided; final page has slicers + filters |
| **Interactive slideshow** | Linear steps w/ optional side trips | `pageNavigator` + drill-through from each step |
| **Drill-down story** | Hub page + spoke detail pages | Hub has `actionButton` links to each spoke |

### Decision Table: Which Pattern?

| If the story… | Use | Because |
|---------------|-----|---------|
| Single linear argument | Martini glass | One path to conclusion + can explore |
| Parallel threads (3 drivers) | Interactive slideshow | Branch to any driver |
| One entity, many facets | Drill-down story | Hub = overview; spokes = depth |

---

## Layout Variants

Pick ONE variant by story structure (Step 0). Do NOT mix. Default **A** only on genuine tie; record driving signal in `variant_rationale`.

| Signal (from story structure + brief) | Variant |
|---|---|
| Single anchor chart + side annotation panel; balanced "show + tell" | **A. 7/5 Split** |
| Multiple short beats stacked vertically; reader scrolls/pages | **B. Single-Column-Scroll** |
| One dominant chart argues whole point; annotations on chart | **C. Annotated-Hero** |

---

### Variant A — 7/5 Split (default, balanced argument)

Anchor chart left (7/12), annotation panel right (5/12), body text below. "Show left, tell right".

```text
┌──────────────────────────────────────────────────────────┐
│  PAGE TITLE: thesis sentence (28-32pt)                   │  h=56
│  subtitle: context / date range (14pt)                   │
├──────────────────────────────┬───────────────────────────┤
│                              │                           │
│  ANCHOR CHART                │  ANNOTATION PANEL         │
│  (7/12 width)                │  (5/12 width)             │  h=340
│                              │  • callout boxes          │
│  Hero in brand color         │  • arrows to chart        │
│  Rest in grey                │  • key numbers            │
│                              │                           │
├──────────────────────────────┴───────────────────────────┤
│  BODY TEXT                                               │
│  What the chart shows → Why it matters → So what / action│  h=160
│  (11-12pt, ~1.4 line height)                             │
├──────────────────────────────────────────────────────────┤
│  [← Prev]                                    [Next →]    │  h=48
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Title block | 56 px | Thesis sentence + subtitle |
| Chart + annotations | 340 px | 7/12 anchor chart + 5/12 annotation panel |
| Body text | 160 px | Narrative: shows → matters → so-what |
| Navigation | 48 px | Prev / Next buttons (or page navigator) |

---

### Variant B — Single-Column-Scroll

Beats stacked top→bottom, each = small chart + paragraph. Use for 3–5 sequential points each deserving own frame.

```text
┌──────────────────────────────────────────────────────────┐
│  PAGE TITLE: thesis sentence (28-32pt)                   │  h=56
├──────────────────────────────────────────────────────────┤
│  BEAT 1 — sub-thesis (16pt SemiBold)                     │
│  ┌──────────────────────┐  Body: ~3 sentences explaining │  h=160
│  │  small chart 480w    │  what the chart shows and why  │
│  └──────────────────────┘  it advances the argument.     │
├──────────────────────────────────────────────────────────┤
│  BEAT 2 — sub-thesis                                     │
│  ┌──────────────────────┐  Body text continuing the      │  h=160
│  │  small chart 480w    │  narrative.                    │
│  └──────────────────────┘                                │
├──────────────────────────────────────────────────────────┤
│  BEAT 3 — sub-thesis                                     │
│  ┌──────────────────────┐  Body text — closing argument  │  h=160
│  │  small chart 480w    │  or call to action.            │
│  └──────────────────────┘                                │
├──────────────────────────────────────────────────────────┤
│  [← Prev]                                    [Next →]    │  h=48
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Title block | 56 px | Thesis sentence |
| Beat 1–3 | 160 px each | Sub-thesis + small chart (left ~480px) + body text (right) |
| Navigation | 48 px | Prev / Next buttons |

> Each beat self-contained; reader can stop after any beat w/ complete thought. **Maximum 3 beats per page**; more → split to next page in sequence.

---

### Variant C — Annotated-Hero

Single dominant chart fills most of canvas. All explanation on chart: arrows, callout boxes, shaded regions, reference lines. Use when chart shape IS the argument.

```text
┌──────────────────────────────────────────────────────────┐
│  PAGE TITLE: thesis sentence (28-32pt)                   │  h=56
├──────────────────────────────────────────────────────────┤
│                                                          │
│   HERO CHART — full width                                │
│                                                          │
│   ┌─ shaded period: "promotion" ─┐                       │  h=480
│   │  ~∿~∿~∿~∿~ ↗ "+18% lift"    │                       │
│   │  ~∿~∿~/                     │  ← arrow + callout    │
│   │     ↑ inflection             │                       │
│   │     "Aug launch"             │                       │
│   └──────────────────────────────┘  ── reference line ── │
│                                                          │
├──────────────────────────────────────────────────────────┤
│  CALLOUT — one-sentence interpretation                   │  h=80
├──────────────────────────────────────────────────────────┤
│  [← Prev]                                    [Next →]    │  h=48
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Title block | 56 px | Thesis sentence |
| Hero chart | 480 px | Single chart w/ on-chart annotations: arrows, callouts, shaded periods, reference lines |
| Callout | 80 px | Textbox: 1-sentence interpretation reinforcing title |
| Navigation | 48 px | Prev / Next buttons |

> Z-order: see §Annotation Z-Order. Brand color for argued data, grey for rest; preattentive highlight does the lifting.
>
> Callouts must interpret chart shape, threshold, anomaly, or period change. Do not use callout boxes for bare metric repeating adjacent visual's measure.

---

## Chart Selection

### Choosing the Anchor Chart

| If the point is… | Use | Why |
|------------------|-----|-----|
| Trend over time | `lineChart` | Position on common scale |
| Rank change between periods | Slope chart (simulated `lineChart`) | Crossings show overtakes |
| Additive decomposition | `waterfallChart` | Start → end bridge |
| Before / after comparison | Dumbbell (simulated `barChart`) | Gap = change magnitude |
| Part-to-whole at one moment | Stacked bar (single bar) | Length encoding |
| Distribution of a metric | Histogram (binned `columnChart`) | Distribution shape |

### Do NOT Use

| Visual type | Reason |
|-------------|--------|
| Dense dashboards (> 3 visuals) | ONE anchor per page |
| Unannotated charts | No annotations → no argument |
| Matrix with > 2 measures | Too analytical → canvas archetype |
| Slicer-heavy layouts | Reader doesn't explore; author curates |

---

## Annotation Techniques

| Technique | PBI implementation | Use case |
|-----------|--------------------|----------|
| Arrow pointing to data | `shape` w/ arrowhead prop | "This is the inflection point" |
| Callout text box | `textbox` w/ filled background | Key number or quote |
| Reference line | `axis > referenceLine` | Target, SLA, benchmark |
| Shaded region | `basicShape` (low-opacity rectangle) behind chart via z-order | "This period was promotional" |
| Preattentive highlight | `dataColors` override: 1 series brand, rest grey | Focus on sentence subject |
| Direct data label | Labels on hero data point only | Exact value |

### Annotation Z-Order

| Layer | Content |
|-------|---------|
| Back | Shaded regions (`basicShape`, 10–20% opacity) |
| Middle | Chart visual |
| Front | Arrows, callout textboxes, direct labels |

---

## Color & Typography

### Highlight + Grey Context Palette

| Role | Color | Hex |
|------|-------|-----|
| Hero / subject | Brand primary | `dataColors[0]` from theme |
| Context / other series | Grey | `#9E9E9E` to `#BDBDBD` |
| Annotation text background | Light fill | `#F5F5F5` at 90% opacity |
| Negative callout | Semantic red | `#D13438` |

> **Rule**: max 2 non-grey colors per page. 3 things to highlight → page has too many points.

### Typography

| Element | Size | Weight | Notes |
|---------|------|--------|-------|
| Page title (thesis) | 28–32 pt | Bold | Must be complete sentence |
| Subtitle | 14 pt | Regular | Date range, context |
| Body prose | 11–12 pt | Regular | ~1.4 line height; narrative is read |
| Annotation callout | 10 pt | SemiBold | Inside callout box |
| Axis labels | 9 pt | Regular | Minimal |
| Footer / source | 9 pt | Light | Page bottom |

---

## Interaction Design

Minimal, guided; author controls pacing.

| Pattern | PBI mechanism | Notes |
|---------|--------------|-------|
| Page sequence | `pageNavigator` or Prev/Next `actionButton` | Linear flow |
| Staged reveals | Bookmarks triggered by `actionButton` | Progressive reveal |
| "Next" affordance | Button always visible, labeled w/ next page's thesis | Reader knows what's next |
| Page tooltips | Supporting detail on hover | Don't clutter page |
| Smart Narrative | `aiNarratives` visual | Drafts "what changed"; agent usually rewrites |
| Martini-glass bowl | Slicers on final exploration page ONLY | Not on narrative path |

### Do NOT Use on Narrative Pages

| Pattern | Why |
|---------|-----|
| Slicers | Author controls story, not reader |
| Cross-filter webs | Unpredictable state breaks pacing |
| Drill-down | Reader may lose place in argument |

---

> Anti-patterns: see references/design/anti-patterns.md

---

## PBI Formatting Reference

### Text & Annotation Visuals

| Visual | Key properties | Purpose |
|--------|---------------|---------|
| `textbox` | Font, background fill, padding | Thesis titles, body prose, callouts |
| `shape` / `basicShape` | Fill, opacity, arrowhead, z-order | Arrows, shaded regions, annotation backing |
| `image` | URL or embedded, alt text | Supporting imagery (sparingly) |

### Navigation

| Visual | Key properties | Purpose |
|--------|---------------|---------|
| `actionButton` | Action: `PageNavigation` / `Bookmark` / `Drillthrough` | Prev / Next / reveal |
| `pageNavigator` | Style, position | Linear page flow |
| `bookmarkNavigator` | Bookmark group | Staged reveal sequence |

### Narrative Intelligence

| Visual | Key properties | Purpose |
|--------|---------------|---------|
| `aiNarratives` | Summarize key changes | Auto insight (agent rewrites) |

### Page-Level

| Property path | Value | Purpose |
|---------------|-------|---------|
| `page > displayName` | Thesis sentence (abbreviated) | Page tabs read as TOC |
| `page > tooltip > tooltipType` | `ReportPage` | Custom tooltip pages |
| `dataColors` override | Brand + grey | Highlight + context palette |
| `referenceLine` | Target / benchmark value | Draw baseline |

---

## Decision Checklist

| # | Check | Pass? |
|---|-------|-------|
| 1 | Every page title = thesis sentence | ☐ |
| 2 | One annotated anchor chart per page | ☐ |
| 3 | Body text: shows → matters → so-what | ☐ |
| 4 | Palette = highlight + grey (max 2 non-grey) | ☐ |
| 5 | Prev/Next nav always visible | ☐ |
| 6 | No slicers on narrative pages | ☐ |
| 7 | Annotations: arrows, callouts, or reference lines | ☐ |
| 8 | Page `displayName` reads as TOC | ☐ |
| 9 | Structure follows Segel & Heer pattern | ☐ |
| 10 | Reader can restate argument after viewing | ☐ |

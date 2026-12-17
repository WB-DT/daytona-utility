# Color Strategy

## Contents

- [Core Principles](#core-principles)
- [Palette Reference Tables](#palette-reference-tables)
  - [Sequential Palettes](#sequential-palettes)
  - [Diverging Palettes](#diverging-palettes)
  - [Categorical Palettes](#categorical-palettes)
- [Color Vision Deficiency (CVD) and WCAG Contrast](#color-vision-deficiency-cvd-and-wcag-contrast)
- [Semantic Color Rules](#semantic-color-rules)
- [Power BI Theme Grounding](#power-bi-theme-grounding)
- [Color Assignment Strategy](#color-assignment-strategy)
  - [Rules](#rules)
  - [Example (4 cards + 3 charts on one page)](#example-4-cards--3-charts-on-one-page)
  - [Implementation](#implementation)
- [Archetype Calibration](#archetype-calibration)
- [Highlight Pattern](#highlight-pattern)
- [Conditional Formatting Techniques](#conditional-formatting-techniques)
- [Color Assignment Rules](#color-assignment-rules)
- [Palette Selection Decision Tree](#palette-selection-decision-tree)


## Core Principles

1. **Palette family = data family** — sequential → ordered, diverging → ±, categorical → nominal.
2. **Never rainbow on ordered data** — no perceptual order; misleads.
3. **Color never sole channel** — pair w/ shape, label, pattern (WCAG 1.4.1).
4. **Cap categorical at 7–8 hues** — beyond → indistinguishable.
5. **Restraint > vibrance** — canvas mostly neutral; color draws eye to what matters.
6. **Contrast non-negotiable** — every text-on-background pair meets WCAG AA.
7. **Reserve semantic colors** — green/red/amber carry meaning; never decoration.

---

## Palette Reference Tables

### Sequential Palettes

| Name | Hex Ramp (5-step) | CVD Safe | Use |
|---|---|---|---|
| **Blues** (ColorBrewer) | `#EFF3FF` `#BDD7E7` `#6BAED6` `#3182BD` `#08519C` | ✅ All | Default sequential; low→high magnitude |
| **YlOrRd** (ColorBrewer) | `#FFFFB2` `#FECC5C` `#FD8D3C` `#F03B20` `#BD0026` | ⚠️ Deutan marginal | Heat / urgency |
| **Viridis** | `#440154` `#3B528B` `#21908C` `#5DC863` `#FDE725` | ✅ All | Perceptually uniform; print-safe |
| **Cividis** | `#002051` `#3F5B75` `#8E8E52` `#CBBE2D` `#FDEA45` | ✅ All + grayscale | Best CVD-safe; blue-yellow only |

### Diverging Palettes

| Name | Low → Mid → High | Midpoint | CVD Safe |
|---|---|---|---|
| **RdBu** | `#B2182B` → `#F7F7F7` → `#2166AC` | Neutral white/grey | ✅ |
| **BrBG** | `#8C510A` → `#F5F5F5` → `#01665E` | Neutral white/grey | ✅ |
| **PiYG** | `#C51B7D` → `#F7F7F7` → `#4D9221` | Neutral white/grey | ⚠️ Protan marginal |

### Categorical Palettes

| Name | Colors (hex) | Count | CVD Safe |
|---|---|---|---|
| **Okabe-Ito** | `#E69F00` `#56B4E9` `#009E73` `#F0E442` `#0072B2` `#D55E00` `#CC79A7` `#000000` | 8 | ✅ All |
| **Set2** (ColorBrewer) | `#66C2A5` `#FC8D62` `#8DA0CB` `#E78AC3` `#A6D854` `#FFD92F` `#E5C494` `#B3B3B3` | 8 | ✅ |
| **Tableau 10** | `#4E79A7` `#F28E2B` `#E15759` `#76B7B2` `#59A14F` `#EDC948` `#B07AA1` `#FF9DA7` `#9C755F` `#BAB0AC` | 10 | ⚠️ Deutan pair clash at 9-10 |

---

## Color Vision Deficiency (CVD) and WCAG Contrast

> Contrast and CVD: see references/design/accessibility.md

---

## Semantic Color Rules

| Color | Default Meaning | Rule |
|---|---|---|
| **Green** | Good / positive / on-target | Favorable status only |
| **Red** | Bad / negative / critical | Unfavorable status only |
| **Amber/Yellow** | Warning / approaching threshold | Between green + red |
| **Grey** | Neutral / context / benchmark | Default for non-highlighted |
| **Blue** | Informational / primary brand accent | Safe default, no semantic load |

**Constraints**:
- Never flip semantics (green = bad) w/o explicit user instruction.
- Never red + green as only differentiator — pair w/ icon or label.
- Cultural caveat: some East Asian financial contexts red = gain. Note if report targets those markets.

---

## Power BI Theme Grounding

| Theme Key | Purpose | Notes |
|---|---|---|
| `dataColors` | Ordered categorical series colors | First 8 matter most |
| `good` / `neutral` / `bad` | Sentiment triplet | → green / grey / red |
| `firstLevelElements` (`foreground`) | Primary text + foreground marks | ≥ 4.5:1 on `background` |
| `secondLevelElements` (`foregroundNeutralSecondary`) | Axis labels, subtitles, secondary text | Must pass contrast on `background` / `secondaryBackground` |
| `thirdLevelElements` (`backgroundLight`) | Gridlines, subtle rules, low-emphasis fills | Keep visible on page + visual surfaces |
| `fourthLevelElements` (`foregroundNeutralTertiary`) | Dimmed labels, tertiary foreground | Non-critical context only |
| `background` | Page canvas | Usually white/near-white |
| `secondaryBackground` (`backgroundNeutral`) | Visual/container secondary fill, disabled fills | Often slightly offset from `background` |
| `tableAccent` | Accent lines, borders | Gridlines, dividers |

Per-visual color: `dataPoint.fill.solid.color`, `labels.color`, `title.fontColor`, visual-specific CF rules (not custom theme JSON).

---

## Color Assignment Strategy

Assign per page: visuals sharing measure → visually linked; different measures → distinct.

### Rules

1. **Same measure → same color.** Card "Total Fights" w/ sky blue accent bar → line chart trending Total Fights also sky blue (via `defaultColor`). Card + trend tell same story.
2. **Breakdown of measure → gradient of that color.** Bar chart Total Fights *by Weight Class* → light→dark sky blue gradient (via `dataPoint.fill` FillRule). Ties breakdown to parent measure; shading reinforces sort order.
3. **Different measure → different hue.** Events by Country ≠ Fights chart hue. Pick next unused color from theme `dataColors`.
4. **Cards consume palette slots first** in reading order (top-left → right). Charts derive from or take next free slot.

### Example (4 cards + 3 charts on one page)

| Visual | Measure | Color | Source |
|--------|---------|-------|--------|
| Card 1: Total Events | count | `dataColors[0]` #D55E00 | Slot 0 |
| Card 2: Total Fights | measure | `dataColors[1]` #56B4E9 | Slot 1 |
| Card 3: Total Fighters | count | `dataColors[2]` #009E73 | Slot 2 |
| Card 4: Finish Rate | rate | `dataColors[3]` #0072B2 | Slot 3 |
| Line: Fights by Year | Total Fights | #56B4E9 | **matches Card 2** |
| Bar: by Weight Class | Total Fights breakdown | #56B4E9 gradient | **gradient of Card 2** |
| Bar: by Country | Total Events breakdown | #D55E00 gradient | **gradient of Card 1** |

### Implementation

- **Cards**: accent bar color via `accentBar.color` (Literal hex)
- **Line/area charts**: `dataPoint.defaultColor` = card color
- **Bar charts**: `dataPoint.fill` FillRule `linearGradient2` w/ min (light tint, ~50% toward white) + max (base color). Use `Literal` hex — `ThemeDataColor` doesn't work inside FillRule.
- **Data labels on charts**: always neutral dark (#252423), never accent color (clashes w/ chart elements)

---

## Archetype Calibration

| Archetype | Palette Strategy | Typical Colors |
|---|---|---|
| **Executive** | 3 semantic (green/amber/red) + 1 brand accent + grey | 5 total |
| **Operational** | RAG (red/amber/green) + status grey + 1 highlight | 5 total |
| **Analytical** | Full categorical (Okabe-Ito or Set2) + sequential for heatmaps | Up to 8 |
| **Narrative** | 1 highlight + grey context | 2–3 total |
| **Comparative** | Diverging (RdBu) or paired categorical | 4–6 total |

---

> Anti-patterns: see references/design/anti-patterns.md

---

## Highlight Pattern

Color key data point; grey out context:

| Element | Color Treatment | Example |
|---|---|---|
| **Highlighted bar/line** | Saturated brand or semantic color | `#3182BD` (blue) or `#E15759` (red) |
| **Context bars/lines** | Light grey | `#D9D9D9` or `#E0E0E0` |
| **Reference line** | Medium grey, dashed | `#999999`, 1px dashed |
| **Background** | White/near-white | `#FFFFFF` |

Works across archetypes. Narrative: highlight = thesis. Analytical: highlight = selected subset.

---

## Conditional Formatting Techniques

Use CF when it reinforces page's main comparison, threshold, or exception pattern.

| Technique | Use on | Effect |
|---|---|---|
| **Per-series color** | Bar/column charts | Distinct color per category bar when category identity matters |
| **Threshold color** | KPI cards | Background/font color changes on good/neutral/bad thresholds |
| **Data bars** | Table numeric columns | In-cell horizontal bars show magnitude |
| **Icon sets** | Table status columns | Pass/fail or good/warn/bad status scannable |
| **Color gradient** | Matrix cells, heatmaps | Min→mid→max scale reveals patterns |
| **Highlight + grey** | Any chart | One series accent, rest `#BDBDBD` — eye to insight |

Implementation mechanics → `authoring` mode.

---

## Color Assignment Rules

| Rule | Description |
|---|---|
| **Consistent mapping** | Same category = same color across every page + visual |
| **Semantic priority** | Category w/ inherent meaning (e.g. "Critical") → semantic color first |
| **Order follows palette order** | First series = first `dataColors` entry; don't skip indices |
| **Legend = data order** | Legend sorted to match visual order of data elements |
| **Conditional formatting sparingly** | Only traffic-light status, heatmaps, threshold alerts |
| **No color for decoration** | Every color encodes info |

---

## Palette Selection Decision Tree

```text
What type of data?
├── Nominal / categorical (no order)
│   ├── ≤8 categories → Okabe-Ito or Set2
│   └── >8 categories → Group into "Other"; limit to 7-8 hues
├── Ordinal / sequential (low→high)
│   ├── Needs CVD safety → Cividis or Viridis
│   └── Standard → Blues (ColorBrewer)
├── Diverging (±from midpoint)
│   ├── Needs CVD safety → BrBG
│   └── Standard → RdBu
└── Semantic (status / sentiment)
    └── Use theme `good` / `neutral` / `bad` keys
```

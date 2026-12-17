# Anti-Patterns — The Dashboard Slop Catalog

## Contents

- [Why This Catalog Exists](#why-this-catalog-exists)
- [Cluster 1 — Visual Noise (Chartjunk)](#cluster-1--visual-noise-chartjunk)
- [Cluster 2 — Misleading Encoding](#cluster-2--misleading-encoding)
- [Cluster 3 — Cognitive Overload](#cluster-3--cognitive-overload)
- [Cluster 4 — Color Misuse](#cluster-4--color-misuse)
- [Cluster 5 — Interactivity Theater](#cluster-5--interactivity-theater)
- [Cluster 6 — Archetype Mismatch](#cluster-6--archetype-mismatch)
- [LLM-Specific Failure Modes](#llm-specific-failure-modes)
- [Detection Heuristics](#detection-heuristics)
- [Severity Model](#severity-model)
- [Remediation Quick-Reference](#remediation-quick-reference)
- [Pre-Publish Review Workflow](#pre-publish-review-workflow)
- [Cross-Reference to Other Documents](#cross-reference-to-other-documents)


## Why This Catalog Exists

LLM dashboard layouts drift to attractor states: generic, cluttered, misleading designs that _look_ complete but fail users. This = **refusal list**: agent detects pattern in own output → stop + fix before emitting.

Advisory: assigns severity, **never blocks** output. Strong warnings → surface to user for explicit confirmation.

---

## Cluster 1 — Visual Noise (Chartjunk)

| Anti-Pattern | Why It Fails | Do Instead | PBI Tell |
|---|---|---|---|
| **3D effects** | Perspective distortion kills precision; occludes data | Flat 2D equivalent | Any `3D` visual type selected |
| **Drop shadows on visuals** | Pure decoration; weight w/o info | Remove all shadows; whitespace separates | `shadow` enabled in visual formatting |
| **Saturated background fills** | Competes w/ data ink; cuts text contrast | White/near-white canvas (`#FFFFFF`, `#F9F9F9`) | `background.color` is saturated hue |

---

## Cluster 2 — Misleading Encoding

| Anti-Pattern | Why It Fails | Do Instead | PBI Tell |
|---|---|---|---|
| **Truncated bar baseline** | Non-zero bars exaggerate differences 2-10× | Bars always start at zero; dot plot if range narrow | `valueAxis.start` ≠ 0 on bar chart |
| **Dual y-axis chart** | Implies correlation via scale manipulation; easy to lie | Two separate charts, shared x-axis, stacked vertically | `secondaryYAxis` enabled |
| **Pie chart >5 slices** | Angle encoding imprecise; small slices vanish | Sorted horizontal bar | Pie/donut w/ >5 data points |
| **Stacked bar for mid-stack comparison** | Only bottom + top segments share baseline | Grouped bar or small multiples | Stacked bar w/ >2 segments compared across categories |
| **Unshared small-multiple axes** | Different scales → no comparison; defeats purpose | Force identical axis range on all multiples | Auto-scale per tile |
| **Gauge / speedometer** | Big area for one number; no trend; arbitrary dial range | Card + sparkline or bullet graph | Gauge visual type |
| **Radar / spider chart** | Area distortion; axis order changes shape; unreadable | Grouped bar or parallel coordinates | Radar visual type |
| **Area chart for non-stacked data** | Fill implies volume/accumulation that may not exist | Line for trends; area only for stacked composition | `areaChart` for single series |

---

## Cluster 3 — Cognitive Overload

| Anti-Pattern | Why It Fails | Do Instead | PBI Tell |
|---|---|---|---|
| **KPI carpet-bombing** | 8+ cards in a row; nothing stands out; reader skips all | 3–4 KPIs max; ones driving decisions | >6 card visuals on one page |
| **12+ visuals on a page** | Exceeds working memory; nothing scanned carefully | 5–7 visual groups; drill-through for depth | Visual count >12 on single page |
| **Alert fatigue** | Everything highlighted = nothing highlighted | Red/amber only for actionable exceptions | >3 conditional-format rules using red |
| **Embedded detail matrix on exec page** | Execs scan, not read; 50-row matrix wastes time | Summary KPIs on exec page; matrix on drill-through detail page | Matrix w/ >10 rows on page w/ cards |
| **Wall of slicers** | 5+ slicers eat space + paralyze w/ choice | 2–3 key slicers visible; rest in filter pane / collapsible panel | >4 slicer visuals on one page |
| **Wrong date slicer grain** | Full-date `Between` picker for yearly exec filtering; may not render + needless precision | Match slicer to grain: Year/Period dropdown or tile for annual/quarterly exec pages; full-date `Between` only for renderable Date/DateTime range exploration | Exec page w/ yearly data but `slicer_type: between` on full-date key |
| **Slicer sizing shortcut** | Shrinking slicer height/font hides clipping, doesn't fix layout; dropdown/date chrome still needs space | Follow slicer sizing formula from `authoring` mode; enlarge reserved band/rail | Slicer height near 48px, 8pt text, or clipped lower row |
| **Multi-page report without navigation** | Users don't find pages past first | Add page navigator or button navigation | >3 pages, no navigator or nav buttons |
| **Variant default-bias / uniform-variant pages** | Variant **A** on every page — or any one variant uniformly across same-archetype pages — w/o consulting selection table → interchangeable templatized reports ignoring each page's data shape | Walk `Layout Variants` selection table in archetype file *per page* w/ that page's data signals (KPI count, slicer count, viewing distance, comparison shape, narrative structure). Record `variant_rationale` per page. Same-archetype reports rotate variants where data supports; cross-page rotation → `references/design/archetype-composition.md` | Every page in multi-page report has same `layout_variant`; or `variant_rationale` missing / generic across pages |
| **Mono-archetype report** | Page 1 archetype copy-pasted to pages 2-N instead of routing each independently; e.g. 4-page report over distinct subject areas ships 4 same-archetype pages since router never re-walked. Pages look same despite audience/purpose differences | Re-walk archetype decision for **every** page w/ *that page's* audience, purpose, cadence. Multi-domain "cover everything" requests almost always → 3-4 archetypes (Executive landing + Comparative ranking + Analytical exploration + Narrative timeline). Compositions → `references/design/archetype-composition.md` | 3+ pages share one archetype; or every page's `archetype` field = page 1's |
| **Silent-guess on a vague prompt** | Prompt missing audience, purpose, page count, or filtering depth → brief produced anyway from default assumption → templatized "make a report about X" output missing real need | Missing audience, purpose, page count, or filtering depth = vagueness. Stop; offer 2–3 named concrete options (each = specific archetype + variant combo, user-facing language). Proceed to design only after user picks, or after two clarification rounds w/ documented assumption | Brief has no clarification record; prompt 1-line broad ("build a dashboard for X") + brief jumps straight to layout |
| **Mandatory archetype component fill** | Every wireframe box treated as required → redundant cards/callouts answering no new question | Variant zones advisory; drop/repurpose any component w/o `insight_basis` / `callout_value_basis` | Callout repeats same absolute measure as adjacent chart |

---

## Cluster 4 — Color Misuse

| Anti-Pattern | Why It Fails | Do Instead | PBI Tell |
|---|---|---|---|
| **Rainbow categorical** on ordered data | No perceptual order; can't decode high vs low | Sequential single-hue ramp (Blues, viridis) | `dataColors` w/ rainbow hues on sorted dimension |
| **Categorical palette on ordinal data** | Distinct hues imply no order; misleads on ranked data | Sequential or diverging palette | Categorical colors on ordered field |
| **Red/green as sole signal** | 8% of males red-green CVD; info invisible | Icon + text label alongside color | Red + green w/o secondary channel |
| **Low-contrast labels** | <4.5:1 body-text ratio; unreadable on projectors / poor screens | Min `#767676` on white for body text | Text color contrast <4.5:1 |
| **Semantic color flip** | Green=bad violates universal convention | Respect standard semantics; never invert | `good` theme color mapped to negative outcome |
| **Pastel for critical status** | Light pink doesn't signal urgency | Saturated red for critical; pastel only context/background | CF using pastel for "critical" threshold |
| **>8 categorical hues** | Colors indistinguishable; overload | Group tail into "Other"; limit 7–8 | `dataColors` w/ >8 entries actively used |

---

## Cluster 5 — Interactivity Theater

| Anti-Pattern | Why It Fails | Do Instead | PBI Tell |
|---|---|---|---|
| **Headline behind a click** | Primary insight hidden until interaction | Insight on page load; interactions reveal depth | Key metric only via drill-through or bookmark |
| **Invisible slicer state** | Can't tell what's filtered; data looks wrong/incomplete | Active filter indicators; slicer headers | Slicers w/ hidden headers or no default label |
| **Drill without breadcrumb** | User lost; can't return to overview | Always back button; drill path in page subtitle | Drill-through page w/o back button |
| **Bookmark overload** | >10 bookmarks unmanageable; states conflict | 5–8 bookmarks max; clear descriptive names | >10 bookmarks defined |
| **Slicer in prime real estate** | Top-left wasted on controls, not insight | Slicers in filter strip, right rail, or collapsible panel | Slicer visual at position x<200, y<100 |
| **Auto-cycling carousel** | No pace control; data missed; a11y violation | Static views w/ manual next/prev buttons | Timer-driven bookmark cycling |

---

## Cluster 6 — Archetype Mismatch

| Anti-Pattern | Why It Fails | Do Instead | PBI Tell |
|---|---|---|---|
| **Executive page with 30 visuals** | Execs scan 15 seconds; 30 visuals need 15 minutes | 4–6 visual groups; cards + 1 hero chart | Archetype=exec + visual count >10 |
| **Operational without timestamp** | Can't judge freshness; stale data = wrong decisions | "Last refreshed: {time}" in footer on every ops page | No timestamp/refresh indicator on operational page |
| **Analytical without export/drill** | Analysts need to dig; no drill-through = dead end | Enable drill-through, export, personalize visuals | Archetype=analytical + no drill-through pages |
| **Narrative without thesis** | Story pages w/o headline = data dumps | Every narrative page leads w/ finding statement | Narrative page w/o text visual stating insight |
| **Default "All" on large model** | Loads millions of rows first view; slow, meaningless | Pre-filter to recent period or top-N by default | No default slicer selection + large dataset |
| **Comparative with unsynchronized slicers** | A vs B but slicers don't apply equally | Sync slicers across all compared pages/visuals | Comparative layout w/ independent slicer states |

---

## LLM-Specific Failure Modes

Common LLM mistakes generating PBI report definitions:

| Failure Mode | Description | Fix |
|---|---|---|
| **Clustered bar for everything** | Default chart regardless of question type | Consult chart selection decision matrix |
| **Ignoring small multiples** | Multi-series line / stacked bar instead of small multiples for comparison | Small multiples when comparing >3 categories |
| **One line chart per measure** | Every KPI own line chart; no hierarchy/grouping | Combine related measures; cards for single values |
| **Missing sortBy** | Bar charts left alphabetical | Descending sort on value measure |
| **Ignoring numeric alignment** | Proportional-looking figures or left-aligned numbers in comparison tables/matrices | Tabular-looking fonts where available, right-align numeric columns, consistent number formatting |
| **Skipping alt text** | Alt text empty on every visual | Insight-driven alt text on every visual |
| **Hardcoding hex colors** | Inline `#FF0000` instead of theme reference | Theme `dataColors` + sentiment keys |
| **Six font sizes** | Each visual different type size | Follow 4-tier type ramp |
| **Pixel drift** | Positions off 8px grid; edges misaligned | Snap all x, y, width, height to multiples of 8 |
| **Title as chart type** | "Bar Chart" / "Line Chart" as title | Title states insight: "Sales declined 8% in Q4" |

---

## Detection Heuristics

Automated/semi-automated checks:

| # | Check | What to Look For | Severity |
|---|---|---|---|
| 1 | **Hue count** | >8 distinct hues in `dataColors` actively rendered | warn |
| 2 | **Dual axis** | `secondaryYAxis` enabled on any visual | strong-warn |
| 3 | **Card count** | >6 card visuals on single page | warn |
| 4 | **Bar baseline** | `valueAxis.start` ≠ 0 on bar/column chart | strong-warn |
| 5 | **Pie slice count** | Pie/donut w/ >5 data points in field | warn |
| 6 | **Visual density** | >12 visuals on single page | warn |
| 7 | **Pixel grid** | Any `position.x`, `y`, `width`, `height` not divisible by 8 | info |
| 8 | **Contrast ratio** | Any text/background pair < 4.5:1 | strong-warn |
| 9 | **Alt text** | Alt text empty on any non-decorative visual | warn |
| 10 | **Inline hex** | Hardcoded hex not referencing theme | info |
| 11 | **Freshness indicator** | Operational page missing refresh timestamp | warn |
| 12 | **Ramp bloat** | >4 distinct `fontSize` values across visual titles/labels | info |

---

## Severity Model

| Level | Label | Meaning | Agent Behavior |
|---|---|---|---|
| `info` | Informational | Stylistic; may be intentional | Log internally; surface only if asked |
| `warn` | Warning | Likely unintentional | Surface in review summary; suggest fix |
| `strong-warn` | Strong Warning | High risk misleading/inaccessible output | Recommend explicit user confirmation before proceeding |

**Important**: advisory only. Never blocks output or refuses to generate. Agent surfaces findings + recommendations; user decides.

---

## Remediation Quick-Reference

| Anti-Pattern Detected | Immediate Fix | Time to Fix |
|---|---|---|
| 3D visual | Flat 2D equivalent | 1 min |
| Truncated baseline | Set `valueAxis.start: 0` | 30 sec |
| Dual axis | Split into two visuals, stack vertically | 5 min |
| Pie >5 slices | Sorted horizontal bar | 3 min |
| >12 visuals | Move detail to drill-through page | 10 min |
| >8 colors | Group tail into "Other" | 5 min |
| Missing alt text | Insight-driven text per template | 2 min/visual |
| Pixel drift | Snap x/y/w/h to multiples of 8 | 1 min/visual |
| Rainbow on sequential | Single-hue sequential ramp | 3 min |
| Missing timestamp | "Last refreshed" text box in footer | 2 min |
| Hardcoded hex | Move colors to theme JSON | 5 min |
| Ramp bloat (>4 sizes) | Standardize to 4-tier type ramp | 5 min |
| Unsorted bars | Descending sort by value measure | 30 sec |
| Gauge | Card + sparkline | 3 min |
| Slicer in top-left | Move to filter strip or right rail | 2 min |
| Bookmark overload | Consolidate to ≤8; delete redundant states | 10 min |
| No navigation | Page navigator or button navigation | 5 min |
| Semantic color flip | Correct to standard green=good/red=bad | 2 min |

---

## Pre-Publish Review Workflow

Run in order before delivering any report:

```text
1. LAYOUT CHECK
   □ Visual count ≤ 7 groups per page
   □ All positions on 8px grid
   □ Consistent gutters (16px or 24px)
   □ Page margins ≥ 24px all sides
   □ Title/header/breadcrumb height matches layout contract (~72px FHD / ~48px 1280x720)

2. COLOR CHECK
   □ ≤ 8 categorical hues
   □ No rainbow on ordered data
   □ All text passes WCAG contrast (4.5:1 body, 3:1 large)
   □ No red/green as sole signal
   □ CVD simulation passes
   □ All colors from theme (no inline hex)

3. TYPOGRAPHY CHECK
   □ ≤ 4 distinct font sizes
   □ Right-align numeric columns; use tabular-looking digits where comparison matters
   □ Consistent number formatting across pages
   □ No text below 8pt

4. CHART CHECK
   □ Every chart answers a stated question
   □ Bars start at 0
   □ No dual axes
   □ No pie with >5 slices
   □ All bar charts sorted by value (unless meaningful order)

5. INTERACTIVITY CHECK
   □ Primary insight visible on page load
   □ Slicer state visible
   □ Drill-through has back button
   □ ≤ 8 bookmarks
   □ All cross-filter interactions deliberately configured

6. ACCESSIBILITY CHECK
   □ Alt text on every non-decorative visual
   □ Tab order matches reading order
   □ Keyboard navigation works end-to-end
   □ Touch targets ≥ 24×24px
   □ High-contrast mode tested

7. ARCHETYPE CHECK
   □ Visual density matches archetype
   □ Interaction budget matches archetype
   □ Typography tier matches archetype
   □ Color palette matches archetype
```

---

## Cross-Reference to Other Documents

| Anti-Pattern Cluster | Primary Reference | Secondary Reference |
|---|---|---|
| Visual noise | `chart-selection.md` — Anti-patterns section | `layout.md` — Whitespace tiers |
| Misleading encoding | `chart-selection.md` — Decision matrix | `chart-selection.md` — Encoding accuracy |
| Cognitive overload | `layout.md` — Visual hierarchy, Templates | `interactivity.md` — Interaction budgets |
| Color misuse | `color.md` — Palette tables, CVD | `accessibility.md` — Contrast workflow |
| Interactivity theater | `interactivity.md` — Taxonomy, titles | `interactivity.md` — Bookmark rules |
| Archetype mismatch | `layout.md` — Composition templates | All reference documents' archetype sections |

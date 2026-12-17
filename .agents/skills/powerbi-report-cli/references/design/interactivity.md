# Interactivity & Storytelling

## Contents

- [Core Principles](#core-principles)
- [Interaction Taxonomy](#interaction-taxonomy)
  - [5 Clusters](#5-clusters)
- [Descriptive Titles & Information Scent](#descriptive-titles--information-scent)
- [Cross-Filter Etiquette](#cross-filter-etiquette)
- [Power BI Feature Grounding](#power-bi-feature-grounding)
- [Navigation Model Decision](#navigation-model-decision)
- [Slicer Placement Decision Table](#slicer-placement-decision-table)
- [Interaction Complexity Budget](#interaction-complexity-budget)
- [Bookmark Design Rules](#bookmark-design-rules)


## Core Principles

1. **Shneiderman's mantra**: overview first → zoom + filter → details on demand.
2. **Primary insight visible on load** w/o any interaction; never hidden behind click — interactions reveal depth, not headline.
3. **Every interaction changes something visible** — nothing perceptible → remove interaction.
4. **State legible** — user always sees active filters + scope.
5. **Interaction budget = archetype** — execs 1–2 clicks; analysts full drill-down.

---

## Interaction Taxonomy

### 5 Clusters

| Cluster | PBI Features | When to Use | Common Pitfall |
|---|---|---|---|
| **Selection & Filtering** | Slicers, visual filters, cross-filter, cross-highlight, drillthrough | Narrow scope to subset | Invisible filter state; user unaware what's excluded |
| **Navigation** | Page navigator, buttons, bookmarks, drill-through back button | Multi-page; guided flow | No breadcrumb; user lost |
| **Aggregation & Granularity** | Drill up/down, hierarchy expand, matrix expand/collapse | Dimensional exploration | Drill w/o clear hierarchy labels |
| **Annotation & Tooltip** | Tooltip pages, visual headers, report page tooltips, info buttons | Context detail on hover/focus | Tooltip as only path to critical data |
| **Provenance & Personalization** | Personalize visuals, persistent filters, export, subscribe | Self-service power users | Feature overload on casual users |

---

## Descriptive Titles & Information Scent

| Guideline | Rule | Example |
|---|---|---|
| **Top inch earns its space** | Page title + 1 sentence or KPI row conveys headline | "Revenue up 12% QoQ — driven by APAC expansion" |
| **Page titles as questions** | Frame what page answers | "How is revenue trending by region?" |
| **Headlines as answers** | Visual titles state finding, not chart type | "APAC revenue grew 23% YoY" not "Revenue by Region" |
| **Navigation labels smell of destination** | Tab/button labels preview content | "Regional Breakdown" not "Page 2" |
| **KPI context** | Always comparison (vs target, vs prior period) | "12.3M vs 11.0M target (+11.8%)" |

---

## Cross-Filter Etiquette

| Mode | Behavior | When to Use | When to Avoid |
|---|---|---|---|
| **Highlight** | Dims non-selected; keeps context | Default most visuals; shows proportion | Exact filtered values needed |
| **Filter** | Removes non-selected data | Drill-through source; context confuses | User needs whole picture |
| **None** | No cross-interaction | Independent visuals (e.g. KPI cards, slicers) | Rarely — most visuals should respond |

**Rules**:
- Cards + KPI visuals → **Filter** (must show selected subset).
- Context visuals (benchmark lines, reference charts) → **None** (fixed reference).
- Charts default → **Highlight** (keeps context, focuses attention).
- Configure via Edit Interactions in PBI Desktop per source→target pair.

---

## Power BI Feature Grounding

| Feature | Purpose | Key Considerations |
|---|---|---|
| **Drill-through** | Summary → detail page w/ context | Always back button; limit 1–2 drill-through fields |
| **Tooltip pages** | Rich hover detail replacing default tooltip | Small (320×240); fast load; no critical data |
| **Edit Interactions** | Cross-filter/highlight/none per visual pair | Review every pair; disable where misleading |
| **Sync Slicers** | Consistent slicers across pages | Sync by field, not visual; test edge cases |
| **Page Navigator** | Tab-style page switching | Descriptive page labels; 5–7 visible tabs max |
| **Buttons** | Custom navigation, bookmark triggers | Drill-through, bookmark, page nav; always show destination |
| **Bookmarks** | Saved states: filter + visibility + position | Narrative steps; ≤ 8–10 bookmarks |
| **Bookmark Navigator** | Visual bookmark selector | Slideshow pattern; label each bookmark clearly |
| **Filters Pane** | Persistent filter panel | Hide for executive; show for analytical; pre-set defaults |
| **Personalize Visuals** | End-user changes measure/axis | Analytical archetype only; confusing for casual users |

---

## Navigation Model Decision

Every multi-page report needs deliberate navigation model. Pick one **primary** per report; others only secondary accents. Decide at design time, record in brief.

| Model | Best for | Strengths | Avoid when | Interaction budget |
|---|---|---|---|---|
| **Page Navigator** (auto tabs) | Standard multi-page; peer pages | Zero maintenance; synced w/ pages; clear "where am I" | >7 pages (tab overflow); pages not peers | Minimal–Moderate |
| **Custom buttons** (per-action) | Guided flows; branded/hub-and-spoke nav; single deliberate action (Back, drill-through, apply/clear slicers, open URL, Q&A) | Full control of layout, label, icon, action; supports non-navigation actions | Plain page switching only (→ Page Navigator) | Guided–Rich |
| **Bookmark Navigator** (auto tiles) | Slideshow/story steps; toggling states on one page (view A vs B) | One tile per bookmark auto; narrative stepping | Navigating between *pages* (Page Navigator's job); >8 bookmarks | Guided |

**Rules**
- **One primary model.** Never mix Page Navigator *and* full custom button bar for same purpose; consistent across pages.
- **Drill-through always needs Back button** on destination page (see Drill-through row above).
- **Buttons cover actions navigators can't**: Back, drill-through, apply/clear all slicers, Web URL, Q&A.
- **Label for destination** — button/tab labels preview content ("Regional Breakdown", not "Page 2"). See *Descriptive Titles & Information Scent*.
- **Match archetype budget** — Executive: 1–2 nav elements, prefer Page Navigator; Narrative: Bookmark Navigator for steps; Analytical/Operational: buttons for drill-through + slicer actions.

> Implementation: this skill only *chooses* model. Concrete `actionButton`, `pageNavigator`, `bookmarkNavigator` visuals + `visualLink` action encodings → `authoring` mode's button authoring guide.

---

> Anti-patterns: see references/design/anti-patterns.md

---

## Slicer Placement Decision Table

| Placement | Layout | When to Use | Archetype |
|---|---|---|---|
| **Horizontal filter strip** | Top of page, full width, 48px tall | 2–3 key filters for whole page | Executive, Narrative |
| **Vertical rail (left)** | Left column, 200px wide, full height | Analytical pages w/ F-pattern layout | Analytical |
| **Vertical rail (right)** | Right column, 200–240px wide | Left column = primary visual area | Analytical, Comparative |
| **Collapsible panel** | Bookmark-toggled visibility | Many rarely-changed filters | Operational, Executive |
| **Inline with visual** | Adjacent to controlled visual | Filter scope local, not page-wide | Analytical (per-section) |
| **Filter pane (built-in)** | PBI native filter pane | Power users preferring standard UX | Analytical |

**Never** place slicers in top-left focal point (position x<200, y<100); belongs to headline/primary KPI.

---

## Interaction Complexity Budget

| Complexity Level | Max Clicks to Insight | Features Allowed | Archetype |
|---|---|---|---|
| **Minimal** | 0–1 | Page load shows all; one optional slicer | Executive |
| **Guided** | 2–3 | Bookmark steps, page navigator, tooltips | Narrative |
| **Moderate** | 3–5 | Slicers, cross-filter, drill-through | Operational, Comparative |
| **Rich** | Unlimited | Full drill-down, personalize, export, cross-filter matrix | Analytical |

---

## Bookmark Design Rules

| Rule | Description |
|---|---|
| **Name descriptively** | "Q4 Revenue by Region" not "Bookmark 1" |
| **Capture minimal state** | Only changing filters + visibility; layout unchanged |
| **Test all transitions** | Every bookmark → bookmark transition yields coherent view |
| **Reset bookmark** | Always "Reset to default" bookmark |
| **Limit count** | 5–8 max per report; beyond → use pages |
| **Group by purpose** | Navigation vs filter-state bookmarks — don't mix |

# Operational Monitor Dashboard

## Contents

- [Job To Be Done](#job-to-be-done)
- [Core Principles](#core-principles)
- [Layout Variants](#layout-variants)
  - [Variant A — 4-Up Status (default, balanced surveillance + triage)](#variant-a--4-up-status-default-balanced-surveillance--triage)
  - [Variant B — Wallboard (TV-wall surveillance)](#variant-b--wallboard-tv-wall-surveillance)
  - [Variant C — Incident-First (queue dominant for active responders)](#variant-c--incident-first-queue-dominant-for-active-responders)
- [Chart Selection](#chart-selection)
  - [Use](#use)
  - [Do NOT Use](#do-not-use)
- [Color & Typography](#color--typography)
  - [Semaphore Palette](#semaphore-palette)
  - [Typography by Viewing Distance](#typography-by-viewing-distance)
- [Freshness & Refresh](#freshness--refresh)
  - [Staleness Decision Table](#staleness-decision-table)
- [Interaction Design](#interaction-design)
- [PBI Formatting Reference](#pbi-formatting-reference)
  - [Status Tiles](#status-tiles)
  - [Time Series](#time-series)
  - [Exception Table](#exception-table)
  - [Refresh & Page](#refresh--page)
- [Decision Checklist](#decision-checklist)


> **Archetype**: Operational Monitor
> **Theme**: generated → keep `references/design/assets/base.json` safeguards, adapt `dataColors` to domain; brownfield → keep existing theme unless swap requested
> **Canvas**: greenfield default FHD 1920 x 1080; brownfield → keep size unless resize approved · F-pattern
> **Scan-time target**: ≤ 5 seconds to "normal / not-normal"

---

## Job To Be Done

| Dimension | Value |
|-----------|-------|
| Primary user | Shift operator, on-call engineer, warehouse supervisor |
| Session mode | Continuous peripheral surveillance; burst attention on anomaly |
| Core question | "Is it me or is it broken?" |
| Success metric | Deviation detected < 5 s, before downstream alert fires |
| Failure signal | Operator misses state change visible on dashboard |
| Design implication | Passive consumption; required clicks → zero |

---

## Core Principles

| # | Principle | Rationale |
|---|-----------|-----------|
| 1 | **Freshness first** | Visible last-updated + staleness flag; stale data worse than none |
| 2 | **Thresholds ARE the design** | Explicit good / warn / bad bands on every metric |
| 3 | **Exceptions bubble up** | Sort severity desc, never alphabetical |
| 4 | **Density fine, decoration not** | Pack info tightly; strip all chrome |
| 5 | **Alerts paged, not dashboarded** | Dashboard = state; PagerDuty / email = notifications |
| 6 | **State persists across refresh** | No jarring re-render; viewer tracks delta |
| 7 | **Four golden signals skeleton** | Digital: latency / traffic / errors / saturation; Physical: throughput / queue / exception-rate / asset-health |

---

## Layout Variants

Pick ONE variant by operational context (Step 0). Do NOT mix. Default **A** only on genuine tie; record driving signal in `variant_rationale`.

| Signal (from operational context + brief) | Variant |
|---|---|
| Desk viewing (≤1.5 m), 4 golden signals, surveillance + triage | **A. 4-Up Status** |
| Wallboard / TV-wall (≥3 m), peripheral surveillance, no on-screen detail | **B. Wallboard** |
| Active incident response; exception queue = working surface | **C. Incident-First** |

---

### Variant A — 4-Up Status (default, balanced surveillance + triage)

Status tiles, hero time series, exception detail row. For desk monitor where operator surveilles + works queue.

```text
┌──────────────────────────────────────────────────────────┐
│  ENV / REGION selectors    LAST UPDATED: 14:32 UTC  ⚠️   │  h=56
├──────────┬──────────┬──────────┬──────────────────────────┤
│ STATUS 1 │ STATUS 2 │ STATUS 3 │ STATUS 4                 │  h=120
│ ████░░░  │ ████████ │ ███░░░░  │ █████░░                  │  bullet-style
├──────────┴──────────┴──────────┴──────────────────────────┤
│  HERO TIME SERIES — shared X axis — 24 h window           │  h=280
│  ┌─latency──┐ ┌─traffic──┐ ┌─errors───┐ ┌─saturation─┐  │
│  │  ~∿~∿~   │ │  ~∿~∿~   │ │  ~∿~∿~   │ │  ~∿~∿~     │  │
│  └──────────┘ └──────────┘ └──────────┘ └────────────┘  │
├──────────────────────────────┬────────────────────────────┤
│  EXCEPTION QUEUE             │  GEO / TOPOLOGY MAP        │  h=240
│  (table, severity desc)      │  (filled / shape / azure)  │
├──────────────────────────────┴────────────────────────────┤
│  source · cadence: 30 s · runbook: link                   │  h=24
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Header | 56 px | Env selector, last-updated, staleness icon |
| Status tiles | 120 px | 4 bullet-graph-style indicators |
| Hero time series | 280 px | 24 h window, shared X, 4 golden signals |
| Detail row | 240 px | Exception queue + geo/topology map |
| Footer | 24 px | Source, refresh cadence, runbook link |

---

### Variant B — Wallboard (TV-wall surveillance)

2 composite status tiles dominate; no detail row. Readable across room; peripheral attention catches state changes w/o direct look. Not bare one-measure cards: each primary tile needs state color, threshold/reference context, + sparkline or banded status cue.

```text
┌──────────────────────────────────────────────────────────┐
│   ENV    LAST UPDATED: 14:32 UTC                     ⚠️  │  h=64
├──────────────────────────────┬───────────────────────────┤
│                              │                           │
│   PRIMARY HEALTH             │   PRIMARY VOLUME          │
│   (huge value + status        │   (huge value + sparkline │
│    color + threshold band)   │    + threshold band)      │  h=440
│                              │                           │
│   FONT: 72-96pt               │   FONT: 72-96pt           │
│                              │                           │
├──────────┬──────────┬────────┴───────┬───────────────────┤
│ Sub 1    │ Sub 2    │ Sub 3          │ Sub 4             │  h=160
│ (med)    │ (med)    │ (med)          │ (med)             │
├──────────┴──────────┴────────────────┴───────────────────┤
│  cadence: 30 s · last incident: 11:42                    │  h=32
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Header | 64 px | Env + last-updated, large font for room visibility |
| Primary tiles | 440 px | 2 composite tiles: PRIMARY HEALTH, PRIMARY VOLUME; value font 72–96pt + state/context cues |
| Sub tiles | 160 px | 4 secondary indicators, font ~36pt |
| Footer | 32 px | Refresh cadence + last-incident timestamp |

> **Dark wallpaper recommended**: `page > background` + `wallpaper` near-black → alert colors pop peripherally. **No exception table**: wallboards don't triage; they send you to triage screen.

---

### Variant C — Incident-First (queue dominant for active responders)

On-call engineer working active incident → exception queue = working surface; tiles shrink to status strip.

```text
┌──────────────────────────────────────────────────────────┐
│   STATUS STRIP — 4 mini-tiles (h=56)            ⚠️ stale │  h=56
├──────────────────────────────────────────────────────────┤
│                                                          │
│   EXCEPTION QUEUE — full width                           │  h=400
│   ┌─severity─┬──when──┬──what──┬──where──┬──action──┐   │
│   │ Critical │ 2 m ago│ ...    │ region1 │ runbook→ │   │
│   │ Critical │ 4 m ago│ ...    │ region2 │ runbook→ │   │
│   │ Warning  │ 8 m ago│ ...    │ region1 │ runbook→ │   │
│   └──────────┴────────┴────────┴─────────┴──────────┘   │
├──────────────────────────────┬───────────────────────────┤
│  AFFECTED-ENTITY TIMELINE    │  RECENT DEPLOYS / CHANGES │  h=200
│  (sparkline grid for         │  (table, deploy events    │
│   selected entity)           │   correlated to incidents)│
├──────────────────────────────┴───────────────────────────┤
│  cadence: 30 s · runbook root: link                      │  h=24
└──────────────────────────────────────────────────────────┘
```

| Zone | Height | Content |
|------|--------|---------|
| Status strip | 56 px | 4 compact tiles + staleness flag; context, not focus |
| Exception queue | 400 px | Full-width table, severity desc; cols: severity, when, what, where, action link |
| Correlation row | 200 px | Affected-entity timeline + recent deploys / change events |
| Footer | 24 px | Cadence + runbook root link |

> Queue ROW must be selectable; selecting row should cross-filter correlation row = whole interaction model. `actionButton` per row (or column w/ `Web URL` action) → jump to runbook.

---

## Chart Selection

### Use

| Visual type | Role | Notes |
|-------------|------|-------|
| Bullet graph (simulated) | Status tile | `barChart` + `referenceLine` + banded `basicShape` behind |
| `lineChart` sparkline | Inline trends in tables | 120 × 40, all chrome off |
| Status tile | KPI state | `cardVisual` + `shape` + icon; CF drives color |
| Heat strip | Time × entity state | `matrix` w/ background CF, suppress numbers |
| Exception table | Alert queue | `tableEx` w/ CF icons + data bars, sort severity desc |
| Maps | Spatial state | `azureMap` preferred. If Azure Maps can't render geography (tenant policy, region support, env constraints) → non-map fallback: `tableEx` of locations w/ CF, or `clusteredBarChart` by region. Avoid legacy `map` / `filledMap`; `shapeMap` = specialized shape-based visual, not general Azure Maps substitute. |

### Do NOT Use

| Visual type | Reason |
|-------------|--------|
| `pieChart` / `donutChart` | No deviation, no threshold encoding |
| `scatterChart` | Needs analytical attention; wrong mode |
| `treemap` | Area encoding unreliable at glance |
| Analytical slicers | Operators surveille, don't slice |
| `decompositionTree` | Analytical, not operational |

---

## Color & Typography

### Semaphore Palette

| State | Color | Hex | Shape | Icon |
|-------|-------|-----|-------|------|
| Good | Green | `#107C10` | ● | ✓ |
| Warning | Amber | `#FF8C00` | ◐ | ◐ |
| Critical | Red | `#D13438` | ▲ | ▲ |
| Unknown / stale | Grey | `#797775` | ○ | ? |

> **WCAG 1.4.1**: never encode state by color alone; always + shape + icon.

> **Saturated reds**: calibrated vivid reds for critical; pastels fail to trigger peripheral attention.

### Typography by Viewing Distance

| Context | Body | Tile headline | Card value | Axis labels |
|---------|------|---------------|------------|-------------|
| Laptop (0.5 m) | 14 pt | 18 pt | 24 pt | 10 pt |
| TV wall (3 m) | 18 pt | 24 pt | 36 pt | 14 pt |

> **Dark background advisory**: NOC/control-room → dark wallpaper (less bloom, alert colors pop). Not default; cfg via `page > background` + `wallpaper`.

---

## Freshness & Refresh

| Mechanism | PBI property | Constraint |
|-----------|-------------|------------|
| Auto page refresh | `autoPageRefreshInterval` | DirectQuery only; Premium 1 s min, shared 30 min |
| Change-detection refresh | `changeDetection` | Refresh only on upstream data change |
| Last-updated display | `MAX(timestamp)` measure or `NOW()` | Prominent in header |
| Stale-flag CF | CF rule | Flag when elapsed > 2× expected cadence |

### Staleness Decision Table

| Expected cadence | Stale threshold | Action |
|------------------|-----------------|--------|
| Real-time (≤ 5 s) | > 15 s | Amber icon + "Data may be stale" |
| Near-real-time (30 s) | > 90 s | Red icon + suppress KPI values |
| Batch (hourly) | > 3 h | Grey overlay + "Awaiting refresh" |

---

## Interaction Design

| Pattern | Implementation | Notes |
|---------|---------------|-------|
| Mostly passive | No required clicks in normal operation | — |
| Page tooltip on status tile | 24 h sparkline + threshold bands | 320 × 240 tooltip page |
| Drill-through on red tile | Detail page w/ timeline + runbook | 1 click anomaly → root cause |
| Shift bookmarks | Day / night context | Adjusts thresholds + background |
| Cross-highlight | Subtle; never rearranges layout | Don't disorient peripheral viewer |

---

> Anti-patterns: see references/design/anti-patterns.md

---

## PBI Formatting Reference

### Status Tiles

| Property path | Value | Purpose |
|---------------|-------|---------|
| `cardVisual` background CF | Green / amber / red fill | State encoding |
| `shape` (backing plate) | Rectangle behind card | Colored status indicator |
| `visualHeader > show` | `false` | Clean tile |

### Time Series

| Property path | Value | Purpose |
|---------------|-------|---------|
| `lineChart > categoryAxis > axisType` | `DateTime` | Continuous time axis |
| `referenceLine` / `constantLine` | SLO threshold values | Good / warn / bad bands |
| Shared X axis | All charts → same 24 h window | Visual correlation |

### Exception Table

| Property path | Value | Purpose |
|---------------|-------|---------|
| `tableEx` CF icons | Severity icon set | Severity ranking |
| `tableEx` data bars | Metric magnitude | Quick magnitude scan |
| Sort | Severity desc | Worst first |

### Refresh & Page

| Property path | Value | Purpose |
|---------------|-------|---------|
| `autoPageRefreshInterval` | Per data source cadence | Live refresh (DQ/Premium) |
| `changeDetection` | `true` | Efficient refresh trigger |
| `page > background` | Optional dark fill | NOC screen |
| `page > wallpaper` | Optional dark fill | NOC screen |
| `border > show` | `false` | Clean tile boundaries |

---

## Decision Checklist

| # | Check | Pass? |
|---|-------|-------|
| 1 | Last-updated timestamp visible + prominent | ☐ |
| 2 | Staleness flag fires when data exceeds expected cadence | ☐ |
| 3 | Every metric: explicit good / warn / bad thresholds | ☐ |
| 4 | State = color + shape + icon (never color alone) | ☐ |
| 5 | Exception list sorted severity desc | ☐ |
| 6 | Four golden signals represented | ☐ |
| 7 | Font sizes calibrated for actual viewing distance | ☐ |
| 8 | Zero clicks for normal-state assessment | ☐ |
| 9 | Drill-through red tile → detail + runbook | ☐ |

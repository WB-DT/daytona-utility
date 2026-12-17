# Archetype Composition & Variant Rotation

Use for multi-page reports. Per-page greenfield routing (archetype + variant) → `SKILL.md` Step 2; here: report-level composition + no mono-archetype rule.

## Common multi-archetype compositions

| Report shape | Page 1 | Page 2 | Page 3+ | Notes |
|---|---|---|---|---|
| **Executive + Drill** | Executive Summary | Analytical Canvas | Comparative Benchmark (ranking pages) | Most common; KPI landing → exploration → ranking |
| **Ops + Detail** | Operational Monitor | Analytical Canvas | Narrative Story (post-incident review) | NOC board → incident drill → write-up |
| **Story + Evidence** | Narrative Story | Comparative Benchmark | Analytical Canvas (appendix) | Quarterly reviews, board decks |
| **Multi-domain** ("cover everything" request) | Executive Summary landing | Comparative Benchmark (entity rankings) | Analytical Canvas (filterable exploration); Narrative (historical timeline) | Default split when one request spans multiple subject areas (entities + events + locations + actors) |

## Avoid mono-archetype reports

4 pages = 4× Analytical Canvas (or 4× Executive Summary) → usually pages not routed independently; page 1 archetype copied by inertia.

Same archetype genuinely right for multiple pages → pages must rotate **layout variants** (see *Cross-page variant rotation*). Variant rotation still can't differentiate → merge or split pages; never ship 4 identical layouts.

## Cross-page variant rotation

2+ pages of **same archetype** → pick **different variants** per page where data signals support it. E.g. 4-page Analytical ≠ 4× Filter-Rail; pick:

- **Filter-Rail** → dense exploration page,
- **Inline-Slicers** → focused-question page,
- **Small-Multiples-Grid** → cross-entity comparison page.

Mechanism = selection tables in each archetype file; walk per page w/ *that page's* data shape, not report's overall shape. Repeat variant only if two pages share same data signals AND serve distinct purposes.

| Same-archetype page count | Variant-rotation expectation |
|---|---|
| 1 page | Variant data calls for; no rotation |
| 2 pages | ≥1 page differs (≥1 of 2 variants) |
| 3 pages | ≥2 distinct variants; prefer all 3 if data supports |
| 4+ pages | All available variants appear unless every page has identical data signals |

## Composition vs. tone

Composition independent of design identity (`tone` + `signature`): Executive + Drill can be Editorial Newsroom OR Industrial Cockpit OR Minimal Restrained. Tone propagates uniformly to every page; composition picks archetypes per page.

Pages in one report MUST share tone + signature. Page 1 Editorial + page 2 Industrial = two reports stitched together. User wants different tones per audience (e.g. "an exec page and an ops page") → produce two reports, not one w/ two identities.

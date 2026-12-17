# Formatting & Theming Overview

> **Read first** before editing any visual appearance in PBIR. Covers cascade, value encoding, which file next.

## Formatting Cascade

Layered cascade (highest priority wins):

| Priority | Layer | File | Encoding | Instructions |
|----------|-------|------|----------|--------------|
| 1 (highest) | Conditional formatting (FillRule, rules) | `visual.json` objects | PBIR expressions | conditional-formatting.md (see `conditional-formatting.md`) |
| 2 | Per-visual objects (chart colors, labels, axes, data points, row banding) | `visual.json → visual.objects` | PBIR expressions | formatting.md (see `formatting.md`) |
| 3 | Visual container objects | `visual.json → visual.visualContainerObjects` | PBIR expressions | formatting.md (see `formatting.md`, section `visual-container-objects-vco`) |
| 4 | Page objects (canvas bg, wallpaper, page bg images, filter pane (`outspacePane`), filter cards (`filterCard`)) | `page.json → objects` | PBIR expressions | page-formatting.md (see `page-formatting.md`); filter-pane.md (see `filter-pane.md`) |
| 5 | Custom theme (visualStyles - type-specific; dataColors; textClasses; style presets) | `theme.json → visualStyles[type]["*"][obj]` | Theme encoding | theming.md (see `theming.md`, section `6-visual-styles-visualstyles`) |
| 6 | Custom theme (visualStyles - wildcard) | `theme.json → visualStyles["*"]["*"][obj]` | Theme encoding | theming.md (see `theming.md`, section `6-visual-styles-visualstyles`) |
| 7 | Base theme | `SharedResources/BaseThemes/` | Theme encoding | theming.md (see `theming.md`) |
| 8 (lowest) | System defaults | Built into PBI Desktop | — | No skill-side file; verify rendered defaults in Desktop |

Layer 2 prop overrides same prop at layers 3–8. Cascade result matters visually → verify via host-specific workflow (see `preview.md`).

> **⚠️ Theme changes require sweeping all cascade layers.** Theme file controls only layers 5–6. Hardcoded colors in `page.json` (layer 4) + `visual.json` (layers 2–3) override theme → must update in same operation. See re-theming.md § Re-theming an Existing Report (see `re-theming-part-02.md`, section `re-theming-an-existing-report`).

## Static Property Value Encoding — Three Formats

**Critical**: theme files ≠ PBIR files encoding for same props. Wrong encoding = #1 formatting error.

| Value | Theme JSON (plain) | Theme visualStyles (hybrid) | PBIR (expression-wrapped) |
|-------|--------------------|-----------------------------|---------------------------|
| Boolean | `true` | `true` | `{"expr":{"Literal":{"Value":"true"}}}` |
| Number | `12` | `12` | `{"expr":{"Literal":{"Value":"12D"}}}` |
| Integer | `3` | `3` | `{"expr":{"Literal":{"Value":"3L"}}}` |
| String | `"dotted"` | `"dotted"` | `{"expr":{"Literal":{"Value":"'dotted'"}}}` |
| Color | `"#118DFF"` | `"#118DFF"` or `{"solid":{"color":"#118DFF"}}` | `{"solid":{"color":{"expr":{"Literal":{"Value":"'#118DFF'"}}}}}` |
| Theme color | — | — | `{"solid":{"color":{"expr":{"ThemeDataColor":{"ColorId":0,"Percent":0}}}}}` |

**Rules:**
- **theme.json** top-level keys (dataColors, good/bad, structural): plain JSON
- **theme.json** `visualStyles` props: plain JSON; some color props req `{"solid":{"color":"#hex"}}`
- **visual.json** + **page.json** objects: always PBIR expression wrappers
- Generate PBIR encodings: `powerbi-report-author expr encode --kind <t> <v>`; theme-style vals: `powerbi-report-author theme encode --kind <t> <v>`
- Inspect existing vals: `powerbi-report-author expr decode '<json>'`
- Expected `type`/`kind`: `powerbi-report-author formatting describe-property <type> <object> <property>` (or `powerbi-report-author formatting search <type> <regex>` to find prop across all objects on visual)

## Selector Types (Quick Reference)

Selectors = which data a formatting entry targets. 5 types, descending priority:

| Type | Syntax | Use Case |
|------|--------|----------|
| **data** (scope identity) | `"data": [{"scopeId": {...}}]` | Color specific category val (e.g. "Electronics") |
| **data** (wildcard) | `"data": [{"dataViewWildcard": {"matchingOption": N}}]` | All instances (0), instances only (1), totals only (2) |
| **metadata** | `"metadata": "Table.Field"` | Specific measure/column |
| **id** | `"id": "default"` | User-defined instance (cards, filter cards) |
| **none** (static) | *(no selector)* | Base formatting — lowest priority |

Within each priority row, **first match in array order wins**.

Full selector patterns + examples: `references/authoring/formatting.md`.

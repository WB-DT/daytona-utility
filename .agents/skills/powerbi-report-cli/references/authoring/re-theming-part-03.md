# Re-theming & Dark Mode — Workflow Reference - Part 3

Continuation of `re-theming.md`. Open directly from skill reference index.

## Dark Mode Authoring Checklist

Dark mode hits every formatting trap at once → follow checklist to avoid repeated rounds on silent failures.

> **Existing report?** Visuals w/ per-visual formatting → MUST also run § Re-theming Workflow (Steps 0–4) to sweep hardcoded colors; theme alone will NOT update per-visual overrides. After sweep, verify symptoms resolved:
>
> | Symptom | Cause | Fix |
> |---------|-------|-----|
> | Chart card stays white/light | VCO `background.color` = light hex | Dark color or remove to inherit |
> | Page background white on dark theme | `page.json` lacks `objects.background` (→ white) | Add explicit `objects.background`, dark |
> | Shape retains old accent | `objects.fill.fillColor` hardcoded | Dark-appropriate color |
> | Slicer dropdown stays white | `objects.items.background` unset (→ white) | `items.background` → dark |
> | Slicer text invisible | `objects.items.fontColor` dark on dark bg | → light |
> | Card/textbox text invisible | `fontColor` / `textStyle.color` dark | → light (cards: `{ id: "default" }`) |
> | Axis labels invisible | `labelColor` dark | → light |
> | VCO title invisible | `title.fontColor` dark | → light |

### Step 1: Theme structural colors

Set ALL structural colors together in `theme.json` (see theming.md § Structural Colors (see `theming.md`, section `4-structural-colors`)):
`background`, `foreground`, `firstLevelElements`, `secondLevelElements`,
`tableAccent`, `secondaryBackground`, `dataColors` array.

> Any one missing → invisible text or clashing chrome.

### Step 2: Page canvas backgrounds

Set `page.json → objects.background.color` = dark canvas color on **every page**. No inheritance from theme `background` → explicit per page.
JSON structure: formatting-overview.md § Page Objects (see `formatting-overview.md`).

### Step 3: Filter pane + filter cards

Filter pane does **NOT** inherit structural colors → set `outspacePane` + `filterCard` (w/ `"$id": "Applied"` and `"$id": "Available"`) in `visualStyles["*"]["*"]`. See filter-pane.md (see `filter-pane.md`).

### Step 4: Slicer entries in `visualStyles`

Modern slicers (`filterSlicer`, `advancedSlicerVisual`) do **NOT** inherit legacy `"slicer"` key → add entries for **all three** types: `items.background`, `items.fontColor`, `header.background`, `header.fontColor`.

> Per-visual `objects` (Priority 2) override `visualStyles` → include old slicer hex in Step 0 mapping so sweep updates them.

Full `visualStyles` slicer JSON templates: slicers.md (see `slicers.md`).

### Step 5: Azure Map basemap style

`objects.mapControls.defaultStyle` = enum, not color → bulk sweeps miss it.
- Light theme: `road` or `grayscale_light`
- Dark theme: `night`, `grayscale_dark`, or `high_contrast_dark`

### Step 6: Table/matrix `stylePreset` = `'None'`

Presets override explicit row/header colors w/ white/gray → set `stylePreset` = `'None'` on every `tableEx`/`pivotTable` w/ custom colors.
See table.md § Style Presets (see `table.md`, section `style-presets-for-tables`).

### Step 7: Visual-specific dark mode properties

| Visual | What to set | Reference |
|--------|-------------|-----------|
| `tableEx` / `pivotTable` | `values.backColorPrimary/Secondary`, `values.fontColorPrimary/Secondary`, `columnHeaders.backColor/fontColor`, `rowTotal.fontColor/backColor`, `columnTotal.fontColor/backColor` | table.md (see `table.md`) |
| `cardVisual` | `fillCustom` w/ `{ id: "default" }` selector, `value.fontColor`, `label.fontColor` | card.md (see `card.md`) |
| `shape` | `text.fontColor` explicit (`text.show: true` w/o `fontColor` → wrong color after polarity switch) | shape.md (see `shape.md`) |
| `textbox` | `textRuns[].textStyle.color` per run | textbox.md (see `textbox.md`) |

### Step 8: Contrast audit

All text-bearing props need adequate contrast vs background. Key props:

| Visual Type | Properties to verify |
|---|---|
| `tableEx` / `pivotTable` | `values.fontColorPrimary/Secondary`, `columnHeaders.fontColor`, `rowTotal.fontColor`, `columnTotal.fontColor` |
| `cardVisual` | `value.fontColor`, `label.fontColor` (with `{ id: "default" }`) |
| Charts | `categoryAxis.labelColor`, `valueAxis.labelColor`, `legend.labelColor` |
| Slicers | `items.fontColor`, `header.fontColor` |

Series colors saturated/vivid — dark/muted `dataColors` blend into dark bg → bars/lines invisible.

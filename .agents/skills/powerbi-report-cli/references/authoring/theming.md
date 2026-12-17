# Theme Authoring — theme.json Reference

> From SKILL.md. Read formatting-overview.md (see `formatting-overview.md`) first (cascade model).
> Read when creating/editing PBI custom theme JSON.
> Theme files: `StaticResources/RegisteredResources/` in report.

## Table of Contents

- [Registering a Custom Theme](#registering-a-custom-theme)
  - [Theme Name GUID Convention (Cache-Busting)](#theme-name-guid-convention-cache-busting)
- [Schema Version](#schema-version)
- [Theme JSON Anatomy](#theme-json-anatomy)
- [1. Data Colors (`dataColors`)](#1-data-colors-datacolors)
- [2. Sentiment Colors](#2-sentiment-colors)
- [3. Gradient Defaults](#3-gradient-defaults)
- [4. Structural Colors](#4-structural-colors)
- [5. Text Classes (`textClasses`)](#5-text-classes-textclasses)
- [6. Visual Styles (`visualStyles`)](#6-visual-styles-visualstyles)
- [7. Style Presets](#7-style-presets)
- 8. ThemeDataColor Resolution — continued in `theming-part-02.md`
- 9. Theme Defaults for Page Objects — continued in `theming-part-02.md`
- 10. Custom Icons — continued in `theming-part-02.md`
- Re-theming & Dark Mode — continued in `theming-part-02.md`
- Theme Authoring Best Practices — continued in `theming-part-02.md`
- Common Pitfalls — continued in `theming-part-02.md`

## Registering a Custom Theme

Custom theme req two `report.json` entries:

1. **`themeCollection.customTheme`** — theme by name + type:
```json
"customTheme": {
  "name": "MyTheme-a1b2c3d4.json",
  "reportVersionAtImport": { "visual": "...", "report": "...", "page": "..." },
  "type": "RegisteredResources"
}
```

2. **`resourcePackages[]`** — registers file so Desktop finds it:
```json
{
  "name": "RegisteredResources",
  "type": "RegisteredResources",
  "items": [{
    "name": "MyTheme-a1b2c3d4.json",
    "path": "MyTheme-a1b2c3d4.json",
    "type": "CustomTheme"
  }]
}
```

### Theme Name GUID Convention (Cache-Busting)

Desktop caches themes by filename; in-place edit w/ same name can leave stale state even after reload → **append short GUID suffix** to filename so every edit loads fresh:

```
<CustomThemeName>-<guid>.json
```

- **`<CustomThemeName>`** — user-provided name (e.g. `DarkCoralTheme`) or yours if unspecified. Once set = **stable**: does NOT change on content updates (even full palette change). Change only if user explicitly asks to rename.
- **`<guid>`** — fresh short GUID (8–12 hex chars enough, e.g. `a1b2c3d4`): dashless UUID truncated to 8+ chars, or any unique random hex.

**Examples:**
- User says "call it DarkCoralTheme" → `DarkCoralTheme-f7e2a91c.json`
- You choose the name → `ExecutiveDark-3bc04d8e.json`
- User later says "change to light green palette" / "change the theme to dark orange" / "apply a X theme" → appearance change, NOT rename → same `<CustomThemeName>`, rotate GUID + update content: `DarkCoralTheme-e4f5a6b7.json`
- User says "rename the theme to LightGreen" → now change `<CustomThemeName>`: `LightGreen-e4f5a6b7.json`

**On every custom theme file update** — ANY change to `StaticResources/RegisteredResources/<CustomThemeName>-<guid>.json` (colors, fonts, `visualStyles`, metadata, schema, whitespace, anything):

1. Generate **new GUID**. **Keep same `<CustomThemeName>`** — do NOT change unless user explicitly requests rename.
2. **Edit theme file content** in place — colors, fonts, `visualStyles`, + inner `"name"` field = new filename (e.g. `"DarkCoralTheme-e4f5a6b7.json"`).
3. **Rename file** `<CustomThemeName>-<oldGUID>.json` → `<CustomThemeName>-<newGUID>.json` via filesystem rename (`Rename-Item` / `mv`) — do NOT create new + delete old (redundant write + delete).
4. **Update all references** in `report.json`:
   - `themeCollection.customTheme.name`
   - `resourcePackages[].items[].name`
   - `resourcePackages[].items[].path`
5. Reload Desktop — new filename guarantees cache invalidation.

> **Important:** in `report.json`, `customTheme.name` + matching `resourcePackages[].items[].name` MUST include `.json` (e.g. `"MyTheme-a1b2c3d4.json"`) and MUST equal item `path`. Bare name (e.g. `"MyTheme-a1b2c3d4"`) → published report in PBI service applies theme incorrectly (resource mapping never matches file under `StaticResources/RegisteredResources/`).
>
> `path` = **filename only** w/ `.json` (e.g. `"MyTheme-a1b2c3d4.json"`). Do NOT add dir prefixes like `"RegisteredResources/MyTheme-a1b2c3d4.json"` → Desktop silently ignores theme.
>
> `name` field **inside theme JSON file** MUST match `customTheme.name` / `resourcePackages[].items[].name` exactly incl. `.json` (e.g. `"MyTheme-a1b2c3d4.json"`). Bare `"MyTheme-a1b2c3d4"` → validation failure, can break Desktop theme loading.
>
> Run `powerbi-report-author validate <path-to-.Report-dir>` after registering/editing theme → catches registration + theme JSON issues before host-specific workflow in preview.md (see `preview.md`).

## Schema Version

`"$schema"` = published `reportThemeSchema-<major>.<minor>.json` from
[powerbi-desktop-samples repo](https://github.com/microsoft/powerbi-desktop-samples/tree/main/Report%20Theme%20JSON%20Schema/).

Choose version:

1. **Check Microsoft's base themes first.** Scan `<Report>/StaticResources/SharedResources/BaseThemes/*.json` for `"$schema"`. Found → **reuse same version** (shipped by Desktop = version it understands).
2. **No `"$schema"` in any base theme** (common today; shipped base themes don't pin one) → **latest published** `reportThemeSchema-<version>.json` from samples repo above.

Reference schema as full published HTTPS URL or local `reportThemeSchema-<version>.json` beside theme JSON.

## Theme JSON Anatomy

7 sections, all **plain JSON encoding** (no PBIR expression wrappers):

```json
{
  "name": "MyTheme-a1b2c3d4.json",

  "dataColors": ["#118DFF", "#12239E", "#E66C37", ...],

  "good": "#1AAB40",
  "neutral": "#D9B300",
  "bad": "#D64554",

  "maximum": "#118DFF",
  "center": "#D9B300",
  "minimum": "#DEEFFF",
  "null": "#FF7F48",

  "foreground": "#252423",
  "background": "#FFFFFF",
  "tableAccent": "#118DFF",

  "textClasses": { ... },
  "visualStyles": { ... },
  "icons": { ... }
}
```

## 1. Data Colors (`dataColors`)

Hex string array = categorical palette:

```json
"dataColors": [
  "#118DFF", "#12239E", "#E66C37", "#6B007B", "#E044A7",
  "#744EC2", "#D9B300", "#D64550", "#197278", "#1AAB40"
]
```

- Indexed by `ThemeDataColor.ColorId` (0-based) in PBIR formatting
- Default base theme: **41 colors**
- Custom `dataColors` **fully replaces** base array (no merge)
- Exhausted → PBI generates colors via saturation/hue shifts

## 2. Sentiment Colors

Waterfall charts + KPI visuals:

| Key | Purpose | Default |
|-----|---------|---------|
| `good` | Positive values | `#1AAB40` (green) |
| `neutral` | Neutral values | `#D9B300` (yellow) |
| `bad` | Negative values | `#D64554` (red) |

## 3. Gradient Defaults

Defaults for CF color-scale dialog:

| Key | Purpose | Default |
|-----|---------|---------|
| `maximum` | Highest value | `#118DFF` |
| `center` | Middle value (diverging) | `#D9B300` |
| `minimum` | Lowest value | `#DEEFFF` |
| `null` | Null values | `#FF7F48` |

Only seed color-scale picker; theme JSON doesn't author CF rules → apply rules on target visual.

## 4. Structural Colors

Foundational UI colors; 7 classes (w/ legacy aliases):

| Preferred Name | Alias | What It Formats |
|---------------|-------|-----------------|
| `firstLevelElements` | `foreground` | Labels, trend lines, textbox defaults, card data labels, slicer item color |
| `secondLevelElements` | `foregroundNeutralSecondary` | Legend labels, axis labels, table headers, gauge target |
| `thirdLevelElements` | `backgroundLight` | Gridlines, table grid, slicer header background, shape fill |
| `fourthLevelElements` | `foregroundNeutralTertiary` | Legend dimmed, card category labels, funnel conversion rate |
| `background` | — | Label background, slicer dropdown, donut stroke, button fill, tooltip bg |
| `secondaryBackground` | `backgroundNeutral` | Table grid outline, shape map default, ribbon fill, disabled button |
| `tableAccent` | — | Table and matrix grid outline |

**⚠️ Dark themes**: adjust ALL structural colors together. Dark `background` w/o adjusting `firstLevelElements` → invisible text.
**Filter pane** does NOT inherit structural colors → always explicitly set `outspacePane` + `filterCard` in `visualStyles["*"]["*"]` when changing themes. Full checklist (filter pane, stylePreset override, fillCustom+id selector, objects vs VCO): re-theming.md § Dark Mode Authoring Checklist (see `re-theming-part-03.md`, section `dark-mode-authoring-checklist`).

## 5. Text Classes (`textClasses`)

**4 primary classes** (editable in Customize Theme dialog):

| Class | Key | Default Font | Default Size | Used By |
|-------|-----|-------------|-------------|---------|
| General | `label` | Segoe UI | 10pt | Table/matrix values, slicer items |
| Title | `title` | DIN | 12pt | Axis titles, multi-row card title |
| Cards & KPIs | `callout` | DIN | 45pt | Card data labels, KPI indicators |
| Tab headers | `header` | Segoe UI Semibold | 12pt | Key influencers headers |

**8 documented derived classes** (auto-derived from primaries):

| Key | Derives From | Modification |
|-----|-------------|-------------|
| `largeTitle` | `title` | 14pt — visual title |
| `semiboldLabel` | `label` | Segoe UI Semibold — key influencers profile |
| `largeLabel` | `label` | 12pt — multi-row card data |
| `smallLabel` | `label` | 9pt — reference lines, slicer date range |
| `lightLabel` | `label` | Color from `secondLevelElements` — legend, button text, axis labels |
| `boldLabel` | `label` | Segoe UI Bold — matrix subtotals, table totals |
| `largeLightLabel` | `label` | `secondLevelElements` color, 12pt — card category, gauge labels |
| `smallLightLabel` | `label` | `secondLevelElements` color, 9pt — data labels, value axis labels |

Other `textClasses` names may appear in exported PBIR / undocumented schema variants; not in Microsoft theme guidance → don't author unless validated against current `reportThemeSchema.json` for target Desktop version.

**Format:**
```json
"textClasses": {
  "callout": { "fontSize": 45, "fontFace": "DIN", "color": "#252423" },
  "title":   { "fontSize": 12, "fontFace": "DIN", "color": "#252423" },
  "header":  { "fontSize": 12, "fontFace": "Segoe UI Semibold", "color": "#252423" },
  "label":   { "fontSize": 10, "fontFace": "Segoe UI", "color": "#252423" }
}
```

Props: `fontFace` (string), `fontSize` (number, pt), `color` (hex string). Optional: `"bold": true`.

## 6. Visual Styles (`visualStyles`)

Default formatting per visual type = central mechanism for theme-driven appearance.

### Three-Level Hierarchy

```
visualStyles[Level 1: visual type][Level 2: style preset][Level 3: object name] → properties
```

| Level | Examples | Wildcard |
|-------|----------|----------|
| 1 — Visual type | `"barChart"`, `"tableEx"`, `"pivotTable"` | `"*"` = all types |
| 2 — Style preset | `"Bold"`, `"Minimal"`, `"Corporate"` | `"*"` = default (no preset) |
| 3 — Object name | `"legend"`, `"dataPoint"`, `"border"` | `"*"` = all objects |

**Resolution order** (first match wins):
1. `customTheme.visualStyles[exactType][activePreset][object]`
2. `customTheme.visualStyles[exactType]["*"][object]`
3. `customTheme.visualStyles["*"][activePreset][object]`
4. `customTheme.visualStyles["*"]["*"][object]`
5. `baseTheme.visualStyles[exactType]["*"][object]`
6. `baseTheme.visualStyles["*"]["*"][object]`
7. System defaults

Type-specific beats wildcard at each level.

### Example — Universal + Type-Specific

```json
"visualStyles": {
  "*": {
    "*": {
      "title": [{
        "show": true,
        "fontFamily": "'Segoe UI Semibold'",
        "fontSize": 12,
        "fontColor": { "solid": { "color": "#333333" } }
      }],
      "background": [{
        "show": true,
        "color": { "solid": { "color": "#FFFFFF" } },
        "transparency": 0
      }],
      "border": [{
        "show": true,
        "color": { "solid": { "color": "#E0E0E0" } },
        "radius": 4,
        "width": 1
      }]
    }
  },
  "barChart": {
    "*": {
      "border": [{ "radius": 8 }],
      "legend": [{ "position": "Top" }]
    }
  }
}
```

### Encoding in visualStyles

**Theme encoding** (plain JSON), not PBIR expression wrappers:

```json
"show": true,
"fontSize": 12,
"position": "Top",
"fontColor": "#252423",
"gridlineColor": { "solid": { "color": "#E0E0E0" } }
```

**Color props**: some take plain hex, others req `{ "solid": { "color": "#hex" } }`. Unsure → structured format.

### Object Names for visualStyles

Common objects under `"*"` (all types):
`title`, `subTitle`, `background`, `border`, `dropShadow`, `visualHeader`,
`visualTooltip`, `lockAspect`, `general`, `padding`, `divider`, `spacing`

Per-visual-type objects (examples):
| Visual Type | Objects |
|-------------|---------|
| Column/Bar | `categoryAxis`, `valueAxis`, `legend`, `dataPoint`, `labels` |
| Line/Area | `categoryAxis`, `valueAxis`, `legend`, `dataPoint`, `labels`, `lineStyles`, `markers` |
| Table (`tableEx`) | `grid`, `columnHeaders`, `values`, `total`, `columnFormatting`, `stylePreset` |
| Matrix (`pivotTable`) | `grid`, `columnHeaders`, `rowHeaders`, `values`, `subTotals`, `grandTotal` |
| Slicer | `data`, `selection`, `header`, `items`, `slider` |
| Card | `labels`, `categoryLabels`, `wordWrap` |

Full list per visual: `powerbi-report-author formatting list-objects <type>`.

### The `$id` Property — Instance Discrimination

Some objects have multiple instances keyed by `$id`:

```json
"filterCard": [
  { "$id": "Applied", "backgroundColor": { "solid": { "color": "#E8F0FE" } } },
  { "$id": "Available", "backgroundColor": { "solid": { "color": "#FFFFFF" } } }
]
```

Theme-level equivalent of PBIR `"selector": { "id": "..." }`; both PascalCase (`"Applied"`, `"Available"`).

## 7. Style Presets

Named formatting bundles, selectable per visual.

### Theme-Side: Registration

Register at `visualStyles` level 2:

```json
"visualStyles": {
  "columnChart": {
    "*": {
      "stylePreset": [{ "name": "Corporate Blue" }],
      "legend": [{ "position": "BottomCenter" }]
    },
    "Corporate Blue": {
      "legend": [{ "position": "Right", "fontColor": { "solid": { "color": "#003366" } } }]
    },
    "Minimal": {
      "legend": [{ "show": false }],
      "border": [{ "show": false }]
    }
  }
}
```

### Visual-Side: Selection

Visual picks preset via `stylePreset` VCO (PBIR encoding):

```json
"visualContainerObjects": {
  "stylePreset": [{
    "properties": {
      "name": { "expr": { "Literal": { "Value": "'Corporate Blue'" } } }
    }
  }]
}
```

No `stylePreset` VCO → `"*"` (default) preset.

### Limitations
- Per visual type only; can't span types
- No UI dropdown for custom presets yet (built-in only)
- Names = arbitrary strings (title-case convention: `"Bold"`, `"Minimal"`)

# Authoring Workflows & Examples

PBIR workflows: pages, visuals, layout templates, themes, drillthrough, interactions, visual-type routing.

Related: `formatting.md` (value encoding, colors, selectors, VCOs, formatting props); `expressions.md` (field exprs, filters, sort defs).

> **Mandatory completion gate:** every workflow creating/changing rendered content ends w/ validate → load latest PBIR into preview host → screenshot every affected page → review per `screenshot-review.md`. Report-wide changes (themes, global formatting) → `--all-pages`. Load/reload and screenshot = separate commands; never combine `--reload` and `--screenshot`.
> Passing `powerbi-report-author validate` ≠ done; schema validation alone never completes a workflow. If any step can't run on latest PBIR → report screenshot validation as blocked; do not claim task complete.

> **Before editing existing reports:** inventory w/
> `powerbi-report-author preview-pages <path-to-.Report-dir>` and
> `powerbi-report-author preview-visuals <path-to-.Report-dir>`.
> `--with-derived` → counts / cheap computed flags.
>
> **Examples = structural patterns**; prop names vary by visual type. Always confirm w/ `powerbi-report-author formatting describe-object <type> <object>` before formatting.

## Contents

- [Names & Format Versions](#names--format-versions)
- [Add a New Page](#add-a-new-page)
- [Add a Visual to a Page](#add-a-visual-to-a-page)
- [Common Layout Templates](#common-layout-templates)
- [Change Theme](#change-theme)
- [Visual Type References](#visual-type-references)
- [Drillthrough Page](#drillthrough-page)
- [Same-Report Drillthrough Workflow](#same-report-drillthrough-workflow)
- [Visual Interactions](#visual-interactions)

## Names & Format Versions

### ID Generation

| Element | Format | Scope |
|---|---|---|
| Visual `name` | 20 lowercase hex (e.g. `f4214b297bb2c1e49dfe`) | Unique per page |
| Page `name` | Modern: bare 20 hex. Traditional: `ReportSection` + 24 hex; first page may be bare `ReportSection`. | Unique per report |
| Filter `name` | `Filter` + 24 lowercase hex (e.g. `Filter1a2b3c4d5e6f7890a1b2c3d4`) | Unique across whole report definition; `powerbi-report-author validate` flags dupes w/ `PBIR_FILTER_NAME_DUPLICATE_*` |

```javascript
// Node.js
const crypto = require('crypto');
const visualId = crypto.randomBytes(10).toString('hex');                  // 20 hex chars
const pageId   = 'ReportSection' + crypto.randomBytes(12).toString('hex'); // ReportSection + 24 hex
const filterId = 'Filter'        + crypto.randomBytes(12).toString('hex'); // Filter + 24 hex
```

### Format Versions

File-content versions (not `$schema` URLs), constant for current PBIR:

- `version.json` → `"version": "2.0.0"`
- `definition.pbir` → `"version": "4.0"`

`$schema` URL rules + file layout → SKILL.md § PBIR File Layout (`../authoring-part-02.md`, section `pbir-file-layout`). New file of any type → copy `$schema` URL from existing same-type file in same report.

## Add a New Page

1. Generate unique page name (e.g. `ReportSection` + 24 hex)
2. Create dir `definition/pages/<pageName>/`
3. Create `page.json`:
   ```json
   {
     "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/page/2.1.0/schema.json",
     "name": "<pageName>",
     "displayName": "My New Page",
     "displayOption": "FitToPage",
     "height": 720,
     "width": 1280
   }
   ```
4. Create `visuals/` subdir (may start empty)
5. Add page name to `pages.json` → `pageOrder` at desired position

`$schema` URL → copy from existing `page.json` in same report.

## Add a Visual to a Page

1. Generate unique visual name (20 hex)
2. Create `definition/pages/<pageName>/visuals/<visualName>/visual.json`
3. Populate:
   ```json
   {
     "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
     "name": "<visualName>",
     "position": {
       "x": 0, "y": 0, "z": 1000,
       "height": 300, "width": 400,
       "tabOrder": 1000
     },
     "visual": {
       "visualType": "<type>",
       "query": {
         "queryState": {
           "<RoleName>": {
             "projections": [
               {
                 "field": { /* expression — see references/authoring/expressions.md */ },
                 "queryRef": "<Entity>.<Property>",
                 "nativeQueryRef": "<Property>"
               }
             ]
           }
         }
       }
     }
   }
   ```

**⚠️ All role projections (Rows, Columns, Values, etc.) MUST be inside `queryState`, not directly under `query`** → else schema validation error.

**Position** (1280×720 canvas):
- `z`: stacking; higher = on top. +1000 per visual.
- `tabOrder`: keyboard nav order; usually = `z`.
- Stay in bounds: `x + width ≤ 1280`, `y + height ≤ 720`.

## Common Layout Templates

**Full-width KPI row + detail chart** (720px canvas):
```text
KPI Card 1:  x=20,  y=20,  w=290, h=82
KPI Card 2:  x=330, y=20,  w=290, h=82
KPI Card 3:  x=640, y=20,  w=290, h=82
KPI Card 4:  x=950, y=20,  w=290, h=82
Main Chart:  x=20,  y=118, w=1240, h=582
```
> Card heights follow card sizing formula (`card-part-02.md`, section `card-sizing-required`); derive per canvas, don't hardcode.

**2×2 Grid:**
```text
Top-Left:     x=20,  y=20,  w=610, h=340
Top-Right:    x=650, y=20,  w=610, h=340
Bottom-Left:  x=20,  y=380, w=610, h=320
Bottom-Right: x=650, y=380, w=610, h=320
```

**Header + sidebar + main:**
```text
Header:   x=0,   y=0,   w=1280, h=80
Sidebar:  x=0,   y=80,  w=280,  h=640
Main:     x=300, y=80,  w=960,  h=640
```

## Change Theme

In `report.json`, update `themeCollection.customTheme`:
```json
{
  "customTheme": {
    "name": "<CustomThemeName>-<guid>.json",
    "reportVersionAtImport": {
      "visual": "2.6.0",
      "report": "3.1.0",
      "page": "2.3.0"
    },
    "type": "RegisteredResources"
  }
}
```
Theme file must exist in `StaticResources/RegisteredResources/` and be listed in `resourcePackages` w/ matching `name` + `path`.

Every theme edit → GUID cache-busting per `theming.md`, section `theme-name-guid-convention-cache-busting`: rotate GUID suffix (keep `<CustomThemeName>` stable), update all `report.json` refs, rerun host-specific workflow in `preview.md`. Change `<CustomThemeName>` only if user explicitly requests rename.

> ⚠️ **`type` must be `"RegisteredResources"`**, not `"SharedResources"` → else theme silently fails.
>
> In `report.json`, `customTheme.name` and matching `resourcePackages[].items[].name` MUST include `.json` and = item's `path` (e.g. all three `"<ThemeName>.json"`). Bare name → service applies theme incorrectly. `name` **inside theme JSON file itself** = bare theme name (no `.json`). Details: `theming.md`.

## Visual Type References

| Intent | Read |
|---|---|
| Bar, column, line charts | `cartesian.md` |
| Cards (`cardVisual`) | `card.md` |
| KPI visual (`kpi`) | `kpi.md` |
| Tables, matrices | `table.md` |
| Slicers + selections | `slicers.md` |
| Image visuals | `image.md` |
| Shapes, dividers, containers | `shape.md` |
| Maps | `map.md` |
| Static/dynamic textboxes | `textbox.md` |

## Drillthrough Page
Drillthrough page adds `pageBinding` + drillthrough filters to `page.json`:
```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/page/2.1.0/schema.json",
  "name": "<pageName>",
  "displayName": "Detail Drillthrough",
  "displayOption": "FitToPage",
  "height": 720,
  "width": 1280,
  "filterConfig": {
    "filters": [
      {
        "name": "Filter<24hex>",
        "field": {
          "Column": {
            "Expression": { "SourceRef": { "Entity": "<Table>" } },
            "Property": "<DrillthroughColumn>"
          }
        },
        "type": "Categorical",
        "howCreated": "Drillthrough"
      }
    ]
  },
  "pageBinding": {
    "name": "Pod",
    "type": "Drillthrough",
    "parameters": [
      {
        "name": "Param_Filter<24hex>",
        "boundFilter": "Filter<24hex>",
        "fieldExpr": {
          "Column": {
            "Expression": { "SourceRef": { "Entity": "<Table>" } },
            "Property": "<DrillthroughColumn>"
          }
        }
      }
    ]
  }
}
```
**Key points**:
- Each drillthrough field needs filter entry (`"howCreated": "Drillthrough"`) + matching `pageBinding.parameters` entry w/ `boundFilter` = filter name.
- `pageBinding.name` typically `"Pod"`.
- `pageBinding.type` = `"Drillthrough"` (or `"Tooltip"` for tooltip pages).
- Trigger drillthrough (or page nav, bookmark, slicer action) from button → Drillthrough button pattern (`button-part-03.md`, section `drillthrough-button`). Button enables only when selected data point carries drillthrough field; slicer selection alone doesn't enable it.
- Bookmark files, saved page/visual/filter state, groups, show/hide, verification → `bookmark.md`.

### Same-Report Drillthrough Workflow

Opens target page w/ filter context from selected data point in source visual:

1. Choose drillthrough field; ensure source visual projects it.
2. Create target page + page filter marked `"howCreated": "Drillthrough"`.
3. Add `pageBinding.type: "Drillthrough"` w/ parameter whose `boundFilter` refs that filter and `fieldExpr` matches it.
4. Add target visuals + required Back button (`button-part-03.md`, section `back-button`).
5. Use source visual's drillthrough menu, or add Drillthrough button (`button-part-03.md`, section `drillthrough-button`) if report needs explicit action.
6. Validate + reload; select source data point carrying field, navigate to target, confirm filter context + Back action.

## Visual Interactions
Controls cross-filter/highlight between visuals on page. Add `visualInteractions` to `page.json`:
```json
{
  "visualInteractions": [
    {
      "source": "<sourceVisualName>",
      "target": "<targetVisualName>",
      "type": "NoFilter"
    }
  ]
}
```
| Type | Effect |
|------|--------|
| `"NoFilter"` | Source does NOT filter target |
| `"DataFilter"` | Source cross-filters target (subset) |
| `"HighlightFilter"` | Source highlights matching data in target |

Default (no entry) = visuals cross-filter each other. Add entries only to **override**.

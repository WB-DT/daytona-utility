# Button Visual Authoring Guide - Part 2

## Contents

- [Action Types](#action-types)
  - [Data Function (translytical task flow)](#data-function-translytical-task-flow)
- [Formatting Objects](#formatting-objects)
- [Dual-Entry Pattern (Required)](#dual-entry-pattern-required)
- [State Selectors](#state-selectors)
- [Conditional Formatting (Data-Driven Color)](#conditional-formatting-data-driven-color)
- [Shape Options](#shape-options)
- [Icon Options](#icon-options)


Continuation of `button.md`; open directly from skill reference index.

## Action Types

Set via `visualContainerObjects.visualLink`; discover w/ `powerbi-report-author formatting search actionButton "type|link"`. `type` = action; companion prop = destination. Common types:

| Action Type | `type` Value | Additional Properties | Use Case |
|---|---|---|---|
| Back | `'Back'` | — | Previous page (drillthrough) |
| Page Navigation | `'PageNavigation'` | `navigationSection`: `'<pageId>'` | Go to specific page |
| Bookmark | `'Bookmark'` | `bookmark`: `'<bookmarkName>'` | Apply bookmark state |
| Drillthrough | `'Drillthrough'` | `drillthroughSection`: `'<pageId>'` | Navigate w/ filter context |
| Web URL | `'WebUrl'` | `webUrl`: `'<url>'` | External link |
| Q&A | `'Qna'` | — | Q&A explorer |
| Apply All Slicers | `'ApplyAllSlicers'` | — | Apply pending slicer selections |
| Clear All Slicers | `'ClearAllSlicers'` | — | Reset all page slicers |
| Data Function | `'DataFunction'` | `dataFunction`: structured item ref (see [Data Function](#data-function-translytical-task-flow)) | Invoke Fabric User Data Function (translytical task flow) |

**Page Navigation example:**
```json
"visualLink": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "type": { "expr": { "Literal": { "Value": "'PageNavigation'" } } },
    "navigationSection": { "expr": { "Literal": { "Value": "'<target_page_id>'" } } },
    "tooltip": { "expr": { "Literal": { "Value": "'Go to Details'" } } }
  }
}]
```

**Web URL example:**
```json
"visualLink": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "type": { "expr": { "Literal": { "Value": "'WebUrl'" } } },
    "webUrl": { "expr": { "Literal": { "Value": "'https://example.com'" } } }
  }
}]
```

> **Data-driven Web URL.** `webUrl` also accepts **measure** returning URL string:
> `"webUrl": { "expr": { "Measure": { "Expression": { "SourceRef": { "Entity": "Metrics" } }, "Property": "Btn URL" } } }`.
> See conditional-formatting.md § Buttons and shapes (`conditional-formatting-part-03.md`, section `buttons-and-shapes`).

> **Note:** companion prop (`navigationSection`, `drillthroughSection`, `bookmark`) = raw page id / bookmark name as string literal. Validator cross-checks bookmark targets vs `definition/bookmarks/`; missing → `PBIR_BOOKMARK_ACTION_REF_MISSING` before Desktop reload. See `bookmark.md`.

### Data Function (translytical task flow)

`DataFunction` button invokes published Fabric **User Data Function** (UDF) = *translytical task flow* running server-side logic (e.g. Python write-back). Companion `dataFunction` is **not** string literal: **structured item ref** to UDF + cached function signature + parameter bindings.

Structure:

```json
"visualLink": [{
  "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "type": { "expr": { "Literal": { "Value": "'DataFunction'" } } },
    "tooltip": { "expr": { "Literal": { "Value": "'Run data function'" } } },
    "dataFunction": {
      "kind": "ItemLocation",
      "byReference": {
        "itemId":      { "expr": { "Literal": { "Value": "'<userDataFunctions_item_id>'" } } },
        "workspaceId": { "expr": { "Literal": { "Value": "'<workspace_id>'" } } }
      },
      "metadata": {
        "dataFunction": {
          "name": "<function_name>",
          "autoRefresh": true,
          "parameters": [
            {
              "name": "<param_name>",
              "dataType": "string",
              "isOptional": false,
              "defaultValue": null,
              "type": "SlicerParameter",
              "slicer": "<slicer_visual_name>",
              "autoClear": false
            }
          ]
        }
      }
    }
  }
}]
```

Fields:

| Field | Meaning | How to obtain |
|---|---|---|
| `byReference.workspaceId` | Workspace GUID holding UDF (Desktop **Workspace** dropdown) | Resolve name → id (SKILL.md **CRITICAL NOTES** (`../authoring.md`, section `critical-notes`): list workspaces + JMESPath filter) |
| `byReference.itemId` | **UserDataFunctions** item GUID (**Function set** dropdown) | List `UserDataFunctions` items in workspace → id (SKILL.md **CRITICAL NOTES** (`../authoring.md`, section `critical-notes`)) |
| `metadata.dataFunction.name` | Function within item (**Data function** dropdown) | From UDF definition, or ask user |
| `metadata.dataFunction.parameters[]` | Cached param signature, each w/ binding to report element | From UDF signature; bind each to page input |

GUIDs use standard `expr → Literal → Value` envelope (single-quoted string) → once resolved, authored like any other prop.

**Parameter bindings**: each `parameters[]` entry copies UDF param (`name`, `dataType`, `isOptional`, `defaultValue`) + how button feeds value. **Rule:** every **required** param (`isOptional: false`, no `defaultValue`) MUST bind to page input; **optional** (`isOptional: true`, w/ `defaultValue`) may stay unmapped → function default used. All optional → no input control needed.

Per [translytical task flow docs](https://learn.microsoft.com/power-bi/create-reports/translytical-task-flow-button), input source = **slicer** (button, list, input/text), **data field** (Data pane column), or **measure** (e.g. `SELECTEDVALUE(Customer[CustomerID])` for single val). Entry's `type` selects source; match intended input.

*Example — binding a parameter to a slicer* (`type: "SlicerParameter"`):

```json
{
  "name": "<param_name>",
  "dataType": "string",
  "isOptional": false,
  "defaultValue": null,
  "type": "SlicerParameter",
  "slicer": "<slicer_visual_name>",
  "autoClear": false
}
```

`slicer` = target slicer visual `name` (`visuals/<name>` folder); `autoClear` = reset slicer after run; bound slicer MUST exist on page for button to enable. **Field**/**measure** source → different `type` + binding prop; inspect Desktop-authored button for exact `parameters[]` shape before hand-writing.

**Authoring flow:**
1. Inspect UDF signature. Each **required** param → choose source (slicer / field / measure); **optional** may skip.
2. Ensure each input exists on page (slicer → note visual `name`).
3. Resolve `workspaceId` + `UserDataFunctions` `itemId` (SKILL.md **CRITICAL NOTES** (`../authoring.md`, section `critical-notes`): list items + JMESPath filter).
4. Author button `visual.json` w/ `type: 'DataFunction'` + `dataFunction` block above; one `parameters[]` entry per **bound** UDF param, each w/ `type` + binding prop for its source.
5. **Publish** report; Fabric service executes function on click.

> **Runtime note:** UDF MUST **return a string**. Missing/invalid item ref or **required** param's bound input (slicer/field/measure) → button validates but stays **disabled** at runtime.

---

## Formatting Objects

Objects + selector reqs: `powerbi-report-author formatting list-objects actionButton`. Props, types, valid selector IDs (`_selectorHint`): `powerbi-report-author formatting describe-object actionButton <object>`.

CLI doesn't surface:
- `shape` needs `default`-selector entry to render (see [Shape Options](#shape-options)).
- `rotation` takes no selector; single no-selector entry.

---

## Dual-Entry Pattern (Required)

Button formatting objects use **dual-entry** arrays:

1. **Entry 1 (no selector):** toggles (`show`) → ALL states
2. **Entry 2 (state selector):** styling → that state

```json
"fill": [
  { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
  { "properties": { "fillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#0078D4'" } } } } } }, "selector": { "id": "default" } }
]
```

> ⚠️ **All props in one entry (w/ or w/o selector) → formatting silently fails**; renders defaults (no fill, text color, icon styling). Always separate `show` from styling.

**Exceptions:**
- `outline` w/ `show: false`: single unselectored entry OK.
- `rotation`: never selector; all props in one no-selector entry (unlike `shape`, **no** `default`-selector entry needed).
- `shape`: **two-entry** pattern but not `show`/style split (no `show` toggle). See [Shape Options](#shape-options).

> **`shadow` + `glow` follow standard dual-entry; not like `rotation`.** Effect objects *with* `show` toggle *and* state selector → `show` in Entry 1 (no selector), styling (`color`, `shadowBlur`, `shadowPositionPreset`, `shadowDistance`, `angle`) in Entry 2 (`selector: { "id": "default" }`). `show` inside `default` entry (or all in one selectored entry) → object **toggled off in format pane, not rendered**; effect silently never appears. Same failure as `fill` above.

---

## State Selectors

Stateful objects accept `{ "id": "<state>" }` selector per styling entry. Valid IDs from `_selectorHint` (`describe-object`). Meaning:

| Selector ID | State | When active |
|---|---|---|
| `"default"` | Normal/resting | Not hovered/pressed |
| `"hover"` | Mouse over | Cursor on button |
| `"selected"` | Pressed/active | Clicked/held |
| `"disabled"` | Inactive | Action unavailable |

> **`shape` is state-selectable too; CLI doesn't show it.** Desktop Shape card has "Apply settings to → State" dropdown; per-state `shape` entries render correctly (e.g. `default` hexagon → `oval` on hover), **verified by Desktop render**. `describe-object actionButton shape` returns **no `_selectorHint`** → treat `shape` (incl. `tileShape`) as accepting same `default`/`hover`/`selected`/`disabled` selectors as `fill`/`text`/`outline`.
>
> `disabled` shows only when action genuinely unavailable; only reliable trigger = `Drillthrough` button w/ no data point selected. Always-available action → `disabled` styling authorable but never displayed.

One styling entry per state:

```json
"fill": [
  { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
  { "properties": { "fillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#0078D4'" } } } } } }, "selector": { "id": "default" } },
  { "properties": { "fillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#005A9E'" } } } } } }, "selector": { "id": "hover" } }
]
```

Only `default` renders on Edit-view canvas + `screenshot-all`; `hover`/`selected` only in Reading view or Format pane state dropdown. Unavailable action → renders `disabled` automatically.

---

## Conditional Formatting (Data-Driven Color)

Button color props, text label (`text.text`), Web URL target support data-driven formatting. Props, styles (field value / rules / gradient), selector reqs, limits, examples → conditional-formatting.md § Buttons and shapes (`conditional-formatting-part-03.md`, section `buttons-and-shapes`).

---

## Shape Options

`objects.shape` w/ **two-entry** array, **req for shape to render**: single selector-less entry validates but Desktop **silently renders flat rectangle** regardless of `tileShape`.

- **Entry 1 (no selector):** `tileShape` + shape-specific geometry (`roundEdge`, `parallelogramSlant`, `speechBubbleHeight`, etc.).
- **Entry 2 (`selector: { "id": "default" }`):** `tileShape` **only**; Desktop reads this to pick rendered shape.

```json
"shape": [
  { "properties": { "tileShape": { "expr": { "Literal": { "Value": "'parallelogram'" } } }, "parallelogramSlant": { "expr": { "Literal": { "Value": "20L" } } } } },
  { "properties": { "tileShape": { "expr": { "Literal": { "Value": "'parallelogram'" } } } }, "selector": { "id": "default" } }
]
```

Geometry in Entry 1, only `tileShape` in `default` entry = Power BI's own serialization → clean round-trip. `tileShape` enum + geometry params (all integer literals, e.g. `20L`) from `powerbi-report-author formatting describe-object actionButton shape`.

> **Non-rectangular shapes seat label in non-rectangular region**: centered white text can overrun colored area, vanish on canvas. No sizing formula; handle via shape choice, `text.horizontalAlignment`, short labels, render check (Button Sizing Step 2 + Step 5).

> ⚠️ **Never author `tileShape: 'line'`.** Enum includes `'line'` but phantom: not in Desktop Shape dropdown, renders near-invisible thin rule, **crashes Desktop format pane** when button selected. CLI can't flag; exclude yourself.

---

## Icon Options

`objects.icon` w/ `{ "id": "default" }` selector. `shapeType` enum (built-in glyphs) + `placement` enum from `powerbi-report-author formatting describe-object actionButton icon`.

CLI doesn't surface:
- `shapeType: 'blank'` → no icon (label only).
- `iconSize` = numeric point size (`Double`, e.g. `28D`), not integer literal.
- `shapeType: 'custom'` → icon `image` = **registered resource**: add raster under `StaticResources/RegisteredResources/`, list in `resourcePackages`, point `image.url` at resource path. Prefer built-in `shapeType` glyph; `custom` only w/ real registered raster. Avoid inline `data:` URIs: may author + validate (schema checks skipped when schema unreachable) but can fail to render or destabilize Desktop.

**Dual-entry for icon:** `icon.show` in no-selector entry; styling (`shapeType`, `placement`, `lineColor`, `iconSize`, `image`) in `{ "id": "default" }` entry (same as `fill`/`text`):

```json
"icon": [
  { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
  { "properties": { "shapeType": { "expr": { "Literal": { "Value": "'information'" } } }, "placement": { "expr": { "Literal": { "Value": "'left'" } } } }, "selector": { "id": "default" } }
]
```

---

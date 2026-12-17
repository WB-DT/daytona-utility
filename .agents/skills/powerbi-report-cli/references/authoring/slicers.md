# Slicer Authoring Guide

## Contents

- [Recommended Defaults](#recommended-defaults)
  - [Slicer Template](#slicer-template)
  - [`Values` projection count](#values-projection-count)
  - [Sizing](#sizing)
  - [Fill variant](#fill-variant)


> **Always read first** when adding/modifying slicers or slicer selections.
> Expression reference: **references/authoring/expressions.md**

Covers creation, formatting defaults, selection cfg for all slicer types.

- [Slicer Authoring Guide](#slicer-authoring-guide)
  - [Recommended Defaults](#recommended-defaults)
    - [Slicer Template](#slicer-template)
    - [Sizing](#sizing)
    - [Fill variant](#fill-variant)
    - Calendar Date Picker Templates (continued in `slicers-part-02.md`)
    - Date Between Slicer Template (continued in `slicers-part-02.md`)
  - Add/Modify a Slicer (continued in `slicers-part-02.md`)
    - Slicer types (continued in `slicers-part-02.md`)
    - Setting slicer selections (continued in `slicers-part-02.md`)
  - Slicer Sync Groups (continued in `slicers-part-02.md`)
  - Theme Approach (continued in `slicers-part-02.md`)
  - Discovering Properties (continued in `slicers-part-02.md`)

<a id="per-visual-vco-override-caveat"></a>
> ⚠️ **Per-visual VCO override caveat**: slicer declares **any** `visualContainerObjects` entry (background, border, title, visualHeader, etc.) → PBI stops inheriting theme `*.*.padding` for that visual, inner padding → **0**. Chrome (header label + dropdown box) flush against border; inline slicer bottom row can clip even if height formula said it fits.
>
> **Fix**: every slicer w/ *any* per-visual VCO must also **declare `padding` VCO explicitly** — bug = *omitting* `padding`, not its value. Normal slicers: theme `8/8/8/8`; [fill variant](#fill-variant): `0/0/0/0` (white bg must reach container edges). Value changes → recompute `h` via [Sizing](#sizing). Base template below already has `padding` — keep it even if other VCOs removed.

---

## Recommended Defaults

Three slicer visual types in PBIR (different query roles/capabilities):

- `slicer` — supports `data.mode` (Dropdown, Basic, Between, Single, etc.)
- `listSlicer` — scrollable list w/ tooltips + hierarchy support
- `advancedSlicerVisual` — tile/button layout, single field only

Before changing `data.mode`, `position.height`, font size, padding, background/border VCO, or theme chrome → re-run sizing rules here. Never fix clipping by shrinking to `h=48` or 8pt text; resize slicer + its reserved band/rail.

### Slicer Template

Base structure shared by all types; adapt `visualType`, query roles, `data.mode` per type (see Slicer types (continued in `slicers-part-02.md`) below).

> **`height` value below** = `60 + top_padding + bottom_padding` snapped to 8px (see [Sizing](#sizing)). `80` matches skill default theme padding (`*.*.padding = 8/8`). Zero padding → `64`; `10/10` (dark/card forks) → keep `80` (60+20=80 on grid).

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json",
  "name": "<unique-id>",
  "position": { "x": 24, "y": 72, "z": 1000, "height": 80, "width": 160, "tabOrder": 1000 },
  "visual": {
    "visualType": "slicer",
    "query": {
      "queryState": {
        "Values": {
          "projections": [{
            "field": { "Column": { "Expression": { "SourceRef": { "Entity": "<table>" } }, "Property": "<column>" } },
            "queryRef": "<table>.<column>",
            "nativeQueryRef": "<column>"
          }]
        }
      }
    },
    "objects": {
      "data": [{ "properties": { "mode": { "expr": { "Literal": { "Value": "'Dropdown'" } } } } }],
      "header": [{ "properties": {
        "show": { "expr": { "Literal": { "Value": "true" } } },
        "text": { "expr": { "Literal": { "Value": "'<Display Name>'" } } }
      }}]
    },
    "visualContainerObjects": {
      "padding": [{ "properties": {
        "top":    { "expr": { "Literal": { "Value": "8D" } } },
        "bottom": { "expr": { "Literal": { "Value": "8D" } } },
        "left":   { "expr": { "Literal": { "Value": "8D" } } },
        "right":  { "expr": { "Literal": { "Value": "8D" } } }
      }}]
    }
  }
}
```

> **Why `padding` in template w/o other VCOs**: adding **any** VCO (background, border, title.show=false, visualHeader.show=false, etc.) → PBI drops theme `*.*.padding` for that visual, zeros it. Always-on `padding` → template safe to extend. Theme default differs (e.g. `10/10/10/10` dark forks) → match here + resize `h` per [Sizing](#sizing).

ListSlicer rules (default for **list slicer** requests):
1. visualType = listSlicer.
2. ONLY "Values" + "Tooltips" under queryState. "Values" → Column or Hierarchy Expressions only. "Tooltips" → Measure or Aggregation Expressions only.

ButtonSlicer rules (default for **tile slicer** requests):
1. visualType = advancedSlicerVisual.
2. "Values" → one field, Column Expression. "Label" → one field, Measure or Aggregation Expression. "Tooltips" → multiple fields OK, Aggregation Expressions.

Slicer rules (classic — default for **all other slicer** requests):
1. visualType = slicer. List slicer → mode Value 'Basic'; dropdown → 'Dropdown'.
2. ONLY "Values" under queryState; Column/Hierarchy Expressions only.
3. "data" under "objects" only for slicer.

### `Values` projection count

Allowed `Values` projections by type:

- **`slicer`, `filterSlicer` and `listSlicer`** → **more than one** OK; multiple fields = **hierarchy slicer**.
- **All other slicers** (`advancedSlicerVisual`, `textSlicer`, single-field `slicer` modes `Single`, `Between`, `Before`, `After`, `Relative`, `RelativeTime`, `RelativeDatePicker`) → **exactly one**.

General rules (all slicers):
1. Hierarchy slicers = only slicer w/ Basic/Dropdown mode + listSlicer.
2. `filter` prop under `general` in objects = value selections.
3. expansionStates only for hierarchy slicers, only when expanded.
4. identityKeys only on first hierarchy level (nodes expandable to reveal children); not on leaf levels. identityValues inside root.children[] only when specific node toggled open (expanded).
5. Field in `Tooltips` queryState role = **necessary but not sufficient**. MUST **also** set `visualContainerObjects.visualTooltip.show = true` — tooltip panel off by default → nothing on hover w/o it:
   ```json
   "visualContainerObjects": {
     "visualTooltip": [
       { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } }
     ]
   }
   ```

W/ theme applied, template complete for **light variant** (border from theme, no fill); theme handles header font, items font, border, visual header.

> **Check `header.text`** — model field name already readable (e.g. "Weight Class") → no override. Raw (e.g. "weight_class_name") → set `header.text` to clean display name.

### Sizing

Height depends on `data.mode` (or visual type for `listSlicer` / `advancedSlicerVisual`). Wrong height = #1 cause of clipped bottom items: PBI does **not** auto-grow container + won't render partial rows → last item silently disappears.

**Width** (mode-independent): 160px standard, 120px short labels (Year, Stance), 216px compact `'Between'` date pickers (stacked dates).

> **No height/font shortcuts**: collides w/ next row or clips on dark/fill theme → increase reserved band/rail + recompute `h`. Never lower header/items/date text below 9pt or force `h=48` to fit.

**Height by mode:**

| Mode / `visualType` | Height | Notes |
|---|---|---|
| `slicer` mode `'Dropdown'` | **`h = 60 + top_padding + bottom_padding`**, snap up to next 8px. Zero padding → **h=64**; theme default `8/8` → **h=80**; dark-card `10/10` → **h=80**. 60px chrome = `header (~28px at 10pt Semibold) + dropdown selector field (~32px)`. | Items in popup, not inline → item count irrelevant. Padding *outside* visible chrome → add every padding px to `h`. **Verify layout below slicer has room for new height** (e.g. fork bumps padding 8→10 → recompute + shift next-row visuals). |
| `slicer` mode `'Between'` | `w=216` → dates stack: **`h = 84 + top + bottom`**, snap up to 8px. 8/8 padding → **h=104**. | Desktop validation: `w=216, h=80` clips lower date input. Wider container only after screenshot confirms both dates side-by-side. |
| `slicer` mode `'Before'` / `'After'` | **`h = 60 + top + bottom`**, snap up to 8px. | One date bound. |
| `slicer` mode `'RelativeDatePicker'` | **`w >= 280, h >= 240`**, + outer layout space for titles. | Calendar-style Date Picker. Same mode for default, fixed-range, relative preselection. See Calendar Date Picker Templates (continued in `slicers-part-02.md`). |
| `slicer` mode `'Basic'` / `'Single'` | **Use the formula below** | Items inline; height covers header + search box + every visible row. |
| `listSlicer` | **Use the formula below** | Same as Basic. Scrolls on overflow, but bottom row still clips if height < `chrome + 1 row`. |
| `advancedSlicerVisual` | **≥ 56px per tile row** (add padding same way) | ≤10 tiles; size = tile rows × tile height. |

**Inline-list height formula** (Basic / Single / `listSlicer`):

```text
height = top_padding + bottom_padding
       + header_height          (≈ 32px when header.show = true; 0 when hidden)
       + search_box_height      (≈ 32px when items > ~10; 0 otherwise)
       + (visible_items × row_height)
       + 8                      (safety margin — PBI rounds row heights and
                                  hides any partial row at the bottom)
```

Plug-in defaults:

| Term | Default value |
|---|---|
| `top_padding` + `bottom_padding` | **20px** total at VCO padding 10/10 (most fill/dark themes); **16px** at theme `*` default 8/8. |
| `header_height` | **32px** at `header.textSize = 10pt` (skill default). +4px per +1pt above 10pt. |
| `row_height` | **24px** at `items.textSize = 9pt` w/ `items.padding = 2`. +4px per +1pt items text; + `2 × items.padding` per row for padding above 2. |
| `search_box_height` | **32px** when shown. Few items → `searchBox.show = false` to recover space. |

> **Worked example:** 5-item slicer, skill defaults (`header` 10pt, `items` 9pt, `padding` 2), VCO padding 10/10, header + search box visible →
> `20 + 32 + 32 + (5 × 24) + 8` = **212px**. Round up to the 8px grid → **216px**.
> Same slicer at h=56 (chrome-only Dropdown min, pre-padding) **clips every item but the first**.

> ⚠️ **VCO padding eats item area, not chrome.** `visualContainerObjects.padding` > 0 (common w/ `background`/`border`) shrinks inner content rect *before* header/search/items layout → subtracts directly from item area (e.g. 10/10/10/10 in fill/dark themes). Always re-run formula after padding change.

> ⚠️ **Theme-level `*.*` padding cascades to slicers.** #1 clipping source = theme `visualStyles."*"."*".padding` (skill base theme `8/8/8/8`; forks often `10/10/10/10` for dark-card look); every visual incl. slicers inherits. **Always size slicer `h` to theme padding**: `8/8` → `h=80`; `10/10` → `h=80` (snapped); `0/0` → `h=64`. Fork base theme + change global padding → re-run formula. Don't strip slicer padding as escape — header breathing room = part of visual frame.

> ⚠️ **Don't switch `data.mode` from `'Dropdown'` to `'Basic'` without resizing.** Default 56px dropdown height = exactly one inline row of chrome → every data row clipped. Always recalc height on mode change.
>
> `powerbi-report-author validate` checks dropdown slicer height, two tiers:
> - `PBIR_SLICER_HEIGHT_BELOW_FLOOR` (**error**): `position.height` < header-hidden floor (`selector 32 + padding`) → selector itself clipped.
> - `PBIR_SLICER_HEADER_MAY_CLIP` (**warning**): clears selector floor but < full height reserving header row (`header 28 + selector 32 + padding`) → Desktop may hide/clip header.
>
> Inventory every slicer's mode + height before resizing: `powerbi-report-author preview-visuals <path>`, filter `visualType` ∈ `slicer` / `listSlicer` / `advancedSlicerVisual` (`visualType` + `position` in default output; `--with-derived` only adds `hasFilters`, `hasFormatting`, `hasVCOs`).

- Snap all coordinates to 8px grid (round formula result *up*).

### Fill variant

Card-like white bg (top strip placement) → add VCO below to template. Explicit `padding = 0/0/0/0` **deliberate**: white `background` painted only *inside* VCO padding rect → non-zero padding = transparent ring, page bg bleeds through, breaks solid-card look. `0` override **not** a violation of [VCO override caveat](#per-visual-vco-override-caveat) — caveat req `padding` *declared explicitly*, any value. This variant → drop dropdown `h=80` to **`h=64`** (`60 + 0 + 0`, snapped) so chrome fits.

```json
"visualContainerObjects": {
  "background": [{ "properties": {
    "show": { "expr": { "Literal": { "Value": "true" } } },
    "color": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
    "transparency": { "expr": { "Literal": { "Value": "0D" } } }
  }}],
  "padding": [{ "properties": {
    "top": { "expr": { "Literal": { "Value": "0D" } } },
    "bottom": { "expr": { "Literal": { "Value": "0D" } } },
    "left": { "expr": { "Literal": { "Value": "0D" } } },
    "right": { "expr": { "Literal": { "Value": "0D" } } }
  }}]
}
```

---

# Filter Pane & Filter Card Formatting

Filter pane = collapsible runtime filter side panel. Chrome → `page.json → objects.outspacePane`; each filter control → `page.json → objects.filterCard` w/ `Applied` / `Available` state selectors.

> **Scope:** pane + card **appearance** only. Filter **definitions** (fields, `Where` conditions, report/page/visual scopes) → `filters.md` (see `filters.md`). Slicer visuals (different mechanism, in `visual.json`) → `slicers.md` (see `slicers.md`).
>
> **Read first:** `formatting-overview.md` (see `formatting-overview.md`) — cascade model + PBIR encoding rules.

## Contents

- [Filter Pane (`outspacePane`)](#filter-pane-outspacepane)
- [Filter Cards (`filterCard`)](#filter-cards-filtercard)
- [Theme-Level Styling](#theme-level-styling)

## Filter Pane (`outspacePane`)

Collapsible panel, right side of page:

```json
"outspacePane": [{
  "properties": {
    "backgroundColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
    "foregroundColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#252423'" } } } } },
    "titleSize": { "expr": { "Literal": { "Value": "12D" } } },
    "headerSize": { "expr": { "Literal": { "Value": "11D" } } },
    "searchTextSize": { "expr": { "Literal": { "Value": "9D" } } },
    "fontFamily": { "expr": { "Literal": { "Value": "'Segoe UI'" } } },
    "border": { "expr": { "Literal": { "Value": "true" } } },
    "borderColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#C8C8C8'" } } } } },
    "checkboxAndApplyColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#118DFF'" } } } } },
    "inputBoxColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
    "width": { "expr": { "Literal": { "Value": "250D" } } }
  }
}]
```

**All 12 properties:**

| Property | Type | Description |
|----------|------|-------------|
| `backgroundColor` | fill | Pane bg |
| `transparency` | numeric | Bg transparency (0–100) |
| `foregroundColor` | fill | Text + icon color |
| `titleSize` | numeric | Title size (pt) |
| `headerSize` | numeric | Section header size (pt) |
| `searchTextSize` | numeric | Search box text size (pt) |
| `fontFamily` | string | Pane font |
| `border` | bool | Show pane border |
| `borderColor` | fill | Border color |
| `checkboxAndApplyColor` | fill | Checkbox accent + Apply button |
| `inputBoxColor` | fill | Search/input box bg |
| `width` | numeric | Pane width (px) |

## Filter Cards (`filterCard`)

Individual filter controls in pane. `id` selectors distinguish **Applied** (active) vs **Available** (inactive):

```json
"filterCard": [
  {
    "properties": {
      "backgroundColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } },
      "foregroundColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#252423'" } } } } },
      "textSize": { "expr": { "Literal": { "Value": "9D" } } },
      "border": { "expr": { "Literal": { "Value": "true" } } },
      "borderColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#C8C8C8'" } } } } }
    },
    "selector": { "id": "Available" }
  },
  {
    "properties": {
      "backgroundColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#E8F0FE'" } } } } },
      "borderColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#118DFF'" } } } } }
    },
    "selector": { "id": "Applied" }
  }
]
```

**⚠️ PascalCase req**: selectors `"Applied"` / `"Available"`, not lowercase.

**8 properties per state:**

| Property | Type | Description |
|----------|------|-------------|
| `backgroundColor` | fill | Card bg |
| `transparency` | numeric | Bg transparency (0–100) |
| `foregroundColor` | fill | Text + icon color |
| `textSize` | numeric | Text size (pt) |
| `fontFamily` | string | Font |
| `inputBoxColor` | fill | Input/dropdown bg |
| `border` | bool | Show card border |
| `borderColor` | fill | Border color |

## Theme-Level Styling

Above = **single page** via `page.json`. Report-wide (e.g. dark theme) → set `outspacePane` + `filterCard` in theme `visualStyles["*"]["*"]`. Filter pane does **NOT** inherit theme structural colors → theme switch won't update it; explicit theme entries req.

Full dark-mode workflow: `re-theming.md` § Dark Mode Authoring Checklist (see `re-theming-part-03.md`, section `dark-mode-authoring-checklist`). Theme-level filter pane recipe: `re-theming.md` § Step 3: Filter pane + filter cards (see `re-theming-part-03.md`, section `step-3-filter-pane--filter-cards`).

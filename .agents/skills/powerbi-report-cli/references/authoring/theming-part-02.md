# Theme Authoring — theme.json Reference - Part 2

## Contents

- [8. ThemeDataColor Resolution](#8-themedatacolor-resolution)
  - [Resolution Algorithm](#resolution-algorithm)
  - [Common Percent Values](#common-percent-values)
  - [When to Use ThemeDataColor vs Literal](#when-to-use-themedatacolor-vs-literal)
- [9. Theme Defaults for Page Objects](#9-theme-defaults-for-page-objects)
- [10. Custom Icons](#10-custom-icons)
- [Re-theming & Dark Mode](#re-theming--dark-mode)
- [Theme Authoring Best Practices](#theme-authoring-best-practices)
- [Common Pitfalls](#common-pitfalls)


Continuation of `theming.md`. Open directly from skill reference index.

## 8. ThemeDataColor Resolution

PBIR formatting → dynamic theme palette ref:

```json
{ "ThemeDataColor": { "ColorId": 0, "Percent": 0.4 } }
```

### Resolution Algorithm

1. `dataColors[ColorId]` from effective theme
2. `shadeColor(baseColor, Percent)` in RGB space:

```
if Percent > 0 (tint toward white):
    channel = channel + (255 - channel) × Percent

if Percent < 0 (shade toward black):
    channel = channel × (1 + Percent)
```

Compute: `powerbi-report-author theme shade-color <hex> <percent>`:

```bash
powerbi-report-author theme shade-color "#118DFF" 0.4   # → #70BBFF (lighter)
powerbi-report-author theme shade-color "#118DFF" -0.4  # → #0A5599 (darker)
```

### Common Percent Values

| Percent | Use |
|---------|-----|
| `0` | Primary data colors (series, fills) |
| `0.4` | Container backgrounds from palette |
| `0.6` | Subtle backgrounds, secondary text |
| `0.8` | Very light pastel backgrounds |
| `-0.2` | Slightly darker text, emphasis borders |
| `-0.4` | Darker headers, stronger contrast |

### When to Use ThemeDataColor vs Literal

| Scenario | Use | Why |
|----------|-----|-----|
| Data series colors | `ThemeDataColor(N, 0)` | Auto-updates with theme |
| Backgrounds from palette | `ThemeDataColor(N, 0.4)` | Consistent, theme-adaptive |
| Brand colors that must NOT change | Literal `"'#FF6B35'"` | Theme-independent |
| Semantic colors (red=bad) | Literal hex | Meaning is absolute |
| Explicit per-measure `dataPoint.fill` with a `metadata` selector | Literal hex | `ThemeDataColor` here silently → white/black — see SKILL.md Anti-Patterns (see `../authoring-part-04.md`, section `anti-patterns-and-pitfalls`) |

## 9. Theme Defaults for Page Objects

Themes set page-level object defaults via `visualStyles`. Prop names/structure = page-formatting.md (see `page-formatting.md`); encoding differs (theme, not PBIR):

```json
"visualStyles": {
  "*": {
    "*": {
      "outspacePane": [{
        "backgroundColor": { "solid": { "color": "#FFFFFF" } },
        "foregroundColor": { "solid": { "color": "#252423" } },
        "titleSize": 12,
        "border": true,
        "borderColor": { "solid": { "color": "#E0E0E0" } },
        "checkboxAndApplyColor": { "solid": { "color": "#118DFF" } },
        "inputBoxColor": { "solid": { "color": "#FFFFFF" } }
      }],
      "filterCard": [
        { "$id": "Applied", "backgroundColor": { "solid": { "color": "#E8F0FE" } } },
        { "$id": "Available", "backgroundColor": { "solid": { "color": "#FFFFFF" } } }
      ],
      "background": [{
        "color": { "solid": { "color": "#FFFFFF" } },
        "transparency": 0
      }],
      "outspace": [{
        "color": { "solid": { "color": "#F3F2F1" } },
        "transparency": 0
      }]
    }
  }
}
```

Full prop lists + PBIR examples: page-formatting.md (see `page-formatting.md`).

## 10. Custom Icons

Custom icons for icon-set CF:

```json
"icons": {
  "customFire": { "url": "https://example.com/fire.png", "description": "Fire indicator" },
  "customStar": { "url": "https://example.com/star.svg", "description": "Star rating" }
}
```

→ appear in CF dialog icon set picker.


## Re-theming & Dark Mode

re-theming.md (see `re-theming.md`): re-theming workflow (color mapping, bulk hex sweep, polarity gate), dark mode checklist, preventive authoring patterns.

## Theme Authoring Best Practices

1. **Always set ALL structural colors together** for dark themes — partial → invisible text / clashing chrome
2. **Use `visualStyles["*"]["*"]`** for universal defaults; type-specific keys for overrides
3. **Test with multiple visual types** — wildcard `"*"` hits all, incl. unexpected (e.g. `"values"` banding hits any visual w/ `values` object, not just tables)
4. **Use `{ "solid": { "color": "#hex" } }`** for visualStyles colors when unsure — always works
5. **Validate with schema** — pick/reference `reportThemeSchema-<version>.json` per Schema Version above. `powerbi-report-author validate` doesn't infer schema version or expand bare filenames to GitHub URLs → for schema validation set `"$schema"` to full published HTTPS URL or local schema file beside theme JSON.
6. **Row banding via theme** — `tableEx` + `pivotTable` specific values, not `"*"` → no unexpected banding on non-table visuals (see table.md § Row Banding (see `table.md`, section `row-banding-table--matrix`))

## Common Pitfalls

| Pitfall | Fix |
|---------|-----|
| Using PBIR expression wrappers in theme JSON | Plain JSON: `true`, `12`, `"#hex"` |
| Setting only `background` for dark theme | Also `foreground`/`firstLevelElements` for text contrast |
| Wildcard `"*"."*"."values"` for row banding | `"tableEx"` / `"pivotTable"` → spares non-table visuals |
| Lowercase `"applied"` for filter card $id | Must be PascalCase: `"Applied"`, `"Available"` |
| Assuming dataColors merge with base theme | Custom `dataColors` fully replaces base array |
| Forgetting `reportVersionAtImport` | Preserve as-is — Desktop manages it |
| Putting conditional formatting rules in theme JSON | Apply CF on individual visuals |
| Dark theme but table/matrix rows still white | See § Style Presets and re-theming.md § Dark Mode Checklist (see `re-theming-part-03.md`, section `dark-mode-authoring-checklist`) |
| Setting `visualStyles["slicer"]` for dark slicer text | Modern slicers = `filterSlicer` / `advancedSlicerVisual`; legacy `"slicer"` key no effect → type-specific entries for both modern types |
| Shape text invisible after dark theme switch | Inherited foreground, no explicit `fontColor`; hex sweep can't add missing prop → explicit `text.fontColor` on every shape w/ `text.show: true` |

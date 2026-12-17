# Formatting Patterns - Part 2

Continuation of `formatting.md`. Open directly from skill reference index.

## Shape Visual Formatting

Shape-object discovery, available shapes, formatting → `shape.md` § Available Shapes and Formatting (see `shape.md`, section `available-shapes-and-formatting`).

## Line & Marker Formatting (lineStyles / markers)

Line stroke props (width, style, dash cap, line join, interpolation), marker props (shape, size, border, rotation), per-series metadata selector for line/area/scatter → `cartesian.md` § lineStyles (see `cartesian-part-02.md`, section `linestyles--line-specific`) + `cartesian.md` § markers (see `cartesian-part-02.md`, section `markers--marker-styling`).

## Row Banding (Table & Matrix)

Row banding (`backColorPrimary` / `backColorSecondary`), table/matrix region map (`values`, `columnHeaders`, `rowHeaders`, `total`, `subTotals`), **critical style preset rule** (`stylePreset` must = `'None'` for custom row colors to render), `backColor` vs `backColorPrimary` → `table.md` § Row Banding (see `table.md`, section `row-banding-table--matrix`).

## Page-Level Formatting (`page.json` objects)

Canvas bg, wallpaper (`outspace`), page bg images → `page-formatting.md` (see `page-formatting.md`). Filter pane (`outspacePane`) + filter card states (Applied / Available) → `filter-pane.md` (see `filter-pane.md`).

## Background Images — Routing

"Background image" request → route by target:

| User says | Target | Reference |
|-----------|--------|-----------|
| "background image" while creating/modifying chart visual | `visual.objects.plotArea.image` | `image.md` § Plot Area Background Image (see `image.md`, section `plot-area-background-image-plotareaimage`) |
| "page background image" / "canvas background" | `page.json → objects.background.image` | `page-formatting.md` § Background Images (see `page-formatting.md`, section `background-images`) |
| "background image" w/o visual context | Ask user: page canvas or visual plot area | — |

**⚠️ Visual plot areas + page backgrounds both use nested `image.image`** (`image.image.name`, `image.image.url`, `image.image.scaling`). Flat `image.name/url/scaling` silently fails to render.

`image` object on image visuals (border, background, corner-radius routing between `objects.image` and VCOs) → `image.md` § Image Formatting (see `image.md`, section `image-formatting-objectsimage`).

## References

- `formatting-overview.md` (see `formatting-overview.md`) — cascade order (visual → VCO → page → custom theme → base theme → defaults), encoding rules, Theme JSON vs PBIR encoding table.
- `theming.md` (see `theming.md`) — `theme.json`: dataColors, textClasses, visualStyles, dark-mode checklist.
- `conditional-formatting.md` (see `conditional-formatting.md`) — gradients, rules, field values, 6 CF types.
- `table.md` (see `table.md`), `shape.md` (see `shape.md`), `cartesian.md` (see `cartesian.md`), `image.md` (see `image.md`), `card.md` (see `card.md`) — visual-type-specific formatting.

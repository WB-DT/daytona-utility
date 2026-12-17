# Screenshot Review

Use after mandatory screenshot capture via host-specific workflow in preview.md (see `preview.md`), before reporting completion for every rendered-output change. Capture + review of every affected page = part of authoring completion gate, even if user didn't request screenshot.

Keep all validation captures + retries in workflow-owned directory chosen via preview.md (see `preview.md`). Delete it only after full review loop finishes.

## Review workflow

Independent screenshot review using:

1. Screenshot image file paths.
2. Short description: what changed + what should be visible.
3. Checklist + troubleshooting table below.

Don't rely only on structural validation. Fix any screenshot issue → repeat PBIR validate -> preview -> screenshot review loop.

> **Screenshot scope:** each screenshot = report page **AND** right-hand filter pane (`outspacePane`) when enabled + expanded. Filter pane + filter card (`filterCard`) chrome = formattable → review alongside visuals (bg color, border, font color, search/checkbox treatment, applied vs available states). Formatting model: filter-pane.md (see `filter-pane.md`).

## Checklist

### Layout and visibility

- All visuals fully visible; no edge clipping or unintended overlap?
- Each page has visible descriptive title/header?
- Top-bar slicers right of title, not replacing title anchor?
- Titles, labels, values, subtitles, legends readable, not truncated?
- Cards/KPIs show complete values (no ellipses/missing digits)?
- Textboxes w/o scrollbars?
- Slicers fully visible incl. lower portions + dropdown areas?
- Spacing intentional; no accidental large gaps?

### Data rendering

- Charts show actual bars/lines/points, not empty frames?
- Tables/matrices have data rows, not just headers?
- Any error icons, "Can't display", or "Requires X fields"?
- Blank/null/dash values expected?
- Slicers show selectable values?

### Formatting and theming

- Background colors + theme applied, not default white/gray?
- Font colors contrast w/ backgrounds?
- Chart colors contrast w/ card/page bg + distinguish series?
- Each measure follows `Design Brief.color_map` consistently across visuals?
- Card gutters/padding intentional; no accidental white padding from wildcard theme styles?
- Conditional formatting visibly present where expected?
- Border radius, shadows, other effects render as intended?

> **Note:** some props = valid JSON but no visible effect for a visual type. Not rendering → verify w/ `powerbi-report-author formatting describe-object <type> <object>`.

## Common screenshot problems

| Symptom | Likely cause | Fix |
|---|---|---|
| Visual shows error icon | Wrong entity/property names in `queryState` | Check TMDL for correct table/column names. |
| Chart frame with no data | Missing/wrong role bindings | Verify roles w/ `powerbi-report-author catalog describe <type>`. |
| Card/KPI value shows `...` or cutoff | Font too large for size, or card resized w/o font adjustment | Read `position.height`/`width` → increase size or reduce `value.fontSize`; recheck `label.fontSize` + padding. |
| Textbox shows scrollbar or clipped title | Height ignores theme/VCO padding | Height = `max(18, ceil(fontSize * 25/16)) + padding_top + padding_bottom`, or textbox-specific zero padding. |
| Redundant subtitle appears | Auto/hand-authored subtitle repeats title | Hide or replace w/ useful context (date range, units, active filter, baseline, caveat). |
| Text invisible on dark background | Font color = background | Explicit contrasting `fontColor`. |
| Visual overlaps another | Position conflict | Recalculate `x`, `y`, `width`, `height`. |
| Slicer hidden behind chart/table | Header band overlaps next row, or slicer too short | Re-read `references/authoring/slicers.md`, recompute height, reserve full top/header band or rail. |
| Card has white gutters/padding | Wildcard theme padding/bg applied to cards | Add/restore `cardVisual`-specific padding, spacing, bg overrides. |
| Same measure uses different colors | `Design Brief.color_map` not applied consistently | Re-read brief; set each measure-bound visual to mapped color. |
| Blank page | No visuals, or visuals `z < 0` | Check visual directories + z-order. |
| Slicer shows no items | Wrong column binding or filter conflict | Verify slicer `queryState` column has data. |
| Bars/columns invisible despite data | `dataPoint.fill` w/o selector | `defaultColor` for base color, or add `metadata` selector to `fill`. |

# Button Visual Authoring Guide

## Contents

- [CLI Discovery](#cli-discovery)
- [Template](#template)
- [Button Sizing & Placement (Required)](#button-sizing--placement-required)
  - [Step 0: Gather inputs](#step-0-gather-inputs)
  - [Step 1: Compute width (prevents horizontal truncation)](#step-1-compute-width-prevents-horizontal-truncation)
  - [Step 2: Set height (fixed range — do NOT derive by shrinking)](#step-2-set-height-fixed-range--do-not-derive-by-shrinking)
  - [Step 3: Apply the fixed render contract (REQUIRED for consistent appearance)](#step-3-apply-the-fixed-render-contract-required-for-consistent-appearance)
  - [Step 4: Verify (self-check before finalizing)](#step-4-verify-self-check-before-finalizing)
  - [Step 5: Render-verify and fix clipped labels (required for non-rectangular shapes)](#step-5-render-verify-and-fix-clipped-labels-required-for-non-rectangular-shapes)
  - [Worked example](#worked-example)
  - [Placement](#placement)
- `button-part-02.md`: Action Types, Formatting Objects, Dual-Entry Pattern (Required), State Selectors, Shape Options, Icon Options
- `button-part-03.md`: Hover State Example, Common Patterns, Anti-Patterns

Buttons (`actionButton`) = interactive visuals triggering nav/actions on click. **No data roles**: config = formatting (appearance) + `visualLink` VCO (action).

Related: `pageNavigator` (auto page tabs, no manual buttons), `bookmarkNavigator` (auto bookmark tabs).

---

## CLI Discovery

Confirm capabilities before authoring:

```bash
# Confirm visual type and roles (actionButton has no data roles)
powerbi-report-author catalog describe actionButton

# List all formatting objects and which need selectors
powerbi-report-author formatting list-objects actionButton

# Drill into any object from that list for exact properties, types, and enum values
powerbi-report-author formatting describe-object actionButton <object>

# Discover the enum values for a specific property
powerbi-report-author formatting describe-property actionButton <object> <property>

# Find the action configuration (visualLink VCO)
powerbi-report-author formatting search actionButton "action|link|type"
```

> **Always use CLI metadata** for exact prop names, types, enum vals = source of truth as schema evolves.

---

## Template

```json
{
  "$schema": "<copy from existing visual in same report>",
  "name": "<20hexchars>",
  "position": { "x": 40, "y": 600, "z": 1000, "height": 44, "width": 150, "tabOrder": 1000 },
  "visual": {
    "visualType": "actionButton",
    "objects": {
      "text": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
        { "properties": { "text": { "expr": { "Literal": { "Value": "'Button Label'" } } }, "fontSize": { "expr": { "Literal": { "Value": "11D" } } }, "fontColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#FFFFFF'" } } } } }, "horizontalAlignment": { "expr": { "Literal": { "Value": "'center'" } } } }, "selector": { "id": "default" } }
      ],
      "icon": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } },
        { "properties": { "shapeType": { "expr": { "Literal": { "Value": "'rightArrow'" } } }, "placement": { "expr": { "Literal": { "Value": "'left'" } } } }, "selector": { "id": "default" } }
      ],
      "fill": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "true" } } } } },
        { "properties": { "fillColor": { "solid": { "color": { "expr": { "Literal": { "Value": "'#0078D4'" } } } } } }, "selector": { "id": "default" } }
      ],
      "outline": [
        { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } }
      ],
      "shape": [
        { "properties": { "tileShape": { "expr": { "Literal": { "Value": "'rectangleRounded'" } } }, "roundEdge": { "expr": { "Literal": { "Value": "8L" } } } } },
        { "properties": { "tileShape": { "expr": { "Literal": { "Value": "'rectangleRounded'" } } } }, "selector": { "id": "default" } }
      ]
    },
    "visualContainerObjects": {
      "background": [ { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } } ],
      "border":     [ { "properties": { "show": { "expr": { "Literal": { "Value": "false" } } } } } ],
      "visualLink": [
        {
          "properties": {
            "show": { "expr": { "Literal": { "Value": "true" } } },
            "type": { "expr": { "Literal": { "Value": "'<ActionType>'" } } }
          }
        }
      ]
    },
    "drillFilterOtherVisuals": true
  },
  "howCreated": "InsertVisualButton"
}
```

---

## Button Sizing & Placement (Required)

Label = **single line drawn once** at fixed anchor in `position` box. Unlike table/matrix (scroll) or chart (rescale), button does **not** scroll, shrink-to-fit, or wrap → box smaller than text = glyphs **clipped** ("Income Statement" → "Income…"). So: width from label, height in safe range, apply **fixed render contract**. Run Step 4 self-check; do not eyeball.

### Step 0: Gather inputs

- `label`: exact text (row of buttons → **longest** label; all in row share one width + height).
- `fontSizePt`: default **12**; 11 for dense nav rows.
- `free_zone`: horizontal span available from page layout (e.g. header-right band, gap left of slicer cluster). Read sibling positions from page's `visuals/*/visual.json`.

### Step 1: Compute width (prevents horizontal truncation)

Run `text measure` w/ exact label, font, size, weight; use `recommendedButtonWidthPx` for `position.width`:

```bash
powerbi-report-author text measure "Balance Sheet & Liquidity" --font "Segoe UI" --size 11 --bold
# → recommendedButtonWidthPx = position.width
```

Measures vs real installed-font metrics; result includes horizontal padding, optional icon allowance (`--icon`), safety margin, rounded up to 10px grid. **Row** → measure **longest** label, give all that width. Confirm tight rows w/ Step 4 render check.

### Step 2: Set height (fixed range — do NOT derive by shrinking)

```
position.height = clamp(fontSizePt × 4, 40, 56)   # 11pt → 44; 12pt → 48
```

Renderer reserves internal vertical padding → height < ~36px clips label at any font size. Height does **not** center text (see render contract); never shrink height to "tighten" spacing.

> ⚠️ **Non-rectangular shapes: how to handle the label.** Step 1/2 sizing targets **rectangular** text area (`rectangle` / `rectangleRounded` / `pill` fill edge-to-edge). Shapes insetting content — arrows/chevrons, `parallelogram`/`trapezoid` slants, `hexagon`/`octagon`/`pentagon`/triangles, `heart`, `oval`, `speechbubbleRectangle` — and any button w/ `shape.shapeAngle` (shape rotated, label horizontal) put text over **non-axis-aligned region**. Label overruns colored fill onto canvas → looks clipped; if label color doesn't contrast w/ canvas, vanishes (failure = overrun, not a specific color). **No formula predicts the inset.** Levers, in order:
> 1. **Prefer rectangle family for any real text label.** `rectangle`/`rectangleRounded`/`pill` = only shapes where formula is reliable. Arrows, triangles, `heart` etc. → **icon-only or very short** labels (decorative/directional).
> 2. **Seat text in shape's thick region via `text.horizontalAlignment`** instead of centering into narrow/empty part: e.g. `'left'` for right-pointing arrow or right-triangle w/ mass on left; align away from arrowhead/slanted edge. Often enough alone.
> 3. **Shorten label** (or icon-only) to fit narrow band.
> 4. **Render-verify + adjust** (Step 5). Extra width/height *may* help but **not reliable** alone: enlarging grows shape + empty margins together → centered label can still miss colored area. Desktop render = only authoritative test.

### Step 3: Apply the fixed render contract (REQUIRED for consistent appearance)

Not stylistic: omitting any → "white box / text sits low / inset fill" defects. Every button MUST set all four ([Template](#template) already does):

| # | Setting | Why |
|---|---------|-----|
| 1 | `visualContainerObjects.background.show = false` | Removes default white container box (fill looks inset) |
| 2 | `visualContainerObjects.border.show = false` | Removes faint container outline |
| 3 | `shape.tileShape = 'rectangleRounded'` (+ `roundEdge`), **not** `'pill'` | `pill` renders fill inset; `rectangleRounded` fills edge-to-edge |
| 4 | `icon.placement = 'left'` (or `'right'`) even when `icon.show = false` | Default top icon slot reserves vertical space → pushes label down |

> ⚠️ `text.verticalAlignment` **ignored** by `actionButton` renderer: `'top'`, `'middle'`, `'center'`, `'bottom'` render identically. Label drawn at fixed ~centered position w/ slight downward bias that **cannot** be adjusted via formatting. Do not add `verticalAlignment` as "fix"; do not shrink height to compensate (clips label). Pixel-perfect vertical centering truly req → only workaround: rectangle `shape` visual for styled label + transparent `actionButton` overlay as click target (heavier; only if default bias unacceptable).

### Step 4: Verify (self-check before finalizing)

```
Constraint A (fit):        position.width ≥ recommendedButtonWidthPx  # label not truncated
Constraint B (height):     40 ≤ position.height ≤ 56
Constraint C (no overlap): sum(button widths + gaps) ≤ free_zone width
Constraint D (uniform):    all buttons in one row share width & height
Constraint E (contract):   Step 3 items 1–4 all present
Constraint F (shape fit):  non-rectangular tileShape → label fully visible in the Desktop render (formula alone is insufficient; see Step 2 note)
```

Any fail → adjust + re-check. Constraint C overflow = labels too long for one row → reduce `fontSizePt`, wrap to 2nd row, or free contended space (e.g. move slicers); **never** shrink below `recommendedButtonWidthPx`.

### Step 5: Render-verify and fix clipped labels (required for non-rectangular shapes)

Formula + self-check can't guarantee non-rectangular fit; render = authoritative. After authoring, run preview loop (`preview.md`) and **inspect each button in screenshot**:

1. `powerbi-report-author validate "<folder>"` →
   `powerbi-report-author preview "<folder>" --host desktop --status` (unsaved-changes preflight req before every reload) →
   `powerbi-report-author preview "<folder>" --host desktop --reload` →
   `powerbi-report-author preview "<folder>" --host desktop --screenshot "<file>" --page <pageId>`.
2. Scan every button for **clipped/truncated label** (glyphs cut at edge, ellipsis, text overrunning narrow region; common on triangles, `heart`, `arrow`/chevron tips, `parallelogram`/`trapezoid` slants).
3. Per clipped button, apply **one** fix + reload. Fix depends on *why*:
   - **Rectangular, label too long** = *horizontal* truncation → increase `position.width` (re-run `text measure`) **or shorten label**. Height doesn't affect horizontal fit; keep Step 2 `40–56`, don't bump to "make room". Reliable.
   - **Non-rectangular** (triangles, `heart`, `arrow`/chevron tips, `parallelogram`/`trapezoid` slants): label overruns narrow colored region onto canvas (invisible if no contrast). **Enlarging container not reliable** (shape grows, axis-aligned label may still miss colored area). Prefer **shorter label**, then size. Only render settles it.
4. Repeat 1–3 until **no** clipped label. "Validates" ≠ done: button can validate and still clip.

> **Rotation — three different failure modes, not one.** `rotation` props differ:
> - **`angle`** rotates **whole visual (shape + label)**. Formula holds, label fits; only issue = *tilted bounding box* overflows `position` → corners clipped. Fix: pad `position.width`/`height` for rotated bbox. **Reliable.**
> - **`shapeAngle`** rotates **shape only; label horizontal** → text spills past colored area; **breaks rectangular formula like non-rectangular shape**; enlarging **not** reliable. Shorten label + render-verify.
> - **`textAngle`** rotates **label only**; shape rectangular. Diagonal text needs extra `position.height` (+ little width). Render-verify.

### Worked example

Row of 3 nav buttons, longest label `"Balance Sheet & Liquidity"` at 11pt bold, 888px header-right band:

```
powerbi-report-author text measure "Balance Sheet & Liquidity" --font "Segoe UI" --size 11 --bold
  → textWidthPx = 177.07,  recommendedButtonWidthPx = 220

position.width  = 220                                  # longest label → every button in the row
position.height = clamp(11 × 4, 40, 56) = 44
Constraint C:   3 × 220 + 2 × 16 gaps = 692 ≤ 888      ✓
```

### Placement

Keep **whole** button inside canvas:

- `x ≥ margin`, `y ≥ margin`, `x + width ≤ canvasWidth − margin`, `y + height ≤ canvasHeight − margin` (margin ≈ 16–32px). Don't append button below all content where `y + height` can spill past page edge; place in reserved band (e.g. bottom of filter rail).
- ≥ 8px gaps between adjacent buttons.

Validated defaults: `height 44, fontSize 11, center` + `text measure`-derived width + Step 3 contract → no clipping, no white box.

---

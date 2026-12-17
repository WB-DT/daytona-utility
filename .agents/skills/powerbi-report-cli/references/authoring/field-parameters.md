# Field Parameters (report-side pattern)

## Contents

- [Workflow](#workflow)
- [Recognizing an existing field parameter](#recognizing-an-existing-field-parameter)
- [Ensure a slicer and a visual exist on the page](#ensure-a-slicer-and-a-visual-exist-on-the-page)
- [Target-visual projection encoding](#target-visual-projection-encoding)


Use when request = switch visual's field via slicer ("metric selector", "dynamic view", "view by", "let user pick what visual shows"). Field parameter = dynamic field selector: 1 slicer + 1 visual → many views.

Scope: **report-side** only (wire slicer + target visual in PBIR). Field-parameter table = **semantic-model object** → never edit TMDL / `.SemanticModel` files. Any model-side mutation (create/edit/reorder/rename/delete) out of scope → delegate to `powerbi-semantic-model` skill if available, else other model-authoring skills; none available → prompt user. Read TMDL only for **inspection**, never mutation.

## Workflow

1. Recognize request needs field parameter.
2. Inspect model for matching param (read TMDL, read-only). See [Recognizing an existing field parameter](#recognizing-an-existing-field-parameter).
3. Match exists → use its visible display column; check target page has both halves: slicer bound to param + visual consuming it. See [Ensure a slicer and a visual exist on the page](#ensure-a-slicer-and-a-visual-exist-on-the-page). Skip to step 5.
4. Param missing (or must be edited/deleted) → delegate model-side change to `powerbi-semantic-model` if available, else other model-authoring skills. None available → stop, tell user model-side changes cannot be completed, confirm before continuing. Do not silently fall back to worse (static) visual; do not hand-edit TMDL.
5. Build slicer + target visual, validate PBIR, follow host-specific workflow (see `preview.md`), review rendered result.

## Recognizing an existing field parameter

Look for:

- Hidden column w/ `extendedProperty ParameterMetadata` + `"kind": 2`.
- Calculated partition whose source has `("Name", NAMEOF('Table'[Field]), Order)` tuples.

Bind visible display column, never hidden `*Fields` / `*Order` columns. Slicer: `visualType: slicer`, `data.mode: "Basic"`, visible param column in `Values`. Do not add `drillFilterOtherVisuals` to slicer.

## Ensure a slicer and a visual exist on the page

Pattern works only if page has **both**: slicer bound to param's visible display column + target visual consuming param. Any request touching **existing** field param (use it, point at page, "add the metric selector", "wire up the selector", etc.) → first inspect target page, confirm both present.

1. Inspect page visuals. Identify:
   - **Slicer** whose `Values` projection = param's visible display column.
   - **Target visual** projecting param's underlying fields + sibling `fieldParameters` array (see [Target-visual projection encoding](#target-visual-projection-encoding)).
2. **Either** missing → add it:
   - Missing slicer → add `slicer` visual per [Recognizing an existing field parameter](#recognizing-an-existing-field-parameter).
   - Missing target visual → add visual consuming param.
3. **Both** exist → do not duplicate; reuse/adjust in place.
4. Validate PBIR, follow host-specific workflow (see `preview.md`), review rendered result.

Never leave only one half (slicer driving nothing, or target visual w/o switch).

## Target-visual projection encoding

Target visual must not project param display column directly. Project every underlying measure/column selected by param in correct role, in param order, + sibling `fieldParameters` array:

```json
"fieldParameters": [
  {
    "parameterExpr": {
      "Column": {
        "Expression": { "SourceRef": { "Entity": "Travel Analysis" } },
        "Property": "Parameter"
      }
    },
    "index": 0,
    "length": 4
  }
]
```

`parameterExpr` = visible param column. `index` = starting projection offset; `length` = # underlying fields. Projection set + order must match param's `NAMEOF(...)` tuples.

Bad field refs can pass `validate` but render error icon → always complete selected-host preview + screenshot review loop (see `preview.md`).

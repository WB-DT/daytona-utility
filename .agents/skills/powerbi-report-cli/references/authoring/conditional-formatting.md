# Conditional Formatting Patterns

## Contents

- [Field-Value Result Contracts and Support Guardrails](#field-value-result-contracts-and-support-guardrails)
  - [Result contracts](#result-contracts)
  - [Shared authoring checks](#shared-authoring-checks)
  - [Support decision and fallbacks](#support-decision-and-fallbacks)
  - [Validation and diagnostics](#validation-and-diagnostics)
- [VCO Conditional Formatting](#vco-conditional-formatting)
  - [Data-Bound Expression Rules](#data-bound-expression-rules)
- [Authoring Workflow](#authoring-workflow)
- [Formatting Options by Visual Type](#formatting-options-by-visual-type)
  - [Tables/matrices](#tablesmatrices)
  - [Charts](#charts)


Data-driven visual formatting in PBIR. CF supported on: chart `dataPoint` props, line/marker colors, selected data-label colors, table/matrix `values` cells, selected card/KPI font-color props. Support is property-specific; do not assume every color prop accepts a rule. Supported visual-container props → [VCO Conditional Formatting](#vco-conditional-formatting). Other container objects (axes, legends) not covered.

Page canvas/wallpaper colors ≠ CF targets → static only; see `page-formatting.md` § Dynamic Color Limitation (see `page-formatting.md`, section `dynamic-color-limitation`).

Related:
- `formatting.md` (see `formatting.md`) — value encoding, selectors, VCOs.
- `formatting-overview.md` (see `formatting-overview.md`) — cascade + encoding.
- `expressions.md` (see `expressions.md`) — `Measure`, `Column`, `Aggregation`, `NativeMeasure`, `ScopedEval` expression trees.
- `table.md` (see `table.md`) — table/matrix authoring, style presets.

> Examples use illustrative `<table>.<measure>` ids — substitute own.

## Field-Value Result Contracts and Support Guardrails

Field-value binding valid only if driver resolves to one scalar the target prop accepts. Valid PBIR expression shape ≠ proof runtime value valid or target supports field-value formatting. Section = contract + routing index; detailed mechanics in linked sections.

### Result contracts

| Result | Required runtime value | Supported built-in routes | Invalid/unsupported behavior |
|--------|------------------------|---------------------------|---------------------------------|
| **Color (→ `conditional-formatting-part-07.md`)** | Nonblank text: `#RGB`, `#RRGGBB`, standard CSS color name, `rgb()` / `rgba()`, `hsl()` / `hsla()`, or verified report-theme color name. Solid field-value colors may also use `#RRGGBBAA`; see hex-form restrictions (→ `conditional-formatting-part-03.md`). Prefer text-typed measure w/ one color format. | [Table/matrix cells](#tablesmatrices); supported chart targets (→ `conditional-formatting-part-02.md`); [VCO colors](#vco-conditional-formatting); button/shape colors (→ `conditional-formatting-part-03.md`); supported Azure Maps layer colors (→ `conditional-formatting-part-02.md`). | Missing/non-color field → visual error or default formatting. Page canvas/wallpaper, combo line/marker CF, scatter category-label CF, other targets marked unsupported below → stay static. |
| **Web URL (→ `conditional-formatting-part-06.md`)** | Nonblank text, absolute `http://` or `https://` URL. `dataCategory: WebUrl` when field itself displayed as link; prefer it also for URL-driving fields/measures. | Table/matrix Web URL data category (→ `conditional-formatting-part-06.md`); matrix `values.webURL`; button/shape `visualLink.webUrl` (→ `conditional-formatting-part-03.md`). | Malformed/relative → no link. `tableEx` has no `values.webURL`; chart data points gain no actions from URL-valued field. |
| **Image (→ `conditional-formatting-part-07.md`)** | Nonblank text, absolute directly reachable image URL; HTTPS preferred. Model field req `dataCategory: ImageUrl`. | Table/matrix image cells (→ `conditional-formatting-part-07.md`); data-bound standalone image visual (see `image.md`, section `3-select-from-data`). | Missing data category → URL text or blank visual; unreachable, non-image, auth-gated, CORS-blocked → blank/broken. |
| **Icon (→ `conditional-formatting-part-06.md`)** | One exact icon name from icon catalog (→ `conditional-formatting-part-06.md`), string `Literal` in `Conditional.Cases[]` result. | Table/matrix `values.icon` rules. | Not free-form field-value outputs. Invalid names can crash Desktop; button glyph names + Azure Maps marker shapes = separate static enums. |
| **Text** | One scalar text val. Prefer text measure; column must resolve to one val in context or be wrapped in aggregation. | [VCO title/alt text](#vco-conditional-formatting), button/shape labels (→ `conditional-formatting-part-03.md`), dynamic textboxes (see `textbox.md`, section `dynamic-textbox-value`). | Missing field → visual error; multi-valued raw column → blank/ambiguous. Do not assume arbitrary axis/legend/label text props accept data-bound expressions. |

### Shared authoring checks

- **Refuse incompatible/unknown result types before writing PBIR.** Color driver: verified text-typed, returns valid color strings. Web URL driver: text-typed, absolute HTTP(S) URLs. Image driver: also `dataCategory: ImageUrl`. Do not author deliberately invalid binding to discover Desktop fallback. Driver type, data category or representative vals unverifiable → stop; request valid field or required semantic-model correction.
- Keep formatted **target** separate from **driver** supplying result; follow Driving field vs. target field (→ `conditional-formatting-part-03.md`).
- Driver must resolve to one scalar. Reference measures directly; aggregate raw columns per Aggregation: columns vs. measures (→ `conditional-formatting-part-03.md`).
- `Min`/`Max` = scalarization only. Use when all contributing rows return same result or lexical min/max intended; else measure defining business rule.
- Use target visual's documented expression + selector route; see selector summary (→ `conditional-formatting-part-03.md`). Do not infer one visual's route from another.

### Support decision and fallbacks

1. Confirm visual type, object, prop, accepted expression type via `powerbi-report-author catalog describe` + `powerbi-report-author formatting describe-object`.
2. Check target-specific matrices in this file. Prop typed `fill` proves value shape only, not field-value/Rules/Gradient support.
3. Verify model field/measure exists, has req data type + data category, returns vals matching table above. Hard pre-authoring gate: reject numeric/boolean color outputs, non-URL action vals, image fields w/o `ImageUrl` metadata — don't persist them for Desktop to diagnose. Delegate model changes/data inspection to semantic-model authoring capability.
4. Supported → author documented selector + expression. Unsupported → do not move expression to similarly named prop or rely on schema permissiveness; explain limitation, offer static val or supported built-in visual/target.
5. Run PBIR validation, load latest report, review screenshot w/ representative nonblank, blank, invalid vals where possible.

Known cross-cutting unsupported:

- Page canvas/wallpaper field-value colors → static; see `page-formatting.md` (see `page-formatting.md`, section `dynamic-color-limitation`).
- Table/matrix column width static, not CF; see Column width (→ `conditional-formatting-part-07.md`).
- Button icon glyph/size/placement, shape geometry, shadow/glow numeric params; only documented color/text props data-driven.
- Chart Web URL actions; field-driven icon names.
- Any visual/prop combo marked `No*` or unsupported in a capability matrix here.

Marketplace/organizational/private custom visuals define own capabilities; built-in catalog + matrices here can't guarantee their field-value support. Inspect package `capabilities.dataRoles` + formatting capabilities or authoritative vendor docs, then verify in Desktop. Registration/recognition ≠ CF support. See `custom-visuals.md` (see `custom-visuals.md`).

### Validation and diagnostics

Offline validation can't evaluate measure/column vals → runtime rendering still req.

| Symptom or diagnostic | Meaning | Action |
|-----------------------|---------|--------|
| Grey **See details** overlay or field warning | Driver missing, errors, or wrong result type | Repair/replace model field via semantic-model capability; do not silently substitute unrelated field |
| Validates but keeps default/static formatting | Unsupported target, wrong selector, or driver not resolving at that scope | Recheck target matrix, selector, driver context; documented fallback if unsupported |
| `PBIR_PAGE_COLOR_DATA_BOUND_UNSUPPORTED` | Page canvas/wallpaper can't evaluate data-bound color | Replace w/ static `Literal` |
| URL stays plain text or image blank/broken | Invalid val/data category, or resource unreachable | Validate representative vals + req `WebUrl` / `ImageUrl` model metadata |
| Desktop fails loading icon rule | Icon result not in documented catalog | Replace w/ exact catalog name before reload |

## VCO Conditional Formatting

Stored in `visual.json → visual.visualContainerObjects`. VCOs = visual-wide, no selectors.

| Property | Valid expressions |
|----------|-------------------|
| Title text (`title.text`); alt text (`general.altText`) | `Literal`; `Conditional` (Type 2 (→ `conditional-formatting-part-05.md`)); `Measure`; `Column`; `NativeMeasure`; `Aggregation`; `ScopedEval`; `SelectRef` (→ `conditional-formatting-part-04.md`) |
| Title font color (`title.fontColor`); title background (`title.background`); visual background color (`background.color`); border color (`border.color`) | `Literal`; `ThemeDataColor`; `FillRule` (Type 1 (→ `conditional-formatting-part-04.md`)); `Conditional` (Type 2 (→ `conditional-formatting-part-05.md`)); color-valued `Measure`; `Column`; `NativeMeasure`; `Aggregation`; `ScopedEval`; `SelectRef` (→ `conditional-formatting-part-04.md`) |

> `general.altText` describes visual + meaningful insights for accessibility.

### Data-Bound Expression Rules

| Property | Data-bound expression | Rules |
|----------|-----------------------|-------|
| `title.text`; `general.altText` | `Measure` | Preferred. Exact owning table + measure; scalar text. |
| `title.text`; `general.altText` | `Column` | One val in current filter context. Prefer measure w/ `SELECTEDVALUE`. |
| `title.text`; `general.altText` | `Aggregation` | Aggregate column → one scalar text-compatible val. |
| `title.text`; `general.altText` | `NativeMeasure` | Available in visual query; returns text. |
| `title.text`; `general.altText` | `ScopedEval` | Referenced roles/fields exist in visual query; result text. |
| `title.text`; `general.altText` | `SelectRef` | Referenced query selection exists; returns text. |
| `title.text`; `general.altText` | `Conditional` | Every case val + default → text. |
| `title.fontColor` | `Measure`, `Column`, `Aggregation`, `NativeMeasure`, `ScopedEval`, `SelectRef` | One valid CSS color or theme token. Null not allowed. |
| `title.fontColor` | `Conditional` | Every case val + default → valid color. |
| `title.fontColor` | `FillRule` | Input = available numeric field/measure; gradient stops = valid colors. |
| `title.background` | `Measure`, `Column`, `Aggregation`, `NativeMeasure`, `ScopedEval`, `SelectRef` | Valid color. Null allowed. |
| `title.background` | `Conditional` | Every result valid color or null. |
| `title.background` | `FillRule` | Numeric input; gradient stops = valid colors. |
| `background.color` | `Measure`, `Column`, `Aggregation`, `NativeMeasure`, `ScopedEval`, `SelectRef` | Valid color. Null not allowed. |
| `background.color` | `Conditional` | Every result valid color. |
| `background.color` | `FillRule` | Numeric input; gradient stops = valid colors. |
| `border.color` | `Measure`, `Column`, `Aggregation`, `NativeMeasure`, `ScopedEval`, `SelectRef` | Valid color. Null not allowed. |
| `border.color` | `Conditional` | Every result valid color. |
| `border.color` | `FillRule` | Numeric input; gradient stops = valid colors. |

`Literal` + `ThemeDataColor` = constant/static, not CF types. `FillRule` = Type 1; `Conditional.Cases[]` = Type 2.

## Authoring Workflow

1. **Identify visual type** → relevant section under [Formatting Options by Visual Type](#formatting-options-by-visual-type).
2. **Validate result + target** via [field-value result contracts and support guardrails](#field-value-result-contracts-and-support-guardrails), then follow linked type (gradient, rules, icons, data bars, links, field-driven color).
3. **Build expression** referencing driving field/measure per driver-expression decision path (→ `conditional-formatting-part-03.md`): existing visual query selection → `SelectRef`; else DAX measure → `Measure`; raw column → `Aggregation(Column, Function)`. Keep driving field distinct from target field (→ `conditional-formatting-part-03.md`); only valid hex color results (→ `conditional-formatting-part-03.md`).
4. **Apply correct object + selector** per selector summary (→ `conditional-formatting-part-03.md`); reqs differ across tables, matrices, charts, cards, KPIs.
5. **Validate + render:** `powerbi-report-author validate <path>`, reload in Desktop, confirm formatting appears.

## Formatting Options by Visual Type

### Tables/matrices

- Cell gradients: Type 1: Color Gradient (→ `conditional-formatting-part-04.md`)
- Rule-based cell colors: Type 2: Rules-Based Formatting (→ `conditional-formatting-part-05.md`)
- Cell icons: Type 3: Icon Sets (→ `conditional-formatting-part-06.md`)
- In-cell bars: Type 4: Data Bars (→ `conditional-formatting-part-06.md`)
- Clickable links: Type 5: Web URL (→ `conditional-formatting-part-06.md`)
- Field-supplied colors: Type 6: Field-Driven Color (→ `conditional-formatting-part-07.md`)
- Images in cells: Type 7: Image Field Values (→ `conditional-formatting-part-07.md`)
- Totals/subtotals targeting: Totals, subtotals, and the matrix `total` slot (→ `conditional-formatting-part-07.md`)
- Column width (not CF; static width in table.md § Column width (static) (see `table.md`, section `column-width-static`)): Column width — not conditionally formattable (→ `conditional-formatting-part-07.md`)

> **`tableEx` (table) + `pivotTable` (matrix) share CF syntax for Types 1–6:** same objects + selectors; table examples apply to matrix unchanged. On matrix, `metadata` queryRef still targets **Values** measure being formatted (Types 1/2/3/5/6 = `dataViewWildcard` + `metadata`; Type 4 data bars = `metadata`-only). **Type 7 (image field values) differs:** table binds ImageUrl **column** directly; matrix needs **measure** or `Aggregation`-wrapped column; see Type 7 (→ `conditional-formatting-part-07.md`).
>
> **Cell CF targets Values-role fields.** `pivotTable` cell CF (Background color, Font color, Data bars, Icons, Web URL) **only for Values-role fields** — Rows/Columns fields can't; `metadata` selector must reference **Values-role** queryRef, never Rows/Columns field. `tableEx` has single **Values** role holding every displayed column → any column formattable. (Row/column *header* styling = separate format-pane setting, not cell CF.)

### Charts

- Data-point, line, marker, label gradients: Type 1: Color Gradient (→ `conditional-formatting-part-04.md`)
- Rule-based chart colors: Type 2: Rules-Based Formatting (→ `conditional-formatting-part-05.md`)
- Field-supplied colors: Type 6: Field-Driven Color (→ `conditional-formatting-part-07.md`)
- Legend + series-label color consistency: Chart color inheritance (→ `conditional-formatting-part-07.md`)

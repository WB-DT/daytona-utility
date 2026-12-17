# powerbi-report-cli planning mode -- Power BI Report Planning - Part 2

## Contents

- [Design Contract Gate](#design-contract-gate)
- [Locked Report Spec Output](#locked-report-spec-output)
  - [`report-spec.md` template](#report-specmd-template)
  - [Required acceptance checks before approval](#required-acceptance-checks-before-approval)
- [Approval Gate](#approval-gate)
- [Implementation After Approval](#implementation-after-approval)
- [Fabric Publish Rules](#fabric-publish-rules)
- [Validation Standards](#validation-standards)
- [Anti-Patterns and Pitfalls](#anti-patterns-and-pitfalls)


Continuation of `planning.md`. Open directly from skill reference index.

## Design Contract Gate

Before `_brief/report-spec.md` approval, normally get canonical `Design Brief:`
YAML from `design` mode. Planner may pass requirements, inventory, page goals,
constraints; never authors competing design skeleton.

**Sufficient-input fast path.** Only locked spec requested + audience, schema,
page plan, visual intent supplied → consult `design/design-brief.md` (+
continuation if needed), produce `Design Brief:` directly w/ conservative
layout defaults recorded. No broad `design.md`, archetype/tone catalogs, or
unrelated local PBIP/TMDL unless a required decision genuinely unresolved.

Block must include:

- `generated_by: powerbi-report-cli`
- `contract_version`
- one `pages[]` entry per page in page plan
- `pages[].layout_contract.canvas`
- `pages[].layout_contract.grid.regions`
- `pages[].layout_contract.placements`
- `pages[].layout_contract.space_audit`
- one `page_title` textbox placement w/ non-empty title text per page
- slicer placements in top-right `filters` region or justified filter rail
- no bare single-value `cardVisual` occupying largest/dominant hero region
  unless design marks it composite KPI treatment w/ context + rationale
- no unresolved placeholders, ellipses, or prose-only wireframes

Block missing any item → stop, revise design contract before asking approval or
invoking `authoring` mode.

## Locked Report Spec Output

After Rounds 0-4, one file in cwd: `./_brief/report-spec.md` = single source
of truth for approval + handoff. Two layers:

1. **Markdown sections** — approval + readable context (sign-off granularity).
2. Fenced `yaml` block = exact `Design Brief:` from `design` mode — canonical
   contract `authoring` mode consumes.

Prose ≠ YAML → fix before building; never make authoring agent choose.

Runtime session/scratch folder (e.g. harness `session-state` path) → optional
copy for visibility; handoff stays `./_brief/report-spec.md` unless every later
authoring step carries alternate absolute path explicitly.

### `report-spec.md` template

````markdown
# Report Spec

## Report identity
- Report name:
- Semantic model:
- Audience:
- Primary purpose:
- Delivery target:

## Semantic model binding
<!-- The persisted binding contract consumed by the authoring mode. -->
- Entry mode:          <Local Model | Live Connected Model>
- Workspace name:      <Live Connected Model only>
- Workspace ID:        <Live Connected Model only>
- Model name:
- Model ID:            <Live Connected Model only>
- connectionString:    <Live Connected Model: assembled byConnection string — Data Source=…;Initial Catalog=…;Integrated Security=ClaimsToken;semanticModelId=… | Local Model: byPath ../<Project>.SemanticModel>

## User decisions and constraints
- Scope:
- Page count:
- Interactivity: <navigation model (page navigator | buttons | bookmark navigator); button actions; drillthrough targets; bookmarks; slicers>
- Design direction:
- Publishing:
- Tooling:
- Model edit permissions:
- Accessibility:
- Data caveats:

## Narrative
- Core story:
- Audience promise:
- Key questions answered:

## Design identity (from the `design` mode Step 1)
- Tone: <named entry from tone-catalog, e.g. "Editorial Newsroom">
- Signature: <one defining move, e.g. "tabular numerals + display serif headlines">
- Brownfield delta (if applicable): <current_tone → target_tone>

## Page plan (archetypes from the `design` mode Step 3)
1. Page name
   - Archetype:                      <Executive Summary | Analytical Canvas | …>
   - Layout variant (A/B/C):         <plus one-sentence variant_rationale>
   - Purpose:
   - Visuals:
   - Fields/measures:
   - Slicers/interactions:

## Design system summary
- Theme name + base palette (1–2 lines):
- Color semantics (which measure → which color, 1–2 lines):
- Typography pairing (display + body):
- Layout pattern (grid + gutter + density):
- Accessibility commitments:

## Model requirements
- Existing measures:
- New measures:
- New calculated columns:
- Relationship/sort requirements:

## Canonical design contract

Paste the exact fenced `yaml` block produced by the `design` mode here. On the
sufficient-input fast path, construct it from the focused canonical
`design/design-brief.md` contract instead. Do not improvise the schema from
memory or replace its mechanical `layout_contract` with a freeform ASCII
wireframe.

The YAML block is authoritative for implementation. the `authoring` mode
must implement this block; surrounding prose is context and conflict detection.

## Implementation notes

- Model changes:
- PBIR/report authoring:
- Validation:
- Desktop screenshot verification:
- Publishing boundary:
- Risks:
````

### Required acceptance checks before approval

Before approval question, verify all; any fail → fix `report-spec.md` +
embedded `Design Brief:` first.

- Every §Design Contract Gate item present.
- Block begins w/ `Design Brief:`.
- Every Markdown page has matching `pages[]` entry.
- Every `layout_contract.space_audit` has empty `unplaced_regions` + explicit
  empty-space/balance rationale.
- No data visual starts under slicer/header-band region.
- YAML has no ellipses (`...`), unresolved placeholders, or pages/visuals
  promised in Markdown but omitted.

## Approval Gate

After writing `report-spec.md`, ask exactly one approval question:

> Approve this report spec so I can start building?

Recommended choices:

1. Approve — start building
2. Revise audience/purpose
3. Revise scope/page plan
4. Revise design/delivery

Don't enter authoring or management modes until user approves.

## Implementation After Approval

User approves → run sequence:

1. Re-read approved canonical report spec (normally `_brief/report-spec.md`,
   or explicitly carried alternate absolute path); extract embedded
   `Design Brief:` YAML block. Before authoring verify: `generated_by:
   powerbi-report-cli`, `contract_version`, one populated `layout_contract` +
   `space_audit` per page. Greenfield: verify canvas FHD (`1920 x 1080`) unless
   user chose other size, and largest/dominant region ≠ bare single-value
   `cardVisual`.
2. Mark first implementation todo in progress.
3. Connect to semantic model.
4. Create/update required measures + calculated columns via available
   model-authoring path — semantic-model authoring skill, modeling MCP server,
   or direct TMDL edits — in that preference order.
5. Validate each model change w/ DAX where possible.
6. After calculated-column/measure changes, trigger lightweight recalculation
   supported by chosen tool (e.g., XMLA refresh w/ `refreshType=Calculate`)
   unless full source refresh explicitly required + safe.
7. Export model changes to TMDL.
8. Export writes flat TMDL layout → reorganize into
   `definition/database.tmdl`, `definition/model.tmdl`,
   `definition/relationships.tmdl`, `definition/tables/*.tmdl`.
9. Scaffold or copy PBIP/PBIR report structure.
10. Author PBIR via `authoring` mode guidance.
11. Generate report files.
12. Validate required files + JSON.
13. Open/reload in Power BI Desktop.
14. Screenshot pages.
15. Fix visual, slicer, data-binding, accessibility, layout issues.
16. Publish only if approved delivery target includes publishing.

## Fabric Publish Rules

Publish only when approved delivery target includes publishing. Hand publish
step to `management` mode; never author Fabric REST calls or
`definition.pbir` `byConnection` payloads here. `management` mode =
authoritative Fabric **API publish** `byConnection` schema, LRO polling, theme
upload rules. Binding local PBIP to live Fabric model (full `byConnection` form
used when opening in Desktop) → `authoring` mode.

Planner-level rules when invoking `management` mode:

- Resolve workspace, report, semantic model dynamically; never hardcode IDs.
- Include all PBIR definition parts on create/update; never partial definition.
- Custom theme upload paths match exactly paths referenced in `report.json`.
- `--verbose` for long-running ops; poll LROs to terminal state
  (`Succeeded` / `Failed`).
- Clean up temp publish scripts/payload files after op completes.

## Validation Standards

Report not complete until:

- Required PBIP/PBIR files exist.
- All JSON parses.
- `definition.pbir` points to expected semantic model.
- Pages + visuals generated in expected counts.
- Power BI Desktop opens `.pbip`.
- Desktop reload succeeds.
- Screenshot capture succeeds for at least cover + any newly authored pages.
- If published, Fabric LRO returns `Succeeded`.

## Anti-Patterns and Pitfalls

- Generated PBIR safer than hand-editing individual visual JSON files.
- Persist model changes before Desktop reload.
- DAX filter direction can break dimension aggregations from fact-side flags.
- High-cardinality slicers need search or prefix filtering.
- Desktop validation catches issues JSON validation can't.
- Fabric publishing sensitive to `byConnection` schema + theme paths.

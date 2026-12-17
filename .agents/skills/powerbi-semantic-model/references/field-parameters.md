# Field Parameters Reference

**Field parameter** = dynamic field selector: one slicer switches column/measure a visual uses → one visual, many views ("view by Product / Region / Customer", metric selector, "dynamic view" chart). Covers **model-side object** only: field-parameter calculated table; create/edit/rename/delete fully in model, report-independent.

> **Scope.** Calculated table = whole job, self-contained model work. Matching report slicer + target visual = separate report (PBIR) work, out of scope.

## Contents

- [TMDL authoring](#tmdl-authoring)
- [Workflow: Create a field parameter](#workflow-create-a-field-parameter)
- [Workflow: Edit a field parameter](#workflow-edit-a-field-parameter)
- [Workflow: Rename or delete a field parameter](#workflow-rename-or-delete-a-field-parameter)
- [Common scenarios](#common-scenarios)
- [Must / Prefer / Avoid](#must--prefer--avoid)
- [Troubleshooting](#troubleshooting)
- [Examples](#examples)

---

## TMDL authoring

Authoring/inspecting as TMDL → load **Field parameter calculated tables** section of `tmdl-guidelines.md`: single source of truth for three-column shape, metadata, tuple expression, escaping.

### Recognition

Table **is** field parameter iff one column has `extendedProperty ParameterMetadata` w/ JSON `"kind": 2`. Read TMDL (or query model) to detect existing one before creating duplicate.

## Workflow: Create a field parameter

**When this applies:** user asks for metric selector / "view by" / dynamic-view table, or explicitly a field parameter, and none matching exists.

Steps:

1. **Recognize & scope** - confirm field-parameter table request. Build table here; slicer + visual = separate report work.
2. **Discover** - per [Recognition](#recognition), list tables + check for fitting parameter (`ParameterMetadata` `"kind": 2`). Fits → [Edit a field parameter](#workflow-edit-a-field-parameter), no duplicate.
3. **Gather fields** - ordered columns/measures + slicer labels. Ambiguous → STOP, use `ask_user`.
4. **Build** per skill's **Tool Selection Priority**:
   - **Tier 1 (MCP, preferred)** - `CreateFieldParameter` op of `table_operations`; follow tool definition for request shape.
   - **Tier 2 (no MCP)** - hand-author TMDL. Load `tmdl-guidelines.md` + (PBIP) `pbip.md`; Fabric workspace source → `getDefinition` -> edit -> `updateDefinition` per `semantic-model-rest-api.md`.
5. **Save & validate** - per skill's **Saving Changes** + **Validation Checklist**. Confirm visible label column (slicer binds to it), hidden `Fields`/`Order` columns, `ParameterMetadata` all present.

---

## Workflow: Edit a field parameter

**When this applies:** user asks to add/remove/reorder/relabel fields of existing parameter.

> **No dedicated update operation.** MCP has **no** `UpdateFieldParameter`. Field set lives only in calculated partition tuple expression → edit = **partition rewrite**. Three columns, visibility, sort-by, group-by, `ParameterMetadata` independent of field set; must stay intact.

Steps:

1. **Locate the parameter** - per [Recognition](#recognition), table w/ `ParameterMetadata` `"kind": 2`. Named table not a field parameter → STOP + report.
2. **Compute the full new set** - **full replacement**, not merge: complete new ordered list (omitted = removed). Re-derive `order` zero-based, dense, from new order.
3. **Rewrite the partition** per skill's **Tool Selection Priority**:
   - **Tier 1 (MCP, preferred)** - `Update` op of `partition_operations` → replace calculated partition expression w/ complete new tuple set; follow tool definition for request shape.
   - **Tier 2 (no MCP)** - rewrite partition `source` in TMDL; three columns + `ParameterMetadata` untouched.
4. **Save & validate** - per skill's **Saving Changes** + **Validation Checklist**. Confirm columns + `ParameterMetadata` unchanged, new tuples materialize.

---

## Workflow: Rename or delete a field parameter

**When this applies:** rename table or slicer label, or delete parameter.

Steps:

1. **Locate the parameter** - per [Recognition](#recognition).
2. **Apply the change** (field set **not** touched):
   - **Rename the table** - `table_operations`, `Operation: "Rename"` (Tier 1), or rename `table` in TMDL (Tier 2).
   - **Rename the slicer label** - rename visible label column w/ `column_operations` (Tier 1), or visible `column` in TMDL (Tier 2).
   - **Delete** - `table_operations`, `Operation: "Delete"` (Tier 1), or remove table's TMDL file (Tier 2).
3. **Save & validate** - per skill's **Saving Changes** + **Validation Checklist**. Rename changes binding target → report slicers bound to old name need repointing report-side.

---

## Common scenarios

| Scenario | Approach |
| --- | --- |
| Create a "view by Product / Region / Customer" selector | [Create a field parameter](#workflow-create-a-field-parameter): one parameter over dimension columns. |
| Create a metric selector (Sales / Profit / Margin) | [Create a field parameter](#workflow-create-a-field-parameter): one parameter over measures. |
| Add a field to an existing parameter | [Edit a field parameter](#workflow-edit-a-field-parameter): rewrite partition w/ **full** new ordered set. |
| Reorder the slicer options | [Edit a field parameter](#workflow-edit-a-field-parameter): re-derive zero-based `order` from new order. |
| Delete an obsolete field parameter | [Rename or delete a field parameter](#workflow-rename-or-delete-a-field-parameter): `table_operations` Delete (Tier 1) or remove TMDL file (Tier 2). |

---

## Must / Prefer / Avoid

### MUST

- Keep three-column `[Value1]`/`[Value2]`/`[Value3]` shape + `ParameterMetadata` `"kind": 2` extended prop, else Desktop won't recognize field parameter.
- Dense zero-based `order` matching field order.
- Escape labels, table names, object names in tuple DAX.
- Edits = **full replacement** of field set, not merge.

### PREFER

- Creating → Tier 1 `table_operations` `CreateFieldParameter` over hand-editing TMDL (generates shape, metadata, escaping).
- Editing → rewrite calculated partition source w/ `partition_operations` (complete new `{ ... }` set) over hand-diffing tuples; preserve columns + `ParameterMetadata`.

### AVOID

- Editing only partition DAX, leaving `ParameterMetadata`, sort-by, group-by out of sync (Tier 2 hand-edits).
- Silently building static `SWITCH`-based table when field parameter requested.

---

## Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| Desktop shows the table but not as a field parameter | `ParameterMetadata` `"kind": 2` extended prop missing/malformed on `Fields` column. Re-create via Tier 1 or restore prop. |
| Slicer options appear in the wrong order | `order` not dense/zero-based, or `sortByColumn` on label/fields columns not → `Order` column. |
| A tuple fails to parse / DAX error | Unescaped label/table/object name. Apply field parameter TMDL escaping rules in `tmdl-guidelines.md`. |
| Edit dropped fields that should stay | Full replacement → new `Expression` must list **every** field to keep, not only added one. |
| `UpdateFieldParameter` not recognized | No such op. Edit via `partition_operations` (Tier 1) or TMDL (Tier 2) per [Edit a field parameter](#workflow-edit-a-field-parameter). |
| Report slicer broke after rename | Rename changes binding target; repoint slicer to new name report-side. |

---

## Examples

### Create a field parameter (Tier 1, MCP)

Prompt: *"Create a field parameter 'Slice by' that switches between Product Name
and Revenue."*

`CreateFieldParameter` op of `table_operations`; describe ordered fields + display labels via current tool schema.

### Reorder / add / remove fields (Tier 1, MCP)

Prompt: *"Add Category first, then keep Product Name and Revenue."* No `UpdateFieldParameter` → `Update` op of `partition_operations`, rewrite calculated partition w/ **complete** new ordered set. Omitted = removed; order re-derived zero-based. Follow current tool schema, not cached payload.

Three columns, sort-by, group-by, `ParameterMetadata` unaffected by rewrite → don't touch. Visible `Slice by` column = slicer binding target.

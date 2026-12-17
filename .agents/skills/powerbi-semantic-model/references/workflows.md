# Semantic Model Workflows

Detailed steps for each workflow in the `powerbi-semantic-model` skill. Tool selection, connecting, saving, validation and guardrails remain in [SKILL.md](../SKILL.md).

## Workflow: Create new Semantic Model

**When:** new model from scratch.

1. **Requirements** - interview user → shared view of purpose, source connection + schemas, key entities/facts. **No source info → STOP, `ask_user`. Never guess/fabricate.**
2. **Storage mode** - OneLake → **Direct Lake**; else **Import**. **DirectQuery** only if user explicitly asks.
3. **Star schema** - facts, dimensions, keys.
   - Fact has date(s) → separate date dimension + relationship. Unless requested otherwise: PowerQuery/M partition, not DAX calculated table.
4. **Guidelines** - **MANDATORY: load [modeling-guidelines.md](./modeling-guidelines.md) before building any object** (Tier 1 MCP too); + [direct-lake-guidelines.md](./direct-lake-guidelines.md) if Direct Lake. Never build from memory.
5. **Build** - per [§Tools](../SKILL.md#tool-selection-priority): **prefer MCP for whole model; else TMDL edit.** Empty database (compatibility level 1702+), then per table [Modify](#workflow-modify-an-existing-model) order (partitions → columns → relationships → measures).
   - **Import / DirectQuery** - M parameters (`Server`, `Database`, ...) used in partition M; correct `dataType` + `sourceColumn`.
   - **Direct Lake** - shared named expression via `AzureStorage.DataLake`; `EntityPartitionSource`, `directLake` mode, mapped to lakehouse columns.

   > **One pass, deploy once.** All tables, columns, relationships, measures before deploy; no partial deploy + redeploy. MCP: keep model in session end to end.
6. **Deploy/save** - Fabric workspace → [Deploy](#workflow-deploy-to-fabric); else [Export](#workflow-export-to-pbip). See [§Saving](../SKILL.md#saving-changes-to-a-semantic-model). Deploy via build path.
7. **Validate** - [§Validation](../SKILL.md#validation-checklist).

---

## Workflow: Discover Semantic Model Metadata

**When:** inspect tables, columns, measures, relationships, hierarchies, partitions, roles, storage internals. Also inventory step for [Modify](#workflow-modify-an-existing-model), [Analyze Best Practices](#workflow-analyze-best-practices), [AI Readiness](#workflow-semantic-model-ai-readiness).

Method (highest first):

1. **`powerbi-modeling-mcp` TOM (List / Get)** - default when registered + connected **with Write access**. Structured, in sync w/ pending edits → preferred while authoring.

2. **DAX `INFO.VIEW` functions** - `INFO.VIEW.*` rowsets. **MANDATORY: before writing or running ANY `INFO`-function DAX, you MUST load [metadata-discovery.md](./metadata-discovery.md) first**. Do NOT compose `INFO` queries from memory. **Prioritize if:**
   - **No Write permission**: MCP List / Get need Write; **Build** access → `INFO.VIEW` via `dax_query_operations`.
   - **`powerbi-modeling-mcp` unavailable**: Tier 2 → `getDefinition` + inspect `.tmdl`.

Start narrow: scope-estimation + `INFO.VIEW.*` first, then filter to task objects ([metadata-discovery.md](./metadata-discovery.md)).

---

## Workflow: Modify an Existing Model

**When:** add/edit/remove measures, tables, columns, relationships; DAX; UDF refactor; direct TMDL edit.

1. **Connect & discover** - [§Connecting](../SKILL.md#connecting-to-a-semantic-model) + [Discover](#workflow-discover-semantic-model-metadata): tables, relationships, measures, storage mode (sets guidelines).
2. **Guidelines** - [modeling-guidelines.md](./modeling-guidelines.md) always; [direct-lake-guidelines.md](./direct-lake-guidelines.md) if Direct Lake; [tmdl-guidelines.md](./tmdl-guidelines.md) for direct TMDL; [dax-guidelines.md](./dax-guidelines.md) for any DAX (incl. UDFs).
3. **Plan** - exact adds/edits/removes; check name conflicts + duplicates.
4. **Execute** in order:
   - **Tables** - partitions → columns → relationships → measures.
   - **Relationships** - key columns exist both sides, matching data types;
   - **Measures** - referenced columns/tables exist;
5. **Save & validate** - [§Saving](../SKILL.md#saving-changes-to-a-semantic-model) + [§Validation](../SKILL.md#validation-checklist).

---

## Workflow: Author a Field Parameter

**When:** create/edit/reorder/rename/delete field parameter. Model-side calculated table only; report slicer + visual out of scope.

Load + follow [field-parameters.md](./field-parameters.md).

1. **Connect & discover** - [§Connecting](../SKILL.md#connecting-to-a-semantic-model). Detect existing one (column w/ `ParameterMetadata` `"kind": 2`) before creating duplicate.
2. **Route** in [field-parameters.md](./field-parameters.md):
   - **Create** → [Workflow: Create a field parameter](./field-parameters.md#workflow-create-a-field-parameter) (`table_operations` `CreateFieldParameter`, Tier 1).
   - **Edit** (add/remove/reorder/relabel) → [Workflow: Edit a field parameter](./field-parameters.md#workflow-edit-a-field-parameter) (partition rewrite via `partition_operations`; **no** `UpdateFieldParameter`).
   - **Rename/delete** → [Workflow: Rename or delete a field parameter](./field-parameters.md#workflow-rename-or-delete-a-field-parameter).
3. **Save & validate** - [§Saving](../SKILL.md#saving-changes-to-a-semantic-model) + [§Validation](../SKILL.md#validation-checklist). 3 columns + `ParameterMetadata` `"kind": 2` intact → Desktop recognizes it.

---

## Workflow: Optimize DAX Performance

**When:** slow DAX queries/measures, optimize calcs.

> **Hard requirement:** trace-capable client (MCP preferred)

Load + follow [dax-perf-decision-guide.md](./dax-perf-decision-guide.md) first; [dax-perf-patterns.md](./dax-perf-patterns.md) only when applying candidates. Framework: effort tiers; trace diagnostics → bottlenecks; pattern catalog to test + validate.

---

## Workflow: Analyze Best Practices

**When:** review/audit model vs best practices.

1. **Connect & inventory** - [§Connecting](../SKILL.md#connecting-to-a-semantic-model) + [Discover](#workflow-discover-semantic-model-metadata): all tables, columns, relationships, measures, storage mode.
2. **Guidelines** - [modeling-guidelines.md](./modeling-guidelines.md) always; [direct-lake-guidelines.md](./direct-lake-guidelines.md) if Direct Lake; [naming-conventions.md](./naming-conventions.md) for naming; [dax-guidelines.md](./dax-guidelines.md) for DAX.
3. **Evaluate** - star schema, naming, cardinality + cross-filter, explicit measures w/ `formatString`, data types + `sourceColumn`, hidden FKs, calc column vs measure, Direct Lake constraints, etc.
4. **Present findings** by severity (critical/recommended/optional): rule violated + fix. Wait for user approval.
5. **Apply approved fixes** via [Modify](#workflow-modify-an-existing-model).
6. **Save & validate** - [§Saving](../SKILL.md#saving-changes-to-a-semantic-model) + [§Validation](../SKILL.md#validation-checklist).

---

## Workflow: Semantic Model AI Readiness

**When:** prep for Fabric Copilot, Power BI Data Agent, conversational BI. Triggers: "Copilot readiness", "AI readiness", "Prep for AI", "prepare model for Copilot".

Load [semantic-model-ai-readiness.md](./semantic-model-ai-readiness.md) first.

1. **Scope & context** - `ask_user`: consumption mode (reports only / conversational BI / both) + model stability (*When to Apply*). Collect business context (process, key metrics, common NL questions, vocabulary). Never invent.
2. **Connect & inventory** - [§Connecting](../SKILL.md#connecting-to-a-semantic-model); contents + source (PBIP / Fabric workspace / Desktop-only).
3. **Evaluate & route** - [Readiness Checklist](./semantic-model-ai-readiness.md#readiness-checklist) in order; classify each gap per [Supported Editing Routes](./semantic-model-ai-readiness.md#supported-editing-routes) (agent-editable TOM metadata vs AI artifacts user sets in Power BI "Prep data for AI" UI).
4. **Present findings** by severity, tagged agent-applicable vs user-action-required. Wait for approval.
5. **Apply approved** - TOM fixes via [Modify](#workflow-modify-an-existing-model); AI instructions, AI Data Schema, Verified Answers → user configures in Power BI "Prep data for AI" UI; offer suggestions (readiness ref) only if user agrees; Desktop-only PBIX → instruct user.
6. **Save, validate, live test** - [§Saving](../SKILL.md#saving-changes-to-a-semantic-model) + [§Validation](../SKILL.md#validation-checklist); advise user to test representative NL prompts in Copilot / Data Agent + iterate.

---

## Workflow: Export to PBIP

**When:** export/save to PBIP folder, or no Fabric workspace to deploy to (e.g. after in-memory build).

> **Key fact:** export yields TMDL only, NOT PBIP scaffold (Report folder, `definition.pbism`, `definition.pbir`, `.pbip`). Scaffold first, else Desktop can't open it.

Load + follow [pbip.md](./pbip.md).

1. **Target** - `ask_user`: folder path + model name. Folder only → model folder name = database name.
2. **Scaffold** - per [pbip.md](./pbip.md): `<Name>.SemanticModel/` (`definition/` + `definition.pbism`), `<Name>.Report/` (`definition/` + `definition.pbir` w/ `byPath`), `<Name>.pbip`. Create missing.
3. **Export TMDL** → `<Name>.SemanticModel/definition/`, per [§Tools](../SKILL.md#tool-selection-priority):
   - **Tier 1 (MCP)** - MCP export/save on live model.
   - **Tier 2 (Fabric, no MCP)** - `getDefinition` ([semantic-model-rest-api.md](./semantic-model-rest-api.md)) → write parts.
   - **TMDL already on disk** - copy/move into `definition/`.
4. **Validate** - `definition/` has ≥ `model.tmdl` + table `.tmdl`; `definition.pbism`, `<Name>.Report/definition.pbir` (`byPath` → `../<Name>.SemanticModel`), `<Name>.pbip` exist + cross-reference correctly.

---

## Workflow: Deploy to Fabric

**When:** deploy/publish to Fabric workspace.

> **Hard rule — OVERRIDES [§Tools](../SKILL.md#tool-selection-priority).** Never default to MCP because available. Path set by **model source**, not connected tools. PBIP/TMDL on disk → **MUST** use Fabric REST API, even w/ active MCP session.

Decision tree (top-down, first match wins, exactly one):

1. **PBIP / TMDL files on disk?**
   → **YES — Fabric REST API**: `az rest` `createItemWithDefinition` (new) / `updateDefinition` (existing). Load [semantic-model-rest-api.md](./semantic-model-rest-api.md).
   - Why: more reliable, faster, no needless MCP load-then-push.
   - **Do NOT** open PBIP in MCP then deploy via MCP (explicit anti-pattern).
2. **Model live in MCP session** (e.g. built in-memory / edited via MCP) **w/o PBIP/TMDL files?**
   → MCP deploy w/ target workspace + model name.
3. **Live in Desktop, no PBIP?**
   → MCP Deploy if connected to Desktop; no MCP → user saves as PBIP, restart at step 1.

Verify: list workspace `SemanticModel` items.

> **Deploy exactly once; NOT idempotent.** Retry → *second* same-named model → later deploys fail w/ `There are multiple datasets named '<name>'`. On that error do NOT retry blindly: list workspace semantic models, show the same-named duplicates to the user and **stop**; delete only the ones the user explicitly approves, then deploy once from clean state. Same name may already exist → check first + ask user how to proceed before the single deploy. Never delete a model without explicit approval.

---

## Workflow: Refresh Semantic Model

**When:** refresh model data.

Live model only (Desktop or Fabric Service); local TMDL → deploy first.

Per [§Tools](../SKILL.md#tool-selection-priority):

- **Power BI Desktop**: Tier 1 (MCP Refresh) only.
- **Fabric Service**: Tier 1 (MCP Refresh) or fallback Power BI Enhanced Refresh API ([semantic-model-rest-api.md](./semantic-model-rest-api.md)).

Credential error → **stop immediately**; user configures data source connections manually in Power BI Service. Never retry or work around credential errors programmatically.

---

## Workflow: Manage Semantic Model in Fabric

**When:** data sources, parameters, permissions in Fabric Service.

> **Hard rule — OVERRIDES [§Tools](../SKILL.md#tool-selection-priority).** No default to MCP (Tier 1); prefer `az rest` + REST APIs.

### Data Sources & Parameters

Get/update via Power BI REST: [semantic-model-rest-api.md](./semantic-model-rest-api.md#data-sources--parameters-power-bi-datasets-api).

### Permissions

List/grant/update dataset user permissions via Power BI REST: [semantic-model-rest-api.md](./semantic-model-rest-api.md#permissions-power-bi-datasets-api).

### Connection Binding

Load + follow [connection-binding.md](./connection-binding.md) (prereqs, `bindConnection`, discover → match → bind → validate, `connectivityType` values, unbind, troubleshooting).

Key rules:

- Fabric **Bind Semantic Model Connection** REST API (supersedes legacy Power BI `BindToGateway`).
- **One bind request per data source reference**; no bulk.
- `List Item Connections` → match `connectionDetails` vs `List Connections` → target `id`. No match → create connection first.
- Validate: re-list item connections + refresh.

---

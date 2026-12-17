---
name: powerbi-semantic-model
description: "Use when managing Power BI semantic models, including tables, columns, measures, relationships, field parameters, DAX, Import, DirectQuery and Direct Lake designs, sources, connections, permissions, refresh, and deployment. Load this skill before acting on a semantic model, unless it is part of publishing a PBIP project, which powerbi-report-cli owns. For visuals use powerbi-report-cli."
---

> **CRITICAL NOTES**
> 1. Workspace (incl. ID) from name: list all workspaces → JMESPath filter.
> 2. Item (incl. ID) from workspace ID + type + name: list all items of type in workspace → JMESPath filter.
> 3. Always apply [Tool selection priority](#tool-selection-priority). MCP available + connected → no default to TMDL edits or `az rest`.

# Power BI Semantic Model Authoring — CLI Skill

## Workflow Selector

| User wants                                         | Workflow                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| New model from scratch                             | [Create](references/workflows.md#workflow-create-new-semantic-model)                                        |
| Inspect metadata (tables, columns, measures, rels) | [Discover](references/workflows.md#workflow-discover-semantic-model-metadata)                               |
| Add/edit objects                                   | [Modify](references/workflows.md#workflow-modify-an-existing-model)                                         |
| Write/refactor DAX                                 | [Modify](references/workflows.md#workflow-modify-an-existing-model)                                         |
| Create/edit field parameter                        | [Field Parameter](references/workflows.md#workflow-author-a-field-parameter)                                |
| DAX perf                                           | [Optimize DAX](references/workflows.md#workflow-optimize-dax-performance)                                   |
| Best-practice review                               | [Analyze](references/workflows.md#workflow-analyze-best-practices)                                          |
| AI prep (Copilot / Data Agents)                    | [AI Readiness](references/workflows.md#workflow-semantic-model-ai-readiness)                                |
| Deploy to Fabric workspace                         | [Deploy](references/workflows.md#workflow-deploy-to-fabric)                                                 |
| Refresh                                            | [Refresh](references/workflows.md#workflow-refresh-semantic-model)                                          |
| Data sources, parameters, permissions              | [Manage in Fabric](references/workflows.md#workflow-manage-semantic-model-in-fabric)                        |
| Bind/unbind Fabric connection                      | [Bind](references/workflows.md#connection-binding)                                |
| Export / Get definition as PBIP                    | [Export](references/workflows.md#workflow-export-to-pbip)                                                   |

## Table of Contents

Load on demand per step; never all at once.

| Topic                            | Reference                                                                          | Load when                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Modeling                         | [modeling-guidelines.md](./references/modeling-guidelines.md)                      | Before creating/editing any model                                                           |
| Naming                           | [naming-conventions.md](./references/naming-conventions.md)                        | (Re)naming tables, columns, measures                                                        |
| Direct Lake                      | [direct-lake-guidelines.md](./references/direct-lake-guidelines.md)                | Model on OneLake                                                                            |
| TMDL                             | [tmdl-guidelines.md](./references/tmdl-guidelines.md)                              | Before generating/editing TMDL                                                              |
| PBIP                             | [pbip.md](./references/pbip.md)                                                    | PBIP folders                                                                                |
| DAX                              | [dax-guidelines.md](./references/dax-guidelines.md)                                | Writing/reviewing DAX                                                                       |
| Field Parameters                 | [field-parameters.md](./references/field-parameters.md)                            | Field-parameter table (metric selector, dynamic view)                                       |
| Metadata via DAX INFO            | [metadata-discovery.md](./references/metadata-discovery.md)                        | Discovery via DAX INFO functions ([Discover](references/workflows.md#workflow-discover-semantic-model-metadata))   |
| DAX Perf Decision Guide          | [dax-perf-decision-guide.md](./references/dax-perf-decision-guide.md)              | Start of any DAX optimization                                                               |
| DAX Perf Patterns                | [dax-perf-patterns.md](./references/dax-perf-patterns.md)                          | After decision guide picks candidates                                                       |
| AI Readiness                     | [semantic-model-ai-readiness.md](./references/semantic-model-ai-readiness.md)      | Copilot / Data Agents prep                                                                  |
| REST API                         | [semantic-model-rest-api.md](./references/semantic-model-rest-api.md)              | `az rest`: TMDL CRUD, refresh, parameters, permissions, properties                          |
| Connection Binding               | [connection-binding.md](./references/connection-binding.md)                        | Bind/unbind ↔ Fabric connection (gateway, cloud, VNet, automatic, none)                     |
| Finding Workspaces/Items         | [factory-ops § Service Operations](../powerbi-factory-ops/SKILL.md#workflow-service-operations) | Resolve workspace/item IDs                                                                  |
| Fabric Control-Plane API         | [REST API § API Rules](./references/semantic-model-rest-api.md#api-rules)   | `az rest` patterns, LRO, pagination                                                         |
| Authentication                   | [prerequisites.md § 3](../powerbi-factory-ops/references/prerequisites.md#3-authentication)                 | `az login`                                                                                  |
| Token Acquisition | [REST API § Authentication & API Audiences](./references/semantic-model-rest-api.md#authentication--api-audiences) | Wrong audience = 401; read before any auth issue |
| Control-Plane REST | [report-cli § LRO](../powerbi-report-cli/references/management-part-02.md#long-running-operations-lro) | LRO polling; pagination = `continuationToken` |
| Definition Envelope              | [REST API § TMDL File Structure](./references/semantic-model-rest-api.md#tmdl-file-structure)    | TMDL definition payloads                                                                    |
| Examples                         | [Examples](references/examples.md)                                                              | End-to-end walkthroughs |

---

## Tool Selection Priority

Highest first:

1. **Tier 1 — `powerbi-modeling-mcp` registered** → MCP for all authoring (new/edit), any source: Desktop, Fabric workspace, local PBIP. Most reliable; live effect, no TMDL desync.

   **Important:** dynamic tool search available (e.g. `tool_search_tool_regex`) → search MCP server `powerbi-modeling-mcp`.

   **Covers writes AND reads.**
   - Inspect/verify → MCP List / Get.
   - **Anti-pattern:** opening/`view`/`glob`/reading `*.tmdl` while MCP connected; MCP model = truth, disk TMDL stale. Sole exception: user explicitly asks to work w/ TMDL files.

2. **Tier 2 — no MCP + PBIP or Fabric workspace** → edit TMDL directly. Load [tmdl-guidelines.md](./references/tmdl-guidelines.md) + [pbip.md](./references/pbip.md). Fabric → round-trip via `az rest` ([semantic-model-rest-api.md](./references/semantic-model-rest-api.md)): `getDefinition` → edit → `updateDefinition`.

**Fallback — neither (e.g. Desktop, no PBIP, no MCP)** → STOP; cannot author. Tell user: (a) install + register `powerbi-modeling-mcp`, or (b) save PBIX as PBIP; then restart.

> **Workflows below are tool-agnostic** (intent only); tool chosen here. Always highest tier available; never mix tools when higher works. Some workflows OVERRIDE this; check workflow's own tool rules before defaulting to Tier 1.

### Connecting to a Semantic Model

Per [§Tools](#tool-selection-priority):

- **Power BI Desktop**: find running instance → connect to local model.
- **Fabric workspace**: per [Finding Workspaces and Items](../powerbi-factory-ops/SKILL.md#workflow-service-operations) (list + filter by name): workspace ID by name, then `SemanticModel` ID by name → connect live or export TMDL.
- **PBIP project**: connect to `[Name].SemanticModel/definition`; [pbip.md](./references/pbip.md) for layout; load only `[Name].SemanticModel/definition` (TMDL).

### Saving Changes to a Semantic Model

Per location + tier ([§Tools](#tool-selection-priority)):

**Live connection (Tier 1 - MCP against Desktop or Fabric workspace):**

- Applied per op; no save.
- **PBIP (live via MCP)**: serialize to `[Name].SemanticModel/definition` at session end; no PBIP folder → [Export](references/workflows.md#workflow-export-to-pbip) first.

**Local TMDL editing (Tier 2 - direct file edits or `az rest` round-trip):**

- **PBIP**: already on disk; no save.
- **Fabric workspace**: re-deploy local TMDL (`updateDefinition`, [semantic-model-rest-api.md](./references/semantic-model-rest-api.md)).

---

## Workflows

Detailed steps for every workflow live in [references/workflows.md](references/workflows.md). The selector above links to each one.

## Examples

End-to-end walkthroughs live in [references/examples.md](references/examples.md): modify measures, build from a lakehouse, and bind a connection.

## Validation Checklist

After any create/modify:

**Always (works with PBIP, Desktop, and Fabric Service):**

1. **Check the PBIP structure** - PBIP source → folders + files correct ([pbip.md](./references/pbip.md)).
2. **Verify against modeling guidelines** - every change vs [modeling-guidelines.md](./references/modeling-guidelines.md) (+ [direct-lake-guidelines.md](./references/direct-lake-guidelines.md) if Direct Lake).

**Only when connected to an Analysis Services database (Power BI Desktop or Fabric Service):**

3. **Test new measures** - simple DAX query per new measure (e.g. `EVALUATE { [Measure Name] }`). Skip for local TMDL/PBIP only.
4. **Test table refresh** - new tables → refresh to verify partitions, source expressions, column mappings. Failure usually = wrong `sourceColumn`, invalid M, or bad Direct Lake entity refs. Skip for local TMDL/PBIP only.

Any failure → fix + re-run.

---

## Must/Prefer/Avoid

### MUST

- **Know source schema first** - source tables, columns, data types before design/modify.
- **Follow modeling guidelines** - load [modeling-guidelines.md](./references/modeling-guidelines.md) before creating/editing any model; star schema, naming, column/measure rules
- **Follow [§Tools](#tool-selection-priority)** - highest tier available; never mix tiers when higher works

### PREFER

- **Star schema over snowflake/flat** - denormalized dimensions, single-column keys
- **Match existing model patterns** - naming + structure; don't impose new ones
- **TMDL over TMSL** - text, diff-friendly, preferred for Fabric
- **Validate after changes** - [Discover](references/workflows.md#workflow-discover-semantic-model-metadata) to confirm objects landed.

### AVOID

- **Hardcoded workspace/item IDs** - resolve via API
- **Reading TMDL files when MCP is connected** - `view`/`glob` on `*.tmdl` during live Tier 1 session = anti-pattern ([§Tools](#tool-selection-priority)).
- **Hand-authoring TMDL files when MCP is registered** - `create`/`edit`/file-write scaffolding of `model.tmdl`, `database.tmdl`, `relationships.tmdl`, `tables/*.tmdl` = Tier 1 anti-pattern, new models too. Build + export via MCP.

### DENY

- **Manage RLS/OLS role membership** - never propose REST calls, `az rest` URLs, MCP ops, or TMDL changes adding/removing users or groups in a security role. Refuse as out-of-scope; redirect user to Power BI portal.

---

## TROUBLESHOOTING

| Symptom                              | Fix                                                                                                                   |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| MCP connection failure               | Fall back to TMDL editing (§Tools); tell user.                                                                        |
| TMDL validation errors               | Read error, fix syntax, re-validate; load [tmdl-guidelines.md](./references/tmdl-guidelines.md).                      |
| `403 Forbidden` / `identity None`    | Needs Contributor+ - stop immediately. No retry.                                                                      |
| `401 Unauthorized`                   | Fix `--resource` audience once ([semantic-model-rest-api.md](./references/semantic-model-rest-api.md)). Persists w/ right audience → missing permissions - stop + tell user. No retry-loop. |
| `202 Accepted` but no result         | Poll LRO to completion.                                                                                               |
| Parts missing after updateDefinition | Must send ALL parts - modified + unmodified.                                                                          |
| Refresh credential error             | User configures in Service portal. No retry.                                                                          |
| DAX errors in measures               | Check column/table refs (case-sensitive); referenced objects exist.                                                   |
| Deployment failure                   | Check workspace permissions, compatibility level, Direct Lake expression source refs.                                 |
| Missing data source                  | Verify M parameters / named expressions.                                                                              |

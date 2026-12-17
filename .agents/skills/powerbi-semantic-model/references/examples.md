# Semantic Model Examples

End-to-end walkthroughs for the `powerbi-semantic-model` skill. The workflows are in [workflows.md](workflows.md).

> **Scope note** — `az rest` for discovery only (IDs, Fabric metadata; [factory-ops § Service Operations](../../powerbi-factory-ops/SKILL.md#workflow-service-operations)). Authoring per [§Tools](../SKILL.md#tool-selection-priority): Tier 1 `powerbi-modeling-mcp` if available, else Tier 2 TMDL via `getDefinition` / `updateDefinition`.

### Example 1: Modify an Existing Semantic Model

**Prompt**: "Create base measures for all aggregable columns in the semantic model **Sales** in workspace **Marketing**."

**Agent** → [Modify](workflows.md#workflow-modify-an-existing-model).

1. **IDs** via `az rest`.
2. **Connect** per [§Connecting](../SKILL.md#connecting-to-a-semantic-model) + [§Tools](../SKILL.md#tool-selection-priority): MCP registered → MCP on Fabric model (Tier 1); else Tier 2 (`getDefinition` → edit TMDL).
3. **Inspect & plan** - list tables + columns; aggregable = numeric, not FK, not hidden surrogate ID; pick `SUM` / `AVERAGE` / `MIN` / `MAX` per [modeling-guidelines.md](./modeling-guidelines.md) + [naming-conventions.md](./naming-conventions.md). Load [dax-guidelines.md](./dax-guidelines.md) before DAX.
4. **Add measures** per [Modify](workflows.md#workflow-modify-an-existing-model).
   - **Tier 1 (MCP)**: create tool per measure w/ `expression`, `formatString`, target table. No hand-authored TMDL.
   - **Tier 2 (no MCP)**: edit table `.tmdl` + round-trip via `updateDefinition`.
5. **Save & validate** per [§Saving](../SKILL.md#saving-changes-to-a-semantic-model).

---

### Example 2: Create a New Semantic Model from a Fabric Lakehouse

**Prompt**: "Create a new Power BI semantic model in workspace **Marketing**, using the **SalesLakehouse** in the same workspace as the data source."

**Agent** → [Create](workflows.md#workflow-create-new-semantic-model).

1. **Workspace + lakehouse IDs** via `az rest`.
2. **Lakehouse schema** - tables + columns via Lakehouse OneLake APIs or SQL Endpoint; names + data types drive table/column defs + partition metadata.
3. **Tier** per [§Tools](../SKILL.md#tool-selection-priority): prefer Tier 1 (`powerbi-modeling-mcp`) for full build; Tier 2 (PBIP/TMDL scaffold → deploy) only w/o MCP.
4. **Build** per [Create](workflows.md#workflow-create-new-semantic-model) - OneLake → **Direct Lake** (load [direct-lake-guidelines.md](./direct-lake-guidelines.md) + [modeling-guidelines.md](./modeling-guidelines.md)). Star schema, then:
   - Empty database.
   - One shared named expression for lakehouse connection.
   - Per table: `EntityPartitionSource` (mode `directLake`) → columns mapped to lakehouse → relationships → measures.
5. **Deploy** per [Deploy](workflows.md#workflow-deploy-to-fabric):
6. **Validate** per [§Validation](../SKILL.md#validation-checklist) - model in workspace; initial refresh confirms Direct Lake column mappings.

---

### Example 3: Bind a Semantic Model to a Fabric Connection

**Prompt**: "Bind semantic model **Sales** in workspace **Marketing** to the **sql-prod** connection."

**Agent** → [§Connection Binding](workflows.md#connection-binding). **No MCP** - overrides [§Tools](../SKILL.md#tool-selection-priority); REST-only.

1. **Workspace + model IDs** via `az rest`.
2. **Target connection** - match server name:

   ```bash
   SERVER="sql-prod"
   CONN_ID=$(az rest --method get --resource "https://api.fabric.microsoft.com" \
     --url "https://api.fabric.microsoft.com/v1/connections" \
     --query "value[?connectionDetails.path | contains(@, '$SERVER')] | [0].id" -o tsv)
   ```

   No match → **stop**; user creates one first per [connection-binding.md](./connection-binding.md).
3. **Bind** per [§Connection Binding](workflows.md#connection-binding) + [connection-binding.md](./connection-binding.md) (discover → match → bind → validate):
   - List data source refs (`List Item Connections`).
   - Each ref whose `connectionDetails` matches `$CONN_ID` → Fabric `bindConnection`, **one request per data source reference** (no bulk).
4. **Validate** - re-list item connections; prompt user to refresh per [Refresh](workflows.md#workflow-refresh-semantic-model). Credential errors → stop; user goes to Service portal (TROUBLESHOOTING).

---

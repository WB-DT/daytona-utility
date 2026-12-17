# powerbi-report-cli management mode -- Power BI Report Items in Fabric - Part 4

## Contents

- [Agentic Workflow](#agentic-workflow)
  - [Publishing a local `.pbip`](#publishing-a-local-pbip)
  - [Modifying an existing report in Fabric](#modifying-an-existing-report-in-fabric)
  - [Creating a new report in Fabric](#creating-a-new-report-in-fabric)
- [Troubleshooting](#troubleshooting)


Continuation of `management.md`. Open directly from skill reference index.

## Agentic Workflow

Run-state record: workspace/model/report names + IDs, local
`.pbip`/`.Report`/`.SemanticModel` paths, download path, complete
`.../getDefinition?format=PBIR` URL, active LRO endpoint. Stable IDs/paths/URLs
set once, reused across turns (refresh only a value user explicitly asks to
re-query). LRO endpoint = op-scoped: replace w/ `Location`/op ID from each new
create, `getDefinition`, `updateDefinition`; poll only it; clear at terminal
state; never reuse. Post-`updateDefinition` re-download reuses stored URL;
never rebuild w/o format query.

### Publishing a local `.pbip`

Entry point: local `.pbip` (report + sibling `.SemanticModel`) + user asks to
publish, upload, push, or deploy to Fabric.

Never enter just because local authoring + screenshot review passed. Never
publish/overwrite remote w/o explicit permission in current request; unsure →
keep local. Publish request ≠ overwrite permission; step 8 requires explicit
overwrite confirmation.

**1. Detect that the source is a local `.pbip`.** Any of:

- `<Name>.pbip` in/above working dir.
- `<Name>.Report` w/ sibling `<Name>.SemanticModel`.
- `definition.pbir` uses `byPath` (local/Git), not `byConnection` (API).
- `.pbi/` cache folder.

Not local `.pbip` (e.g. downloaded `.Report` only, `byConnection`
`definition.pbir`) →
[Modifying an existing report in Fabric](#modifying-an-existing-report-in-fabric).

**2. Confirm the target workspace once.** Resolve + store ID by name
(list + filter by name: [factory-ops § Service Operations](../../powerbi-factory-ops/SKILL.md#workflow-service-operations)).
One workspace for model deploy + report — never split. Name in request = lookup
key, not proof; list + resolve **before step 3**. Missing/ambiguous → report +
stop; never defer past semantic-model question.

**3. Prompt the user about the semantic model.** Ask explicitly, never silently
choose; only after step 2 resolved workspace ID:

> "Do you want me to publish the local semantic model to this workspace
> too, or connect this report to an existing semantic model already in
> the workspace?"

**4a. Branch: "Publish the local model".**

- Semantic-model authoring skill in session?
  - **Available** → hand off create/update w/ target workspace ID, local
    `.SemanticModel` path (TMDL source), model display name. Wait for terminal
    success.
  - **Not available** → tell user it's not loaded, local model publish
    impossible; degrade to 4b + re-prompt for workspace model.

**4b. Branch: "Connect to an existing model in the workspace".**

- List workspace semantic models; confirm w/ user; resolve `semanticModelId`
  by name.

**5. Resolve `semanticModelId`.** Report needs concrete ID:

- After 4a: list workspace models, find just-deployed one by name (model skill
  returns no ID).
- After 4b: done.

**6. Verify bindings against the resolved model (universal, both
branches).** Download TMDL, run diff per
**Verify semantic-model bindings after the target model is resolved** in
**MUST** of `management-part-03.md`. Deploy may rename/transform → never skip.
Deployed TMDL = canonical source for first diff; no extra live
table/column/measure listing when TMDL complete + parseable; targeted live
inspection only for unresolved names. Drift → remap via `authoring` mode;
structurally divergent → prompt user before re-authoring.

**7. Rebind `definition.pbir` from `byPath` → `byConnection`.** Via
`authoring` mode set:

```json
"datasetReference": {
  "byConnection": {
    "connectionString": "semanticmodelid=<resolved-id>"
  }
}
```

Fabric API rejects `byPath` → mandatory every local-source publish. Use
API-publish form above. More detail → read `authoring/model-binding.md` only
(not full `authoring.md` or visual references). Step 6 needs broader PBIR
repairs → switch to full authoring workflow then. MUST run before any
`powerbi-report-author pack` (byte-verbatim, no dataset-reference repair).

**8. Decide create-new vs. update-existing for the report.** Default
`displayName` = `.pbip` filename w/o extension (e.g. `SalesDashboard.pbip` →
`"SalesDashboard"`); show user to override.

- List workspace reports, look up `displayName`.
  - **Not found** → create: **Create Report (with Definition)** in
    `management-part-02.md`.
  - **Found** → confirm w/ user: overwrite (`updateDefinition`), different
    name, or cancel. Overwrite → **Update Report Definition** in
    `management-part-02.md`.

**9. Pack and upload.** Branch per step 8. First
**Modern-PBIR preflight before pack** in `management.md`; then
`powerbi-report-author pack` (base64+walk, all qualifying parts, forward
slashes) + `az rest` (POST, `x-ms-operation-id` capture w/ `--verbose` to file,
LRO polling to terminal success).

- **Create branch** from step 8:

  ```bash
  set -euo pipefail

  REPORT_DISPLAY_NAME="SalesDashboard"   # Non-empty name confirmed in step 8.
  REPORT_DESCRIPTION="Published from local PBIP"   # Optional; leave unset to omit.
  PACK_CREATE_ARGS=(--raw --mode create --display-name "$REPORT_DISPLAY_NAME")
  if [ -n "${REPORT_DESCRIPTION:-}" ]; then
    PACK_CREATE_ARGS+=(--description "$REPORT_DESCRIPTION")
  fi

  powerbi-report-author pack ./MyReport.Report "${PACK_CREATE_ARGS[@]}" --out create-report.json
  az rest --method post \
    --resource "https://api.fabric.microsoft.com" \
    --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports" \
    --headers "Content-Type=application/json" \
    --body @create-report.json \
    --verbose 2>&1 | tee publish-create-start.log
  ```

  Never `--description ""`; omit flag if no description.

- **Overwrite branch** from step 8:

  ```bash
  set -euo pipefail

  powerbi-report-author pack ./MyReport.Report --raw --out update-definition.json
  az rest --method post \
    --resource "https://api.fabric.microsoft.com" \
    --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID/updateDefinition" \
    --headers "Content-Type=application/json" \
    --body @update-definition.json \
    --verbose 2>&1 | tee publish-update-start.log
  ```

**10. Clean up** temp files.

> **Note on report-side verification**: no programmatic render check
> post-publish (needs browser). Give user workspace/report URL to verify.

### Modifying an existing report in Fabric

1. **Authenticate** → [prerequisites.md § 3 Authentication](../../powerbi-factory-ops/references/prerequisites.md#3-authentication)
2. **Find workspace** → resolve ID by name
3. **List/find report** → resolve ID by name
4. **Download definition** → `getDefinition?format=PBIR` → capture/poll LRO → final PBIR JSON to `payload.json` → `powerbi-report-author unpack ./MyReport.Report --input payload.json`. Fresh/emptied dir every download incl. reruns: `unpack` overwrites only payload files, so `--force` into reused dir keeps server-deleted parts and next `pack` re-uploads them. Never `--force` into dir w/ previous download.
5. **Author PBIR content** → **Use the `authoring` mode** for ALL changes (every file: `definition.pbir`, `report.json`, `version.json`, `pages.json`, page configs, visuals, filters, formatting, themes, expressions); its structure/schema guidance + CLI validation. Never PBIR JSON from memory.
6. **Upload changes** → **Modern-PBIR preflight before pack** in `management.md`, then `powerbi-report-author pack ./MyReport.Report --raw --out update-definition.json` → `POST /reports/{id}/updateDefinition` w/ `--body @update-definition.json` → verbose headers to named log, capture `x-ms-operation-id`, poll LRO; pack emits ALL parts (modified + unmodified)
7. **Clean up** → delete all temp files/dirs

### Creating a new report in Fabric

1. **Authenticate** → [prerequisites.md § 3 Authentication](../../powerbi-factory-ops/references/prerequisites.md#3-authentication)
2. **Find workspace** → resolve ID by name
3. **Resolve semantic model** → model ID + workspace name for `definition.pbir` connection string
4. **Verify semantic-model bindings** → download target TMDL; compare all PBIR `Entity`, `queryRef`, `nativeQueryRef`, filter refs vs table/column names. Names differ, structure same → remap table-qualified bindings. Structure differs → prompt user first: explain mismatch, ask whether to re-author affected bindings
5. **Author PBIR content** → **Use the `authoring` mode** for complete definition from scratch (`definition.pbir`, `report.json`, `version.json`, `pages.json`, page configs, all visuals). Never PBIR JSON from memory.
6. **Upload** → concrete non-empty name first (e.g. `REPORT_DISPLAY_NAME="My New Report"`); `--display-name "$REPORT_DISPLAY_NAME"`, plus `--description "$REPORT_DESCRIPTION"` only if non-empty, else omit. **Modern-PBIR preflight before pack** in `management.md`, then `powerbi-report-author pack ./MyReport.Report --raw --mode create --display-name "$REPORT_DISPLAY_NAME" [--description "$REPORT_DESCRIPTION"] --out create-report.json` → `POST /reports` w/ `--body @create-report.json` → verbose headers to named log, capture `x-ms-operation-id`, poll LRO; pack emits `displayName` + all parts
7. **Clean up** → delete temp files

## Troubleshooting

| Error | Cause | Fix |
|---|---|---|
| `401 Unauthorized` | Wrong/missing `--resource` audience | Always `--resource "https://api.fabric.microsoft.com"` |
| `403 Forbidden` | Insufficient permissions | Workspace role (Contributor+ for writes) |
| `404 Not Found` | Wrong workspace/report ID | Re-resolve via List APIs |
| `CorruptedPayload` | Bad base64/PBIR JSON, usually unsupported manual hand-walking | Install/upgrade `powerbi-report-author >= 0.3.0`, use `pack`/`unpack`. No fallback recipes. |
| `202` with no result | LRO not polled | Implement LRO polling |
| `OperationNotSupportedForItem` | Encrypted sensitivity label | No definition for encrypted reports |
| `ItemDisplayNameAlreadyInUse` | Duplicate name | Unique display name |
| `format: "PBIR-Legacy"` | Created before PBIR default | Unsupported |
| `UNPACK_FORMAT_UNSUPPORTED` | `powerbi-report-author unpack` got PBIR-Legacy/non-PBIR | Re-run `getDefinition?format=PBIR`; still legacy → stop (modern PBIR only) |
| Visuals empty / no data after publish | PBIR entity names ≠ workspace model table names (e.g. local CSV vs workspace name) | Download target TMDL, align all `Entity`, `queryRef`, `nativeQueryRef`, filter refs |
| `MissingDefinitionParts` on create/update even though all files are included | Manual hand-walking emits backslash paths (`definition\report.json`); API needs forward slashes (`powerbi-report-author pack` normalizes). | Install/upgrade `powerbi-report-author >= 0.3.0`, use `pack`; no manual path walkers. |
| Duplicate reports appear in workspace after create | Create POST retried after `202 Accepted`. | Never retry create POST after `202`; capture/recovery: **Long-Running Operations (LRO)** in `management-part-02.md`. List duplicates, ask user; Delete Report API only after explicit approval. |
| Visuals empty after publishing a local `.pbip` via the model hand-off | Model skill renamed/transformed tables/columns on deploy → TMDL ≠ PBIR bindings. | Re-run TMDL diff (**Verify semantic-model bindings after the target model is resolved**, MUST in `management-part-03.md`); remap via `authoring` mode. |
| Visuals empty after publish, despite TMDL diff being clean | `byConnection` points at stale model ID (`.pbi/` cache, earlier publish). | Redo step 7 of [Publishing a local .pbip](#publishing-a-local-pbip) w/ resolved `semanticModelId`; re-publish. |
| Semantic-model authoring skill not available when user wants to publish the local model | Not loaded in session. | Tell user; degrade to connect-to-existing + re-prompt for model. Never silently fall through. |
| Model published to one workspace, report POSTed to another | Workspace not confirmed up front / two workspaces used. | Single-workspace rule (step 2 of [Publishing a local .pbip](#publishing-a-local-pbip)). Recovery: re-publish report to model's workspace, or move model. |

# Semantic Model REST API Reference

Fabric + Power BI REST ops for semantic models via `az rest`: TMDL definition CRUD, refresh, data sources, parameters, permissions, properties.

Common variables:

```bash
API_FABRIC="https://api.fabric.microsoft.com/v1"
API_PBI="https://api.powerbi.com/v1.0/myorg"
RESOURCE_PBI="https://analysis.windows.net/powerbi/api"
RESOURCE_FABRIC="https://api.fabric.microsoft.com"
WS_ID="<workspaceId>"
MODEL_ID="<semanticModelId>"   # same value as datasetId
```

---

## Authentication & API Audiences

**Two API audiences**; wrong one → 401.

| API                   | Audience (`--resource`)                    | Use For                                                                      |
| --------------------- | ------------------------------------------ | ---------------------------------------------------------------------------- |
| Fabric Items API      | `https://api.fabric.microsoft.com`         | Create/get/update/delete semantic model definitions, list items, LRO polling |
| Power BI Datasets API | `https://analysis.windows.net/powerbi/api` | Refresh, data sources, parameters, permissions, operational properties       |

```bash
# Fabric Items API
az rest --method post \
  --resource "$RESOURCE_FABRIC" \
  --url "$API_FABRIC/workspaces/$WS_ID/semanticModels" \
  ...

# Power BI Datasets API
az rest --method post \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$DATASET_ID/refreshes" \
  ...
```
---

## API Rules

- **Always pass `--resource`** to `az rest`; omitted → silent auth failures
- **Always pass `--headers "Content-Type=application/json"`** on POST/PATCH/PUT w/ `--body` to Power BI Datasets API
- **Include ALL definition parts** in `updateDefinition`, modified + unmodified. API replaces entire definition; omitted parts deleted
- **Never include `.platform`** in `updateDefinition` payloads; Git integration metadata → errors
- **Poll LRO to completion** - `create semantic model`, `getDefinition`, `updateDefinition` return `202 Accepted` + `Operation-Id` header
- **Base64-encode TMDL content** - all `payload` values in definition parts
- **Verify workspace has capacity** before creating model: `GET /v1/workspaces/{id}`, check `capacityId`
- New models → prefer `create semantic model` (single POST) over create-then-update
- Get definition before updating: always retrieve current, modify, POST back → no overwriting concurrent changes

---

## TMDL Definition CRUD (Fabric Items API)

Full definition envelope + part paths → [§TMDL File Structure](#tmdl-file-structure).

### TMDL File Structure

Req parts for `create semantic model` + `updateDefinition`:

| Part Path                            | Content                                           | Required         |
| ------------------------------------ | ------------------------------------------------- | ---------------- |
| `definition.pbism`                   | Semantic model connection settings                | Yes              |
| `definition/database.tmdl`           | Database properties (compatibility level)         | Yes              |
| `definition/model.tmdl`              | Model properties (culture, default summarization) | Yes              |
| `definition/tables/<TableName>.tmdl` | Per-table: columns, measures, partitions          | Yes (at least 1) |

> **Critical**: `updateDefinition` must include ALL parts; never `.platform` (see §API Rules).

#### Minimal TMDL Content

**definition.pbism:**

```json
{
    "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/semanticModel/definitionProperties/1.0.0/schema.json",
    "version": "4.2",
    "settings": {
        "qnaEnabled": true
    }
}
```

**database.tmdl:**

```tmdl
database
	compatibilityLevel: 1702
	compatibilityMode: powerBI
```

**model.tmdl:**

```tmdl
model Model
	culture: en-US
	defaultPowerBIDataSourceVersion: powerBI_V3	
```

> **Note**: `defaultPowerBIDataSourceVersion: powerBI_V3` req for Import-mode models.

### Create Semantic Model

Lifecycle: author TMDL -> base64-encode -> construct payload -> POST -> poll LRO.

```bash
# 1. Base64-encode each TMDL file
PBISM=$(base64 -w 0 < definition.pbism)
DB=$(base64 -w 0 < definition/database.tmdl)
MODEL=$(base64 -w 0 < definition/model.tmdl)
TABLE=$(base64 -w 0 < definition/tables/Customer.tmdl)

# 2. Construct payload and create - use --verbose to capture HTTP status and LRO headers
cat > /tmp/body.json << EOF
{
  "displayName": "MySalesModel",
  "definition": {
    "format": "TMDL",
    "parts": [
      {"path": "definition.pbism", "payload": "$PBISM", "payloadType": "InlineBase64"},
      {"path": "definition/database.tmdl", "payload": "$DB", "payloadType": "InlineBase64"},
      {"path": "definition/model.tmdl", "payload": "$MODEL", "payloadType": "InlineBase64"},
      {"path": "definition/tables/Customer.tmdl", "payload": "$TABLE", "payloadType": "InlineBase64"}
    ]
  }
}
EOF
az rest --method post --verbose \
  --resource "$RESOURCE_FABRIC" \
  --url "$API_FABRIC/workspaces/$WS_ID/semanticModels" \
  --headers "Content-Type=application/json" \
  --body @/tmp/body.json
```

> **PowerShell** - use `[Convert]::ToBase64String([System.IO.File]::ReadAllBytes("file"))` instead of `base64 -w 0`.

`202 Accepted` → poll per LRO pattern in [report-cli § LRO](../../powerbi-report-cli/references/management-part-02.md#long-running-operations-lro).

### Get/Download Definition

TMDL for backup, migration, inspection. `getDefinition` = **POST** (not GET).

```bash
# 1. Request definition - may return 200 (inline) or 202 (LRO)
RESPONSE=$(az rest --method post --verbose \
  --resource "https://api.fabric.microsoft.com" \
  --url "$API_FABRIC/workspaces/$WS_ID/semanticModels/$MODEL_ID/getDefinition?format=TMDL" \
  --body '{}' \
  --output json 2>/dev/null)

# 2. If 202, poll the Location header URL until Succeeded, then GET /result

# 3. Decode each part
echo "$RESPONSE" | jq -r '.definition.parts[] | .path + " " + .payload' | \
while read -r path payload; do
  mkdir -p "$(dirname "$path")"
  echo "$payload" | base64 -d > "$path"
done
```

### Update Definition

> **Critical rules**: ALL parts (modified + unmodified); never `.platform`; omitted parts deleted (see §API Rules).

```bash
# 1. Get current definition (see Get/Download Definition above)
# 2. Modify the relevant TMDL files
# 3. Re-encode ALL parts and POST

cat > /tmp/body.json << EOF
{
  "definition": {
    "format": "TMDL",
    "parts": [
      {"path": "definition.pbism", "payload": "$PBISM", "payloadType": "InlineBase64"},
      {"path": "definition/database.tmdl", "payload": "$DB", "payloadType": "InlineBase64"},
      {"path": "definition/model.tmdl", "payload": "$MODEL", "payloadType": "InlineBase64"},
      {"path": "definition/tables/Customer.tmdl", "payload": "$TABLE", "payloadType": "InlineBase64"}
    ]
  }
}
EOF
az rest --method post \
  --resource "https://api.fabric.microsoft.com" \
  --url "$API_FABRIC/workspaces/$WS_ID/semanticModels/$MODEL_ID/updateDefinition" \
  --headers "Content-Type=application/json" \
  --body @/tmp/body.json
```

`?updateMetadata=true` only when `.platform` must be included to update display name/description via definition.

---

## Refresh Operations (Power BI Datasets API)

```bash
# Trigger full refresh
cat > /tmp/body.json << 'EOF'
{"notifyOption": "NoNotification"}
EOF
az rest --method post --verbose \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/refreshes" \
  --headers "Content-Type=application/json" \
  --body @/tmp/body.json

# Get refresh history (latest first)
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/refreshes?\$top=5"

# Get a specific refresh's execution detail
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/refreshes/<refreshId>"

# Cancel an in-progress refresh (only work with `refreshType = ViaEnhancedApi`)
az rest --method delete \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/refreshes/<refreshId>"

# Get refresh schedule (Import models)
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/refreshSchedule"

# Update refresh schedule (Import models)
cat > /tmp/body.json << 'EOF'
{
  "value": {
    "enabled": true,
    "days": ["Monday", "Wednesday", "Friday"],
    "times": ["02:00", "14:00"],
    "localTimeZoneId": "UTC"
  }
}
EOF
az rest --method patch \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/refreshSchedule" \
  --headers "Content-Type=application/json" \
  --body @/tmp/body.json

# Get DirectQuery / LiveConnection refresh schedule (separate endpoint)
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/directQueryRefreshSchedule"
```

---

## Data Sources & Parameters (Power BI Datasets API)

```bash
# Get data sources for a dataset
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/datasources"

# Get bound gateway data sources
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/Default.GetBoundGatewayDatasources"

# Discover gateways available for a dataset
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/Default.DiscoverGateways"

# Get parameters
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/parameters"

# Update parameters
cat > /tmp/body.json << 'EOF'
{
  "updateDetails": [
    {"name": "Server", "newValue": "newserver.database.windows.net"},
    {"name": "Database", "newValue": "ProductionDB"}
  ]
}
EOF
az rest --method post \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/Default.UpdateParameters" \
  --headers "Content-Type=application/json" \
  --body @/tmp/body.json
```

> After updating parameters or data source credentials → trigger refresh for effect.

---

## Permissions (Power BI Datasets API)

```bash
# List dataset users
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/users"

# Grant dataset permissions to a user
cat > /tmp/body.json << 'EOF'
{
  "identifier": "user@contoso.com",
  "principalType": "User",
  "datasetUserAccessRight": "Read"
}
EOF
az rest --method post \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/users" \
  --headers "Content-Type=application/json" \
  --body @/tmp/body.json

# Update existing user permissions
cat > /tmp/body.json << 'EOF'
{
  "identifier": "user@contoso.com",
  "principalType": "User",
  "datasetUserAccessRight": "ReadReshare"
}
EOF
az rest --method put \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/users" \
  --headers "Content-Type=application/json" \
  --body @/tmp/body.json
```

Permission levels: `Read`, `ReadReshare`, `ReadExplore`, `ReadReshareExplore`, `ReadWrite`, `ReadWriteReshare`, `ReadWriteExplore`, `ReadWriteReshareExplore`, `None`.

---

## Execute DAX Queries (Power BI Datasets API)

Read-only DAX (`EVALUATE`) → inline results. For validating measures, inspecting data, post-creation tests.

```bash
# Execute a DAX query
cat > /tmp/body.json << 'EOF'
{
  "queries": [
    {"query": "EVALUATE TOPN(10, 'Customer', 'Customer'[CustomerKey], ASC)"}
  ],
  "serializerSettings": {"includeNulls": true}
}
EOF
az rest --method post \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/executeQueries" \
  --headers "Content-Type=application/json" \
  --body @/tmp/body.json

# Execute under a specific user's RLS context (required for service principal callers when RLS is defined)
cat > /tmp/body.json << 'EOF'
{
  "queries": [
    {"query": "EVALUATE SUMMARIZECOLUMNS('Date'[Year], \"Total Sales\", [Total Sales])"}
  ],
  "impersonatedUserName": "user@contoso.com",
  "serializerSettings": {"includeNulls": true}
}
EOF
az rest --method post \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID/executeQueries" \
  --headers "Content-Type=application/json" \
  --body @/tmp/body.json
```

> **Limits**: DAX only (no MDX/DMV), 1 query per request, max 100,000 rows / 1,000,000 values / 15 MB response, 120 requests per user per minute. Caller needs Build permission on dataset. Not supported: PUSH datasets, Excel live-connected datasets, SSO-enabled data sources.

---

## Properties Retrieval

Properties span **three API surfaces** (Fabric API gaps). Map: category → retrieval method.

### Operational Metadata (Owner, Storage Mode, Scale-Out)

**Only** via Power BI Datasets API:

```bash
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/$MODEL_ID"
```

| Property                           | Description                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| `configuredBy`                     | Owner / last configured by (UPN)                                                     |
| `createdDate`                      | ISO 8601 creation timestamp                                                          |
| `targetStorageMode`                | `Abf` (Direct Lake), `PremiumFiles` (Import on Fabric), `Import`                     |
| `isRefreshable`                    | Supports refresh (always `false` for DirectQuery/LiveConnection)                     |
| `isEffectiveIdentityRequired`      | RLS requires effective identity in embed scenarios                                   |
| `isEffectiveIdentityRolesRequired` | RLS roles must be specified                                                          |
| `isOnPremGatewayRequired`          | On-prem gateway needed for data sources                                              |
| `isInPlaceSharingEnabled`          | Shareable w/ external users to consume in own tenant                                 |
| `addRowsAPIEnabled`                | Push dataset rows API enabled                                                        |
| `queryScaleOutSettings`            | Object: `maxReadOnlyReplicas` (0–64, -1 = auto), `autoSyncReadOnlyReplicas` (bool)   |
| `upstreamDataflows`                | Array of dependent dataflow refs (`groupId`, `targetDataflowId`)                     |
| `description`                      | Dataset description (also via Fabric Items API)                                      |
| `webUrl`                           | Browser URL to dataset                                                               |
| `createReportEmbedURL`             | URL for report creation embedding                                                    |
| `qnaEmbedURL`                      | URL for Q&A embedding                                                                |

> **Note**: Read-only callers get limited response (`id` + `name` only). Full set needs Write permission on dataset.

### Refresh History Response Properties

Each entry from `GET .../refreshes` (see [Refresh Operations](#refresh-operations-power-bi-datasets-api)):

| Property                | Description                                                          |
| ----------------------- | -------------------------------------------------------------------- |
| `requestId`             | Unique request identifier                                            |
| `id`                    | Refresh ID (for cancel or detail queries)                            |
| `refreshType`           | `ViaEnhancedApi`, `Scheduled`, `OnDemand`, `ViaXmlaEndpoint`         |
| `startTime` / `endTime` | ISO 8601 timestamps                                                  |
| `status`                | `Completed`, `Failed`, `Unknown`, `Disabled`           |
| `extendedStatus`        | Additional status detail                                             |
| `serviceExceptionJson`  | Error details when failed (includes `errorCode`, `errorDescription`) |
| `refreshAttempts[]`     | Per-attempt details w/ individual start/end times                    |

### Data Source Response Properties

Each entry from `GET .../datasources`:

| Property            | Description                                             |
| ------------------- | ------------------------------------------------------- |
| `datasourceType`    | e.g., `AzureDataLakeStorage`, `Sql`, `AnalysisServices` |
| `connectionDetails` | Object w/ `server`, `database`, or `path`               |
| `datasourceId`      | Data source unique identifier                           |
| `gatewayId`         | Associated gateway (if on-premises)                     |

Direct Lake → M expression in TMDL definition reveals source Lakehouse/Warehouse connection path. See [tmdl-guidelines.md](./tmdl-guidelines.md).

### DirectQuery / LiveConnection Refresh Schedule Properties

From `GET .../directQueryRefreshSchedule`:

| Property          | Description                                                           |
| ----------------- | --------------------------------------------------------------------- |
| `frequency`       | Minutes between refreshes: `15`, `30`, `60`, `120`, `180`             |
| `days[]`          | Days to execute (w/ `times`, instead of `frequency`)                  |
| `times[]`         | Times of day to execute (w/ `days`, instead of `frequency`)           |
| `localTimeZoneId` | Time zone ID                                                          |

> **Either** `frequency` (auto interval) **or** `days` + `times` (fixed), not both.

### Upstream Dataflow Links

Dataflow dependencies for all datasets in workspace (not per-dataset):

```bash
az rest --method get \
  --resource "$RESOURCE_PBI" \
  --url "$API_PBI/groups/$WS_ID/datasets/upstreamDataflows"
```

| Property            | Description                           |
| ------------------- | ------------------------------------- |
| `datasetObjectId`   | Dataset ID                            |
| `dataflowObjectId`  | Upstream dataflow ID                  |
| `workspaceObjectId` | Workspace containing dataflow         |

### Per-Table Storage Mode

Model-level `targetStorageMode` (above) = overall mode. Per-table → inspect TMDL partition definitions:

```bash
# After retrieving TMDL via getDefinition (see Get/Download Definition):
echo "$RESULT" | jq -r '.definition.parts[] | select(.path | startswith("definition/tables/")) | .payload' | base64 -d | grep -i "mode:"
```

Values: `directLake`, `import`, `directQuery`

### Schema Properties (Tables, Columns, Measures, Relationships, Expressions)

Decode matching TMDL parts from `getDefinition` (see [Get/Download Definition](#getdownload-definition)):

| Property Category           | TMDL Part                                |
| --------------------------- | ---------------------------------------- |
| Tables, Columns, Measures   | `definition/tables/*.tmdl`               |
| Relationships               | `definition/relationships.tmdl`          |
| M Expressions / Connections | `definition/expressions*` parts          |
| Name, Compatibility Level   | `definition/database.tmdl`, `model.tmdl` |

---

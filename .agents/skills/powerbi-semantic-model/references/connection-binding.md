# Semantic Model Connection Binding Reference

Bind/unbind model data source refs ↔ Fabric connection via **Bind Semantic Model Connection** Fabric REST API. Uses: promote dev → prod, switch gateway, repoint server, wire new deploy.

Supersedes legacy [Bind to Gateway in Group](https://learn.microsoft.com/rest/api/power-bi/datasets/bind-to-gateway-in-group). Types: gateway, cloud, VNet, automatic, unbind (`None`).

> **Reference docs**
> - [Bind Semantic Model Connection](https://learn.microsoft.com/rest/api/fabric/semanticmodel/items/bind-semantic-model-connection)
> - [List Item Connections](https://learn.microsoft.com/rest/api/fabric/core/items/list-item-connections)
> - [List Connections](https://learn.microsoft.com/rest/api/fabric/core/connections/list-connections)
> - [Create Connection](https://learn.microsoft.com/rest/api/fabric/core/connections/create-connection)

---

## Prerequisites

- Caller = model **owner**.
- Delegated scope: `SemanticModel.ReadWrite.All` or `Item.ReadWrite.All`.
- Identities: User, Service Principal, Managed Identity.
- `az rest` audience: `https://api.fabric.microsoft.com`.

## Limitations

- **No bulk.** One `bindConnection` per data source ref; N sources = N requests.

---

## Endpoint

```
POST https://api.fabric.microsoft.com/v1/workspaces/{workspaceId}/semanticModels/{semanticModelId}/bindConnection
```

### Request body

```jsonc
{
  "connectionBinding": {
    "id": "<connectionId-uuid>",                // Required for gateway/cloud bindings; OMIT for Automatic and None
    "connectivityType": "OnPremisesGateway",    // See ConnectivityType table below
    "connectionDetails": {
      "type": "SQL",                            // Data source type from List Item Connections
      "path": "contoso.database.windows.net;sales"  // Data source path from List Item Connections
    }
  }
}
```

`connectionDetails` = **which ref** is bound; must equal model's `List Item Connections` `connectionDetails`.

### `connectivityType` values

| Value                       | Use                                                                                       |
| --------------------------- | ----------------------------------------------------------------------------------------- |
| `ShareableCloud`            | Cloud, shareable.                                                                         |
| `PersonalCloud`             | Cloud, single user.                                                                       |
| `OnPremisesGateway`         | Standard on-prem gateway.                                                                 |
| `OnPremisesGatewayPersonal` | Personal on-prem gateway.                                                                 |
| `VirtualNetworkGateway`     | VNet gateway.                                                                             |
| `Automatic`                 | Implicit cloud (e.g. SSO). Do **not** include `id`.                                       |
| `None`                      | Unbind ref. Do **not** include `id`.                                                      |

### Responses

| Status                  | Meaning                                                                       |
| ----------------------- | ----------------------------------------------------------------------------- |
| `200 OK`                | Applied.                                                                      |
| `429 Too Many Requests` | Rate limited; honor `Retry-After`.                                            |
| `400 InvalidRequest`    | Bad payload (mismatched `connectionDetails`, wrong `connectivityType`).       |
| `404 ItemNotFound`      | Workspace or model not found.                                                 |
| `403 Forbidden`         | Not model owner or missing scope.                                             |

---

## End-to-end Workflow

In order: 1-3 discover, 4 bind.

### Step 1 - List the semantic model's data source references

→ needed sources + exact `connectionDetails` to echo in payload.

```bash
WS_ID="<workspaceId>"
MODEL_ID="<semanticModelId>"

az rest --method get \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/items/$MODEL_ID/connections"
```

Per entry: `connectionDetails` (`type` + `path`) + current binding (if any).

### Step 2 - List connections you can access

```bash
az rest --method get \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/connections"
```

### Step 3 - Match (or create) a connection

Per step-1 ref: step-2 connection w/ same `connectionDetails.type` + `connectionDetails.path` → `id`.

No match → [Create Connection](https://learn.microsoft.com/rest/api/fabric/core/connections/create-connection) first.

> **Match rule:** `connectionDetails.type` + `connectionDetails.path` match **exactly** (case- and format-sensitive).

### Step 4 - Submit one bind request per data source reference

#### Bind to a gateway or cloud connection

```bash
CONNECTION_ID="<connectionId>"

cat > /tmp/bind.json << EOF
{
  "connectionBinding": {
    "id": "$CONNECTION_ID",
    "connectivityType": "OnPremisesGateway",
    "connectionDetails": {
      "type": "SQL",
      "path": "contoso.database.windows.net;sales"
    }
  }
}
EOF

az rest --method post \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/semanticModels/$MODEL_ID/bindConnection" \
  --headers "Content-Type=application/json" \
  --body @/tmp/bind.json
```

#### Bind using default / automatic settings (SSO)

Omit `id`.

```jsonc
{
  "connectionBinding": {
    "connectivityType": "Automatic",
    "connectionDetails": { "type": "SQL", "path": "contoso.database.windows.net;sales" }
  }
}
```

#### Unbind a data source reference

Omit `id`; `None`.

```jsonc
{
  "connectionBinding": {
    "connectivityType": "None",
    "connectionDetails": { "type": "SQL", "path": "contoso.database.windows.net;sales" }
  }
}
```

### Step 5 - Validate

Re-run **Step 1** (`List Item Connections`): each ref shows expected `id` (or unbound for `None`). Then refresh → credentials resolve end-to-end.

---

## Common scenarios

| Scenario                                         | Approach                                                                                                                                                       |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Promote model dev -> prod                        | After `updateDefinition`: list refs, find prod connections (step 2), one bind per ref.                                                                         |
| Move from cloud connection to gateway            | One bind, `connectivityType: OnPremisesGateway` + gateway `id`.                                                                                                |
| Disconnect a data source temporarily             | `connectivityType: None` (no `id`).                                                                                                                            |
| Model has multiple data sources                  | Loop Step 1 refs; **one** bind per ref. Bulk **not** supported.                                                                                                |
| New deployment with no connections yet           | Create Connection first, then bind.                                                                                                                            |

---

## Must / Avoid

### MUST

- **One request per data source ref**; bulk rejected.
- **Exact** `connectionDetails.type` + `connectionDetails.path` from `List Item Connections` - never reformat/lowercase/normalize.
- Fabric audience (`https://api.fabric.microsoft.com`), not Power BI.
- Re-list item connections after each bind.

### AVOID

- Legacy `Default.BindToGateway` endpoint (superseded).
- `id` w/ `connectivityType: Automatic` or `None`.
- Hardcoded connection IDs; match step-1 `connectionDetails` vs step 2.
- Assuming bind success = valid credentials; always refresh to confirm.

---

## Troubleshooting

| Symptom                                | Likely cause / fix                                                                                                          |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `400 InvalidRequest`                   | `connectionDetails` matches no ref. Re-fetch (`List Item Connections`), copy verbatim.                                      |
| `403 Forbidden`                        | Not model owner, or missing `SemanticModel.ReadWrite.All` / `Item.ReadWrite.All`.                                           |
| `404 ItemNotFound`                     | Wrong `workspaceId` / `semanticModelId`; re-resolve (Finding Workspaces and Items pattern).                                 |
| Bind succeeds but refresh fails        | Bad/missing credentials; set on connection itself (bind only links IDs).                                                    |
| Only some data sources updated         | Multiple sources; one bind per ref.                                                                                         |
| `id` rejected for `Automatic` / `None` | Remove `id`; valid only for explicit cloud / gateway / VNet.                                                                |

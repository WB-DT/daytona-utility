# `definition.pbir` — Report → Semantic Model Binding

## Contents

- [Pick the right form first](#pick-the-right-form-first)
- [Form 1 — `byPath` (local co-located model)](#form-1--bypath-local-co-located-model)
- [Form 2 — `byConnection` live to a remote Fabric model (report host)](#form-2--byconnection-live-to-a-remote-fabric-model-report-host)
- [Form 3 — `byConnection` for Fabric REST API publish](#form-3--byconnection-for-fabric-rest-api-publish)
- [Error → fix quick reference (Desktop connection dialogs)](#error--fix-quick-reference-desktop-connection-dialogs)
- [See also](#see-also)


> From SKILL.md. Read when **creating, repointing, or repairing** `definition.pbir` binding — greenfield scaffolds, rebind to different model, fixing Desktop "can't connect" dialog. `definition.pbir` = **report** artifact, owned by this skill (not semantic-model tooling). Model side supplies only ids (workspace name, model name, model GUID); this skill assembles binding.

## Pick the right form first

3 valid bindings, **not interchangeable**. Wrong one = most common cause of Desktop connection error dialog. Choose by *where model lives* + *what you're doing*:

| Situation | Form | `connectionString` / `path` |
|-----------|------|------------------------------|
| Local PBIP, model **co-located on disk** (`../X.SemanticModel`) | `byPath` | `"path": "../<Project>.SemanticModel"` |
| Local PBIP bound **live to remote Fabric model**, opened/verified in **report host** | `byConnection` (full) | `Data Source=…;Initial Catalog=…;Integrated Security=ClaimsToken;semanticModelId=…` |
| **Publishing** to Fabric workspace via **REST API** | `byConnection` (API) | `semanticmodelid=<id>` — see `management` mode |

Constant fields, every form:

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json",
  "version": "4.0",
  "datasetReference": { /* one of byPath / byConnection below */ }
}
```

> **`$schema`:** version above illustrative. Use `$schema` already in file (scaffolded val for new report, existing val otherwise). Don't invent/bump/downgrade; binding changes never req touching `$schema`.

---

## Form 1 — `byPath` (local co-located model)

Local PBIP shipping report + model together on disk:

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json",
  "version": "4.0",
  "datasetReference": {
    "byPath": {
      "path": "../<Project>.SemanticModel"
    }
  }
}
```

- Path relative from `.Report/` dir.
- Do **not** include `"byConnection": null` beside `byPath` → parse errors. Only one form.

---

## Form 2 — `byConnection` live to a remote Fabric model (report host)

Model in Fabric/Power BI workspace + **local PBIP** should open against it live.

> **When to choose Form 2.** Binding itself needs only 3 ids (below), but authoring visuals also needs remote model's tables/columns/measures → choose only when you can inspect live model schema via Power BI Modeling MCP.

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json",
  "version": "4.0",
  "datasetReference": {
    "byConnection": {
      "connectionString": "Data Source=powerbi://api.powerbi.com/v1.0/myorg/<WorkspaceName>;Initial Catalog=<ModelName>;Integrated Security=ClaimsToken;semanticModelId=<ModelGuid>"
    }
  }
}
```

| Part | Example | Supplies | Omitting it causes |
|------|---------|----------|--------------------|
| `Data Source=powerbi://api.powerbi.com/v1.0/myorg/<WorkspaceName>` | workspace XMLA endpoint | **serverName** | `Non-empty assertion failure: serverName` |
| `Initial Catalog=<ModelName>` | model/database name | catalog | can't resolve database |
| `Integrated Security=ClaimsToken` | token auth mode | auth | auth failure |
| `semanticModelId=<ModelGuid>` | Fabric model GUID | model identity | `missing required 'semanticModelId' parameter` |

**3 model-supplied vals:** workspace name, model name, model GUID (→ `Data Source`, `Initial Catalog`, `semanticModelId`). Use if already in context (passed at skill invocation, or read from live model connection, which reports `serverName` / `databaseName` / `semanticModelId`). Else prompt user for workspace name, model name, model GUID.

4th part `Integrated Security=ClaimsToken` = **constant literal**, always add — modern AAD/Entra **interactive** auth clause for report host's `powerbi://` XMLA endpoint (signed-in user identity); model connection doesn't report it. String = **3 model-supplied vals + 1 constant**.

---

## Form 3 — `byConnection` for Fabric REST API publish

Fabric API publish → **minimal** form:

```json
{
  "datasetReference": {
    "byConnection": {
      "connectionString": "semanticmodelid=<SemanticModelId>"
    }
  }
}
```

**API-only**. Will **not** open in local report host (no server → `serverName` assertion failure). Publish/rebind workflow, LRO polling, theme upload rules → `management` mode.

---

## Error → fix quick reference (Desktop connection dialogs)

Appear during Desktop-hosted preview when binding wrong. Desktop host reloads PBIR layout into matching running Desktop instance w/o reloading semantic model. Source of truth = preview capability + error results for selected host. Dialogs surface **in sequence** (schema validation first, runtime connection parser after) → each fix may reveal next missing piece.

| Dialog message | Cause | Fix |
|----------------|-------|-----|
| Schema error naming extra prop (e.g. `pbiServiceModelId`) | `byConnection` had siblings besides `connectionString` | Remove all siblings; keep only `connectionString` |
| `missing required 'semanticModelId' parameter` | Has `Data Source`/XMLA, no Fabric model id | Add `;semanticModelId=<ModelGuid>` (use **Form 2**) |
| `Non-empty assertion failure: serverName` | Has `semanticModelId` (or `semanticmodelid=<id>`), no server | Add `Data Source=powerbi://…/myorg/<Workspace>;Initial Catalog=<Model>` prefix (use **Form 2**) — not API-only Form 3 for local report host |

Last two = mirror images ("server, no model id" vs "model id, no server"). Local live report-host fix always = **full Form 2 string** — both halves, never choose one.

---

## See also

- SKILL.md § PBIR File Layout (see `../authoring-part-02.md`, section `pbir-file-layout`) — file layout + `$schema` versioning.
- `preview.md` (see `preview.md`) — Desktop/service status, rendering, screenshots.
- `management` mode — Fabric REST publish, API-only `byConnection` form, `byPath → byConnection` rebind on publish, LRO polling.

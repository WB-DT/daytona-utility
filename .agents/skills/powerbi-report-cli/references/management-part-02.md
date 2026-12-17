# powerbi-report-cli management mode -- Power BI Report Items in Fabric - Part 2

## Contents

- [Examples: CRUD Operations](#examples-crud-operations)
  - [List Reports](#list-reports)
  - [Get Report (Properties)](#get-report-properties)
  - [Get Report Definition](#get-report-definition)
  - [Create Report (with Definition)](#create-report-with-definition)
  - [Update Report Definition](#update-report-definition)
  - [Conceptual fallback safety requirements (not an executable workflow)](#conceptual-fallback-safety-requirements-not-an-executable-workflow)
  - [Update Report (Properties)](#update-report-properties)
  - [Delete Report](#delete-report)
- [Long-Running Operations (LRO)](#long-running-operations-lro)
- [PBIR Definition Structure](#pbir-definition-structure)
  - [definition.pbir — Semantic Model Reference](#definitionpbir--semantic-model-reference)


Continuation of `management.md`. Open directly from skill reference index.

## Examples: CRUD Operations

### List Reports

All reports in workspace.

- **Permissions**: Viewer workspace role
- **Scopes**: `Workspace.Read.All` or `Workspace.ReadWrite.All`

```bash
az rest --method get \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports" \
  --query "value[].{name:displayName, id:id, description:description}" \
  --output table
```

Pagination via `continuationToken` query param.

### Get Report (Properties)

Report props (name, description, ID, workspace, sensitivity label).

- **Permissions**: Read on report
- **Scopes**: `Report.Read.All` or `Report.ReadWrite.All`

```bash
az rest --method get \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID"
```

### Get Report Definition

Downloads full PBIR definition. **POST** (not GET); supports LRO.

- **Permissions**: Read + write on report
- **Scopes**: `Report.ReadWrite.All` or `Item.ReadWrite.All`
- **Limitation**: Blocked for reports w/ encrypted sensitivity labels

**Always request `format=PBIR`** — w/o it, older reports may return PBIR-Legacy
(single `report.json` blob), unsupported here.

```bash
set -euo pipefail

# Robust file-based flow: save only the final successful PBIR body, then unpack it.
GET_DEF_URL="https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID/getDefinition?format=PBIR"

az rest --method post \
  --resource "https://api.fabric.microsoft.com" \
  --url "$GET_DEF_URL" \
  --output-file payload.json \
  --verbose 2>&1 | tee get-definition-start.log

# If the initial 202 response appears, payload.json is not the definition yet.
# Capture the operation ID from verbose headers, poll to Succeeded, then save
# the terminal successful getDefinition body to payload.json before unpacking.
OP_ID=$(grep -ioE "x-ms-operation-id[^a-f0-9-]*[a-f0-9-]+" get-definition-start.log | grep -ioE "[a-f0-9-]+$" | head -1 || true)
if [ -n "$OP_ID" ]; then
  OP_URL="https://api.fabric.microsoft.com/v1/operations/$OP_ID"
  MAX_LRO_ATTEMPTS=60
  LRO_ATTEMPT=1
  RETRY_AFTER=$(grep -ioE "Retry-After[^0-9]*[0-9]+" get-definition-start.log | grep -oE "[0-9]+$" | head -1 || true)
  SLEEP_SECONDS=5
  MAX_SLEEP_SECONDS=30
  if [ -n "$RETRY_AFTER" ]; then
    SLEEP_SECONDS="$RETRY_AFTER"
    [ "$SLEEP_SECONDS" -gt "$MAX_SLEEP_SECONDS" ] && SLEEP_SECONDS="$MAX_SLEEP_SECONDS"
  fi
  while [ "$LRO_ATTEMPT" -le "$MAX_LRO_ATTEMPTS" ]; do
    if ! STATUS=$(az rest --method get \
      --resource "https://api.fabric.microsoft.com" \
      --url "$OP_URL" \
      --query status \
      --output tsv); then
      echo "Failed to poll getDefinition LRO status for operation $OP_ID" >&2
      exit 1
    fi
    case "$STATUS" in
      Succeeded) break ;;
      Failed|Cancelled)
        az rest --method get \
          --resource "https://api.fabric.microsoft.com" \
          --url "$OP_URL"
        exit 1
        ;;
      Running|NotStarted) ;;
      "") echo "Empty getDefinition LRO status for operation $OP_ID" >&2; exit 1 ;;
      *) echo "Unexpected getDefinition LRO status: $STATUS" >&2; exit 1 ;;
    esac
    if [ "$LRO_ATTEMPT" -eq "$MAX_LRO_ATTEMPTS" ]; then
      echo "Timed out waiting for getDefinition LRO operation $OP_ID" >&2
      exit 1
    fi
    # Honor the initial Retry-After header when present; subsequent Retry-After
    # values are not reliably exposed by az rest with --query/--output tsv, so
    # use documented bounded backoff without corrupting status parsing.
    sleep "$SLEEP_SECONDS"
    if [ "$SLEEP_SECONDS" -lt "$MAX_SLEEP_SECONDS" ]; then
      SLEEP_SECONDS=$((SLEEP_SECONDS * 2))
      [ "$SLEEP_SECONDS" -gt "$MAX_SLEEP_SECONDS" ] && SLEEP_SECONDS="$MAX_SLEEP_SECONDS"
    fi
    LRO_ATTEMPT=$((LRO_ATTEMPT + 1))
  done

  az rest --method get \
    --resource "https://api.fabric.microsoft.com" \
    --url "https://api.fabric.microsoft.com/v1/operations/$OP_ID/result" \
    --output-file payload.json \
    --verbose 2>&1 | tee get-definition-result.log
fi

# Only unpack payload.json after it contains either the synchronous 200 body or
# the /operations/$OP_ID/result body from the terminal successful LRO.
```

> **Format check**: verify `definition.format == "PBIR"`; `"PBIR-Legacy"` →
> unsupported (`unpack` also fails early w/ `UNPACK_FORMAT_UNSUPPORTED`); never
> hand-decode legacy blob.

#### Decode Definition Parts to Local Files

> **Note**: `getDefinition` often returns `202 Accepted` → get op ID + poll
> (Long-Running Operations) before decoding.

`powerbi-report-author unpack` decodes + normalizes paths. File form preferred
(LRO safety, Windows):

```bash
powerbi-report-author unpack ./MyReport.Report --input payload.json
```

`--input` overrides stdin. No-clobber default; `--force` only after user
confirms staged overwrite.

Stdin form (only if final PBIR JSON already on stdout, e.g. after LRO poll):

```bash
printf '%s' "$DEFINITION_JSON" | powerbi-report-author unpack ./MyReport.Report
```

### Create Report (with Definition)

New report w/ PBIR definition. Supports LRO.

- **Permissions**: Contributor workspace role
- **Scopes**: `Report.ReadWrite.All` or `Item.ReadWrite.All`

`pack --raw --mode create --display-name '<name>' [--description '<text>']`
→ create body: `displayName`, optional `description`, **all qualifying PBIR
parts**.

Run **Modern-PBIR preflight before pack** in `management.md` first.

Recommended file-based flow (esp. Windows/PowerShell):

```bash
set -euo pipefail

powerbi-report-author pack ./MyReport.Report --raw --mode create --display-name "My New Report" --description "Created via Fabric API" --out create-report.json

az rest --method post \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports" \
  --headers "Content-Type=application/json" \
  --body @create-report.json \
  --verbose 2>&1 | tee create-report-start.log
```

After POST, `202 Accepted` → follow [Long-Running Operations](#long-running-operations-lro):
capture `x-ms-operation-id`, poll to terminal state, never retry create POST
after `202`.

Direct pipe form (Bash/Zsh; PowerShell → prefer file-based form unless UTF-8
console output forced first):

```bash
set -euo pipefail

powerbi-report-author pack ./MyReport.Report --raw --mode create --display-name "My New Report" --description "Created via Fabric API" | az rest --method post \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports" \
  --headers "Content-Type=application/json" \
  --body @- \
  --verbose 2>&1 | tee create-report-pipe-start.log
```

```powershell
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
# Then, if you intentionally use the pipe form:
powerbi-report-author pack ./MyReport.Report --raw --mode create --display-name "My New Report" --description "Created via Fabric API" | az rest --method post --resource "https://api.fabric.microsoft.com" --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports" --headers "Content-Type=application/json" --body "@-" --verbose 2>&1 | Out-File ".\create-report-pipe-start.log" -Encoding utf8
```

`2>&1` only on `az rest` side of PowerShell pipe (captures headers w/o mixing
pack diagnostics into body stdin); never on `powerbi-report-author pack` side.

> **Important**: `definition.pbir` always required. `pack` emits full body from
> `.Report` boundary (or found via `.pbip`); local `.Report` must mirror
> complete PBIR layout.

### Update Report Definition

Overwrites entire definition. **POST**; supports LRO.

- **Permissions**: Read + write on report
- **Scopes**: `Report.ReadWrite.All` or `Item.ReadWrite.All`

`pack` default = update mode: no `--display-name`; body = `definition.parts`,
**all qualifying PBIR parts** every time.

> **Preflight**: **Modern-PBIR preflight before pack** in `management.md` first
> (legacy `.Report` → partial payload → replace-all deletes omitted parts).

Recommended file-based flow (esp. Windows/PowerShell):

```bash
set -euo pipefail

powerbi-report-author pack ./MyReport.Report --raw --out update-definition.json

az rest --method post \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID/updateDefinition" \
  --headers "Content-Type=application/json" \
  --body @update-definition.json \
  --verbose 2>&1 | tee update-definition-start.log
```

After POST, `202 Accepted` → follow [Long-Running Operations](#long-running-operations-lro):
capture `x-ms-operation-id`, poll to terminal state.

Direct pipe form (same shell caveat as Create):

```bash
set -euo pipefail

powerbi-report-author pack ./MyReport.Report --raw | az rest --method post \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID/updateDefinition" \
  --headers "Content-Type=application/json" \
  --body @- \
  --verbose 2>&1 | tee update-definition-pipe-start.log
```

```powershell
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$OutputEncoding = [System.Text.UTF8Encoding]::new()
# Then, if you intentionally use the pipe form:
powerbi-report-author pack ./MyReport.Report --raw | az rest --method post --resource "https://api.fabric.microsoft.com" --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID/updateDefinition" --headers "Content-Type=application/json" --body "@-" --verbose 2>&1 | Out-File ".\update-definition-pipe-start.log" -Encoding utf8
```

`2>&1` placement: same rule as Create (az rest side only, never pack side).

> **Critical**: `updateDefinition` replaces **entire** definition. Include ALL
> parts — modified + unmodified. Omitted parts get deleted.

Optional query param `?updateMetadata=true` updates item metadata from
`.platform` file if included.

### Conceptual fallback safety requirements (not an executable workflow)

`powerbi-report-author >= 0.3.0` still required. Section is **not** permission
for non-CLI jq/base64/find/PowerShell branch on failed preflight. CLI missing
or < 0.3.0 → stop; user installs/upgrades
`@microsoft/powerbi-report-authoring-cli@latest` before any publish,
download, update.

Only for judging external legacy/manual recipes: replacement needs parity w/
`pack`/`unpack` (normalized non-traversing paths, PBIR payload-type checks,
valid base64, same part allowlist + file exclusions) before writing files or
bodies. No safety-equivalent non-CLI branch exists → agents must not assemble
one.

### Update Report (Properties)

Updates display name and/or description only (not definition).

- **Permissions**: Read + write on report
- **Scopes**: `Report.ReadWrite.All` or `Item.ReadWrite.All`

```bash
cat > update-report.json << 'EOF'
{
  "displayName": "Renamed Report",
  "description": "Updated description"
}
EOF

az rest --method patch \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID" \
  --headers "Content-Type=application/json" \
  --body @update-report.json
```

### Delete Report

Deletes report. Soft-delete (default) or hard-delete.

- **Permissions**: Write on report
- **Scopes**: `Report.ReadWrite.All` or `Item.ReadWrite.All`

```bash
# Soft delete (recoverable)
az rest --method delete \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID"

# Hard delete (permanent)
az rest --method delete \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID?hardDelete=true"
```

## Long-Running Operations (LRO)

`Create Report`, `Get Report Definition`, `Update Report Definition` may return
`202 Accepted` → capture `x-ms-operation-id` from verbose output, poll to
terminal state per polling loop in
[Get Report Definition](#get-report-definition).

Management-specific guardrails below override generic pattern on conflict.

> **⚠️ Never retry a create POST after receiving 202.** `202 Accepted` = op
> accepted, likely processing server-side; retry risks duplicates.
>
> **Always write `--verbose` output to a file** → only reliable
> `x-ms-operation-id` capture (in-memory regex fragile); then poll to completion.
>
> ```powershell
> # PowerShell — reliable operation ID capture
> az rest --method post ... --verbose 2>&1 | Out-File "$env:TEMP\lro-response.txt" -Encoding utf8
> $opId = (Select-String -Path "$env:TEMP\lro-response.txt" -Pattern "x-ms-operation-id.*?'([a-f0-9-]+)'" | Select-Object -First 1).Matches.Groups[1].Value
> ```
>
> Last resort: op ID still lost despite file → list workspace reports to locate
> created report — not normal path.

More: [Long-Running Operations](https://learn.microsoft.com/en-us/rest/api/fabric/articles/long-running-operation).

## PBIR Definition Structure

PBIR format = folder of JSON files:

```text
Report/
├── definition.pbir                              # Semantic model reference (required)
├── definition/
│   ├── report.json                              # Report-level settings (required)
│   ├── version.json                             # Format version (required)
│   ├── pages/
│   │   ├── pages.json                           # Page listing (required)
│   │   ├── <pageId>/
│   │   │   ├── page.json                        # Page layout
│   │   │   ├── visuals/
│   │   │   │   ├── <visualId>/
│   │   │   │   │   ├── visual.json              # Visual config
│   │   │   │   │   ├── mobile.json              # Mobile layout (optional)
│   ├── bookmarks/                               # Bookmarks (optional)
├── StaticResources/                             # Custom themes, images (optional)
```

All parts base64-encoded in API payloads w/ `"payloadType": "InlineBase64"`.

### definition.pbir — Semantic Model Reference

Fabric API → `byConnection` (not `byPath`):

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json",
  "version": "4.0",
  "datasetReference": {
    "byConnection": {
      "connectionString": "semanticmodelid=<SemanticModelId>"
    }
  }
}
```

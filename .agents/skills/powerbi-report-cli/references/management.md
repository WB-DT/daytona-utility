
## Contents

- [Companion Skills](#companion-skills)
- [Tool Stack](#tool-stack)
  - [Deterministic PBIR Transport Helper](#deterministic-pbir-transport-helper)
  - [Modern-PBIR preflight before pack](#modern-pbir-preflight-before-pack)
- [Authentication](#authentication)
- [Finding Workspaces and Reports](#finding-workspaces-and-reports)
  - [Resolve Report ID by Name](#resolve-report-id-by-name)

<!-- Mode reference for the `powerbi-report-cli` skill. Loaded on demand from `skills/powerbi-report-cli/SKILL.md` when the request matches the `management` mode. -->

> **Required continuations.** `management-part-02.md`, `management-part-03.md`,
> `management-part-04.md`. Routed procedure → open named continuation, not a
> same-named local fragment.

> **CRITICAL NOTES**
> 1. Workspace details (incl. ID) from workspace name: list all workspaces → JMESPath filter
> 2. Item details (incl. ID) from workspace ID + item type + item name: list all items of that type in workspace → JMESPath filter
> 3. **Never publish or overwrite the remote report with local changes until
>    the user explicitly gives permission.** Approval of edits, validation,
>    screenshots, preview, or prior publish ≠ new remote-write permission. No
>    explicit publish/upload/push/deploy in current request, or unsure → keep
>    local: no pack, no mutating Fabric API, don't ask to publish.
> 4. **Never overwrite an existing remote report without explicit user
>    permission to publish and overwrite.** Publish requested →
>    confirm overwrite before `updateDefinition`; general publish request alone
>    never suffices.

> **DEFINITION-DOWNLOAD INVARIANT**
>
> Every initial + post-update verification download MUST use exactly:
>
> `https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports/$REPORT_ID/getDefinition?format=PBIR`
>
> Store full URL once after resolving IDs; reuse. Never rebuild w/o
> `?format=PBIR`, even for known modern-PBIR reports.

# powerbi-report-cli management mode -- Power BI Report Items in Fabric

Report item CRUD + PBIR definitions in Fabric workspaces via `az rest` (Fabric
REST API).

> **Scope**: Report item CRUD + definition management only. Layout authoring
> (pages, visuals, filters, formatting) → `authoring` mode.

> **Boundary**: Transports PBIR ↔ Fabric; content authoring = `authoring` mode.

## Companion Skills

Three skills, one concern each:

| Skill | Owns | Use for |
|---|---|---|
| `authoring` mode | Report content (PBIR JSON authoring) | Pages, visuals, filters, formatting, themes, expressions, `definition.pbir`, `version.json`, `report.json` |
| `management` mode (this mode) | Report transport to/from Fabric | List, create, get, update, delete report items; download/upload PBIR definitions |
| Semantic-model authoring skill | Semantic model authoring + deployment | Create/edit measures/tables/relationships, TMDL, deploy semantic models to Fabric |

**When publishing a local `.pbip` to Fabric**, start here. Local model too →
delegate deploy to semantic-model authoring skill, resolve `semanticModelId`,
bind report. See **Publishing a local .pbip** in `management-part-04.md`.

## Tool Stack

| Tool | Role | Install |
|---|---|---|
| `az` CLI | **Primary**: `az rest` for Fabric REST API calls, `az login` for auth | Pre-installed in most dev environments |
| `powerbi-report-author` (>= 0.3.0) | **Required PBIR transport helper** for all primary documented workflows: deterministic `pack`/`unpack` for base64 encode/decode, part walking, path normalization, Fabric request-body generation | Install/upgrade via `authoring` mode CLI setup (`@microsoft/powerbi-report-authoring-cli@latest`) |
| `jq` / `base64` | **Not supported as an executable workflow in this skill**. Mentioned only for safety reqs when reviewing external legacy/manual recipes. | Don't install or use as substitute for `powerbi-report-author`; install/upgrade CLI instead. |

> **Agent check** — verify before first op:
>
> ```bash
> set -euo pipefail
> if ! az version >/dev/null 2>&1; then
>   echo "INSTALL: https://learn.microsoft.com/cli/azure/install-azure-cli"
>   exit 1
> fi
> MIN_POWERBI_REPORT_AUTHOR_VERSION="0.3.0"
> POWERBI_REPORT_AUTHOR_VERSION=$(powerbi-report-author --version 2>/dev/null || true)
> node -e 'const p=s=>{const m=/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec((s||"").trim());return m&&{n:m.slice(1,4).map(Number),pre:m[4]?m[4].split("."):[]};};const c=(a,b)=>{for(let i=0;i<3;i++){if(a.n[i]!==b.n[i])return a.n[i]-b.n[i];}if(!a.pre.length||!b.pre.length)return a.pre.length?-1:b.pre.length?1:0;for(let i=0;i<Math.max(a.pre.length,b.pre.length);i++){if(a.pre[i]===undefined)return-1;if(b.pre[i]===undefined)return 1;if(a.pre[i]===b.pre[i])continue;const an=/^\d+$/.test(a.pre[i]),bn=/^\d+$/.test(b.pre[i]);if(an&&bn)return Number(a.pre[i])-Number(b.pre[i]);if(an!==bn)return an?-1:1;return a.pre[i].localeCompare(b.pre[i]);}return 0;};const g=p(process.argv[1]),m=p(process.argv[2]);process.exit(g&&m&&c(g,m)>=0?0:1);' "$POWERBI_REPORT_AUTHOR_VERSION" "$MIN_POWERBI_REPORT_AUTHOR_VERSION" || { echo "INSTALL/UPGRADE: powerbi-report-author >= $MIN_POWERBI_REPORT_AUTHOR_VERSION required (found ${POWERBI_REPORT_AUTHOR_VERSION:-missing}). Run: npm install -g @microsoft/powerbi-report-authoring-cli@latest"; exit 1; }
> ```
>
> `npm install -g @microsoft/powerbi-report-authoring-cli@latest` runs unchanged in Bash, PowerShell, cmd.
> `powerbi-report-author >= 0.3.0` check fails → stop, install/upgrade; never
> fall back to manual jq/base64/find/PowerShell directory walking.

### Deterministic PBIR Transport Helper

`powerbi-report-author pack`/`unpack` (see `authoring/powerbi-report-author-cli.md`)
build/read definition bodies in every primary workflow; 0.3.0+ = hard req for
create, download, update. Skill keeps `az rest` transport, LRO polling,
create/update decision; CLI replaces hand base64 + directory walk.

- `pack <folder>`: `.pbip`, `.Report` dir, or dir w/ `definition/` → deterministic
  parts from resolved `.Report` boundary; always **all qualifying parts**,
  forward slashes, `payloadType: "InlineBase64"`.
- Default output = CLI envelope (`{"data":{...}}`). Fabric request body (pipe or
  `--out body.json`) → `pack --raw`; removed envelope opt-in flag never used.
- `pack --mode create` needs `--display-name` (`--description` optional). Update
  = default mode, no display name.
- `unpack <folder>`: `getDefinition` JSON from stdin; `--input <file>` overrides
  (recommended after saving `az rest` result). No-clobber default; `--force`
  only for confirmed disposable download dir, never durable source folder.
- `unpack` PBIR-only: PBIR-Legacy/non-PBIR → early `UNPACK_FORMAT_UNSUPPORTED`,
  no partial decode.

### Modern-PBIR preflight before pack

`pack` has no format check → before every create, update, publish-local pack:

- Modern `definition/` layout w/ `definition/report.json` present.
- `powerbi-report-author validate "<path-to-.Report>"`; fix all errors.

Legacy `.Report` w/ `definition.pbir` packs partial payload → replace-all
`updateDefinition` deletes omitted parts.

## Authentication

All calls use Fabric API audience; wrong audience → 401.

| API | Audience (`--resource`) |
|---|---|
| Fabric Report Items API | `https://api.fabric.microsoft.com` |

Audiences: table above; wrong `--resource` → 401. Sign-in recipes (interactive, service principal, managed identity) + 401/403 causes: [prerequisites.md § 3 Authentication](../../powerbi-factory-ops/references/prerequisites.md#3-authentication).

## Finding Workspaces and Reports

> **Shared patterns** — read **before** CRUD ops below:
> - Workspace/item resolution: list + filter by name, never guess GUIDs → [factory-ops § Service Operations](../../powerbi-factory-ops/SKILL.md#workflow-service-operations).
> - Pagination: `continuationToken` ([List Reports](management-part-02.md#list-reports)).
> - LRO polling: [management-part-02.md § LRO](management-part-02.md#long-running-operations-lro).

### Resolve Report ID by Name

With workspace ID (see above), resolve report:

```bash
REPORT_NAME="Sales Report"
REPORT_ID=$(az rest --method get \
  --resource "https://api.fabric.microsoft.com" \
  --url "https://api.fabric.microsoft.com/v1/workspaces/$WS_ID/reports" \
  --query "value[?displayName=='$REPORT_NAME'] | [0].id" \
  --output tsv)
```

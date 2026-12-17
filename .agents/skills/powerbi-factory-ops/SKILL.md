---
name: powerbi-factory-ops
description: "Use when setting up or operating a Power BI agent workstation and project: checks the toolchain (Power BI Desktop, Bun, powerbi-report-author, Desktop Bridge, Modeling MCP, az, fab, uv), converts PBIX files to PBIP locally with their data, and picks az or fab for Power BI service work (browse, export, backup, promote, refresh). Use before other Power BI skills when the environment is unverified, when only a PBIX exists, or for service operations outside report/model authoring. Use powerbi-report-cli for report work and powerbi-semantic-model for model work. Triggers: check prerequisites, setup Power BI tools, convert pbix to pbip, az vs fab, export workspace, backup reports, list workspaces"
---

# Power BI Factory Ops

Project-owned (not `apm`-managed) → safe to edit. Scope around authoring: **environment**, **PBIX onboarding**, **service operations**.

Authoring → Microsoft skills: reports → `powerbi-report-cli`; semantic models + DAX → `powerbi-semantic-model`.

## Tool Stack

| Tool | Role |
|---|---|
| Power BI Desktop | local model engine, preview, screenshots |
| `powerbi-report-author` | PBIR catalog/validate/preview/pack (report skill) |
| `powerbi-desktop` (Desktop Bridge) | Desktop automation under `powerbi-report-author preview`. **No save method** |
| Power BI Modeling MCP | TOM edits, DAX queries, TMDL export (model skill); register as `powerbi-modeling-mcp` in each agent client's MCP cfg ([prerequisites.md](references/prerequisites.md) §6) |
| `fab` (Fabric CLI) | **primary service tool**: name-based paths, `ls/find/get/export/bulk-export/cp/deploy`, `api -A powerbi` |
| `az` (Azure CLI) | required: Microsoft skills call `az rest`; binary downloads (`--output-file`); Azure resources |
| Bun, uv | JS runtime (no Node) + Python tool manager (Python 3.13) |

Versions, install, sign-in, Desktop settings: [references/prerequisites.md](references/prerequisites.md).

## Scripts

Run from repo root. Both read-only toward Power BI service.

| Script | Purpose | Command |
|---|---|---|
| [scripts/check-prereqs.ps1](scripts/check-prereqs.ps1) | Each tool → OK / MISSING / OLD + install command; `az`/`fab` sign-in state. Installs nothing. Exit 1 if required tool missing | `.\.agents\skills\powerbi-factory-ops\scripts\check-prereqs.ps1` |
| [scripts/pbix2pbip.py](scripts/pbix2pbip.py) | PBIX → PBIP: report, TMDL model + **data cache**. Never modifies PBIX | `uv run --no-project python -I .agents/skills/powerbi-factory-ops/scripts/pbix2pbip.py <file.pbix> <out_dir> [--name NAME] [--keep-open]` |

## Workflow: Check Prerequisites

1. Run `check-prereqs.ps1`. If `RESULT` reports missing required tools → show Action column + **stop**; install nothing w/o user approval.
2. `az`/`fab` not signed in → ask user to run `az login`, then `fab auth login --azure-cli`. Never handle credentials yourself.
3. Install traps:
   - `winget install --exact --id Microsoft.AzureCLI`, then new shell (`PATH` refresh).
   - `uv python pin --global 3.13` **before** `uv tool install ms-fabric-cli --python 3.13`. Python 3.15 → `pyyaml` build fails asking for MSVC.
   - `python.exe` on PATH may be Microsoft Store stub → use `uv run python`.

## Workflow: Convert PBIX to PBIP

**How the script works:**

1. `powerbi-desktop open` loads PBIX into Desktop local engine.
2. MCP: `ListLocalInstances` → `Connect` → `ExportToTmdlFolder` → writes `<Name>.SemanticModel/definition`.
3. Report unzipped from PBIX:
   - `Report/definition/**` (PBIR) copied, JSON-identical to Desktop Save As;
   - legacy `Report/Layout` → PBIR-Legacy `report.json`.
4. PBIX `DataModel` stream → `.pbi/cache.abf` (same backup format as Desktop cache) → project opens **with data, no refresh needed**.
5. Writes `definition.pbir` (`byPath`, w/ `$schema`), `definition.pbism`, `.platform`, `<Name>.pbip`; validates (PBIR only); closes the Desktop window it opened.

**Steps:**

1. Check for running Desktop window whose title matches file. Script closes windows by title → ask user to save + close matching window first.
2. Run script. Refuses to overwrite existing `<Name>.pbip`.
3. Read JSON result:
   - `reportFormat: PBIR` → validated, ready for `powerbi-report-cli`;
   - `reportFormat: PBIR-Legacy` → ask user to open `.pbip` in Desktop + **Save once** (upgrades to PBIR), then run `powerbi-report-author validate`.
4. After **any** Desktop save, check `$schema`: Desktop rewrites `<Name>.pbip` + `definition.pbir` w/o it; Fabric rejects that `definition.pbir`. Re-add before publishing.
5. Never commit `.pbi/cache.abf` (contains data). Use `.gitignore` rules in [prerequisites.md](references/prerequisites.md) §7.

**Limits:**

- Live-connection (thin) reports: no local model → script stops w/ clear message.
- Routes that do **not** work / not worth it:
  - Desktop Bridge has no save method;
  - `fab export` needs file published first, gives no `.pbip` (`byConnection`);
  - UI keystroke automation (`pyautogui`) of Desktop Save As unsafe: keys go to whichever window has focus.

## Workflow: Service Operations

| Need | Tool / command |
|---|---|
| List or find items | `fab ls "<ws>.Workspace" -l`, `fab find "<text>" -P type=[Report,SemanticModel]`, `fab desc .Report` |
| Download definitions (PBIR/TMDL) | `fab export "<ws>.Workspace/<item>.Report" -o <dir> -f` (models: add `--format TMDL`) |
| Back up whole workspace | `fab bulk-export "<ws>.Workspace" -o <dir> --recursive -f` (keeps folders + logical IDs; beta API) |
| Copy between workspaces | `fab cp "<src>.Workspace/<item>" "<dst>.Workspace/<item>" -f` *(write)* |
| Promote dev → test → prod | `fab deploy --config <yml> -tenv <env>` *(write; disable unpublish)* |
| Power BI REST (refresh, DAX query, rebind) | `fab api -A powerbi "<path>"` or `az rest --resource https://analysis.windows.net/powerbi/api --url https://api.powerbi.com/v1.0/myorg/<path>` |
| Binary download (PBIX/PDF export) | `az rest … --output-file <file>` (`fab api` parses every response as JSON) |
| Publish local report / deploy model | `powerbi-report-cli` management mode / `powerbi-semantic-model` deploy workflow |
| Capacity pause/resume, other Azure resources | `az` (`az fabric capacity …`) |

**Trade-offs:** `az rest` ~2–3× faster/call → loops over many items. `fab` = fewer calls, no GUIDs, has search → people + one-off tasks.

## Rules

### MUST

- Treat every tenant as **production** unless user says otherwise. Stay read-only (GET, `fab ls/get/find/exists/desc`). Every write (`import`, `cp`, `mv`, `rm`, `set`, `deploy`, refresh, `label`) needs user's explicit approval for that specific action.
- Resolve workspaces/items by name or by listing + filtering. Never guess GUIDs.
- Windows: set `$env:PYTHONIOENCODING='utf-8'` before `az`; else cp1252 silently drops accented chars.
- Scripts: `fab --output_format json` (or `--json`); table output wraps.

### AVOID

- `fab deploy` w/ unpublish enabled: on by default, deletes target items missing from source.
- `fab import` of local PBIP report while `definition.pbir` still `byPath` → switch to `byConnection` first, else import rejects.
- Expecting complete files from `fab export` / `bulk-export`: sensitivity labels dropped; `export` writes nil logical IDs.
- Mixing transports on one item in one session (`fab import` vs `powerbi-report-cli` `pack`).
- Copying commands from upstream `fabric-cli` AI skills unchecked; some cite nonexistent flags (`import -d`, `api -o`).

# Prerequisites — Power BI agent workstation

What a workstation needs before an agent session (Claude Code, VS Code Copilot, pbi-agent) can plan, author, preview and publish Power BI content (PBIP projects).

Verify any time (read-only, installs nothing):

```powershell
.\scripts\check-prereqs.ps1
```

Last verified: 2026-11-18 on Windows 11, Power BI Desktop 2.159 (Oct 2026), az 2.93.0, fab 1.9.0 (Python 3.13.18 via uv).

## 1. Summary

| # | Tool | Min version | Required | Used by | Install (Windows) |
|---|---|---|---|---|---|
| 1 | Power BI Desktop | 2.159 (Oct 2026) tested | Yes | preview, screenshots, MCP local model | `winget install Microsoft.PowerBI` (or Microsoft Store) |
| 2 | Git | 2.40 | Yes | PBIP version control | `winget install Git.Git` |
| 3 | Bun | 1.1 | Yes | runs npm CLIs and MCP (`bun x`) | `winget install Oven-sh.Bun` |
| 4 | `powerbi-report-author` (`@microsoft/powerbi-report-authoring-cli`) | 0.3.0 (0.5.0 tested) | Yes | `powerbi-report-cli` skill: catalog, validate, preview, screenshot, pack/unpack | `bun add -g @microsoft/powerbi-report-authoring-cli@latest` |
| 5 | `powerbi-desktop` (`@microsoft/powerbi-desktop-bridge-cli`) | 1.0.0 | Yes (dependency) | Desktop bridge: status, open, reload, screenshot | `bun add -g @microsoft/powerbi-desktop-bridge-cli@latest` |
| 6 | Power BI Modeling MCP (`@microsoft/powerbi-modeling-mcp`) | 1.0.1 tested | Yes | `powerbi-semantic-model` skill (Tier 1) | Nothing to install: `bun x` launches it from each agent client's MCP config (§6) |
| 7 | Azure CLI (`az`) | 2.60 | Yes, for anything touching the service | both skills call Fabric/Power BI REST via `az rest` | `winget install --exact --id Microsoft.AzureCLI` |
| 8 | uv | 0.4 | Yes (to install `fab`) | Python tool manager; brings own Python | `winget install astral-sh.uv` |
| 9 | Fabric CLI (`fab`, PyPI `ms-fabric-cli`) | 1.9.0 current | Yes | primary service tool: browse, export/import PBIR+TMDL, bulk-export, cp, deploy, `api -A powerbi` (see `SKILL.md` § Service Operations) | `uv python pin --global 3.13` then `uv tool install ms-fabric-cli --python 3.13` |
| 10 | Node.js LTS | 20 | Optional | some skill snippets run `node -e` (version gate in `management.md`) | `winget install OpenJS.NodeJS.LTS` |
| 11 | GitHub CLI | 2.0 | Optional | PRs, issues | `winget install GitHub.cli` |

## 2. Install, step by step

Open new PowerShell after each `winget` install so `PATH` refreshes.

```powershell
winget install Oven-sh.Bun
```

```powershell
bun add -g @microsoft/powerbi-report-authoring-cli@latest @microsoft/powerbi-desktop-bridge-cli@latest
```

```powershell
powerbi-report-author doctor --pretty
```

`doctor` must report `"ok": true`. Under Bun it reports Node compatibility 26.x, which satisfies the packages' `node >= 20` requirement.

```powershell
winget install --exact --id Microsoft.AzureCLI
```

`--exact --id` avoids winget's fuzzy-match prompt. Then open new terminal, check with `az version`. Tested with 2.93.0.

```powershell
winget install astral-sh.uv
```

Pin uv's default Python to **3.13** before installing `fab`:

```powershell
uv python install 3.13
```

```powershell
uv python pin --global 3.13
```

```powershell
uv tool install ms-fabric-cli --python 3.13
```

```powershell
fab --version
```

> **Trap:** without the pin, uv may pick newest Python (3.15). `fab` supports 3.10–3.14; its dependency `pyyaml==6.0.3` has no prebuilt wheel for 3.15. Install then compiles from source and fails with *"Microsoft Visual C++ 14.0 or greater is required"*. Don't install C++ Build Tools: pin 3.13 instead. Global pin is written to `%APPDATA%\uv\.python-version`.

Don't rely on `python.exe` in `WindowsApps`: only a Microsoft Store stub.

Optional:

```powershell
winget install OpenJS.NodeJS.LTS
```

## 3. Authentication

| Tool | Interactive (dev) | Unattended (CI) |
|---|---|---|
| `az` | `az login` (pick tenant owning the Fabric workspace) | `az login --service-principal -u <appId> -p <secret> --tenant <tenantId>` |
| `fab` | `fab auth login --azure-cli` (reuses `az login`), or `fab auth login` + choose interactive browser | `fab auth login -u <appId> -p <secret> --tenant <tenantId>` (also certificate, federated token, `--identity`) |
| Modeling MCP | Desktop: no auth. Fabric workspace: Entra sign-in prompt on connect | n/a |
| Bridge / report-author | No auth for Desktop. `preview --host service` uses signed-in identity | n/a |

Skills need a token for `https://api.fabric.microsoft.com` (and `https://analysis.windows.net/powerbi/api` for some Power BI REST calls). 401 usually = wrong `--resource`. 403 = identity lacks Contributor (or higher) on workspace.

Service principal also needs tenant setting **"Service principals can use Fabric APIs"** enabled by a Fabric admin, and must be added to the workspace.

## 4. Power BI Desktop settings

- Work in **PBIP**, not PBIX. Both skills edit files on disk (PBIR JSON for reports, TMDL for models). Convert: *File → Save as → Power BI project (.pbip)*.
- Use **PBIR** report format and **TMDL** model format. If your Desktop build still lists them under *Options → Preview features* ("Store reports using enhanced metadata format (PBIR)", "Store semantic model using TMDL format"), enable both and restart. `pack`/`unpack` reject PBIR-Legacy. *[unverified on 2.159: check the Options dialog]*
- Keep one Desktop window per report. Several windows on same file → `preview` returns `details.candidatePids` and stops.
- `reload` discards unsaved UI edits in Desktop. Save in Desktop before letting an agent reload.

## 5. Service-side prerequisites

- Fabric or Power BI workspace on capacity (Fabric, Premium or PPU) if deploying via Fabric item-definition APIs. Note the workspace name. Agent resolves IDs by listing; you never paste GUIDs.
- Contributor (or higher) role on target workspace.
- Data-source credentials or gateway set up in the service. Skills stop on credential errors by design and send you to the portal.

## 6. MCP registration per agent client

Server definition is same for every client. Register it in **each** agent client the team uses, in that client's MCP config file:

```json
"powerbi-modeling-mcp": {
  "type": "stdio",
  "command": "bun",
  "args": ["x", "@microsoft/powerbi-modeling-mcp@latest", "--start", "--accept-eula"]
}
```

Only file location and root key vary per client:

| What varies | Value |
|---|---|
| Config file | `<client MCP config file>`: path the client documents (project-level or user-level) |
| Root key | key the client expects around server entries, usually `mcpServers` or `servers` |
| Server name | keep **`powerbi-modeling-mcp`** in every client. `powerbi-semantic-model` looks up the server by that name |

Rules:

- A client loads only its **own** config file and schema. If several clients are used, keep entries identical.
- `--accept-eula` accepts the Microsoft EULA on your behalf; read it once.
- Reproducible builds: pin version with `--use-version <x.y.z>` instead of `@latest`.
- Without Bun: `"command": "npx", "args": ["-y", "@microsoft/powerbi-modeling-mcp@latest", "--start", "--accept-eula"]`.
- Smoke test: `bun x @microsoft/powerbi-modeling-mcp@latest --help`.

MCP = bundled .NET server, 21 tools: database, table, column, measure, relationship, partition, named expression, function (UDF), calculation group, calendar, query group, hierarchy, perspective, culture, translation, security role, connection, model, DAX query, transaction, trace. Starts in **ReadWrite** mode.

## 7. Repo hygiene for PBIP

Add before first PBIP commit:

```gitignore
**/.pbi/localSettings.json
**/.pbi/cache.abf
_screenshots/
```

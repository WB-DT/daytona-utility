<#
.SYNOPSIS
  Read-only check of the pbi-factory toolchain. Installs nothing.
.DESCRIPTION
  Reports each prerequisite as OK / MISSING / OLD with the install command to run.
  See ../references/prerequisites.md for the rationale behind each tool.
  Exit code 1 when a REQUIRED tool is missing or too old.
#>
[CmdletBinding()] param()
$ErrorActionPreference = 'Continue'

function Get-Ver([string]$cmd, [string[]]$verArgs = @('--version')) {
    $c = Get-Command $cmd -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $c) { return $null }
    # Windows Store "python" alias is a stub, not a real interpreter
    if ($c.Source -like '*WindowsApps*python*.exe') { return $null }
    try { $out = (& $cmd @verArgs 2>&1 | Out-String) } catch { return $null }
    if ($out -match '(\d+\.\d+(\.\d+)?)') { return [version]$Matches[1] }
    return [version]'0.0'
}

$checks = @(
    # name, command, min version, required?, install hint
    @{ N='Git';                    C='git';                   Min='2.40'; Req=$true;  I='winget install Git.Git' }
    @{ N='Bun (JS runtime/pkg)';   C='bun';                   Min='1.1';  Req=$true;  I='winget install Oven-sh.Bun' }
    @{ N='Node.js LTS';            C='node';                  Min='20.0'; Req=$false; I='winget install OpenJS.NodeJS.LTS   (skill snippets call node -e; bun covers the CLIs)' }
    @{ N='powerbi-report-author';  C='powerbi-report-author'; Min='0.3.0';Req=$true;  I='bun add -g @microsoft/powerbi-report-authoring-cli@latest' }
    @{ N='powerbi-desktop (bridge)';C='powerbi-desktop';      Min='1.0.0';Req=$true;  I='bun add -g @microsoft/powerbi-desktop-bridge-cli@latest' }
    @{ N='Azure CLI (az rest)';    C='az';                    Min='2.60'; Req=$true;  I='winget install --exact --id Microsoft.AzureCLI' }
    @{ N='uv (Python tool mgr)';   C='uv';                    Min='0.4';  Req=$true;  I='winget install astral-sh.uv' }
    @{ N='Fabric CLI (fab)';       C='fab';                   Min='1.0';  Req=$true;  I='uv python install 3.13; uv python pin --global 3.13; uv tool install ms-fabric-cli --python 3.13' }
    @{ N='GitHub CLI';             C='gh';                    Min='2.0';  Req=$false; I='winget install GitHub.cli' }
)

$failed = $false
"{0,-26} {1,-8} {2,-12} {3}" -f 'Tool','Status','Version','Action'
"{0,-26} {1,-8} {2,-12} {3}" -f '----','------','-------','------'
foreach ($k in $checks) {
    $v = Get-Ver $k.C
    if (-not $v)                    { $s = 'MISSING' }
    elseif ($v -lt [version]$k.Min) { $s = 'OLD' }
    else                            { $s = 'OK' }
    if ($s -ne 'OK' -and $k.Req) { $failed = $true }
    $tag = if ($k.Req) { '' } else { ' (optional)' }
    $act = if ($s -eq 'OK') { '' } else { $k.I }
    "{0,-26} {1,-8} {2,-12} {3}" -f ($k.N + $tag), $s, $(if ($v) { $v } else { '-' }), $act
}

# Power BI Desktop (Store or MSI)
$pbi = Get-AppxPackage -Name 'Microsoft.MicrosoftPowerBIDesktop' -ErrorAction SilentlyContinue
$exe = 'C:\Program Files\Microsoft Power BI Desktop\bin\PBIDesktop.exe'
$pbiVer = if ($pbi) { $pbi.Version } elseif (Test-Path $exe) { (Get-Item $exe).VersionInfo.ProductVersion } else { $null }
if ($pbiVer) { "{0,-26} {1,-8} {2}" -f 'Power BI Desktop','OK',$pbiVer }
else { $failed = $true; "{0,-26} {1,-8} {2,-12} {3}" -f 'Power BI Desktop','MISSING','-','winget install Microsoft.PowerBI' }

# Modeling MCP: resolvable through bun x (downloads on first run)
''
'Power BI Modeling MCP: register it as "powerbi-modeling-mcp" in the MCP config of each agent client (references/prerequisites.md section 6).'
'  Smoke test: bun x @microsoft/powerbi-modeling-mcp@latest --help'

# Auth state (non-blocking)
if (Get-Command az -ErrorAction SilentlyContinue) {
    $acct = az account show --query user.name -o tsv 2>$null
    "az login: " + $(if ($acct) { "signed in" } else { "NOT signed in -> az login" })
}
if (Get-Command fab -ErrorAction SilentlyContinue) {
    $st = fab auth status 2>&1 | Out-String
    "fab auth: " + $(if ($st -match 'Logged In:\s*True') { "signed in" } else { "NOT signed in -> fab auth login --azure-cli (after az login)" })
}

if ($failed) { "`nRESULT: required prerequisites missing (see Action column)."; exit 1 }
"`nRESULT: all required prerequisites present."

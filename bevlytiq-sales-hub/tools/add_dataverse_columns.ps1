# Adds the recommended BevLytiq Sales Hub columns to cr714_beveragelog in Dataverse.
# Dry run by default. Pass -Apply with an admin token (System Customizer) to create missing columns.
# Example:
#   $env:DATAVERSE_TOKEN = "<bearer token for https://org23279050.crm.dynamics.com>"
#   .\add_dataverse_columns.ps1 -Apply
param(
  [switch]$Apply,
  [string]$Token = $env:DATAVERSE_TOKEN,
  [string]$Org = "https://org23279050.crm.dynamics.com",
  [string]$Table = "cr714_beveragelog"
)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$columns = @(
  @{ name = "cr714_stage"; display = "Stage"; type = "String"; maxLength = 100; desc = "Pipeline stage: Lead, Quoting, Pending Approval, Sent for E-Sign, Closed-Won, Closed-Lost." },
  @{ name = "cr714_stageat"; display = "Stage changed at"; type = "DateTime"; desc = "When the deal entered its current stage." },
  @{ name = "cr714_termmonths"; display = "Term months"; type = "Integer"; min = 1; max = 120; desc = "Agreement term in months. Default 12." },
  @{ name = "cr714_payload"; display = "App payload"; type = "Memo"; maxLength = 1048576; desc = "App JSON for the full deal: quote lines, pricing, tasks, history, signer, approval, lost details and fields." },
  @{ name = "cr714_executedat"; display = "Executed at"; type = "DateTime"; desc = "Date and time the agreement was signed (Closed-Won)." },
  @{ name = "cr714_signername"; display = "Customer signer name"; type = "String"; maxLength = 120; desc = "Customer signer name." },
  @{ name = "cr714_signertitle"; display = "Customer signer title"; type = "String"; maxLength = 120; desc = "Customer signer title." },
  @{ name = "cr714_approvaldecision"; display = "Approval decision"; type = "String"; maxLength = 40; desc = "Manager approval decision: Approved or Sent back." },
  @{ name = "cr714_approvalby"; display = "Approval by"; type = "String"; maxLength = 80; desc = "Manager who made the approval decision." },
  @{ name = "cr714_approvalat"; display = "Approval at"; type = "DateTime"; desc = "Date and time of the approval decision." },
  @{ name = "cr714_approvalnote"; display = "Approval note"; type = "String"; maxLength = 500; desc = "Manager note when a quote is sent back." },
  @{ name = "cr714_lostreason"; display = "Lost reason"; type = "String"; maxLength = 100; desc = "Reason the deal was lost." },
  @{ name = "cr714_lostcompetitor"; display = "Lost competitor"; type = "String"; maxLength = 120; desc = "Competitor named when the deal was lost." },
  @{ name = "cr714_lostat"; display = "Lost at"; type = "DateTime"; desc = "Date and time the deal was marked lost." },
  @{ name = "cr714_lostnote"; display = "Lost note"; type = "String"; maxLength = 500; desc = "Note on why the deal was lost." }
)

function New-AttributeBody($c) {
  $label = @{
    '@odata.type' = "Microsoft.Dynamics.CRM.Label"
    LocalizedLabels = @(@{ '@odata.type' = "Microsoft.Dynamics.CRM.LocalizedLabel"; Label = $c.display; LanguageCode = 1033 })
  }
  $description = @{
    '@odata.type' = "Microsoft.Dynamics.CRM.Label"
    LocalizedLabels = @(@{ '@odata.type' = "Microsoft.Dynamics.CRM.LocalizedLabel"; Label = $c.desc; LanguageCode = 1033 })
  }
  $body = @{
    '@odata.type' = "Microsoft.Dynamics.CRM.$($c.type)AttributeMetadata"
    SchemaName = $c.name
    DisplayName = $label
    Description = $description
    RequiredLevel = @{ Value = "None" }
    AttributeType = $c.type
    AttributeTypeName = @{ Value = "$($c.type)Type" }
  }
  if ($c.type -eq "String") {
    $body.MaxLength = $c.maxLength
    $body.FormatName = @{ Value = "Text" }
  } elseif ($c.type -eq "Memo") {
    $body.MaxLength = $c.maxLength
    $body.FormatName = @{ Value = "TextArea" }
  } elseif ($c.type -eq "Integer") {
    $body.Format = "None"
    $body.MinValue = $c.min
    $body.MaxValue = $c.max
  } elseif ($c.type -eq "DateTime") {
    $body.Format = "DateAndTime"
    $body.DateTimeBehavior = @{ Value = "UserLocal" }
  }
  return ($body | ConvertTo-Json -Depth 10)
}

if ($Apply -and -not $Token) {
  throw "Set DATAVERSE_TOKEN to a bearer token for $Org with System Customizer rights, or run without -Apply to list the columns."
}

$existing = @{}
if ($Token) {
  $getHeaders = @{ Authorization = "Bearer $Token"; Accept = "application/json" }
  $metaUrl = "$Org/api/data/v9.2/EntityDefinitions(LogicalName='$Table')/Attributes?`$select=LogicalName,AttributeType"
  $res = Invoke-RestMethod -Uri $metaUrl -Headers $getHeaders -Method Get
  foreach ($a in $res.value) { $existing[$a.LogicalName.ToLowerInvariant()] = $a.AttributeType }
}

Write-Host "Columns for $Table ($Org):"
$missing = @()
$mismatch = 0
foreach ($c in $columns) {
  $ex = $existing[$c.name.ToLowerInvariant()]
  if (-not $Token) { $status = "plan" }
  elseif (-not $ex) { $status = "missing"; $missing += $c }
  elseif ($ex -ieq $c.type) { $status = "exists" }
  else { $status = "MISMATCH ($ex)"; $mismatch++ }
  Write-Host ("  {0,-24} {1,-9} {2}" -f $c.name, $c.type, $status)
}

if (-not $Apply) {
  Write-Host ""
  if (-not $Token) { Write-Host "Dry run only. Set DATAVERSE_TOKEN and pass -Apply to create missing columns." }
  else { Write-Host ("Dry run. {0} missing, {1} type mismatch." -f $missing.Count, $mismatch) }
  return
}
if ($mismatch -gt 0) { throw "Existing columns have a different type. Fix them before creating columns." }

$postHeaders = @{
  Authorization = "Bearer $Token"
  Accept = "application/json"
  "Content-Type" = "application/json; charset=utf-8"
  "OData-Version" = "4.0"
  "OData-MaxVersion" = "4.0"
}
$created = 0
foreach ($c in $missing) {
  $body = New-AttributeBody $c
  Invoke-RestMethod -Uri "$Org/api/data/v9.2/EntityDefinitions(LogicalName='$Table')/Attributes" -Method Post -Headers $postHeaders -Body $body | Out-Null
  Write-Host "Created $($c.name)"
  $created++
}
if ($created -gt 0) {
  try {
    $publish = @{ ParameterXml = "<importexportxml><entities><entity>$Table</entity></entities></importexportxml>" } | ConvertTo-Json
    Invoke-RestMethod -Uri "$Org/api/data/v9.2/PublishXml" -Method Post -Headers $postHeaders -Body $publish | Out-Null
    Write-Host "Published customizations for $Table."
  } catch {
    Write-Warning "Columns were created, but PublishXml failed: $($_.Exception.Message)"
  }
}
Write-Host ("Done. {0} created, {1} already existed." -f $created, ($columns.Count - $missing.Count))

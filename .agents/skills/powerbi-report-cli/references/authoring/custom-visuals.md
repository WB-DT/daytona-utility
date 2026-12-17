# Custom Visuals (AppSource, Organizational, Private `.pbiviz`)

Custom visuals extend beyond built-in catalog → `powerbi-report-author catalog`/`formatting` can't describe them; **each kind registered differently in `report.json`**. Covers: three kinds, finding GUID, registering + binding each, Desktop verification.

> `visualType` w/o matching registration → Desktop shows *"To
> see this custom visual, add it to this report first"* or generic empty placeholder; `powerbi-report-author validate` → `PBIR_VISUAL_TYPE_UNKNOWN` **warning** (never error). Suppression rules → [Desktop verification](#desktop-verification).

## Contents

- [Overview: The Three Kinds](#overview-the-three-kinds)
- [Finding the GUID](#finding-the-guid)
- [1. AppSource (public) visual](#1-appsource-public-visual)
- [2. Organizational (org store) visual](#2-organizational-org-store-visual)
- [3. Private (`.pbiviz`) visual](#3-private-pbiviz-visual)
- [Binding data to a custom visual](#binding-data-to-a-custom-visual)
- [Desktop verification](#desktop-verification)

## Overview: The Three Kinds

Registration differs per kind:

| Kind | Also called | Package stored in report? | Registered in `report.json` via |
|------|-------------|---------------------------|---------------------------------|
| AppSource | Public / marketplace | No — Desktop downloads it | `publicCustomVisuals` (array of GUID strings) |
| Organizational | Org store | No — loaded from tenant store | `resourcePackages` (`OrganizationalStoreCustomVisual` package, `_OrgStore` name). **Not** root `organizationCustomVisuals` array — schema-valid but does **not** register plugin for rendering. |
| Private | Imported `.pbiviz` file | **Yes** — unpacked into `CustomVisuals/` | `resourcePackages` (`CustomVisual` package) |

`visual.visualType` = visual's **GUID** — **except org visuals: GUID + `_OrgStore` suffix**, must exactly match package `name` (see [§2](#2-organizational-org-store-visual)). Data roles from visual's own `capabilities.dataRoles` (see [Binding data](#binding-data-to-a-custom-visual)).

> Only **private** visuals ship package in report. AppSource + org resolved at open time from marketplace / tenant store → need only GUID (AppSource GUID, or `_OrgStore` package name carrying org GUID). No bundled bytes, no tenant blob `path`; Desktop resolves org package by GUID.

## Finding the GUID

`.pbiviz` = zip; its `package.json` holds `visual.guid`, `visual.name`, `visual.displayName`:

```bash
# The GUID is the value you put in visual.visualType and in the registrations below
unzip -p MyVisual.pbiviz package.json   # → { "visual": { "guid": "<GUID>", ... } }
```

AppSource: GUID also readable from marketplace package. Examples: `Aquarium1442671919391` (AppSource), `CHARTICULATOR_VISUAL_CustomVisual1341858CCF82CD818D4B1826A3CBC4F3E` (private Charticulator export). **Org visuals tenant-specific:** author only GUID + `_OrgStore`-suffixed package name; tenant blob `path` empty (Desktop resolves on reload). GUID not inferable from local files → **user must provide org GUID** (or copy from Desktop-authored instance). See [§2](#2-organizational-org-store-visual).

> **⚠️ Never author from name-guessed GUID.** No name→GUID lookup in tooling (`catalog` = built-ins only). Mapping *"Aquarium"* → `Aquarium1442671919391` = unverified recall; `validate` can't catch wrong GUID (unregistered → only `PBIR_VISUAL_TYPE_UNKNOWN` warning; *registered but wrong* → validates clean, renders empty/wrong visual). Always confirm from authoritative source:
> - **visual's `package.json`** in `.pbiviz` — download from AppSource, `unzip -p MyVisual.pbiviz package.json`, read `visual.guid` (AppSource *listing page* doesn't show it; URL carries unrelated offer ID); or
> - **Desktop-authored instance** — add visual in Desktop, save, copy `visualType` / `publicCustomVisuals` GUID persisted to `report.json`.

## 1. AppSource (public) visual

Add GUID to `publicCustomVisuals` in `report.json`; Desktop downloads package on open.

```jsonc
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/report/3.3.0/schema.json",
  "themeCollection": { /* ... */ },
  "publicCustomVisuals": [
    "Aquarium1442671919391"
  ]
}
```

### AppSource licensing and freemium data caps

*"The publisher of … requires a license"* wall in Desktop = **not** PBIR authoring error, **not** fixable in files:

- License entitlement = **AppSource account/tenant** property, not in report. `publicCustomVisuals` + matching `visualType` = complete, correct authoring; nothing in PBIR can grant license.
- **Freemium visuals show wall when bound data exceeds free tier.** Some free/certified visuals (e.g. Enlighten Aquarium) render free only up to **data-point cap**; high-cardinality bindings (large `Category`, extra `Legend` multiplying points, many measures) exceed cap → wall; same visual w/ small low-cardinality binding renders fine. Wall appears → first **reduce data volume** (fewer categories, drop `Legend`, fewer measures) before assuming paid.

  > **Bind freemium custom visuals conservatively by default:** **low-cardinality `Category` (≤ ~30 distinct values)** (division, region, type) — **never high-cardinality name/ID column** (`Account_Name`, customer name, day-grain date). Prefer **no `Legend`** + **single measure**. Add richness only after confirming render. Most common cause of "requires a license" — data-volume symptom, not licensing/registration bug.
- Registration + `visualType` byte-identical whether wall appears or not → do not "fix" wall by editing registration.

## 2. Organizational (org store) visual

Most error-prone kind. **Two rules decide rendering:**

1. **Register via `resourcePackages` package of type `OrganizationalStoreCustomVisual`** — *not* root `organizationCustomVisuals` array. `organizationCustomVisuals: [{ name, path }]` is in PBIR schema + `validate` accepts it, but Desktop does **not** register plugin from it → empty/grey placeholder. Most common org-visual mistake.
2. **`_OrgStore` suffix everywhere.** Package `name` **and** container `visual.visualType` both = `<GUID>_OrgStore`. Bare `<GUID>` `visualType` → generic empty placeholder even w/ package present.

```jsonc
// report.json
{
  "resourcePackages": [
    { "name": "SharedResources", "type": "SharedResources", "items": [ /* base theme ... */ ] },
    {
      "name": "<GUID>_OrgStore",
      "type": "OrganizationalStoreCustomVisual",
      "items": [
        {
          "name": "resources/<GUID>_OrgStore.pbiviz.json",
          "path": "",
          "type": "CustomVisualMetadata"
        }
      ]
    }
  ]
}
```

```jsonc
// the visual container (visual.json) on the page
{ "visual": { "visualType": "<GUID>_OrgStore" } }
```

- **`name`** — `<GUID>_OrgStore`, exactly matching container `visualType`.
- **item `path`** — empty (`""`). User provides only GUID; Desktop resolves tenant blob path on reload.
- **No local files req.** No `CustomVisuals/<GUID>_OrgStore/` folder, no `.rp` file — Desktop resolves from tenant store at load. Registration + matching container = enough.
- **Do not also add** to root `organizationCustomVisuals`; only `resourcePackages` entry.
- **`validate` suppresses `PBIR_VISUAL_TYPE_UNKNOWN`** only when container `visualType` exactly matches `_OrgStore` package `name`. Bare `<GUID>`, root-`organizationCustomVisuals`-only, or no registration → keeps warning = *"won't render."*

## 3. Private (`.pbiviz`) visual

Needs **both** parts. `CustomVisuals/` folder alone *not* enough — w/o `resourcePackages` entry → *"add it to this report first"*.

### Part A — unpack the `.pbiviz` into `CustomVisuals/<GUID>/`

On-disk layout mirrors unzipped `.pbiviz`:

```text
<Report>.Report/
└── CustomVisuals/
    └── <GUID>/
        ├── package.json                       # from the .pbiviz (visual.guid, resources map)
        └── resources/
            └── <GUID>.pbiviz.json             # the bundled visual payload
```

### Part B — register it in `report.json` → `resourcePackages`

Append package `type: "CustomVisual"`, single item = `.pbiviz.json` metadata file (do **not** add private visuals to `publicCustomVisuals`):

```jsonc
{
  "resourcePackages": [
    { "name": "SharedResources", "type": "SharedResources", "items": [ /* base theme ... */ ] },
    {
      "name": "<GUID>",
      "type": "CustomVisual",
      "items": [
        {
          "name": "<GUID>.pbiviz.json",
          "path": "<GUID>.pbiviz.json",
          "type": "CustomVisualMetadata"
        }
      ]
    }
  ]
}
```

Item `path` = bare `<GUID>.pbiviz.json` filename (resolved vs package's `CustomVisuals/<GUID>/resources/` folder), not `resources/…` path.

## Binding data to a custom visual

Roles defined in `capabilities.dataRoles` inside `.pbiviz`'s `<GUID>.pbiviz.json` (nested under `resources/`). Read role **`name`** (= `queryState` key) + `kind` (`Grouping` → bind `Column`; `Measure` → bind `Measure`). Honor `dataViewMappings.conditions` (min/max per role). Role lookup:

```bash
# roles live at capabilities.dataRoles in the nested resource, not package.json
unzip -p MyVisual.pbiviz "resources/*.pbiviz.json" | jq '.capabilities.dataRoles'
```

Then build `visual.query.queryState` keyed by role `name`, like built-in (authoritative projection shape → `authoring-workflows.md` (see `authoring-workflows.md`) + expressions.md § Visual Query Projection (see `expressions.md`, section `visual-query-projection`)). No bound fields → valid but renders empty.

> **⚠️ `queryRef` + `nativeQueryRef` = siblings of `field`**, not inside it. Nested → fails container schema, visual silently doesn't render. `powerbi-report-author validate` may miss it when online schema unreachable (`PBIR_SCHEMA_UNREACHABLE`); Desktop enforces on load.
>
> ```json
> "projections": [
>   {
>     "field": { "Measure": { "Expression": { "SourceRef": { "Entity": "Metrics" } }, "Property": "Revenue" } },
>     "queryRef": "Metrics.Revenue",
>     "nativeQueryRef": "Revenue"
>   }
> ]
> ```

## Desktop verification

- After registration + (private) `CustomVisuals/` package, `powerbi-desktop reload` picks up visual — full close/reopen **not** req, even for brand-new custom visual in already-open report. Private visual still *"add it to this report
  first"* after reload → missing piece almost always `resourcePackages` entry (Part B), not reload.
- **Org visuals load lazily from tenant store.** First reload/screenshot may be blank while tenant blob resolves. Wait ~15–20s; still blank → **reload second time** before concluding broken.
- `PBIR_VISUAL_TYPE_UNKNOWN` fires for **any** unrecognized `visualType` — mistyped built-in, or custom visual unregistered / registered only non-rendering way. Clear via matching **rendering** registration: `publicCustomVisuals` (AppSource), `CustomVisual` `resourcePackages` package (private), `OrganizationalStoreCustomVisual` `_OrgStore` package (org) — root `organizationCustomVisuals` does **not** suppress (doesn't render). Re-check GUID/type for typos. Suppression = registration-only: proves entry exists, not that visual resolves → always verify org visuals by rendering in Desktop (`validate` can't reach tenant store).

> **⚠️ Custom-visual clobber symptom.** Correct `OrganizationalStoreCustomVisual` package reverts to non-rendering `organizationCustomVisuals` array, or `publicCustomVisuals` entries vanish after reload → Desktop's unsaved in-memory model overwrote disk edits on save/reload. Follow general rule in `SKILL.md` (Desktop reload workflow): only edit `report.json` when `powerbi-desktop status` reports `hasUnsavedChanges: false`; else have user save or close/reopen first.

# Power BI Project file (PBIP)

PBIP = code-behind of Power BI dev. Contains Semantic Model + Report, or Report only (live connect).

**PBIP Folder with both Semantic Model and Report folder:**

```text
PBIPFolder/
├── [Name].SemanticModel/
|   ├── /definition # The semantic model definition using TMDL language [REQUIRED]
|   ├── definition.pbism # The semantic model definition file [REQUIRED]
|   ├── * # Other semantic model metadata files and folders
├── [Name].Report/        
|   ├── /definition # The report definition using PBIR format
|   ├── definition.pbir # The report definition file with a byPath relative reference to the semantic model folder. [REQUIRED]
|   ├── * # Other report metadata files and folders
└── [Name].pbip # A shortcut file to the report folder
```    

**PBIP Folder with Report folder:**

```text
PBIPFolder/
├── [Name].Report/        
|   ├── /definition # The report definition using PBIR format
|   ├──  definition.pbir # The report definition file with a byConnection reference to a semantic model in a Workspace. [REQUIRED]
|   ├── * # Other report metadata files and folders
└── [Name].pbip # A shortcut file to the report folder
```   

## definition.pbism file

Create exactly as shown; no changes.

```json
{
    "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/semanticModel/definitionProperties/1.0.0/schema.json",
    "version": "4.2",
    "settings": {
        "qnaEnabled": true
    }
}
```
Schema: [JSON Schema](https://github.com/microsoft/json-schemas/blob/main/fabric/item/semanticModel/definitionProperties/1.0.0/schema.json).

## definition.pbir

Report definition + core settings + semantic model ref. Rebind report → update this file. Openable by Power BI Desktop.

`definition.pbir` → local semantic model folder:

```json
{
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json",
  "version": "4.0",
  "datasetReference": {
    "byPath": {
      "path": "../Sales.SemanticModel"
    }
  }
}
```

`definition.pbir` → semantic model in workspace:

```json
{  
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definitionProperties/2.0.0/schema.json",
  "version": "4.0",
  "datasetReference": {
    "byConnection": {      
      "connectionString": "semanticmodelid=[SemanticModelId]"
    }
  }
}
```

Notes:
- byPath: forward slashes, relative paths only.
- byConnection → Desktop does not open model in edit mode.

Schema: [JSON Schema](https://github.com/microsoft/json-schemas/blob/main/fabric/item/report/definitionProperties/2.0.0/schema.json).

## .pbip file

Shortcut to a Power BI Report. Example `[name].pbip`:

```json
{
    "$schema": "https://developer.microsoft.com/json-schemas/fabric/pbip/pbipProperties/1.0.0/schema.json",
    "version": "1.0",
    "artifacts": [
        {
          "report": {
              "path": "{Name of the Semantic Model}.Report"
          }
        }
    ],
    "settings": {
        "enableAutoRecovery": true
    }
}
```

Schema: [JSON Schema](https://github.com/microsoft/json-schemas/blob/main/fabric/pbip/pbipProperties/1.0.0/schema.json).

## References

**External references** (request markdown when possible):

- [PBIP docs](https://learn.microsoft.com/en-us/power-bi/developer/projects/projects-overview)
- [PBIP SemanticModel folder](https://learn.microsoft.com/en-us/power-bi/developer/projects/projects-dataset)
- [PBIP Report folder](https://learn.microsoft.com/en-us/power-bi/developer/projects/projects-report)
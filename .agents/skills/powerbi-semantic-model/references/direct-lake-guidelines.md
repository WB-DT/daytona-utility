# Direct Lake Modeling Guidelines

## Important

- Key trait: DirectLake partitions. General rules → [modeling-guidelines](./modeling-guidelines.md).
- Before creating any Direct Lake table → named expression targeting OneLake source must exist; tables ref it in partition `expressionSource`.
- ALL Direct Lake partitions: source type `EntityPartitionSource` → OneLake entity + shared named expression. NO Power Query expressions in entity-based tables. Details → [partition configuration](#partition-configuration).
- `dataType` `binary` columns unsupported → exclude from model.
- Tables still declared; columns map directly to OneLake columns via `sourceColumn`.

## Process to create a direct lake model

1. Named expression for OneLake source w/ `AzureStorage.DataLake` connector. Not `Sql.Database` unless explicitly asked.
2. Analyze OneLake table schemas.
3. Create tables, columns + types matching OneLake; partition type `EntityPartitionSource`.
4. If dev workspace exists → deploy there to test.

## Partition Configuration

| Property         | Value                   | Description                               |
| ---------------- | ----------------------- | ----------------------------------------- |
| Source Type      | `EntityPartitionSource` | Not `MPartitionSource` (no M/Power Query) |
| Mode             | `DirectLake`            | Required                                  |
| entityName       | String                  | Source table name                         |
| schemaName       | String (optional)       | Schema, if source supports it             |
| expressionSource | String                  | Ref to shared named expression            |

**PowerQuery of the OneLake Data Source Named Expression**

Expression name: `DirectLake - [Model Name]`

```powerquery
let
    Source = AzureStorage.DataLake("https://onelake.dfs.fabric.microsoft.com/[WORKSPACE_ID]/[LAKEHOUSE_ID]", [HierarchicalNavigation=true])
in
    Source
```

## TMDL example of a Direct Lake table configuration

```tmdl

expression 'DL_Sales_Named_Expression' =
		let
		    Source = AzureStorage.DataLake("https://onelake.dfs.fabric.microsoft.com/[WORKSPACE_ID]/[LAKEHOUSE_ID]", [HierarchicalNavigation=true])
		in
		    Source	

table Product		

	column 'Product Key'
		dataType: int64
		formatString: 0				
		sourceColumn: product_key		

	column Product
		dataType: string							
		sourceColumn: product

	column Category
		dataType: string					
		summarizeBy: none
		sourceColumn: category

	column UnitPrice
		dataType: decimal							
		summarizeBy: none
		sourceColumn: Unit_Price

	partition partition_name = entity
		mode: directLake
		source
			entityName: Product
			schemaName: dbo
			expressionSource: DL_Sales_Named_Expression
```
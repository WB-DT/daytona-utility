# Naming Conventions for Power BI Semantic Models

Apply to new models. Existing models → keep established naming unless user explicitly asks to standardize/audit.

## Core Principle

Names = consumers' business language. Unsure → ask via `ask_user` for org terminology. Model = authoritative source of business terms.

## General Rules

- Readable casing w/ spaces; no `CamelCase`, `snake_case`, `UPPER_CASE`
- Business-friendly: `Sales`, `Product`, `Customer`. No technical terms/prefixes `Fact`, `Dim`, `DIM_`, `FACT_`, `STG_`
- Spell words out; no abbreviations/acronyms unless universal in domain (e.g., YTD, MTD, QTD). Acronym used → define in object `description`
- No emojis, tabs, line breaks, non-standard chars; no leading/trailing space

## Table Names

- (see §General Rules for business names + no prefixes)
- Fact tables plural: `Sales`, `Orders`, `Invoices`
- Dimension tables singular: `Product`, `Customer`, `Date`

## Column Names

- Readable w/ spaces: `Order Date`, `Unit Price`, `Product Category`
- Primary descriptive column of dimension → name = table name: `Product` not `Product Name` in `Product` table
- Model consumed by Copilot/data agents → avoid duplicate column names across tables; use table-qualified `Product Name`, `Customer Name`

## Measure Names

- Clear, descriptive: `Total Sales`, `Total Quantity`, `# Customers`
- Count measures → `#` prefix: `# Orders`, `# Products`
- No programming-style: `NetSls`, `TotDelCst`, `inv_lines_cnt`

### Measure Variations

Variations of base measure (time intelligence, comparisons) → consistent pattern, order:

**[Base Name] [Period] ([Unit])**

Examples:
- `Total Sales` - base measure
- `Total Sales (ly)` - last year value
- `Total Sales (ytd)` - year-to-date value
- `Total Sales (qty)` - quantity variant
- `Gross Margin (%)` - percentage unit

### Period Conventions

Pick one convention; apply uniformly across model:

| Convention | Meaning |
|-----------|---------|
| `(ly)` | Last year |
| `(ytd)` | Year to date |
| `(qtd)` | Quarter to date |
| `(mtd)` | Month to date |

### Unit Conventions

Measure w/ multiple variants → unit in parentheses:

| Suffix | Meaning |
|--------|---------|
| `(%)` | Percentage |
| `(qty)` | Quantity |
| `(value)` | Monetary value (often omitted as default) |

## Anti-Patterns to Avoid

| Anti-Pattern | Issue | Correct |
|-------------|-------|---------|
| `OrderStatus` | CamelCase | `Order Status` |
| `past_due_orders` | snake_case | `Past Due Orders` |
| `TOTAL_COST` | UPPER_CASE | `Total Cost` |
| `Del. Mrgn %` | Abbreviation | `Delivery Margin (%)` |
| `NetSls` | Abbreviation + CamelCase | `Net Sales` |
| `FACT_Orders` | Technical prefix | `Orders` |
| `DIM_Customer` | Technical prefix | `Customer` |
| `Turnover $$$` | Excessive symbols | `Turnover` |
| `SM pct 1YP` | Multiple issues | `Standard Margin (ly) (%)` |

## Display Folder Organization

`displayFolder` → group measures logically within tables; same folder structure across all tables of same type.

Fact tables:
```
Measures\
    Value\
    Quantity\
    Counts\
Facts
Keys
```

Dimension tables:
```
Attributes
Keys
```

## Descriptions

Every visible measure + column needs `description`. Good one:

- Explains object in business terms
- Defines acronyms in name
- Clarifies when to use vs similar alternatives
- Esp. important for Copilot/data-agent models

Bad: restates name (e.g., `Total Sales` → "The total sales").

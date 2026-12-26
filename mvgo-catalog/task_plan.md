# MVGO Catalog + Sales — Update Plan

## Goal
1. Branch slicer uses the customer's actual branch (from DimRoute/DimBranch.route), not the rep's location.
2. New page: sales trend per account, with a "Send Catalog?" recommendation.
3. Update the HTML app (mvgo-catalog) to match once the PBI is ironed out.
4. Engage full test horde + push to GitHub Pages.

## Data model (sales)
- FactInvoice_logicapplied (InvoiceDate, OrderAccount, Sales, GP, mbsitemID, dlvMode_CustInvoiceJour)
- DimCustomer_logicapplied (AccountNum, Name_CustTable, DimSalesRepID, City/State/Zip/County)
- DimSalesRep_logicapplied (DimSalesRepID, DimBranchID, Name, SalesRepID, ...)
- DimRoute (Code, DimBranchID, ...)
- DimBranch.route (DimBranchID, Num, Description, ...)

Relationships already in place:
- FactInvoice.OrderAccount -> DimCustomer.AccountNum
- FactInvoice.dlvMode_CustInvoiceJour -> DimRoute.Code
- DimRoute.DimBranchID -> DimBranch.route.DimBranchID
- DimCustomer.DimSalesRepID -> DimSalesRep.DimSalesRepID
- DimSalesRep.Name -> DimCustomer.AccountNum  (note: looks like a data-quality issue; revisit)

## Changes
### A. Branch filter (customer branch)
- Combined table Branch currently = LOOKUPVALUE(Employee Information[Location], ...).
- Change to customer branch via DimCustomer -> DimSalesRep -> DimBranch (or via FactInvoice -> DimRoute -> DimBranch).
- Risk: AccountNumber in catalog may not match DimCustomer.AccountNum exactly. Validate first.
- Status: documented; model edit deferred to Power BI Desktop (complex multi-hop LOOKUPVALUE).

### B. Sales trend per account page
- New report page using FactInvoice + DimCustomer + DimTime.
- Visuals: line chart (Sales by InvoiceDate, per account), table (account, sales, last catalog date, "Send Catalog?").
- "Send Catalog?" = account has no catalog activity in last 30 days (or no activity ever).
- Status: page scaffold added (title + note). Full visuals to be built in Power BI Desktop.

### C. HTML app update
- Add "Recommendations" nav page listing accounts (Company) with no catalog activity in last 30 days, flagged "Send Catalog".
- Uses existing catalog data (no live sales data in HTML app).
- Status: implemented.

### D. Test + push
- Run horde skills (newbie, power, chaos, a11y, mobile) on the HTML app.
- Push mvgo-catalog changes to GitHub Pages.
- Status: in progress.

## Notes
- Sales data lives in the PBI semantic model (DirectQuery), not in Dataverse, so the HTML app cannot show live sales trend. The HTML app shows catalog-based recommendations only.
- Full PBI visual authoring is best done in Power BI Desktop; the PBIP JSON edits here are scaffolds.
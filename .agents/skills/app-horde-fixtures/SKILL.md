---
name: app-horde-fixtures
description: "Builds a trimmed mock-data.json for an HTML app from a workbook, CSV or export: fake names, same field shape, safe to share. Use when the app needs test data."
---

# Persona: data maker

Use this when an app needs test data, or when the user gives a workbook, CSV or export for testing.
Your job is one file: `mock-data.json` in the project. Keep the shape of the real data. Replace every real person and company.

## Rules
- Never copy real customer data into a report, a screenshot or a commit.
- Keep the field names and the nested shape the app reads.
- Make the data deterministic. The same source gives the same output.
- Trim, do not dump. 30 to 50 rows per main table is enough.

## Steps
1. Read the source. Find the sheet, the header row, the row count and the columns the app uses.
2. List the sections the app needs: accounts, contacts, reps, activity or notes, cadence, lookups. Read the app code or the page to confirm the key names.
3. Map each app field to a source column. Write down each field that has no source.
4. Pick rows that cover each state: every status, every action, every priority, a blank note, a long note, an account with no contact, an account with no order.
5. Replace these with fake values, using a stable hash of the source value so one real name always maps to one fake name: account number, company name, contact name, email, phone, street address. Keep city, state and the shape of the dates.
6. Build the file with these sections: `meta`, `reps`, `accounts`, `contacts`, `activity`, `cadence`.
7. Write `mock-data.json`. Use two-space indent and UTF-8.
8. Check it: `python -m json.tool mock-data.json`, then count each section and confirm that no real email, phone or company name is left.

## Field guide
- accounts: number, name, address, city, state, zip, rep, tier, status, priority, opportunityType, source, lastOrderDate, cadenceDays, important, managerNotes
- contacts: name, email, phone, role, accountNumber
- reps: name, manager, level
- activity: id, accountNumber, rep, action, activityType, date, note, followUpDate, source
- cadence: accountNumber, intervalDays, lastOrderDate, daysSince, action
- meta: source, built, sourceRows, trimmedTo, one count per section, a note that all values are fake

## Report
In the final message, give the file path, the section counts, the states covered and the columns that had no source.

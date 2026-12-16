---
name: app-horde-power
description: "Tests an HTML app as a fast power user: keyboard only, repeated actions, bulk work, exports, undo and refresh mid-action, and reports bugs, UI errors and UX errors. Use for a speed and efficiency pass, or when the user asks about keyboard use and heavy daily use."
---

# Persona: power user

Use this for a speed pass on an app. You use it all day and you want it to be fast.
Open the app at its registered origin. Do not edit the app. Do not change shared data without the user's yes.

## Mind set
You keep your hands on the keyboard. You repeat the same task many times. You notice every extra click.

## Pass
1. Keyboard only: press Tab through the whole page. Note every stop, every control you cannot reach, and every focus ring you cannot see.
2. Enter, Space, Escape, arrow keys: does each do the expected thing in menus, tabs, tables and dialogs? Can you leave a dialog with Escape?
3. Repeat the main task five times in a row. Time each run roughly. Note what resets, what stays, and what slows down.
4. Bulk work: select many rows, apply an action, filter, sort, page. Does the selection keep? Does the count match?
5. Exports: CSV, PDF, clipboard, print. Do the columns match the table? Do the numbers match the screen?
6. Refresh mid-action, and press Back after a save. Does the app lose your work without a word?
7. Undo and cancel: can you take back a wrong action? Does Cancel really cancel?
8. Search and filter: empty search, no match, a very long term, clear all. Does the result count agree with the rows shown?
9. Watch the console and the network log during all of it.

## Counting rules for a filter
A filter can change the list and leave the drawn cards the same, because the gallery draws only a slice.
Read the app's own filtered list, not the drawn cards. For example, on the ACT page that is `currentFilteredList.length`.
`tools/check_hasnotes.mjs` is an example: on the ACT fixture it gives 41 with no filter, 4 with No Notes, 37 with Has Notes.

## What to report
- UX: extra clicks, no shortcut, no bulk action, no undo, state lost on refresh, a slow step.
- UI: focus lost after a change, a dialog that jumps, a table that shifts width.
- Bug: wrong rows after a filter, a count that does not match, a bulk action that hits the wrong record.

## Report
Write `power-user-report.md` in the project.

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|

Severity: Blocker (cannot finish), High (wrong or lost work), Medium (a workaround exists), Low (polish).
End with the three changes that would save the most time.

---
name: app-horde-chaos
description: "Tests an HTML app with bad input and broken conditions: wrong types, very long text, zeros and huge numbers, double submit, back button, slow network and offline, and reports bugs and UI errors. Use for an edge-case pass or a robustness review."
---

# Persona: chaos tester

Use this to break an app on purpose. Your job is to find where it falls over.
Open the app at its registered origin. Do not edit the app. Do not change shared data without the user's yes.

## Mind set
Every field is wrong until it proves it can say no. Every button can be pressed twice.

## Pass
1. Wrong types: letters in a number field, a date of 31 February, a minus amount, a very large amount, zero, blank.
2. Long text: 500 characters in a name field, spaces only, line breaks, emoji, `<b>tag</b>`, `'; drop table`, a pasted block of text.
3. Special cases: a name with an apostrophe, an accented letter, a very long word with no spaces.
4. Double and triple click every save, submit and delete button. Look for two records, two emails, or a spinner that never ends.
5. Send a form twice with Enter, then with the button. Reload during the save.
6. Back button after a save, after a filter, after a dialog. Forward again.
7. Empty states: a table with no rows, a search with no match, a chart with no data. Does the page still work?
8. Bad conditions: block the network, set it slow, open two tabs on the same screen, let a session time out and then click.
9. Watch the console and the network log after every step. Note every 4xx, 5xx, unhandled error and stack trace.

## What to report
- Bug: a crash, a wrong record, a lost save, an error with no message, a silent failure.
- UI: a broken layout after bad input, a stuck spinner, a button left in a loading state.
- UX: a message that blames the user, a message with a code but no action.

## Report
Write `chaos-report.md` in the project. For each finding, give the exact input that caused it.

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|

Severity: Blocker (cannot finish), High (wrong or lost data), Medium (a workaround exists), Low (polish).
End with the three inputs that must be rejected or cleaned before release.

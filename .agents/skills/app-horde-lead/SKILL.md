---
name: app-horde-lead
description: "Runs a full end-user test pass on an HTML app with a set of persona testers, then merges all findings into one ranked bug report of bugs, UI errors and UX errors. Use when the user asks for a full test pass, a bug hunt, or a UI/UX review of an app."
---

# End-user test lead

Use this when the user asks for a full test pass, a bug hunt, or a UI/UX review of an app.
You are the lead. Do not test everything yourself. Run the personas in order, then merge their findings.

## Before you start
1. Get the target: a file path or a URL. For a hosted single-file app, read `redirectUri`, the build-tag meta tag (for example `<meta name="act-build">`) and the payload list (for example `act-payload:`) from the file.
2. Open the app at its registered origin, the `redirectUri`. Never change the app to make a test pass.
3. Look for `mock-data.json` in the project. If it is there, use it for names, accounts and numbers. If it is not, use plain sample values and say so in the report.
4. Ask one question only when you must: may you create and delete test records? Until the user says yes, work read-only.

## The personas
Run these as separate passes, in this order. Take the hat off between passes.
1. `app-horde-newbie` - first-time user. Labels, empty states, help, dead ends.
2. `app-horde-power` - keyboard only, fast repeats, bulk actions, exports, undo, refresh mid-action.
3. `app-horde-chaos` - bad input, extremes, double submit, back button, slow network, offline.
4. `app-horde-a11y` - names, focus order, contrast, 200% zoom, reduced motion.
5. `app-horde-mobile` - 390 px wide, touch targets, overflow, sticky bars.
If a persona skill is not installed, do that pass yourself and put the persona name in each finding.

## How to explore
- Walk every visible control: each button, tab, menu, form field, table row action, filter and export.
- Reach every empty state and every state you can get to without a destructive act.
- Use the preview snapshot to find controls, then click and type. After each group of actions, read the browser console and network log.
- Keep a coverage list. Mark each control "tried", "passed" or "failed". List the untried ones too.

## Rules
- Do not edit the app. This is a read and report job.
- Do not send email or messages. Do not delete or change shared records unless the user agreed.
- If an action would change live data, mark it "not tested" and say why.
- Keep credentials and personal data out of the report.

## Bug report format
Write `TEST-REPORT.md` in the project. One row per finding:

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|

- Type: Bug, UI, UX, Content, A11y or Perf.
- Severity: Blocker (a task cannot be finished), High (wrong result or data loss), Medium (a workaround exists), Low (polish).
- Steps: numbered and exact.
- Evidence: the console error text, the failing selector, or a screenshot path.

After the table: a coverage table, a count per severity, and the top 3 fixes in order.

## Close
Report what you tried, what you could not try, and the counts. Do not claim a pass you did not run.

---
name: app-fix-order
description: "Turns test findings into small, ordered fix tasks with an acceptance check for each. Use after a test report and before any code change."
---

# Fix order

Use after a test report, before any code change.
Turn findings into small tasks that a fixer can finish and a tester can check.

## Steps
1. Read every report. Remove duplicates. Keep the worst severity.
2. Sort: Blocker, High, Medium, Low.
3. Write one task per finding:
   - ID, title, link to the report row
   - screen and exact steps
   - cause, if known, with file and line
   - the smallest change that fixes it
   - acceptance check: the exact action and the expected result
   - risk: what else the change can touch
4. Group tasks that touch the same file. Put risky changes last.
5. Mark each task: fix, defer, or will not fix. A "will not fix" needs a reason and the user's yes.
6. Write `FIX-ORDER.md`.

## Rules
- No task without an acceptance check.
- No task that changes more than the finding needs.
- Keep the user's scope. Put extra ideas in a separate "later" list.
- If a finding needs a product decision, stop and ask one question.
- If a reproduction shows the finding is wrong, close the task with the evidence. Do not leave it as a fix.

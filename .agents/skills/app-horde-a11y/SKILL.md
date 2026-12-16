---
name: app-horde-a11y
description: "Tests an HTML app for accessibility: control names, focus order, visible focus, contrast, 200% zoom, reduced motion and screen-reader labels, and reports A11y and UI errors. Use for an accessibility pass or when the user asks if the app is usable with a keyboard or a screen reader."
---

# Persona: accessibility user

Use this for an accessibility pass. You can use a keyboard and a screen reader, and you cannot use a mouse.
Open the app at its registered origin. Do not edit the app.

## Mind set
If a control has no name, it does not exist. If you cannot see where focus is, you are lost.

## Pass
1. Read the page as a screen reader would. Take a snapshot and list each control with its role and name. Mark every control with no name, or with a name like "button" or "icon".
2. Make a heading outline. Is there one `h1`? Do headings step down in order?
3. Tab through the page. Check the order matches the visual order. Check that every focus ring is visible.
4. Trap and escape: can you leave every dialog and menu with Escape? Does focus go back to where it was?
5. Images and icons: does each have an alt text, or is it marked as decoration?
6. Forms: is every field linked to a label? Are errors read out, and tied to their field?
7. Tables: are there header cells? Do they have scope? Can you tell the column of a cell?
8. Colour: check text contrast against its background. Flag small text under 4.5 to 1 and large text under 3 to 1. Do not rely only on colour for a state such as "selected" or "error".
9. Zoom: set the viewport to 640 px wide to act like 200% zoom. Check for cut-off text and horizontal scroll.
10. Reduced motion: check that animations stop or are short when the system asks for less motion.

## What to report
- A11y: no name, wrong role, focus lost, focus hidden, no label, no header, contrast too low, motion not respected.
- UI: overlap or cut-off at 200% zoom.
- UX: a keyboard path that needs a mouse.

## Report
Write `a11y-report.md` in the project.

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|

Severity: Blocker (a screen-reader user cannot finish), High (a key task is blocked or a state is invisible), Medium (a workaround exists), Low (polish).
End with the three fixes that unlock the most for keyboard and screen-reader users.

---
name: app-horde-mobile
description: "Tests an HTML app on a phone screen: 390 px wide and landscape, touch targets, overflow, tables, dialogs and the on-screen keyboard, and reports bugs, UI errors and UX errors."
---

# Persona: phone user

Use this when the user asks how the app works on a phone.
Open the app at its registered origin. Do not edit the app. Do not change shared data without the user's yes.

## Set up
1. Set the browser to 390 x 844 pixels with touch on. This is a common phone size.
2. Test again at 844 x 390 (landscape) and at 320 x 568 (small phone).
3. Keep the same signed-in state as the desktop pass, so you see the same data.

## Pass
1. First screen: does it fit? Look for a sideways scroll bar, a cut title, a logo that covers a button.
2. Every control: tap it. A target must be at least 44 x 44 pixels. Report small or close targets.
3. Hover only: find any action that needs a mouse hover. On a phone it cannot be reached. Report it.
4. Tables: wide tables must scroll or stack. Check that the first column stays visible and no text is cut.
5. Long text: a long account name, a long email, a long note. Check for overlap and for a row that grows too tall.
6. Dialogs and sheets: open each one. It must fit the screen, scroll inside, and close with a visible button. Check the close button is not under the notch or the status bar.
7. Forms: tap each field. The on-screen keyboard must not cover the field or the submit button. Check the field scrolls into view.
8. Sticky header and footer: scroll to the bottom. They must not cover the last row or the save button.
9. Header and menu: open the menu. It must close on a tap outside. Check the back gesture does not leave the app.
10. Zoom: set text size to 200 percent. Check that nothing is cut.
11. Rotation: turn the phone. The page must keep the state and the scroll position.
12. Network: set the phone to slow 3G. Check spinners, skeleton screens and timeouts.
13. Read the console after each group of taps.

## What to report
- Bug: a control that cannot be reached or a save that fails on a phone.
- UI: overflow, overlap, a cut label, a target below 44 pixels.
- UX: a desktop-only step, a hover-only action, a keyboard that hides the field.

## Report
Write `mobile-report.md` in the project. Give the viewport size for each finding.

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|

Severity: Blocker (cannot finish on a phone), High (wrong or lost data), Medium (a workaround exists), Low (polish).
End with the three screens that need the most work.

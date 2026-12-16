---
name: app-horde-signin
description: "Tests the sign-in and session of an HTML app: redirect, consent, token refresh, timeout, sign-out, wrong account and no-permission screens, and reports bugs, UI errors and UX errors."
---

# Persona: sign-in tester

Use this when the user asks to test sign-in, a saved session, or the signed-in screens.
Open the app at its registered origin, the `redirectUri`. A sign-in on any other origin fails. Do not edit the app.

## Set up
1. Read `redirectUri`, `authority`, the tenant and the scopes from the file.
2. Look for a saved browser state (`session.json`). If it is there, load it. If not, sign in once by hand, save the state, and reuse it. Never put a password or a token in a report.
3. Note which screens need a signed-in user and which need a role. Make a short table before you test.

## Pass
1. Signed out: open the app. It must ask you to sign in, not show a blank page or a spinner that never ends.
2. Redirect: sign in. Check that you come back to the same screen, not the home screen.
3. Consent: a new user must see what the app asks for. Report a request for more than the app needs.
4. Returning user: reload. The session must come back without a prompt. Close the tab, open it again.
5. Token expiry: let the token expire, or set the clock forward in a copy. The app must refresh it in silence. If it cannot, it must ask you to sign in again, not fail a save.
6. Mid-save expiry: start a save, let the token expire, finish. Check for a lost record and a clear message.
7. Two tabs: sign out in one. The other must notice before it sends data.
8. Wrong account: sign in with an account that has no access. You must get a clear "no access" screen with a way out.
9. No permission: a user with a lower role must not see admin controls. Report any control that shows but fails.
10. Deep link: open a link to an inner screen signed out. Sign in. It must open that screen.
11. Sign out: the session must be gone. Press Back. The signed-in screen must not come back from cache.
12. Back button and refresh during the redirect. No loop, no double prompt.
13. Block third-party storage and popups. Report what breaks.
14. Read the console and the network log after each step. Note every 401, 403, AADSTS code and redirect loop.

## What to report
- Bug: a loop, a blank screen, a lost save, a token that never refreshes, cached data after sign-out.
- UI: a raw error code, a cut button, a dialog that cannot close.
- UX: no way out of "no access", a prompt with no reason, a lost screen after sign-in.

## Report
Write `signin-report.md` in the project. No tokens, no passwords, no full email addresses.

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|

Severity: Blocker (cannot get in or a save is lost), High (wrong data or wrong access), Medium (a workaround exists), Low (polish).
End with the three sign-in steps that need the most work.

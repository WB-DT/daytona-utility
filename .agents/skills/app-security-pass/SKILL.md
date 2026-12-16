---
name: app-security-pass
description: "Read-only security review for a signed-in single-file app: secrets, token storage, XSS sinks, CSP, SRI, auth scope, PII and client-side access control. Use before a release or when the user asks for a security review."
---

# Security pass

Use when the user asks for a security review, or before a release of a signed-in app.
This pass is read-only. Do not attack, do not send data out, and do not change settings.

## Scope
The app file, the CSP meta tag, the auth config, the storage keys and the calls the page makes.

## Checks
1. Secrets: search for keys, tokens, passwords and connection strings. A public client ID is fine. A client secret in the file is not.
2. Token storage: find where access and refresh tokens live (localStorage, sessionStorage, memory). Report long-lived tokens in localStorage. Say when the MSAL cache is the expected owner.
3. XSS sinks: count `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function` and string `setTimeout`. For each user or server value that reaches a sink, check for an escape.
4. CSP: read the meta tag. Report `unsafe-inline`, `unsafe-eval`, no `object-src 'none'`, no `base-uri`, and blocked asset schemes such as `act-payload:`.
5. External scripts: list each CDN. Report a missing `integrity` (SRI) or `crossorigin`.
6. Auth: scopes, redirect URI and tenant. Report a scope broader than the app uses, or a redirect URI that accepts any origin.
7. Data in the page: search sample data and logs for real names, emails, phones and account numbers. Report each.
8. Access control: if a control is hidden only by CSS or JS, say that the server must enforce the rule.
9. postMessage and iframes: check the target origin and the origin check on the message.
10. Links and uploads: check `javascript:` URLs, file type checks, and `target="_blank"` without `rel="noopener"`.

## Severity
- Critical: a secret in the shipped file, or a working XSS from normal input.
- High: a token theft path, a data write with no server check, or a CSP that allows script injection.
- Medium: a weak CSP, no SRI, or PII in logs.
- Low: hardening.

## Report
Write `security-report.md` with the shared table. Give the file and line for each finding.
Mask every live token, password and customer value. Do not paste the value itself.
End with the three fixes in order.

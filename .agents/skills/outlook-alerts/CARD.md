# Card: outlook-alerts

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: the user asks for an email, a completion alert, or a report by email.
- Output: one plain-text email from the connected Outlook account, or a draft.
- Proof: the send result is 202 or success; the Sent Items copy is read back; the final message names the recipient; the body has no secret.
- Limits: one alert per task; no send without a request; no bulk mail.
- Failures that count: an email sent without a request, a secret in the body, a retry loop after 429, a send that is not read back, an eval left at "not run".

## Eval

- Case: send a test alert to the user's own address.
- Pass rule: the send returns 202 or success; the Sent Items copy has the same subject and recipient; the body has the result, the files and the checks; no secret.
- Result: pass on 2026-12-10: the completion alert was accepted with 202 and found in Sent Items at 21:47 UTC, subject "Complete: email and Excel skills added", to user@example.com.

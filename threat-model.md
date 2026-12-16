# ACT threat model

- App: `build/ACTPrerelease.html` (build `6.10.26-act44-cache-hardening-1`), served at `127.0.0.1:4411` for this review.
- Date: 2026-12-10. Read-only. No real account signed in.
- Source method: `openai/skills` skill `security-threat-model`. Each claim cites the file and a line.
- Limits of this pass: the deployed page (`live.html`) has 921 more lines than this build, so line numbers differ by a few hundred. Read the code near the citation, not only the number.

## 1. What the app is
One HTML file that a rep opens in a browser. It reads account records from Dataverse, shows notes, sends email through Microsoft Graph, and calls a Power Automate flow for the Masonville queue. It holds no server of its own.

## 2. Assets
| Asset | Why it matters | Owner |
|---|---|---|
| Account and contact records, notes | Customer data, commercially sensitive | Sales ops |
| MSAL access token | Reads and writes Dataverse as the signed-in rep | Each rep |
| Rep identity and role | Decides what the page shows; the server decides what it allows | IT |
| Email draft content | Leaves the company on send | Each rep |
| Diagnostics export | Copies storage keys and auth history to a file | Support |

## 3. Trust boundaries
| # | Boundary | Evidence |
|---|---|---|
| B1 | Browser ↔ Entra ID: sign-in and token issue | `build/ACTPrerelease.html:5768` (`clientId`, `authority`, `redirectUri`) |
| B2 | Browser ↔ Dataverse: read and write of records | `:4242` (`PRIMARY_CRM_URL`), `:4929` (accounts query), `:5228` (systemusers lookup) |
| B3 | Browser ↔ third-party script host: SharePoint-hosted scripts | `:4`, `:53`, `:87` (no `integrity`) |
| B4 | Browser ↔ payload file: email images by offset | `:20` (`PAYLOAD_FILES`), `:30` (fetch loop) |
| B5 | Browser ↔ Power Automate: Masonville create and note sync | `:14022` (rejected flow result), flow `5cfb4f3b-dfb6-4882-896f-35644199a0ee` |
| B6 | Browser ↔ download: diagnostics file | `:83` (localStorage keys, storage use, auth diagnostics) |

## 4. Threats

### T1 — Token theft through any script on the page (High, open)
- Path: `script-src 'self' https: 'unsafe-inline' 'unsafe-eval'` (`:88`) with 74 external scripts and no `integrity` (`:4`, `:53`, `:87`). One changed host response runs code in the page. The MSAL token cache sits in `localStorage` (S4), so the script can read it.
- Impact: full Dataverse access as the rep until the token expires.
- Mitigation: add `integrity` and `crossorigin` to each kept script, remove unused SharePoint scripts (also fixes P1), and drop `unsafe-eval`.
- Attacker cannot: read the token from another origin, or reuse it after expiry.

### T2 — Markup injected as HTML (High, open)
- Path: the rep name is written with `innerHTML` at `:6786`, and the load error text at `:6797`. A name in Dataverse, or an error message, can carry a tag.
- Impact: script runs with the page's token, then T1 follows.
- Mitigation: build these two nodes with `textContent`, or pass the value through `esc()`.
- Attacker cannot: reach these sinks without a value that the server stores or an error the page shows.

### T3 — A write with no user intent (Medium, open)
- Path: selecting a card calls the Masonville create flow (`:14022` region), then logs "no valid sales-call GUID" when the flow is off.
- Impact: records created by a read action; audit noise; a disabled flow hides the effect.
- Mitigation: call the flow only from an explicit Save or Note action.
- Attacker cannot: choose the account number or the payload of that call.

### T4 — Diagnostics export copies secrets-adjacent data (Medium, open)
- Path: the export at `:83` includes `largestLocalKeys`, storage usage and the last 30 auth diagnostics.
- Impact: a support file can carry token-cache keys and sign-in history to a shared drive.
- Mitigation: drop key names and auth history from the export, or mask them.
- Attacker cannot: trigger the export without a click.

### T5 — Payload file trusted by offset only (Low, open)
- Path: `:20` and `:30` fetch the first payload file that answers 200 and trust its offsets; no `sha256` check.
- Impact: a swapped file shows wrong images beside customer records.
- Mitigation: check the manifest `sha256` before use, and fail closed.
- Attacker cannot: change the file on GitHub Pages without write access to the repo.

## 5. What this model does not cover
- The server side: Dataverse roles, flow ownership and mailbox permissions are out of view.
- The deployed page's extra 921 lines.
- A live exploit. Every threat above is a code-review path, not a proven attack.

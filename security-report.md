# ACT security report — round 1

- Target: `https://WB-DT.github.io/daytona-utility/ACTPrerelease.html`
- Build: `6.10.26-act44-cache-hardening-1`
- File: 1,256,918 bytes, sha256 `6956797d8a12` (`test-results/proof/live.html`)
- Method: static review of the deployed copy, plus manual checks of auth, storage and render sinks
- Scope: the page only. No live exploit was attempted. No real account was signed in.
- Result: 0 Critical, 0 High, 3 Medium, 2 Low

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| S1 | Security | Medium | Supply chain | Read the 74 `script src` tags | Each third-party script has an integrity hash | 0 of 74 have `integrity` or `crossorigin` | `test-results/security/scan.json` |
| S2 | Security | Medium | CSP | Read the CSP meta tag | No `unsafe-*` in `script-src` | `script-src` has `unsafe-inline` and `unsafe-eval`, and allows any `https:` host | CSP string, `scan.json` |
| S3 | Security | Medium | XSS sinks | Run `python tools/count_sinks.py` on the deployed copy | Every dynamic value escaped | 159 `innerHTML` (140 writes on 119 lines) and 3 `insertAdjacentHTML`; two unescaped values reach a sink: the rep name at line 6786 and the load-error text at line 6797 | `live.html` sha256 `6956797d8a12`; lines 6786, 6797, 8919, 14022, 16429 |
| S4 | Security | Low | Token storage | Check the MSAL config and token cache | Short-lived tokens, or a clear note | MSAL cache sits in `localStorage`; an XSS would reach it | `scan.json` storage counts |
| S5 | Security | Low | CSP assets | Load a page with `act-payload:` images | `img-src` allows the scheme the app uses | `img-src` has no `act-payload:`; images rely on the loader swap | cross-ref F2 |

## What passed

- No client secret, API key, SAS token or private key in the file.
- Scopes are `User.Read` and `Mail.Send`. No `.default`, no write-all scope.
- One redirect URI only: `https://WB-DT.github.io/daytona-utility/`.
- 35 of 35 `target="_blank"` links have `rel="noopener"`.
- No `postMessage` listener, so no wildcard message path.
- `object-src 'none'`, `base-uri 'self'`, `block-all-mixed-content` are set.
- No `eval` and no `new Function`.

## Notes

- S3 is a code-review finding, not a proven exploit. The next step is a dynamic test with markup in the error path and in the account name.
- S3 count: the earlier figure of 136 matches no copy. The deployed page (`live.html`, 16,483 lines) has 159 `innerHTML` and 3 `insertAdjacentHTML`, at lines 8919, 14022 and 16429. The packaged copy (`release/ACT-6.10.26-act44-test-package-2026-12-10/ACTPrerelease.html`, 15,562 lines) has the same 159 reads and 2 of the 3 inserts, but its line numbers differ: the rep name sits at 6582, not 6786. Quote the file with the number.
- S1 and S2 interact: with no SRI and a wide `script-src`, one bad host response can run code in the page.
- Removing the SharePoint scripts would fix S1 and the performance finding P1 at the same time.

## Fix order

1. S3: escape the two unescaped values.
2. S1: remove the unused SharePoint scripts, or add `integrity` and `crossorigin` to each kept script.
3. S2: drop `unsafe-eval`; remove inline handlers before dropping `unsafe-inline`; narrow `script-src` to the hosts that are really used.
**NOT RELEASABLE** while S1 to S3 are open, unless the owner accepts them in writing.

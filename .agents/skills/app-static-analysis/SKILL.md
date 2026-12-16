---
name: app-static-analysis
description: "Finds security sinks with Semgrep first and CodeQL when taint tracking is needed, then reads SARIF and merges the findings with the security report. Use when the user wants XSS, injection or sink checks that a hand count misses. Adapted from trailofbits/skills static-analysis (CC-BY-SA-4.0, cite the source)."
---

# Static analysis

Adapted from `trailofbits/skills`, plugin `static-analysis` (CodeQL, Semgrep, SARIF). Cite the source and the version.
Start with Semgrep. It needs no build. Use CodeQL only when taint flow across functions matters.

## Order of work
1. Pick the rules. For a browser app: `p/javascript`, `p/xss`, `p/secrets`, `p/owasp-top-ten`.
2. Run Semgrep and keep SARIF:
   `semgrep --config p/javascript --config p/xss --sarif -o semgrep.sarif <file>`
3. If taint tracking is needed, build a CodeQL database for JavaScript and run `security-extended`.
4. Parse the SARIF: rule id, level, file, line, message. Dedupe by rule and line.
5. Check each result by hand. Drop the ones with no reachable value.
6. Compare the sink count with `security-report.md`. A different number is a finding in the report, not a rounding error.
7. Always name the file and its sha256 with the number. Two copies of one app can differ in line numbers and in count.

## Counting limits
- A secret string in the shipped file.
- A sink that receives a value from the server, the URL or a form with no escape.
- A rule result marked `error` that survives the hand check.
- A sink count that disagrees with the security report, or with no file named.

## Report
Write `static-analysis.md`: tool, version, rules, file, sha256, counts by level, and each confirmed finding with file and line.
Mark every dropped result and the reason. Do not paste a secret.

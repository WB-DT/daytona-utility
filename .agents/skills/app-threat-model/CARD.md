# Card: app-threat-model

> Historical eval: results below were recorded on earlier dates and were not re-run on the current build.

- Owner: Buffy (agent). Approver: user.
- Use when: The user asks what can go wrong, or before a security review.
- Inputs: App file, auth config, the calls the page makes.
- Output: `threat-model.md`.
- Proof: Every boundary and threat cites a file and a line.
- Limits: Read-only. No severity above the stated attacker capability.
- Failures that count: a boundary with no citation, an asset with no impact or owner, a threat with no abuse path, a threat with no mitigation and no accepted reason, a severity above the stated capability.

## Eval

- Case: Model ACT; check each of the 6 boundaries and 5 threats for a citation.
- Pass rule: Every counting limit is met for every asset, boundary and threat.
- Result: pass on 2026-12-10: 5 assets, 6 boundaries and 5 threats, each with a file and line; 3 limits of the pass are stated (another build, the server side, no live exploit).

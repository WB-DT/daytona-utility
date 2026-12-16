---
name: app-threat-model
description: "Writes a threat model for an app: assets, trust boundaries, abuse paths and mitigations, each claim tied to a file or a line. Use before a security review or when the user asks what can go wrong. Adapted from openai/skills security-threat-model (cite the source)."
---

# Threat model

Adapted from `openai/skills`, skill `security-threat-model`. Cite the source.
Write a model for this app, not a generic checklist. Tie each claim to a file and a line.

## Steps
1. Map the app: pages, scripts, storage, network calls, and who uses it.
2. Name the assets that drive risk: customer records, notes, tokens, exports, audit logs.
3. Mark the trust boundaries: browser to Entra, browser to Dataverse, browser to Power Automate, browser to SharePoint, browser to a payload file, browser to a download.
4. List realistic attacker goals at each boundary: read another rep's data, write without permission, steal a token, hide an action.
5. State what the attacker cannot do. This keeps severity honest.
6. Give each threat an abuse path, an impact and one mitigation. Mark it open, fixed or accepted.
7. Keep the list short. Five good threats beat twenty.
8. Say which lines the model cannot see: another build, the server side, a live exploit.

## Counting limits
- A boundary with no file and line citation.
- An asset with no owner or no stated impact.
- A threat with no abuse path, or with no mitigation and no accepted reason.
- A severity higher than the stated attacker capability can reach.

## Report
Write `threat-model.md`: assets, boundaries, then a table of threats with path, impact, mitigation and state.
Say which parts of the app you could not read.

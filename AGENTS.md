# Daytona Utility development agent instructions

Preserve the existing production HTML applications and their interfaces. Inspect relevant code and contracts before editing. Never replace `index.html`, `ACT.html`, or other application files merely to install skills.

## Standards
- Prefer semantic HTML, accessible controls, responsive CSS, and modular JavaScript.
- Treat external inputs as untrusted; do not embed secrets in client-side code or commit credentials.
- Keep ACT Catalog Request and normal note-save payloads separate until their exact contracts are verified.
- Document API changes, run available tests, and report what remains unverified.
- Avoid unrelated refactors; use a branch and pull request for changes.

## Skills
Select the relevant task instructions from `.github/skills/<skill-name>/SKILL.md`. Combine skills for cross-cutting changes. These are reusable agent instructions and are not automatically enabled in every Copilot chat.

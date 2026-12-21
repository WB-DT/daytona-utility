---
name: github-integration
description: Manage repository changes, branches, pull requests, and CI workflows. Use for GitHub operations.
---
# GitHub Integration
1. Check repository status, branch, and existing files.
2. Scope changes to a dedicated branch and review diff.
3. Check secrets, ignored files, and CI expectations.
4. Open a descriptive pull request with test evidence.

## Daytona-specific guidance
- Work in `WB-DT/daytona-utility`; preserve existing root HTML files, versioned portal assets, `modules/`, `assets/`, and `act-integration/`.
- Before PR review, inspect `package.json`, run applicable checks, and identify whether the change affects GitHub Pages deployment paths.
- Use `.github/skills/<name>/SKILL.md` for project skills and keep `AGENTS.md` references consistent.

Guardrails: Do not force-push, delete branches, or merge without authorization.
Deliverables: Branch, commits, PR link, and checks.

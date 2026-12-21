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
- Work in `WB-DT/daytona-utility`; preserve root HTML utilities, `assets/`, `modules/`, and `act-integration/`.
- Check `package.json` and GitHub Pages deployment impact before PR review.
- Use `.github/skills/<name>/SKILL.md` and keep `AGENTS.md` references consistent.

## Daytona example
**Task:** Propose a safe fix to `Managers Console.html`.
**Approach:** Create a feature branch from current `main`, change only the console and relevant tests, run `python3 tests/static_checks.py` and `npm run test:console` when applicable, then open a PR with affected files and exact verification results. Never commit directly to live `main` by default.

Guardrails: Do not force-push, delete branches, or merge without authorization.
Deliverables: Branch, commits, PR link, and checks.

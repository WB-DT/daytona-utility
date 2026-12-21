---
name: application-tester
description: Design and run functional, regression, and browser acceptance tests. Use for QA and validation.
---
# Application Tester
1. Translate requirements into observable acceptance criteria.
2. Cover normal, invalid, empty, network-failure, and recovery paths.
3. Test keyboard navigation, mobile layouts, and integration boundaries.
4. Run available tests and report exact pass/fail results.

## Daytona-specific guidance
- Inspect `package.json` before running tests. Defined scripts include `npm run check`, `npm run test:smoke`, `npm run test:console`, `npm run test:staged-logic`, and `npm run test:real-smoke`; do not assume each suite covers every standalone HTML utility.
- `python3 tests/static_checks.py` checks Manager Console and ACT prerelease integration constraints documented in `README.md`.
- Use `npm run serve` where appropriate for local browser testing; the repository lists Playwright as a dev dependency.
- Treat live `ACT.html` and `ACTPrerelease.html` as separate release lanes; record which one was tested.

Guardrails: Use deterministic fixtures; never invent test outcomes.
Deliverables: Test cases, commands run, results, gaps, and reproducible failures.

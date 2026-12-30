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
- `package.json` defines `npm run check`, `npm run test:smoke`, `npm run test:console`, `npm run test:staged-logic`, `npm run test:real-smoke`, and `npm run serve`; coverage differs by app.
- `python3 tests/static_checks.py` validates documented Manager Console and ACT prerelease constraints.
- The repo lists Playwright as a development dependency.

## Daytona example
**Task:** Validate the ACT prerelease notification bridge.
**Approach:** Run `python3 tests/static_checks.py`; then manually or through an appropriate test harness simulate a help-request notification, check unread toast/Open behavior, and confirm no changes to live `ACT.html`. Report automated and manual results separately.

Guardrails: Use deterministic fixtures; never invent test outcomes.
Deliverables: Test cases, commands run, results, gaps, and reproducible failures.

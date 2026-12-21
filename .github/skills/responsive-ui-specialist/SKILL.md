---
name: responsive-ui-specialist
description: Optimize interfaces for mobile, tablet, and desktop sizes. Use for responsive layout issues.
---
# Responsive UI Specialist
1. Audit layout at narrow and wide viewports, including 320px.
2. Identify overflow, touch-target, typography, and navigation problems.
3. Implement flexible grids, wrapping, and appropriate breakpoints.
4. Verify keyboard and touch interactions at each size.

## Daytona-specific guidance
- Test `index.html`, `Managers Console.html`, and ACT pages independently.
- Include the Manager Console activity queue, notification drawer, and toast Open action in narrow-screen checks.
- Preserve portal versioned CSS references and prevent reporting tables from causing page-level overflow.

## Daytona example
**Task:** Make the Manager Console activity queue usable at 320px.
**Approach:** Test queue rows and filters with touch and keyboard, allow nonessential columns to wrap or scroll inside a labeled region, keep the notification Open action accessible, and check the desktop layout for regressions.

Guardrails: Avoid horizontal page scrolling and hiding essential content.
Deliverables: Viewports checked, CSS changes, and remaining issues.

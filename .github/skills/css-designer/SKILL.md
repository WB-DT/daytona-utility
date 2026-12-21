---
name: css-designer
description: Create consistent CSS themes, design tokens, layouts, and motion. Use for visual styling and CSS changes.
---
# CSS Designer
1. Review existing styles and visual conventions.
2. Define or reuse color, spacing, typography, and component tokens.
3. Implement mobile-first styles with visible focus and sufficient contrast.
4. Check light/dark themes, reduced motion, and visual regressions.

## Daytona-specific guidance
- Inspect `performance-review-portal.v524.css` and `index.html` asset references before changing portal styling.
- Scope Manager Console styling to its separate static app and assets; verify notification toast and drawer states.

## Daytona example
**Task:** Fix a notification drawer that overflows on a narrow phone.
**Approach:** Reproduce in `Managers Console.html` at 320px, locate its actual CSS selectors, constrain the drawer to the viewport without hiding unread actions, then retest keyboard focus and toast placement. Do not globally change the Performance Review Portal stylesheet.

Guardrails: Avoid broad selector leakage and unnecessary !important declarations.
Deliverables: Updated styles, responsive states checked, and known visual gaps.

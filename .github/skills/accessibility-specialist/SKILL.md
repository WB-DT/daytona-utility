---
name: accessibility-specialist
description: Improve keyboard, screen-reader, and WCAG-oriented usability. Use for accessibility checks.
---
# Accessibility Specialist
1. Audit semantic elements, labels, focus order, and announcements.
2. Test keyboard-only workflows and error recovery.
3. Check contrast, responsive zoom, and motion preferences.
4. Fix issues using native HTML before adding ARIA.

## Daytona-specific guidance
- Include Manager Console notification toast, Open action, unread drawer, queue, and reporting views in focus testing.
- Test ACT prerelease help-request interactions separately from live ACT.
- Include Performance Review Portal submission and validation states.

## Daytona example
**Task:** Make the Manager Console help-request toast usable with a screen reader.
**Approach:** Trigger a test notification with sanitized fixture data, verify an appropriate live announcement, move focus only when user action warrants it, and confirm Open leads to the intended account without trapping focus.

Guardrails: Never remove visible focus or rely on color alone.
Deliverables: Findings, remediation, checks performed, and gaps.

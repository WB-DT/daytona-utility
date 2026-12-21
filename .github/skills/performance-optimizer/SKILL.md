---
name: performance-optimizer
description: Profile and improve browser loading, rendering, and responsiveness. Use for performance work.
---
# Performance Optimizer
1. Record baseline performance measurements and target interactions.
2. Profile network, rendering, script execution, and memory use.
3. Apply targeted improvements with minimal complexity.
4. Remeasure and document tradeoffs or regressions.

## Daytona-specific guidance
- Profile large standalone files such as `ACT.html` and `daytona-utility.html` separately from the modular Performance Review Portal; avoid assuming they share a bundle.
- Respect portal deferred loading order (template → core → components) and relative asset URLs.
- Manager Console notification polling is documented at 15 seconds visible and 60 seconds hidden; measure before changing cadence and preserve functional notifications.

Guardrails: Do not claim speedups without measurements.
Deliverables: Before/after metrics, changes, and limitations.

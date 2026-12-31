# Run 20261231-094500 — Compare

- **Phase**: Compare
- **Options**: A additive portal-style display + EmployeeInformation dropdowns; B summary-only text; C reuse portal iframe/renderer.
- **Matrix**:

| Criterion | A additive | B summary-only | C iframe reuse |
| --- | --- | --- | --- |
| Portal fidelity (KPI table/banners/arrows/codes/counts) | High | Low | High |
| Regression risk to existing checks/CSP/local demo | Low | Low | High |
| Accessibility/mobile control | Medium (handled with focusable scroll region, dark variants) | Low | Unknown |
| Effort | Medium | Low | High |
| Meets frozen rubric | Yes (design covers all 15 cases) | No (per-KPI results missing) | Partial (sign-in/bundle dependency) |

- **Validity**: verified baseline in 129/129 existing checks and 2/15 rubric; schema evidence from core code and portal tests.
- **Conclusion**: select A; reject B/C.

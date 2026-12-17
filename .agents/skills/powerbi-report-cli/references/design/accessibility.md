# Accessibility for Data Visualization

## Contents

- [Core Principles](#core-principles)
- [WCAG 2.1 / 2.2 Checklist for Dashboards](#wcag-21--22-checklist-for-dashboards)
- [Alt Text Patterns](#alt-text-patterns)
  - [1. Headline + Trend](#1-headline--trend)
  - [2. Chart Structure + Notable Finding](#2-chart-structure--notable-finding)
  - [3. Comparison Framing](#3-comparison-framing)
  - [4. Data-as-Table Fallback](#4-data-as-table-fallback)
- [Keyboard Navigation Reference](#keyboard-navigation-reference)
- [WCAG Contrast Requirements](#wcag-contrast-requirements)
  - [Ratio Formula](#ratio-formula)
  - [Thresholds](#thresholds)
  - [Worked Examples](#worked-examples)
- [Contrast Checking Workflow](#contrast-checking-workflow)
  - [Tools](#tools)
  - [Worked Examples](#worked-examples)
- [Color Vision Deficiency (CVD) Section](#color-vision-deficiency-cvd-section)
- [Power BI Accessibility Grounding](#power-bi-accessibility-grounding)
- [Archetype Accessibility Priorities](#archetype-accessibility-priorities)
- [Accessibility Testing Checklist](#accessibility-testing-checklist)
- [DAX-Driven Alt Text](#dax-driven-alt-text)


## Core Principles

1. **Color never sole signal** (WCAG 1.4.1) — pair w/ shape, label, icon, or pattern.
2. **Contrast floors non-negotiable** — 4.5:1 body text; 3:1 large text + non-text.
3. **Alt text = insight, not chart type** — "Revenue rose 12% QoQ" not "This is a bar chart."
4. **Keyboard navigable** — every interactive element reachable w/o mouse.
5. **Reading order = visual hierarchy** — tab order follows logical story, not creation order.
6. **Min 24×24px touch/click targets** — slicers, buttons, interactive elements.
7. **Design for 200% zoom** — no break/clip when zoomed.

---

## WCAG 2.1 / 2.2 Checklist for Dashboards

| SC | Title | Dashboard Implication | How to Satisfy |
|---|---|---|---|
| 1.1.1 | Non-text Content | Every chart needs alt text | Insight-driven alt text in visual's accessibility pane |
| 1.3.1 | Info and Relationships | Visual grouping programmatic | Tab order + heading hierarchy, not just spatial proximity |
| 1.3.2 | Meaningful Sequence | Screen reader order = visual layout | Selection pane tab order follows reading flow |
| 1.4.1 | Use of Color | Color not only differentiator | Labels, icons, patterns alongside color |
| 1.4.3 | Contrast (Minimum) | Body text ≥4.5:1 on background | Check every text/background pair; WebAIM tool |
| 1.4.11 | Non-text Contrast | Chart bars, lines, icons ≥3:1 on background | Verify data marks vs canvas color |
| 1.4.4 | Resize Text | Text readable at 200% zoom | Avoid fixed px sizes that clip on zoom |
| 2.1.1 | Keyboard | All functions keyboard-operable | Test full report w/ Tab, Enter, Escape only |
| 2.4.3 | Focus Order | Focus sequence logical | Selection pane tab order = reading order |
| 2.4.7 | Focus Visible | Focused element visibly indicated | PBI default focus ring; don't override w/ custom CSS |
| 2.5.8 | Target Size (Minimum) | Interactive targets ≥24×24px | Slicer items, buttons, headers meet min |
| 4.1.2 | Name, Role, Value | Interactive elements have accessible names | Visual titles + alt text; avoid decorative-only visuals |

---

## Alt Text Patterns

Four reusable templates:

### 1. Headline + Trend
```text
"[Measure] [direction] [amount] over [period].
Currently at [value], compared to [reference]."

Example: "Monthly revenue increased 12% over Q3.
Currently at $4.2M, compared to $3.8M target."
```

### 2. Chart Structure + Notable Finding
```text
"[Chart type] showing [measure] by [dimension].
[Key finding]: [specific data point or pattern]."

Example: "Bar chart showing sales by region.
Western region leads at $2.1M, 35% above the next closest."
```

### 3. Comparison Framing
```text
"Comparing [measure] across [N] [dimension items].
[Winner/loser]: [value]. [Runner-up]: [value]."

Example: "Comparing conversion rates across 4 channels.
Email leads at 4.2%. Social trails at 1.8%."
```

### 4. Data-as-Table Fallback
```text
"Data table: [column headers].
Row 1: [values]. Row 2: [values]. ..."

Use only when the above patterns don't apply or for
complex multi-measure visuals.
```

**Rules**:
- Lead w/ insight, not chart type.
- Include actual numbers when available.
- < 150 chars for cards; < 300 for complex visuals.
- Filters change visual's story → update alt text (DAX-driven alt text).

---

## Keyboard Navigation Reference

| Key | Action in PBI Report |
|---|---|
| `Tab` | Next visual in tab order |
| `Shift+Tab` | Previous visual in tab order |
| `Enter` / `Space` | Activate / select focused element |
| `Escape` | Exit visual / deselect |
| `Ctrl+Right/Left` | Move between data points in visual |
| `Alt+Shift+F10` | Open visual header menu |
| `Alt+Shift+F11` | Open filter pane |
| `Ctrl+F6` | Move focus between report sections |
| `Shift+?` | Show keyboard shortcuts dialog |
| `Arrow keys` | Navigate in slicers, matrices, tables |

**Test protocol**: navigate whole report w/ only keys above. Every visual, slicer, button reachable + operable.

---

## WCAG Contrast Requirements

### Ratio Formula

```text
L = 0.2126·R + 0.7152·G + 0.0722·B   (relative luminance, linearized sRGB)
Ratio = (L_lighter + 0.05) / (L_darker + 0.05)
```

### Thresholds

| Element | Minimum Ratio | WCAG Level |
|---|---|---|
| Body text (<18pt regular, <14pt bold) | 4.5 : 1 | AA |
| Large text (≥18pt regular, ≥14pt bold) | 3.0 : 1 | AA |
| Non-text (icons, chart elements, borders) | 3.0 : 1 | AA |
| Enhanced body text | 7.0 : 1 | AAA |

### Worked Examples

| Foreground | Background | Ratio | AA Body | AA Large | AA Non-Text |
|---|---|---|---|---|---|
| `#333333` | `#FFFFFF` | 12.6 : 1 | ✅ | ✅ | ✅ |
| `#3182BD` | `#FFFFFF` | 4.2 : 1 | ❌ | ✅ | ✅ |
| `#6BAED6` | `#FFFFFF` | 2.4 : 1 | ❌ | ❌ | ❌ |
| `#E15759` | `#FFFFFF` | 3.7 : 1 | ❌ | ✅ | ✅ |
| `#FFFFFF` | `#08519C` | 7.9 : 1 | ✅ | ✅ | ✅ |

> Rule of thumb: mid-range hues on white often fail body-text contrast. Test every pair.

---

## Contrast Checking Workflow

### Tools

| Tool | Type | URL / Access |
|---|---|---|
| **WebAIM Contrast Checker** | Web | webaim.org/resources/contrastchecker |
| **TPGi Colour Contrast Analyser** | Desktop | Free download; eyedropper |
| **Stark** | Figma/Sketch plugin | Design-phase checking |
| **Browser DevTools** | Built-in | F12 → Elements → color picker shows ratio |

### Worked Examples

| Element | Foreground | Background | Ratio | Verdict |
|---|---|---|---|---|
| Axis label | `#767676` | `#FFFFFF` | 4.5:1 | ✅ AA body |
| Subtitle text | `#AAAAAA` | `#FFFFFF` | 2.3:1 | ❌ Fails all |
| Chart bar fill | `#4E79A7` | `#FFFFFF` | 4.6:1 | ✅ AA non-text |
| Card value | `#333333` | `#F2F2F2` | 11.3:1 | ✅ AAA |

**Process**: every foreground/background pair → compute/measure ratio. Fix any pair < 3:1 non-text, < 4.5:1 body text.

---

## Color Vision Deficiency (CVD) Section

- **Prevalence**: ~8% males, ~0.5% females have some CVD.
- **Most common**: Deuteranopia (red-green) > protanopia (red-green) > tritanopia (blue-yellow).
- **Safe palettes**: Okabe-Ito (8 colors), viridis, cividis — pass all three CVD types.
- **Simulation**: Coblis, Viz Palette, or Chrome DevTools (Rendering → Emulate vision deficiencies) before shipping.
- **Rule**: any two palette colors indistinguishable under simulation → add secondary channel (label, shape, pattern).

---

## Power BI Accessibility Grounding

| Feature | Purpose | How to Configure |
|---|---|---|
| **Alt text field** | Describes visual to screen readers | Visual → Format → General → Alt text (static or DAX expression) |
| **Tab order** | Keyboard navigation sequence | View → Selection pane → drag visuals into logical reading order |
| **Visual headers** | Interactive menu access | On by default; disable only for decorative visual |
| **Theme contrast** | Global text/background contrast | Theme JSON `foreground` + `background` ≥4.5:1 |
| **High-contrast mode** | OS-level high contrast | PBI respects Windows High Contrast; test w/ it on |
| **Show as table** | Exposes underlying data as table | On by default; data fallback for screen readers |
| **Bookmarks as a11y escape** | Jump to accessible layout | Create "data table view" bookmark as alternative |
| **Focus mode** | Enlarges one visual to full screen | Keyboard: Enter on visual → focus mode available |

---

## Archetype Accessibility Priorities

| Archetype | Priority A11y Concern | Rationale |
|---|---|---|
| **Executive** | Alt text quality | Often consumed via email / read aloud by assistants; alt text IS content |
| **Operational** | Keyboard + target size | Control rooms / kiosks; mouse may be unavailable |
| **Analytical** | Show as table | Power users need raw data; screen readers navigate tables |
| **Narrative** | Reading order | Story depends on sequence; wrong tab order breaks narrative |
| **Comparative** | CVD-safe color + non-text contrast | Color carries comparison; must survive CVD simulation |

---

> Anti-patterns: see references/design/anti-patterns.md

---

## Accessibility Testing Checklist

Run before publishing any report:

| # | Test | Method | Pass Criteria |
|---|---|---|---|
| 1 | Keyboard-only navigation | Unplug mouse; Tab through whole report | Every visual, slicer, button reachable |
| 2 | Screen reader | NVDA or Narrator on Windows | All visuals announced w/ alt text; reading order logical |
| 3 | Zoom 200% | Ctrl+= in browser / PBI Service | No clipping, overlap, text truncation |
| 4 | High contrast mode | Windows Settings → High Contrast | All visuals legible; nothing invisible |
| 5 | CVD simulation | Chrome DevTools → Emulate vision deficiency | All color-coded info distinguishable |
| 6 | Contrast ratios | WebAIM Contrast Checker on all text pairs | Body ≥4.5:1; large ≥3:1; non-text ≥3:1 |
| 7 | Tab order audit | View → Selection pane | Order = visual reading flow (top-left → bottom-right) |
| 8 | Alt text review | Check every visual's accessibility pane | Insight-driven text present; no "chart" or "image" |
| 9 | Touch target size | Measure slicer items, buttons | All ≥24×24px |
| 10 | Data table fallback | Right-click → Show as table on each visual | Table renders w/ correct headers + values |

---

## DAX-Driven Alt Text

Insight changes w/ filters → DAX measure for dynamic alt text:

```text
Alt Text =
VAR _revenue = FORMAT([Total Revenue], "$#,##0.0,,M")
VAR _change = FORMAT([Revenue YoY %], "+0.0%;-0.0%")
VAR _period = SELECTEDVALUE(Calendar[Quarter])
RETURN
    "Revenue is " & _revenue & " in " & _period & ", " & _change & " year over year."
```

**Rules for DAX alt text**:
- < 300 chars after evaluation.
- Always include key measure value + context (period, filter).
- State direction: "up", "down", "flat" — not just number.
- Test w/ actual slicer selections → sensible output in all states.

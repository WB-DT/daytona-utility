# Tone Catalog

## Contents

- [1. Editorial Newsroom](#1-editorial-newsroom)
- [2. Industrial Cockpit](#2-industrial-cockpit)
- [3. Clinical Calm](#3-clinical-calm)
- [4. FT Pink Financial](#4-ft-pink-financial)
- [5. Bauhaus Catalog](#5-bauhaus-catalog)
- [6. Monospace Terminal](#6-monospace-terminal)
- [7. Industrial Dense (Analyst Workbench)](#7-industrial-dense-analyst-workbench)
- [8. Playful Energetic](#8-playful-energetic)
- [9. Minimal Restrained](#9-minimal-restrained)
- [10. Corporate Cool](#10-corporate-cool)
- [11. Scholarly Calm](#11-scholarly-calm)
- [12. Brand-Forward (template)](#12-brand-forward-template)
- [Remixing tones](#remixing-tones)
- [Default tone by domain (when user is silent)](#default-tone-by-domain-when-user-is-silent)


Step 1 `tone` = **open vocabulary** (free-text adjective + short elaboration). Catalog = calibration set, not closed menu. Prefer entry when it fits audience, data, brand, user constraints; else remix or author custom.

`Design Brief:` may use catalog name, remixed name, or short custom phrase if it drives concrete downstream choices. Never force report into an entry.

Each entry maps tone → **downstream choices**:

- Typography pairing (display + body)
- Palette move (cool/warm, accent count, surface)
- Density / rhythm (modular ratio)
- Gridline / border treatment
- Default signature candidate
- Iconography style
- Domain examples

One-word tone ("modern", "professional", "clean") not in catalog → **do one of two**:

1. **Pick catalog entry instead.** "Modern" ambiguous; "Editorial Bold", "Corporate Cool", "Minimal Restrained" are not.
2. **Write short elaboration** pinning it down. "Modern" → "modern editorial newsroom with serif display headings, sans body, single amber accent, no gridlines."

Custom tone must specify:

- Emotional feel / audience posture
- Surface or palette direction
- Typography direction
- Density / spacing direction
- One concrete downstream implication

**Font guardrail:** prefer fonts Power BI reliably supports across Desktop + Service (e.g. Segoe UI, DIN, Georgia, Consolas, Arial, Calibri, Tahoma, Verdana). Catalog font names = design direction; font not guaranteed in Power BI → specify built-in fallback; never assume Service, mobile, embedded match Desktop.

Tone ≠ decoration; it's a constraint easing every later decision.

---

## 1. Editorial Newsroom

> Sunday business broadsheet. Type leads. One sharp accent. Generous whitespace.

| Aspect | Pick |
|---|---|
| Display typography | Serif (Source Serif Pro, Merriweather, or Georgia) at 28–48pt |
| Body typography | Sans (Segoe UI, Inter, or Source Sans) at 11–13pt |
| Surface | Cream `#FAF7F0` or off-white `#F8F9FA` |
| Accent | One — black `#0F172A` for emphasis, or mustard `#D4A30A` for highlight |
| Density / ratio | 1.500 (Perfect Fifth) — strong hierarchy |
| Gridlines | Hairline rules above/below sections; no chart gridlines |
| Borders | None on visuals; section dividers only |
| Default signature | Display serif headlines + tabular numerals on KPIs |
| Iconography | Outlined hairline (1px) — restrained |
| Domain examples | Board quarterly review, annual report, financial publication, news/media analytics |

## 2. Industrial Cockpit

> Dark canvas, instrument panel. High contrast. Color reserved for status, not decoration.

| Aspect | Pick |
|---|---|
| Display typography | Geometric sans bold (Inter Bold, Roboto Bold) at 24–36pt |
| Body typography | Same family, regular, 10–12pt |
| Surface | Dark navy `#120E2A` or near-black `#0E0E10` |
| Accent | Indigo `#5772D9` + cyan `#8CEEEE` for status; muted purple `#7D77A8` for chrome |
| Density / ratio | 1.333 (Perfect Fourth) — gentle, density-friendly |
| Gridlines | Dotted, low-opacity (`#3A3A4A`) |
| Borders | Subtle (`#2A2A3A`); group via background-fill cards instead |
| Default signature | High-contrast status values on dark; status icons in cards |
| Iconography | Filled, geometric — high contrast on dark |
| Domain examples | Ops monitoring, NOC dashboards, on-call wallboards, infrastructure health |

## 3. Clinical Calm

> Cool near-white canvas. Teal/sage accents. Generous spacing. Healthcare, not sterile.

| Aspect | Pick |
|---|---|
| Display typography | Humanist sans (Source Sans, Lato, Inter) at 22–32pt |
| Body typography | Same, regular, 11pt |
| Surface | Cool blue-white `#F0F9FF` |
| Accent | Teal `#0D9488` + sage `#84CC16`; red strictly for genuine alerts |
| Density / ratio | 1.250 (Major Third) — gentle |
| Gridlines | Solid, very-low-opacity (`#E5E7EB`) |
| Borders | 1px hairline `#E5E7EB`, radius 8px |
| Default signature | Calm spacing within space-audit budget; KPI values centered in compact cards |
| Iconography | Outlined, semi-bold stroke; never red except alerts |
| Domain examples | Patient safety, clinical operations, healthcare KPIs, wellness programs |

## 4. FT Pink Financial

> Ref: Financial Times pink broadsheet. Tabular numerals everywhere. Editorial discipline on financial data.

| Aspect | Pick |
|---|---|
| Display typography | Serif (Financier, Source Serif Pro fallback) at 28–48pt |
| Body typography | Sans (Segoe UI, Inter) w/ tabular-looking numeric treatment where values must align |
| Surface | Pink-tinged white `#FFF1E5` (FT pink) |
| Accent | Black `#0F172A` for type; one teal/red for variance signal only |
| Density / ratio | 1.500 — strong hierarchy via type |
| Gridlines | None on charts; thin rules between sections |
| Borders | None |
| Default signature | Tabular numerals throughout + serif display headlines |
| Iconography | Minimal — type carries load |
| Domain examples | Hedge fund / asset-management reporting, earnings dashboards, market commentary |

## 5. Bauhaus Catalog

> Geometric, modernist, functional. Primary colors sparingly. Type-as-signal.

| Aspect | Pick |
|---|---|
| Display typography | Geometric sans (Futura, ITC Avant Garde, or Inter Bold) at 32–48pt; consider all-caps tracking |
| Body typography | Same family, 11–13pt |
| Surface | Off-white `#FAFAFA` |
| Accent | One primary — true red `#E63946`, true blue `#1D3557`, or true yellow `#F4D03F` |
| Density / ratio | 1.333 — modular |
| Gridlines | None or solid hairline |
| Borders | Strong (2px solid) where used; else none |
| Default signature | All-caps tracked headlines + bold geometric ratios |
| Iconography | Geometric / pictogram |
| Domain examples | Design-team dashboards, brand reporting, creative-agency analytics |

## 6. Monospace Terminal

> Developer/quant. Monospaced numbers (maybe all type). Ticker-style KPI bars. Color like syntax highlighting.

| Aspect | Pick |
|---|---|
| Display typography | Monospace (Cascadia Code, JetBrains Mono, Consolas) at 24–36pt OR sans display + monospace numerals |
| Body typography | Monospace 11pt OR sans body w/ mono numerals |
| Surface | Off-white `#F8F8F2` (Solarized-light) or near-black `#0E0E10` |
| Accent | Two syntax-token accents — green `#50FA7B` + magenta `#FF79C6` (Dracula), or muted teal `#268BD2` + amber `#B58900` (Solarized) |
| Density / ratio | 1.250 — dense |
| Gridlines | Dotted, monospace-grid feel |
| Borders | None or 1px subtle |
| Default signature | Monospaced KPI ticker bar across top |
| Iconography | ASCII-style or filled geometric |
| Domain examples | Engineering dashboards, quant trading, observability, dev-team metrics |

## 7. Industrial Dense (Analyst Workbench)

> Off-white surface, dense data, charcoal type, two-color accent. For analyst spending an hour in report.

| Aspect | Pick |
|---|---|
| Display typography | Sans (Inter, Work Sans) at 18–26pt |
| Body typography | Same family, 10–11pt |
| Surface | Off-white `#FAFAFA` |
| Accent | Steel blue `#3B6E91` + burnt orange `#C8742A`; charcoal `#262626` text |
| Density / ratio | 1.250 — packed but legible |
| Gridlines | Solid `#E5E5E5` — packed grids need them |
| Borders | 1px `#E0E0E0` — defines cells in dense layouts |
| Default signature | Tabular numerals + matrix-style page layout |
| Iconography | Filled, small (14–16px) |
| Domain examples | Financial models, ops analytics, sales-pipeline workbenches, IBCS-style variance reports |

## 8. Playful Energetic

> Warm, bright, geometric. Coral + warm accents. Soft shapes. Consumer/lifestyle, not childish.

| Aspect | Pick |
|---|---|
| Display typography | Rounded geometric (Quicksand, Nunito, or Poppins) at 28–40pt |
| Body typography | Same family, 11pt |
| Surface | Warm cream `#FFF7ED` |
| Accent | Coral `#FB7185` + black `#171717`; peach `#FED7AA` for cues |
| Density / ratio | 1.333 — friendly hierarchy |
| Gridlines | None on charts; pill-shaped section labels instead |
| Borders | Rounded (radius 12–16px); soft drop-shadow on primary KPI cards OK |
| Default signature | Pill-shaped KPI cards + warm coral accent |
| Iconography | Rounded duotone — soft, friendly |
| Domain examples | Consumer / retail, lifestyle apps, hospitality, creator-economy dashboards |

## 9. Minimal Restrained

> White canvas, black type, one accent, no chartjunk. "Less is more"; relies on confident hierarchy.

| Aspect | Pick |
|---|---|
| Display typography | Sans (Inter, Segoe UI) at 24–48pt |
| Body typography | Same, regular, 11pt |
| Surface | True white `#FFFFFF` |
| Accent | One — usually black `#0F172A` for type + ONE hue (any) for highlight |
| Density / ratio | 1.500 or 1.618 — strong hierarchy via size (color not doing work) |
| Gridlines | None |
| Borders | None |
| Default signature | Composite KPI focus + rest greyscale |
| Iconography | Omit, or outline-only at small sizes |
| Domain examples | Executive landing pages, primary-metric-with-context reports, story = headline |

## 10. Corporate Cool

> Default for B2B SaaS, enterprise. Cool grey surface, slate type, one tech accent. Restrained, not stark.

| Aspect | Pick |
|---|---|
| Display typography | Sans (Segoe UI Semibold, Inter Semibold) at 22–32pt |
| Body typography | Same family, 11pt |
| Surface | Cool grey `#F1F5F9` |
| Accent | Slate `#334155` + cyan `#06B6D4`; slate-300 `#CBD5E1` for cues |
| Density / ratio | 1.333 |
| Gridlines | Solid `#E2E8F0`, low-opacity |
| Borders | 1px `#E2E8F0`, radius 8px |
| Default signature | Cyan accent on primary KPI/context; rest slate |
| Iconography | Outlined, semi-bold stroke |
| Domain examples | B2B SaaS metrics, enterprise dashboards, internal tooling reports |

## 11. Scholarly Calm

> Stone surface, forest-green + soft-red accents, serif headings, no bright colors. Academic paper.

| Aspect | Pick |
|---|---|
| Display typography | Serif (Merriweather, EB Garamond) at 22–32pt |
| Body typography | Sans (Source Sans, Inter) at 11pt |
| Surface | Stone `#F5F5F4` |
| Accent | Forest `#1C5E47` + soft red `#C2615F`; stone-400 `#A8A29E` for cues |
| Density / ratio | 1.250 — gentle |
| Gridlines | Hairline rules, low-opacity |
| Borders | None or stone-300 hairline |
| Default signature | Serif headings + footnote-style annotations |
| Iconography | Outlined hairline; sparing |
| Domain examples | Research dashboards, academic analytics, policy reporting, public-data viz |

## 12. Brand-Forward (template)

> User provides brand guidelines → brand = tone. *Template*, not fixed entry; adapt to brand typography, palette, signature elements.

| Aspect | Pick |
|---|---|
| Display typography | Brand display font (w/ system fallback chain) |
| Body typography | Brand body font (w/ Segoe UI fallback) at 11pt |
| Surface | Brand-neutral surface (off-white tinted toward brand if defined) |
| Accent | Primary brand color = main emphasis; secondary = context |
| Density / ratio | From brand mood — energetic → 1.5; restrained → 1.25 |
| Gridlines | Match brand rule treatment (none / hairline / dotted) |
| Borders | Match brand container treatment |
| Default signature | Brand's most recognizable visual move (logo placement, header band, accent stripe) |
| Iconography | Brand icon library if provided; else single style matching brand mood |
| Domain examples | Customer-facing branded dashboards, white-label reports, brand-specific marketing analytics |

---

## Remixing tones

Two tones compose if resulting choices coherent:

- **Editorial Newsroom × FT Pink Financial** → serif display + tabular numerals + pink surface. Coherent. ✓
- **Industrial Cockpit × Bauhaus Catalog** → dark canvas + geometric type + primary-color accent. Coherent. ✓
- **Playful Energetic × Clinical Calm** → coral + teal? Pick one. ✗

In doubt → pick ONE, apply cleanly. Muddied tone = no tone.

## Default tone by domain (when user is silent)

Prompt otherwise specific enough → domain = tone recommendation signal. Prompt vague (missing audience, purpose, page count, or filtering depth) → follow root skill's clarification workflow first; offer domain-inferred tone as one option, not permission to proceed silently.

| Domain | Default tone |
|---|---|
| Finance / banking / audit | Corporate Cool or Editorial Newsroom |
| Healthcare / clinical | Clinical Calm |
| Operations / monitoring / NOC | Industrial Cockpit (dark) or Industrial Dense (light) |
| Retail / consumer / lifestyle | Playful Energetic |
| Engineering / observability / quant | Monospace Terminal or Industrial Dense |
| Executive landing / board reports | Minimal Restrained or Editorial Newsroom |
| B2B SaaS / enterprise | Corporate Cool |
| Research / academic / policy | Scholarly Calm |
| Brand-led (user provided guidelines) | Brand-Forward |

Surface recommendation to user or record as assumption in brief — *"Recommended tone: **Industrial Cockpit** (dark canvas, indigo + cyan accents, dense data)."*

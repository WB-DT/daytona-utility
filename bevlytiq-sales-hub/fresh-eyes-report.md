# Fresh-eyes report — BevLytiq Sales Hub

Persona: first-time user (`app-horde-newbie`). Round-4 build (T5-T7 fixed, 2026-12-27; review pass and flag-fix pass 2026-12-28): `1.0.0-dataverse-2026-12-18`, sha256 `28e7f14e659f0926a3dda63cd82ec4a1461e3b2a8f15cb2eef3fb3548ff16d47` (196,824 bytes). Round-3 build (findings below were recorded there, 2026-12-18): sha256 `f1cb62bea8c12ecef54edcf3473e6672c29de146fe81848bd0617e902450b7a3` (195,018 bytes). Run: local static server, headless Chromium, 1440 x 900, demo mode (signed out), fictional sample data. Date: 2026-12-18 (round 3); 2026-12-27 (round 4).

## What the app is and the first action
BevLytiq Sales Hub is a single-file workspace for inside sales reps. The sidebar says **BevLytiq / Inside Sales Hub**. The landing screen greets the rep, says "12 things need you today", and puts the primary **New opportunity** button at the top right. That first action is obvious. On a phone the same action sits behind the **+** button in the bottom tab bar. The desktop tabs are Today, Pipeline, Accounts, Approvals and Price book; Help and shortcuts, Export data, Import data and the rep/settings button are in the sidebar footer.

## Sign-in and demo data
The header pill reads **Demo data** on desktop and phone (round 4, user approved T5 and T6; in round 3 it read "Saved on this device" on desktop and was a dot on the phone). Its tooltip says "Sample data saved in this browser on this device. Use Export data to back it up...". Clicking it opens **Data connection**, which names the three Dataverse tables, says "You are viewing sample data saved in this browser", and offers **Sign in to Dataverse**. On the local origin the dialog also explains that Microsoft sign-in only completes on the published page. Sign-in is also in Settings, in Help text, and in the command palette (type "sign").

## Main task walkthrough (New opportunity)
1. Click **New opportunity**. The dialog explains it needs just the basics and has labelled fields: Account name, Contact name, Phone, Type, Agreement, and "Start the quote now" (checked). A note says existing accounts carry over their address and team details.
2. Fill Account name "Probe Bakery", Contact "Pat Probe", Phone "603-555-0101" and click **Create**. The app opens deal `OPP-26-1012` at stage Quoting, with tabs Overview, Quote and Agreement, buttons Log activity, Add task and Mark lost, the stage path Lead -> Quoting -> Approval -> E-Sign -> Won, and a next-step prompt on the overview.
3. Help explains "How a deal moves" (stage by stage) and lists keyboard shortcuts. Every dialog tried has a visible Cancel/Close/Got it button and closes with Escape; no dead ends were found.

## Findings

| ID | Type | Severity | Area | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|---|
| FE-1 | UX | Low | Demo state label | Open the app in demo mode and read the header without clicking the pill | A new user can tell the data is sample data | The desktop pill says "Saved on this device"; the phone pill is a dot. "Sample data" appears only after opening Data connection. | Landing text; Data connection dialog. **Fixed (round 4, user approved T5 + T6):** the pill reads "Demo data" on desktop (75 x 19) and phone (83 x 44), tooltip "Sample data saved in this browser on this device...", aria-label "Data connection: Demo data". Tests `demo mode: no banner, the demo pill reads "Demo data" and opens sign-in from pill and Settings` and `demo pill: ...`. |
| FE-2 | UX | Low | Pipeline empty search | Pipeline -> type `zzzz` in the search box (board view) | A clear "no deals match" message | Header says "0 deals shown"; each of the five empty columns says "Drop a deal here". "No deals match." appears only in List view. | `#d-main` text. **Later suggestion; not fixed.** |
| FE-3 | Content | Low | Wording | Read Today and deal pages with no training | Sales terms are spelled out or explained in Help | MRR, TCV, BSA and OCS are used without definitions; Help explains stages and shortcuts, not these terms. | Today KPI cards; deal summary. **Later suggestion; not fixed.** |

Counts: 0 Blocker, 0 High, 0 Medium, 3 Low (FE-1 fixed in round 4; 2 later suggestions). FE-1 was found by this persona and fixed in round 4 after the user said yes.

## What was tried and what was not
- Tried: landing screen; pill/Data connection; Help; all five desktop tabs; New opportunity -> deal page; deal tabs; Accounts and Pipeline search with no match; dialog Cancel/Escape; console check after each group (0 errors).
- Not tried: real Dataverse sign-in and live rows (needs the tenant; see live-test notes L1-L5 in `TEST-REPORT.md`).

## The three things that would confuse a new person most
1. Empty column text "Drop a deal here" during a search with no matches (FE-2, later suggestion).
2. Sales acronyms (MRR, TCV, BSA, OCS) with no glossary (FE-3, later suggestion).
3. None left from round 3: FE-1 (not knowing the data is sample data) is fixed — the header pill now reads "Demo data" on desktop and phone.

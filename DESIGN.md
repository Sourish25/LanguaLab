# LanguaLab Design Direction

> Full-screen High-Contrast Dark Bento design system for LanguaLab, adapting the visual grammar of the design reference exclusively to English language proficiency, mistake clearance, and classroom test distribution.

## Design Read & Dials

- **Reading this as:** Academic English proficiency, mistake clearance, and classroom test distribution platform for learners and instructors, in a **Full-Screen High-Contrast Dark Bento** visual language.
- **Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 1`

## Rationale (R-31 Compliance)

- **Color Palette (R-29):** A full-screen pure-black (`#000000`) application shell houses dark charcoal (`#161616`) bento cards. Two core accents carry strict semantic meaning: **Electric Lime** (`#B8F25A`, dark `#000000` ink on fill) signals mastery, passed sections, valid progress, and primary actions; **Tangerine Orange** (`#FF8A1E`, dark `#000000` ink on fill, `#FF9E44` text on `#161616`) signals unresolved mistakes, blocked sections, and clearance alerts. Crisp **White** (`#FFFFFF`) provides high-contrast structure, active rings, and unseen question pool capacity, while `#A3A3A3` muted text maintains `>= 7.0:1` WCAG AA contrast on `#161616` cards.
- **Typography (R-06):** `Barlow Condensed` (700/800, uppercase, `-0.01em` tracking) anchors page titles and bento card headers with an athletic editorial voice; `Plus Jakarta Sans` (400/500/600/700) ensures clear legibility across form fields, MCQ options, and multi-paragraph reading passages; `JetBrains Mono` (500/600, `tabular-nums`) aligns numeric KPIs, `X / 4` skill scores, capsule counts, and classroom codes.
- **Fixed Dark Shell (R-21, R-34):** Because the visual identity depends on a full-bleed pure-black shell and high-contrast charcoal bento cards, LanguaLab ships a single verified dark shell (`color-scheme: dark`) rather than a partially styled theme toggle.
- **Radius & Surface Hierarchy (R-11):** Structural scale differentiates containers from interactive controls: full-bleed edge-to-edge outer shell (`0px`), `22px` bento cards, `14px` inner panels/tiles, `12px` form inputs and MCQ option cards, and `9999px` circular/pill navigation tabs, filter dropdowns, chart capsules, and rail buttons.
- **Layout & Bento Charts (R-05, R-14):** Role-separated authentication gates Student and Teacher workspaces cleanly. Inside the shell, a top pill bar (monogram disc, nav pills, expandable search pill, integrity/classroom badge, `@handle` profile chip with notification count and Sign Out) pairs with a left circular icon rail (`44px` buttons + `+` quick action) and a 4-widget data-driven bento analytics grid (attempt accuracy sparklines, skill/tier dot matrix, stacked question-pool capsule bars, and 3-section progress timeline bars) followed by skill mastery cards, Mistake Vault clearance, and 3-section assessments.
- **Motion & Elevation (R-10, R-12, R-19):** Crisp `1px` `rgba(255, 255, 255, 0.08)` borders separate bento cards with zero stacked glassmorphism or ambient glow clutter; shadows are reserved strictly for modal `<dialog>` overlays and floating reminder/integrity toasts (`MOTION 1`, honoring `prefers-reduced-motion`).

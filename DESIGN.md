# LanguaLab Design Direction

> Inferred from user brief ("very clean, good looking, modern, eye catchy, professional and easy to understand", modeled as an institutional English language lab like Lanquill with Google-Classroom-style teacher assignment distribution).

## Design Read & Dials

- **Reading this as:** Academic English proficiency & mistake-clearance platform for learners and instructors, in a **Warm Editorial Studio** visual language.
- **Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 1`

## Rationale (R-31 Compliance)

- **Color Palette (R-29):** Warm alabaster paper (`#F7F5F0` / dark `#0F141B`) reduces eye strain during multi-paragraph reading passages. Core colors are **Deep Forest Teal** (`#0F5C53` / `#3BB2A3` dark) for active progression and mastery, and **Oxford Navy** (`#1D3557` / `#8EB4E6` dark) for structural hierarchy and Teacher Classroom framing. One deliberate accent, **Warm Terracotta** (`#C2410C` / `#F59E7B` dark), spotlights Mistake Vault reminders and blocked pass gates so missed items immediately draw focus without rainbow clutter.
- **Typography (R-06):** `Fraunces` (editorial serif) anchors page headings and reading passages to signal literary and academic authority, paired with `Plus Jakarta Sans` for crisp, high-legibility controls and options, and `JetBrains Mono` strictly for tabular numbers (`X / 4` skill scores, section counts, classroom codes).
- **Layout & Hierarchy (R-05, R-14):** Asymmetric 60/40 top workspace on the Home screen places the 4-Skill Mastery Matrix (`Grammar`, `Vocabulary`, `Listening`, `Reading`, each out of `4`, explicitly excluding Speaking and Writing for now) alongside the interactive Home Mistake Vault tab and clearance reminders, followed by 3-section difficulty-distributed tests.
- **Motion & Surfaces (R-10, R-12, R-19):** Tactile `1px` crisp paper borders with zero generic glow-everywhere or stacked glassmorphism; subtle elevation shadow reserved exclusively for native modal `<dialog>` overlays and active reminder alerts; restrained CSS transitions (`MOTION 1`, respecting `prefers-reduced-motion`).

# Tutorials: organisation

Approved 2026-12-27.

**Why**: 14 tutorials were listed in full in both the Help menu and Settings, by level. Subjects were hard to find (AI was split over three levels).

**Design**
- Topics replace levels: First steps ("Les bases" in French, as a tour is already named "Premiers pas"), Data and calculations, AI, Expert (`TOUR_TOPICS`).
- The recommended order (`TOUR_IDS`) is separate from the topics and does not change. It drives "Next".
- Help menu: progress, Next (or Resume when a tour was interrupted), the four topics with their progress (each opens the full list at that topic), Shortcuts, About.
- Settings > Guided tours: a Next card, then the full list by topic, with description, number of steps, exercise badge and completed badge.
- The award is given for completing a topic. Saved progress is unchanged.

**Not included**: durations in minutes (never measured), paths by role.

**Approaches considered**
- Topics + Next: chosen. Easy to find a subject, and beginners keep a path.
- Levels + Next: smallest change, but subjects stay hard to find.
- Paths by role: tutorials would repeat across paths.

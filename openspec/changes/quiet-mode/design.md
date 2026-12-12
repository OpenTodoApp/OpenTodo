# Design

## D1. Fewer properties, not a second design

Quiet mode is the same components with fewer visible properties. Each component that shows an optional property (a count, a ring, a second row line, a glance card) reads one flag, `quiet`, and leaves that property out. No component gets a quiet variant of its own, so quiet mode costs nothing to keep in step with the rest of the interface. It builds on what exists: "Show on rows", density, Simple lists and the briefing switch keep working, and quiet mode wins where they disagree.

## D2. One switch

A single switch, not levels ("normal, calm, quiet"). Levels would be one more decision for the people who need fewer decisions.

## D3. Reachable, never removed

Every property quiet mode hides stays one tap away: the task page shows every property, Statistics every count, the project menu its progress. Quiet mode never hides an overdue state: an overdue task keeps its date in words ("Yesterday").

## D4. Interface budget

Quiet mode only lowers the counts of `docs/interface-guide.md`: chrome above a list's first item drops to one row on Today, visible task properties to at most two (title and date), sidebar destinations and scroll regions are unchanged. The layout check measures each list at 390 and 1280 px with quiet on.

## D5. Data model

One additive field on the personal `user_prefs` entity, `quiet` (string, `""` off, `"on"` on), like `density`. No op is renamed; older apps ignore it.

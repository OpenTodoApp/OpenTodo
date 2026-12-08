# Design

## Context

The space switch is `SpaceSwitch.tsx` over `SegmentedControl` (text labels in equal grid columns, a WAI-ARIA radiogroup with roving arrows, "two to five" options by its own comment). Its options are hard-coded to Tasks and Notes, with an icon ternary for the rail. `lib/sidebarSpace.ts` stores `ot.sidebar.space` and reads it as a two-way value (`=== 'notes' ? 'notes' : 'tasks'`). `spaceOfView` maps `notes` to Notes, a neutral view to `null` (keep), and everything else, `habits` included, to Tasks. `Sidebar.tsx` shows the switch only when `on('notes') && !all`. The Notes space draws its nav and the lazy `notes/NotesSidebar.tsx`.

A habit is a recurring task with `habit: true`. `habits/useHabitsModel.ts` already groups open habits by part of the day (morning, afternoon, evening as "This Evening", any as "Any time") with a Graduated group, and knows each habit's current occurrence. `useHabitsEnabled` (`lib/habitPrefs.ts`) is the workspace feature `habits` and the user's own Habits switch. Habits is a More entry (`sidebarDestinations.tsx`) and is in `PROMOTABLE` (`lib/appearance.ts`).

The archived `notes-space` design (D1 to D4, 2026-11-13) set the pattern this change follows: a switch that is not a destination, device state, the route decides the space, and the feature leaves More with its stored promotion kept.

## Goals / Non-Goals

**Goals:** a switch for up to five spaces that keeps its width and reads in every language; a Habits space with the habits one step away; Habits out of More.

**Non-goals:** checking in from the sidebar; a fourth or fifth space (the switch allows them, none is added); new keys; any change to the Habits screen or a habit's page.

## Decisions

**D1. Icons, with the name on the selected option only.** `SegmentedControl` gets an optional `icon` per option and `labels="selected"`. Unselected options are a square of the control's height (28 px with a fine pointer, 44 px on touch) holding the icon. The selected option takes the rest of the row with its icon and name, and ends with an ellipsis when the name does not fit. Every option keeps its name as `aria-label` and in a `Tooltip`; the radiogroup semantics, the roving tab stop and the arrows are unchanged. The width moves on selection with `--motion-fast`, not at all with reduced motion. This is Material's pattern for 3 to 5 destinations with the label shown on the selected one. It keeps the `nav-label-icon` rule (icon with text) where the user is, and names the others.

Alternatives considered:
- Equal thirds with labels: "Gewohnheiten" in 76 px does not fit.
- Icons only: the rule's own anti-pattern (icon-only nav harms discoverability), and the selected space would read only by its tint.
- The space in the workspace menu: frees the row but makes switching two clicks and hides the spaces.
- A column of spaces left of the sidebar: a fourth column against rule 1 of the interface guide, and 48 px off names that are already cut.

**D2. Icons.** Tasks `list-checks` and Notes `notebook-pen` stay; Habits uses `leaf`, its More icon since `habits-home`. All three are in the curated set the icon lint checks.

**D3. Which spaces are on.** `useSpaces()` returns Tasks, then Notes when `on('notes')`, then Habits when `useHabitsEnabled()`, and none while All workspaces is current. The switch renders when there are two or more. `readSpace` accepts only a space that is on and reads anything else as Tasks, so a device that stored `habits` before Habits was turned off falls back without writing.

**D4. The route decides.** `spaceOfView('habits')` is `habits`, so the Habits screen and `/habits/<id>` show the Habits space. Habit tasks shown in other lists are task screens and stay in Tasks: the space follows the screen, not the item.

**D5. The Habits sidebar.** `habits/HabitsSidebar.tsx`, lazy like `NotesSidebar`, renders a **Habits** item and one `SidebarGroup` per part of the day that has an open habit, then the folded Graduated group, all from `useHabitsModel`, so the sidebar and the screen group alike. A row is a `SidebarItem` with a leading dot in the habit's colour (`data-hue`, the habit visual language). Its trailing mark is a 12 px filled ring for done today, an empty ring for due today, and nothing when today has no occurrence. The mark's meaning is in the row's name ("Read, due today"), so it never relies on colour alone (`color-not-only`). Rows have no menu: a habit's actions are on its page. No count on the Habits row, by the sidebar rule that only Inbox and Today count.

**D6. Habits leaves More and the promotions.** `moreEntriesOf` drops `habits` and `PROMOTABLE` drops `habits`. A stored `habits` entry stays in `user_prefs.sidebar` and is ignored, as `notes` was (notes-space D4). An older client still shows it promoted, which is harmless. Appearance → Sidebar loses its Habits switch.

**D7. Data model, budget, size.** No op field, no route, no server change; nothing is written that was not written before. No dependency: image size and memory unchanged. The Habits sidebar lands in its own lazy chunk; `scripts/bundle-budget.mjs` is the check. Interface budget: the switch is not a destination, and the Tasks space's primary destinations drop from at most 6 plus promoted Habits to at most 6; the switch stays one row (with `sidebar-room` the Add task row is gone, so a sidebar with both changes has one row less than today); the sidebar keeps one scroller; no new shortcut (`g` then `Shift+H` keeps its key).

## Risks / Trade-offs

- **Only the selected space shows its name.** → Each icon has a tooltip and an accessible name, and the spaces stay at most five. If the trial shows people miss the names, the fallback with three spaces is equal thirds with icons and labels from 320 px of sidebar width, which needs a resizable sidebar wider than today's 256 px.
- **People who opened Habits from More look for it there.** → `g` then `Shift+H` and the palette are unchanged; the release note and `docs/habits.md` say where it went.
- **A habit with no part of the day and one with `evening`.** → They follow `useHabitsModel`'s grouping, the same as the screen; the tests use the screen's fixtures.
- **Two changes edit the sidebar's top.** → `sidebar-room` and this change touch neighbouring rows; whichever lands second rebases. Neither depends on the other.

## Migration Plan

One pull request. No data migration. A stored promotion of `habits` is kept and ignored. Reverting is reverting the commits; the stored promotion then shows again.

# Proposal

## Why

Habits has its own screen, page, Today strip and phone layout (the "Habits area" of the ROADMAP), but in the sidebar it is one entry inside the folded More group. There, the habits themselves are not one step away. Notes got its own place in 1.4 as a sidebar space. The owner wants Habits to be the third one.

The space switch cannot take a third option as it is. Its two equal halves are 114 px each in the 256 px sidebar. A third option at 76 px cannot hold "Gewohnheiten" or "Aufgaben", and the spec forbids widening a half. Looked at on the seeded preview on 2026-12-07 (`shots/ideas/habits-1280-light.png`, `notes-1280-light.png`).

## What Changes

- **The space switch holds up to five spaces.** Each option is an icon. The selected option also shows its name, and the others give the selected one their room. Every option is named in its tooltip and to assistive technology, and the arrow keys move between options as today. The switch keeps its width and place in every space, and with fewer than two spaces on it is not shown.
- **Habits becomes a space.** Opening it shows the Habits screen. In place of the task destinations, its sidebar shows:
  - **Habits** (the board).
  - The open habits, grouped by part of the day (Morning, Afternoon, This Evening, Any time). Each habit is a row with its colour, its title and whether today's check-in is done, and opens the habit's page.
  - A folded **Graduated** group.
- **Habits leaves More.** It is no longer a More entry and no longer promotable. A stored promotion of `habits` is kept and ignored, as for Notes in 1.4. `g` then `Shift+H` and the command palette still open Habits, and now also show the Habits space.
- **The route decides the space**, as for Notes. The Habits screen and a habit's page show the Habits space. Habit tasks shown in task lists (Today's strip, a project) stay in the Tasks space.
- **Habits off means no Habits space**, the same way Notes off removes Notes. When only Tasks is left, there is no switch at all.

The space is device state and every row reads local data, so the space works offline and follows check-ins from other devices after sync. Nothing new is written.

Out of scope: a sidebar check-in button (rows open the habit page; the screen keeps check-ins); paused or archived habits (no such field exists); a new keyboard key; the phone tab bar; Habits in All workspaces (that view keeps no switch); the Habits screen's own layout.

Advances the ROADMAP section "Habits area" ("Habits get their own place").

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: "Sidebar spaces" covers Tasks, Notes and Habits with an icon switch; "The sidebar keeps its width between spaces" replaces the equal halves; "Destinations of features that are off" names the space switch for Habits too.
- `habits`: "Habits screen" becomes the home of the Habits space instead of a More destination.
- `keyboard-shortcuts`: "Go keys choose the sidebar space" adds `g` then `Shift+H` showing the Habits space.
- `appearance-preferences`: "Sidebar destinations preference" no longer offers Habits.

## Impact

- Changed: `web/src/ui/SegmentedControl.tsx` (an icon per option, and a mode where only the selected option shows its label), `web/src/app/SpaceSwitch.tsx`, `web/src/lib/sidebarSpace.ts` (a `habits` space, the stored value read as one of the known spaces), `web/src/app/Sidebar.tsx`, `web/src/app/sidebarDestinations.tsx` and `web/src/lib/appearance.ts` (Habits out of More and `PROMOTABLE`), `web/src/app/AppearanceSection.tsx` (no Habits switch).
- New: `web/src/app/habits/HabitsSidebar.tsx` (lazy, like `notes/NotesSidebar.tsx`).
- Tests: `web/src/app/sidebarSpace.test.tsx`, `web/src/app/sidebar.test.tsx`, `web/src/ui/SegmentedControl.test.tsx`, a new `web/src/app/habits/habitsSidebar.test.tsx`; stories `web/src/ui/SegmentedControl.stories.tsx` and `web/src/app/sidebar.stories.tsx` (a `HabitsSpace` story).
- Docs: `docs/interface-guide.md`, `docs/habits.md`, `docs/notes.md`.
- No op field, no route, no server change, no environment variable, no dependency.

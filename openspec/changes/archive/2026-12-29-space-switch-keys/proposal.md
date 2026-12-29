## Why

With "Show shortcut hints" on, every sidebar destination prints its `g` key, but the space switch under the workspace control (Tasks, Notes, Habits, Goals, People) shows none: its tooltips name only the space, and Goals and People have no key at all. With five spaces in a sidebar of normal width, the selected space's name is also cut to its first letter ("P"), since the other four keep their 44 px targets (#3834).

## What Changes

- Every space has a key that opens its home: Tasks `g Shift+V` (the start view), Notes `g e`, Habits `g Shift+H`, and two new registry entries, Goals `g Shift+G` and People `g Shift+O`, which do nothing while that space is off.
- The switch's tooltips, in the row and in the icon rail, name the space and its key, as every icon control's tooltip does.
- The selected space shows its name only when the whole name fits; otherwise it shows its icon alone, highlighted, and the name stays its accessible name and tooltip. The other options keep their 44 px.

## Out of scope

- Key badges printed inside the switch's icons: an icon square has no room for a two-step key, so the key lives in the tooltip like other icon controls. A visible badge would be a new layout and go through the workbench first.
- A palette command for Goals.

ROADMAP: none (a fix to the sidebar spaces and shortcut hints).

## Capabilities

### Modified Capabilities

- `app-shell`: the space switch's keys and when the selected name shows.

## Impact

- `web/src/ui/SegmentedControl.tsx`, `web/src/app/SpaceSwitch.tsx`, `web/src/lib/shortcuts.ts`, `web/src/app/Shell.tsx`, the palette's Go to People, locales, `docs/keyboard.md` (generated).
- Interface budget: no new row or destination; the two new keys are registry entries without a conflict (`npm test` checks the registry).

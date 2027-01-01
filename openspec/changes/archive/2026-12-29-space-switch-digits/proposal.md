## Why

With "Show shortcut hints" on, the sidebar's space switch (Tasks, Notes, Habits, Goals, People) still printed no key, while every destination under it prints its `g` key: space-switch-keys put the keys in the tooltips only, and an icon square has no room for "G then Shift+G". Of three workbench variants (A the second key in the corner, B digits by position, C rows while hints are on) the maintainer chose B on 2026-12-29. Factory: OT-1421.

## What Changes

- `g 1` to `g 5` open the space at that position among the spaces that are on; a position with no space does nothing.
- While hints are on, each option of the switch (row and rail) shows its digit as a small keycap in its bottom end corner; the switch keeps its size.
- The switch's tooltips name the position key.

## Out of scope

The named keys (`g e`, `g Shift+H`, `g Shift+V`, `g Shift+G`, `g Shift+O`) stay as they are; the phone tab bar.

ROADMAP: none.

## Capabilities

### Modified Capabilities

- `app-shell`: "Space switch keys and names".

## Impact

`web/src/lib/shortcuts.ts`, `web/src/app/SpaceSwitch.tsx`, `web/src/app/Shell.tsx`, `web/src/ui/SegmentedControl.tsx`, locales, `docs/keyboard.md` (generated). No data model impact, no dependency.

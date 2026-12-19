# Steady places on the phone

Two reports from a person using the new phone UI (issues #3237 and #3238).

## Why

- On Habits the round add button disappears: every other list keeps it, so it reads as a bug, and the screen's add is a small **+** in the header instead.
- On the Projects tab the Notes, Habits and Calendar tiles come after the project cards, so their place depends on how many projects there are and the thumb never learns where they are.

## What Changes

- On a phone the Habits page keeps the round add button, and it starts a new habit, as it starts a note on Notes. The header's **+** goes, so the screen has one add.
- On the Projects tab the Notes, Habits and Calendar tiles come first, above the project cards, so they are always in the same place.

Not **BREAKING**. No op field, no server change, no new environment variable. The native frames (iOS, Android) draw the add button from the web app's chrome report and already hand a non-task add back to the web app, so they follow without native code.

## Out of scope

- The desktop Habits screen and the tablet rail.
- A habit's own page (`/habits/<id>`): it keeps no add button.
- Moving the tiles into the tab bar or the drawer.

ROADMAP.md: polish of "Calm mobile" (phone UI).

## Capabilities

### Modified Capabilities

- `phone-ui`: the Projects tab's tile order; the add button on Habits.

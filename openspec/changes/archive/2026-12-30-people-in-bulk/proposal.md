# Many people at once

## Why

Putting twenty imported people into circles means opening twenty pages. The list has no keys of its own, and People cannot stand in the phone's tab bar. The maintainer chose this as the last phase of the plan for People on 2026-12-30, and from the drawings one person at a time ("A") after an import.

## What Changes

- **Select people** in the ⋯ menu of Everyone, with the ticks, bar and keys of tasks and notes: a circle, a rhythm or the archive for all of them, each one step of Undo.
- After an import, those added without a circle are shown one at a time: a tap on a circle puts them in it and brings the next.
- People is one of the places the phone's tab bar can hold.
- Keys in the list: `j`/`k` or the arrows move, Enter opens, `c` says in touch today, `x` or Space ticks.

## Impact

- Spec: `people`.
- Web app only. `user_prefs.tab_bar` may hold `people`; an older client shows a default place instead. No new field, route or dependency.

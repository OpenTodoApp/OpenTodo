# Proposal

## Why

`project-notes-together` lists a project's notes on its page in the web app. Native screens are on by default on iPhone and Android phones, and their project list is drawn in Swift and Kotlin from the `list` view, so phone users would not see the notes. The coordinator asked for the same group there.

## What Changes

- The `list` view of a project carries the project's standalone notes (not shelved), newest change first, at most 5, as end cards after the tasks: each the note's title (or its first line) and "Note · when it changed", opening the note.
- Past five, one more card "Show all (n)" opens Notes narrowed to the project, through a new address `/notes?project=<id>` that the Notes page takes as its project chip once.

No Swift or Kotlin change: both apps already draw a card of an unknown kind as a plain card that opens its route (bridge contract `ShellListCard`). No contract, op field, route, environment variable or dependency change. Not **BREAKING**.

## Out of scope

- Make task and the note's menu on the native card: a tap opens the note, whose menu has them.
- A native heading for the group: a heading would need a new card kind drawn in both apps.

ROADMAP: none; follows `project-notes-together`.

## Capabilities

### Modified Capabilities

- `project-notes`: the project's notes in the native list.

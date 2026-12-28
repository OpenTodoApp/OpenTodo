# Design

## D1 Cards, not a new part of the contract

The engine decides what a list holds (mobile/README "one engine, native surfaces"). The `list` view already has cards: `end` cards are drawn after the sections, and a kind the app does not know is drawn plain, title and summary, opening `route` (Android `CardRow`, iOS `CardRow`). The notes ride on that: kind `project-note` per note, `project-notes-all` for Show all. Apps already installed draw them, and nothing needs compiling on the native side. Each card's summary starts with "Note" so a card reads as a note without a group heading. The rows come from the same `projectNotes()` as the web group (ProjectNotesGroup), so both show the same notes in the same order.

## D2 An address for Notes on a project

A card opens a route, and Notes kept its project chip only in device storage (noteCollections). `/notes?project=<id>` is taken once by the Notes page as its `in:` chip (the chip shows the project's current name by id) and dropped from the address with `history.replaceState`, so Back and a reload do not apply it again.

## Data, budget

No data model change. The list view's chunk (ListViewHost) is lazy and now reads the notes table; the first load is unchanged. No new shortcut; the native screen gains no chrome above the first row (the cards are at the end).

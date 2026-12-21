# Design

## Decisions

### D1. A field, `shelved_at`, not a label or a project

A nullable instant on the note (`kNullableNumber`, default null), last writer wins like `template`. A label would show in the label picker and could be removed by accident; a project would move the note out of its project. The instant lets Resurface and Statistics later tell when a note was shelved.

### D2. Out of the lists, in the search

A shelved note leaves what the page shows without words: the List (Pinned and Recent), the Stream, the Graph and the sidebar's recent notes. Pinned shelved notes leave Pinned too: shelving is the stronger choice. Words typed in the search field, and the palette, still find it; its row carries the word "Shelved" where a template carries "Template". The `shelved` chip lists only shelved notes, so a person can browse the shelf; the page menu's "Shelved notes" turns that chip on and off, so the shelf has a way in without knowing the word. On the shelf the header counts shelved notes, the Stream hides its composer (a new note would not be shelved) and rows drop the word "Shelved", which the chip already says. A pinned shelved note leaves the sidebar's Pinned too.

The filter runs on the device in the page's existing pipeline: tokens first, then the shelf rule (dropped when there are words or the `shelved` chip), then the order.

### D3. The word is a bare search word

The plan wrote `is:shelved`. The search field's grammar has bare words for flags (`pinned`, `template`, `orphan`), so the token is `shelved`, a chip like the others.

### D4. Keys and places

- `e` on the focused note, or on the ticked notes (bulk), shelves; on a shelved note it unshelves. `e` is free in the Notes view.
- The note menu: Shelve / Unshelve just above Delete, where removal-like items go. The bulk Actions: Shelve, or Unshelve when every ticked note is shelved, after Pin.
- One Undo per action; the toast says "Shelved" or "{n} notes shelved".
- Viewers are offered none of it: the field is part of the shared note, so a viewer cannot write it.

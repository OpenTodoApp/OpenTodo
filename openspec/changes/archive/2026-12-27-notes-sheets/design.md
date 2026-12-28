# Design

## Context

`notes-atlas` (2026-12-19) made Notes a home above a list, and an open note a page with a toolbar above its text and a margin beside it. The prototype the maintainer chose replaces the home with a wall and takes everything from around the note.

## Goals / Non-Goals

**Goals:** a note can be recognised and read from the wall; an open note is its text; nothing that worked stops working (search, chips, sort, ticking, menus, keys, offline, encryption).

**Non-Goals:** new data on a note; a second design for project and task notes.

## Decisions

### D1. The Sheets are the page's first mode

`/notes` is the Sheets and `/notes?view=list` the List, so links and bookmarks keep opening Notes. The device keeps the last mode under the same key. Earlier versions wrote `list` there on every visit, chosen or not, so that word opens the Sheets and a List chosen from now on is kept as `rows`.

Alternative: the Sheets replace the List. Rejected: a list of rows is still the fastest way through many notes, and the best one for a screen reader.

### D2. A sheet draws the note itself

`sheetOf` (`lib/noteSheet.ts`) takes a note's first file and the start of its Markdown, cut between lines and never inside a drawing, and the existing `Markdown` component draws it, so a checklist, a table or a formula looks as it does in the note and no second renderer exists. The drawing is `inert` under one button that covers the sheet: one Tab stop for a note, and no link inside a control. Pictures load as the note's own do, through `useEmbeddedImage`, encrypted ones included, and only when they come near the screen.

The wall is a CSS grid with 4 px rows: a `ResizeObserver` gives each sheet the rows its height needs, so the DOM keeps the order of the notes and the tab order is the reading order. CSS columns were rejected (they order notes down each column), and so was `grid-template-rows: masonry` (not in every browser the app supports). Sheets mount a few a frame; 50 at a time as before.

The page lies on the canvas while the wall shows, by an attribute on the root: a `:has()` on the page's frame would cost every style pass.

### D3. Projects over the wall are the `in:` chip

The chips set the token that the search field already understands, so filtering, the project of a new note and the kept choice are one code path. The chosen project is then not drawn a second time in the field.

### D4. The heads of the wall

Today is the one sheet in the accent colour, because it is the one that is written in from the wall. From your notes keeps its five tasks. Both are only there without words and chips.

### D5. An open note is one sheet

The column is 42.5 rem wide. A container query on the page, not on the window, decides what fits beside it: from 52 rem the note's corner buttons stand outside the text, from 57 rem pictures run wider. The outline's column becomes marks: the names are in the DOM at all times, only unseen, so a screen reader reads them and `Ctrl+Shift+O` still works. Details open as a panel at every width, which removes the margin, its stored state and its breakpoint.

### D6. The bar is at the foot

The editor draws its toolbar into a slot at the end of the page that sticks to the foot of the scroller, so it is in reach on a long note and is never between the title and the text. On a phone it is above the keyboard and only while writing, as the keyboard is.

### D7. The compact header stays

The prototype had a large page title over the wall. The decision of 2026-12-24 (one compact header on computers) stands, so the wall has it too.

### D8. Pins in the API, the CLI and MCP

A pin is an entry `note:<id>` of `user_prefs.favourites`. The two routes edit that list with the function `set_favourite` uses, and write through `ApplyStrict` as the other REST writes do. `pinned` is added to a note's representation on the way out and dropped on the way in: it is the caller's, not the note's, so it is never part of the synced row.

Alternative: a `pinned` field in `PATCH /api/v1/notes/{id}`. Rejected: a viewer may pin a note they cannot edit, and one body would write two entities with two permissions.

## Risks / Trade-offs

- [Fifty notes drawn with formulas and diagrams cost more than fifty rows] → they mount a few a frame, a drawing over 4,000 characters is left out, and the List is one key away.
- [The favourites list is one string, last writer wins] → unchanged; a pin from a script and one from an offline phone converge to the later write, as two devices already do.

## Migration Plan

No data changes. An older app ignores the new response field; a newer CLI on an older server gets 404 from `pin` and says so.

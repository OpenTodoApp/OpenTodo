# Design

## Context

Notes grew six features in one day (formulas, diagrams, callouts, embeds, versions, journal) and a Studio layout that put them in an Insert bar and a Details panel beside a note docked next to the list. Three areas got crowded: the list, the docked pane and its two toolbars. pixari picked Atlante from three structures: home first, then pages.

## Decisions

### D1 Notes are pages

A standalone note (and a daily note) opens as its own page at every width, as it already did on a phone. The docked pane beside the list, its resize handle and stored width go. Tabs of open notes stay, above the note, from 768 px and only once two are open, so a single note does not repeat its title.

Alternative: keep the dock and add a home above the list. Rejected: the dock is what made the page feel cramped; a page gives the note room for a margin.

### D2 The notes home

With no words and no chips, the list's top is the home: Today (only with daily notes on), From your notes (five newest open tasks from notes) and Pinned as cards. Cards show what a note holds, read from its Markdown (`noteHolds`): checklist progress and chips for Formula, Diagram, Table, Callout and Note. Pinned rows leave the list's groups: the list is **All notes**, every note, so nothing moves when pinning. Every width opens the List by default; a phone that picked Stream keeps it.

### D3 The margin and the sidebar

On ≥1100 px the note page has a margin (On this page, Connections, Version history, Info), shown by default and toggled with Details in the note's menu. Version history is one button that opens the versions dialog, so opening a note asks nothing of the server. Below 1100 px Details opens as a sheet. The sidebar's Notes space lists Pinned and Projects (the projects that hold notes, fullest first, at most eight); a project opens the list with its `in:` chip through a window event and the stored chips, so an open page and a page opened later both get it. "Projects" is the app's own word; the prototype's "Collections" would add a term.

### D4 One toolbar

The formatting row is always shown on a note page and ends with **Insert**, which opens the grid of every block (the former More). The Insert bar's fitting logic goes; below 640 px Insert is an icon named for assistive technology.

### D5 Clean previews and Stream cards

Previews (list rows, cards, Today) drop math and Mermaid fences and display math (`withoutDrawn`); search keeps them. Stream entries are cards with gaps; drawn blocks are cut with the entry, never scrolled.

## Risks

- People used to the docked note lose the list beside it on a computer. Back and the tabs keep moving between notes quick.
- The home adds work to the list's first paint; it reads the same local data, and the tasks section is capped at five.

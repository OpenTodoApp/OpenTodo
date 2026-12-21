# Design

## D1. The journal is a place of the Notes page

`/notes/journal` is a route of the Notes page like a daily note's day: docked in the panel beside the list on a computer, its own page on a phone, in its own chunk. Its days are the live notes whose id is the account's daily note id of their `day` (daily-notes D1), so a note that merely has a `day` from an import is not listed. It renders each day's Markdown read-only; nothing in it writes.

## D2. One month for the journal and the header

`CalendarGrid` takes `noted` (a set of days and a word for them): each such day gets a dot and its label says so. The journal shows it at the top; a daily note's header opens it in a popover (calendar button before ‹ and ›) with a Journal button under it. Both open the picked day; a day without a note opens as its draft, so picking writes nothing.

## D3. Links to a day are links to its note

A link to a day is an ordinary note link (`?note=<daily note id>`), so storage, sync, the server's link index, Linked references and the graph need no change. The picker reads the query with the quick-add date reader (the user's quick-add languages) plus the three relative words; a query with other words ("friday review") or a repeat ("every friday") names no day. Since a link to a missing note reads muted, the day's note is written when the link is made (the same write as typing into its draft). The relative word is resolved once: "tomorrow" written today stays tomorrow's date.

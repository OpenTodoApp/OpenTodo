# Design

## D1. Members first, then People

`&name` keeps its member rules (quick-add-assignee). Only a token that names no member, or any token where nobody can be assigned (no target project, a personal one), is matched against the user's people: whole name without spaces, first name and nickname, ignoring case and accents; one exact match wins, else one prefix match. The first match is linked; a name several people share stays text with a grey chip ("2 people match “marco”"); a name nobody answers to stays text with no new chip, so `R&D`-like words and old lines read as before. The people offered are those People lists today: not archived, alive, with a name this device can read. While People is off nothing changes.

## D2. One batch

The parse gives `personId`; the quick add input carries `person_id`, and `planCompanions` writes an "about" link (`linkChange`) next to the task, its reminders and its links, so the task never syncs without it and works offline. A reusable list never reopens an old item for such a line, which would lose the link.

## D3. Suggestions

Typing `&` lists the target's members, then the people, narrowed as typed, eight at most, each with "People" as its second line. Picking a person inserts the shortest token that names only them and that no member takes first: the first name, else the whole name, else the nickname.

## D4. The server parser

People are client-only data (the server never resolves a person by name for quick add), so the Go parser and the shared vectors stay as they are: with no people the web gives the same result as before. The native sheets parse in the web engine (`useParseContext`), so they follow.

## Interface budget

No new control: one chip kind in the preview and the `&` list grows below its members.

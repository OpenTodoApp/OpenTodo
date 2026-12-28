# Design

## D1. The address

`?person=<id>` joins `?note=`, `?task=` and `?project=` in the link grammar, in TypeScript and Go against the same vectors. A person is only ever a target: `SourceKind` is the three kinds that hold a note, `LinkKind` adds `person`.

An app that predates this keeps `[Ada](?person=<id>)` as a link it cannot open and shows its text, which is what it does with any address it does not know.

## D2. Reading a link

The people are read with the rows links already read, only while People is on. A deleted person, one that is not on this device, and anyone while People is off read as the stored text, muted, like any target out of reach.

## D3. Shared notes

People are personal. In a note of a shared project the list already offers only that project's items, so it never offers people; Unlinked mentions on a person's page shows such a note without Link. A link pasted there by hand reads as plain text for the others.

## D4. A person's page

Linked references and Unlinked mentions are the components a note ends with, as two more groups of what is open with the person: the heading of a group of tasks, the first simply **Notes**. In the `[[` list a person has their face, as in Ties. There is no graph button: people are not in the graph (proposal, out of scope), so the index keeps links to people out of what it gives the graph and Connections.

## D5. Outside the app

`linked_from` in `get_person` is what `get_note` has: only for an account without end-to-end encryption, computed in the call. `links` of a note lists a person as available only when the caller may see that person; otherwise it says `available: false` with the link's own text, the same answer as for a person who does not exist. That text is part of the note, which the caller already reads: hiding a person hides their page, not what the user writes in notes. The help page says so.

The terminal works on the user's machine over the notes and people the API returned, so an unlocked encrypted profile works.

There is no new REST route: a link is text in `description`, which the notes API already reads and writes.

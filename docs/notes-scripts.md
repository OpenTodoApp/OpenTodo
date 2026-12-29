---
title: Notes from scripts and assistants
summary: Read, search, add to and link notes from the command line and AI assistants.
audience: user
section: Integrations
specs: [standalone-notes, cli-client]
screens: []
order: 17
---
# Notes from scripts and assistants

`ot notes` lists, searches, shows, adds, edits, appends to and removes notes, and `ot task note` reads and writes a task's note as Markdown (see [the command line](cli.md)). AI assistants connected over [MCP](mcp.md) can read and search notes and, when you allow it, create and change them. Text added this way is appended without replacing what you wrote, even while you edit the note elsewhere. A replacement of the whole text is refused when the note changed since the script or assistant read it.

Links between notes are Markdown: `[Trip](?note=<id>)`, `[Call the plumber](?task=<id>)`, `[Renovation](?project=<id>)` or `[Ada Rossi](?person=<id>)`, so a script or an assistant links by writing that text. `ot notes links <ref>` lists what a note links to and the notes that link to it, worked out on your machine (it needs `ot encryption unlock` on an encrypted account). On an account without end-to-end encryption, the assistant tools `get_note` and `get_task` return the same as `links` and `linked_from`; on an encrypted account they return neither, because the server cannot read the notes.

Notes are not sent to calendar apps over CalDAV, to webhooks, to the activity feed or to the Markdown vault.

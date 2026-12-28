# Proposal

## Why

Notes are where most of what happens with someone is written: "Lunch with Ada, she is moving in May". A note can link to a note, a task or a project with `[[`, but not to a person, and a person's page does not say which notes are about them.

## What Changes

- **`[[Ada`** in a note offers the people you keep beside notes, tasks and projects. The link shows the person's current name and opens their page.
- **A person's page** ends with Notes, the ones that link to them, and Unlinked mentions, the notes that only name them, each with Link.
- **Terminal and AI apps**: `ot notes links` knows people, `ot people notes <name>` lists the notes that link to someone, and `get_person` returns them. A person hidden from AI apps stays hidden.

A link is Markdown like the others, `[Ada](?person=<id>)`. Worked out on the device, offline and with end-to-end encryption. No environment variable, no outbound request, no dependency. Not **BREAKING**: an older app shows the name as text and keeps the link.

## Out of scope

- People in the notes graph and in Connections: they stay about notes, tasks and projects.
- Adding a person from the `[[` list.
- Links from what is written on a person (About, To remember), which is plain text.

ROADMAP: a `people-in-notes` row beside `people-orbit`.

## Capabilities

### Modified Capabilities

- `note-links`: links to people, their pages, the terminal and AI apps.

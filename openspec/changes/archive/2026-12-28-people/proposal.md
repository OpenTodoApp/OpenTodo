# Proposal

## Why

A task can wait on someone who does not use the app (`people-outside-the-app`, #3734), but that name leads nowhere: nothing gathers what is waited on from Marco, what to talk to Marco about and what was promised to Marco. A user asked for exactly that page, for a choice of contacts from the address book, and for a person's open tasks beside a meeting with them. OpenTodo People, a separate app, was built to answer this and had to copy tasks to do it. The maintainer decided on 2026-12-27 that it becomes a feature of OpenTodo, as Notes is, and that the separate app stops.

## What Changes

This change is the first step: people and their tasks.

- **A People switch**, off by default, in Settings → Features (`user_prefs.people`). Off hides, never deletes.
- **A People space** in the sidebar's space switch, beside Tasks, Notes, Habits and Goals: all people, and the pinned ones.
- **A person's page**: what is open with them in three groups (Waiting on, To talk about, To do), then how to reach them and what to remember.
- **Personal entities** `person` and `person_link`, in the author's personal scope: never visible to the members of a shared project, encrypted under end-to-end encryption, in the export.
- **In a task**: the assignee picker's "Not in the app" group offers saved people. A typed name still works, and can be saved as a person.
- **vCard import** from a file, read on the device, showing who is in it and importing only the people chosen.
- **REST routes** for people and their links.

A promise is a task about a person, never a second kind of to-do.

No new environment variable, dependency or outbound request. The op fields are additive. Not **BREAKING**.

## Later steps, each its own change

1. `people-calendar`: who is invited to a meeting, their open tasks beside it, and reading a CardDAV address book with a choice of who comes across (#3735, read only).
2. `people-memory`: moments, dates, circles with a rhythm, an optional line in Today, `[[` links to people in personal notes.
3. `people-agents`: import of an OpenTodo People export, then assistant, MCP and `ot`.

## Out of scope

- People shared with a workspace.
- Writing to an address book, and a CardDAV server.
- Messages, email or invitations to a person: OpenTodo never contacts them.
- Assistant, MCP and CLI access: people are not offered to them until `people-agents` decides how.

ROADMAP: adds a `people` row under Now. Issues #3734 (shipped) and #3735 (its second step).

## Capabilities

### New Capabilities

- `people`: the people a user keeps, their page and what is open with them.

### Modified Capabilities

- `app-shell`: a People space in the space switch.
- `task-assignment`: saved people in the assignee picker.

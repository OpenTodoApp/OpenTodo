# Design

## Context

`person` and `person_link` are personal entities of the op log (`people` D1). People are other people's data: only a session or a full token reaches them over REST, and AI apps only over MCP, behind the user's own switch (`people` D4, D8). What one writes about a day with somebody is at least as private.

## Goals / Non-Goals

**Goals:** a moment kept in seconds, offline; one place to read them back, and the same moments on each person's page.

**Non-Goals:** a journal without people (Notes has daily notes), scores, streaks, reminders to call.

## Decisions

### D1. One additive personal entity

`moment`: `date` (a calendar date), `kind` (`together`, `call` or `message`; clients keep and ignore any other), `text` and `place` (content), `person_ids`, `created_at`, `deleted_at`. Unique id on the server.

The date and the ids stay readable to the server on an encrypted account, as a task's dates and links do. `person_ids` is one last-writer-wins value: two devices changing who was there at once keep the later list. Rejected: a link row per person, which makes "with Giulia and Mum" three rows that can arrive apart.

A moment needs a day and at least one person when it is made. Deleting a person leaves their moments; one whose people are all gone stays in the diary without a face, because the words are the user's own.

### D2. Order and "in other years"

Newest day first, then the one written last. "In other years" are the moments of the same month and day in earlier years, the latest year first; 29 February also shows on 28 February of a year without one. The rules live in `web/src/lib/moments.ts`.

### D3. Who may read them

As for people, with one more rule: a moment with a person hidden from AI apps is in no answer to them, whoever else was there, because its words may be about that person. One with a deleted person is left out too: nothing says any more whether they were hidden. `undo_write` follows it.

### D4. The diary: alternatives

Drawn in the workbench as `Proposals/people-memory` (deleted once built):

- **A · Thread**: the day of each moment on a thread, in the colour of who was there.
- **B · Wall**: moments as cards beside each other.
- **C · Journal**: one column to read, a day at a time.

"In other years" stands on top in A and B, and a person's Story is the diary with one person in it.

### D5. Where it is

`/people/diary`, under All people in the sidebar; on a phone a switch on the People page. No primary destination is added.

## Data model

Additive only: one entity. SQLite and Dexie projections, export, restore and encryption coverage follow `person`.

## Size

No dependency. The diary, the story and the form load with the People space.

## Risks

- **A diary of thousands of moments**: a hundred are drawn at a time.

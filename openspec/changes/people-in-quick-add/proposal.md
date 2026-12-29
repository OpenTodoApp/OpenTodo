# Proposal

## Why

pixari asked (2026-12-29) to tag people of People on tasks: a task added for someone should say so without opening their page. The open task now shows its people (task-shows-its-people), but linking still takes the task's menu after adding. Quick add already reads `&name`, only for members of a shared list. Factory: OT-1540, answers OT-1506; pixari said yes in OT-1541 ("Sì, dopo aver mostrato la persona sul task").

## What Changes

- **`&Marta` links the new task to Marta from People**, in the Inbox, in Today and in personal lists too, with a chip "With Marta". In a shared list a member with that name still comes first and is assigned.
- **The `&` list** offers the list's members, then the user's people, each picked with a token that names only them.
- A name several people share stays in the title with a grey chip that says so. A name nobody answers to stays as text, as today.
- The link is written in the batch that creates the task, offline included; the task's Undo takes both.
- The native quick add sheets get the same: they use the web's parser.

Not **BREAKING**: no op field, entity, setting, env var or dependency. People are personal: the link is the user's own, never shared with the list's members.

Out of scope: the server's parser (REST, MCP, email) knows no People, so its `&` stays members only; faces in the `&` list.

Roadmap: none; a small evolution of People.

## Capabilities

### Modified Capabilities

- `natural-language-capture`: "Assignee token" leaves a name no member answers to for People.
- `people`: a new requirement "Name someone while adding a task".

## Impact

- Web: `web/src/lib/nlp/attributes.ts` (`PersonRef`, `matchPerson`), `parse.ts` (a `person` chip and `personId`), `quickadd.ts`, `suggest.ts` (`personToken`, `personSuggestions`), `lib/ops.ts` (`person_id` in the creating batch), `lib/persons.ts` (`refs`), `lib/reuseAdd.ts`, `app/QuickAdd.tsx`, `TokenSuggest.tsx`, `ParseChips.tsx`, `quickadd/fields.ts`, `quickadd/lineTokens.tsx`, `people/TaskPeople.tsx` (`usePersonRefs`); one string in every catalog.
- Docs: `docs/people.md`, `docs/quick-add.md`. Changelog fragment.

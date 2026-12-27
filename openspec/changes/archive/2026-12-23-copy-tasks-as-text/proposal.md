# Proposal

## Why

Pasting a task into an email or chat means opening it, selecting its title and copying, once per task (#3472). Pasting several lines into OpenTodo already makes several tasks; copying out should be as quick.

## What Changes

- **Copy as text** in the row menu, for one task or a selection: titles as a `- ` list, open subtasks indented.

Out of scope: a Ctrl+C shortcut (it would compete with copying selected text) and Copy all tasks in a list's header menu (select all, then Copy as text, does it). No op field, route, setting or dependency; the code loads on first use.

Roadmap: none; GitHub issue #3472.

## Capabilities

### Modified Capabilities

- `action-menus`: Copy tasks as text.

## Impact

- `web/src/lib/copyTasks.ts` (new), `web/src/app/bulk/BulkActions.tsx`, `copyTasks.test.ts`.

# Proposal

## Why

The accessibility gate fails on main ([#2326](https://github.com/OpenTodoApp/OpenTodo/issues/2326)): on Today, a filter and a label at 1280 px, axe reports a serious `label-content-name-mismatch` on the link a row shows at its end since [row-link](../archive/2026-12-05-row-link/). The item shows the address's host ("design.example.com") and was named "Open link Mockup", a name without the words on screen. Someone using speech input says what they see and nothing matches (WCAG 2.5.3 Label in Name, part of the AA bar of `accessibility-aa`).

## What Changes

- The row's link item is named "Open link <name>, <host>" when the attachment's name differs from the host, else "Open link <host>". Its text, tooltip, target and behaviour do not change. No new string: the existing "Open link {name}" takes the name and the host. A comma, not parentheses: axe 4.14 does not find "(example.com)" in a name as the visible "example.com".

Not **BREAKING**: display only, no op field, route, setting, env var or dependency.

Out of scope: the origin chip's own names ("Opens the source <text>" already holds its text); the task panel's attachment list.

Roadmap: a fix to the shipped `row-link` row ([ROADMAP.md](../../../ROADMAP.md)), for #2326.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-list-presentation`: "A task's link in its row" names the item with the host it shows.

## Impact

- Web: `web/src/app/OriginChip.tsx`, `web/src/app/taskRow.test.tsx`.

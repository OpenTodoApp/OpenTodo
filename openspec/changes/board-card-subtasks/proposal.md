# Subtasks on board cards

## Why

A project shown as a board lists its top-level tasks only. A parent's card says "2/5" with a ring, and nothing more: to see which subtasks are left, or to tick one, the person opens the task (GitHub issue [#2067](https://github.com/OpenTodoApp/OpenTodo/issues/2067)). On a board used to review work, that is one page per card. The workarounds named in the issue both cost something: opening every card loses the overview, and promoting subtasks to cards loses the parent.

The issue asks for a board-wide view option to show the subtasks on every card, a per-card override and, optionally, the subtasks' notes. Issue [#898](https://github.com/OpenTodoApp/OpenTodo/issues/898) asks for something larger, subtasks as cards of their own, which the maintainer has held back because it changes what a column means for a subtask. This change does neither. It answers "what is left on this card, and can I tick it from here?" with the control the card already has.

## What Changes

- **The card's subtask count opens its subtasks.** On a project board, the "2/5" a card already shows becomes a disclosure. It unfolds the card's open direct subtasks as a compact checklist under the title: a checkbox and the title on one line each, in the subtasks' order. Folded is the default, so a board looks exactly as it does today until the person unfolds a card.
- **Tick a subtask from the card.** A checkbox in the checklist completes the subtask with the same operation as everywhere else, offline included; the item leaves with the usual completion feedback, and the count and ring update. After the last open subtask the usual offer to complete the parent follows. Activating a subtask's title opens the subtask.
- **The fold is remembered on the device**, per card, like a list's subtask fold. Nothing is stored on the server, nothing syncs, and there is no new setting.
- **Phone board, keyboard and screen readers**: the same disclosure, with 44 px targets on touch, in the card's Tab order, announced with its state and count.

No op field, route, setting, shortcut or dependency. Not **BREAKING**.

## Out of scope

- **Subtasks as cards of their own**, and any grouping choice for a project's board: issue #898 part 2, which needs its own rules for what a subtask's column means.
- **A board-wide "show subtasks" option** and a per-card "always show" override (the issue's two settings). The design explains why the fold alone is proposed first; the maintainer may still want the option (see the open questions in the pull request).
- **Subtasks' notes on the card** (the issue's optional third point).
- **Adding a subtask from a card**, reordering subtasks on a card, and dragging a subtask out of its card: the task panel and the list keep these.
- **Saved views in the Board layout and dashboards.** Their boards already show a matching subtask as its own card with a breadcrumb (`subtasks` "Flat display in cross-project and date views"); a checklist there would show it twice. Their cards keep the plain count.
- The list, the timeline and the calendar: unchanged.

ROADMAP.md: no item yet. The maintainer places it, under **Next** or with the kanban work of #898.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sections-and-boards`: one new requirement, "Subtasks on a card".

## Impact

- Web: `web/src/app/TaskRow.tsx` (the card's count as a disclosure and the checklist under the title), `web/src/app/BoardView.tsx` and `web/src/app/task-list/` (the per-device fold, a parent's open subtasks from the local task map, the completion and its offer).
- Strings: "Show subtasks", "Hide subtasks", "Subtasks of {title}", "{n} more"; the count keeps its wording.
- Docs: `docs/sections-and-boards.md`; `changelog.d/Added/board-card-subtasks.md`.
- Data, API, CLI, MCP: none. Size: a few hundred bytes of script, within the first-load budget.

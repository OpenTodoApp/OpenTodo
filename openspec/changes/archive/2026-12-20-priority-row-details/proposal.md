# Proposal

## Why

Open task rows show priority in the completion circle and repeat it in a row mark. Issue [#3182](https://github.com/OpenTodoApp/OpenTodo/issues/3182) asks for a quieter way to read busy lists while keeping the existing default and the accessible priority announcement.

## What Changes

- Add one **Priority details** switch under **Display options > Show on rows** for task lists that support One line and Detailed. It is on by default and follows the current list when it switches layouts.
- Turning it off hides the bars in One line and the bars and priority name in Detailed. The circle still conveys priority and assistive technology still gets the priority name and level.
- Scope is list-row presentation. Board cards, calendar and Plan rows, the task detail editor, and the compact phone row and native screens that already omit the mark are outside this change.
- Roadmap: extend the existing **Show on rows** controls from #2526. Add a `priority-row-details` entry for #3182 when shipping the change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `row-layouts`: make the visible priority mark optional in both list-row layouts while preserving its accessible information.

## Impact

The display panel, its persisted hidden row properties, and the shared task row renderer change. The saved-view API accepts one additional value in its existing hidden-properties list. No new fields, routes, or dependencies.

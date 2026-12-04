# Proposal

## Why

In [Upcoming print preview shows a sidebar button and a blank page](https://github.com/OpenTodoApp/OpenTodo/issues/2422), the browser's Print command can lose the entire list. On Windows in Edge, Ctrl+P on Today and Upcoming produced a page with only a rule. The same views printed their lists from the app's **Print…** menu.

## What Changes

- Keep the displayed list available to the browser's Print command when the printable area is narrower than the desktop breakpoint.
- Check that Ctrl+P and **Print…** include the same title, groups and task rows on A4 paper.

Out of scope: changes to folded or empty group headings, print settings and print support in the Android and iOS apps. No new roadmap item. This restores shipped list printing.

## Capabilities

### Modified Capabilities

- `task-list-presentation` adds a print scenario for a desktop list on narrower paper.

## Impact

- Web media-query state and print regression coverage.
- The print guide explains that the paper width does not switch the app to the phone layout.
- No dependency, data model, sync or server changes.

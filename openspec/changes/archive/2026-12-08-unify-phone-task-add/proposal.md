# Proposal

## Why

Issue #2105: phone section and board add controls still open inline inputs, while the floating button opens the Add task sheet. Upstream already removed the top phone input; this follow-up only connects the remaining controls.

## What Changes

Below 768 px, section and board header/footer add actions open the existing sheet with the originating project and section. Preserve desktop inline entry, permissions, Completed/request-status column restrictions, project overrides, batch paste, reusable lists, placement, Undo and offline ops. Top input visibility, specialized row/subtask editors, native code and calendar scheduling are outside scope.

## Capabilities

- `app-shell`: request-scoped project/section defaults for phone capture.

## Impact

Refines ROADMAP.md's existing phone-lists work without adding a roadmap initiative. Touches the sheet, Shell, section/board controls, interaction tests, quick-add docs and a changelog fragment. No dependencies, routes, op fields, migrations or mandatory environment variables.

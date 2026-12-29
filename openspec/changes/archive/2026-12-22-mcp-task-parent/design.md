## Context

`move_tasks` requires a destination project and clears the section if omitted. A parent edit needs neither field.

## Goals / Non-Goals

Change the hierarchy in place, keeping the task ID, project and section. Cross-project moves remain separate.

## Decisions

Expose the existing nullable `parent_id` on each `update_tasks` item. Use the planner's live task snapshot for visibility and project checks. Follow parent links with all proposed edits applied so reversing a link and clearing the old one works in either order. The existing permission checks and field operations cover the write.

## Risks / Trade-offs

Checking each change against stored parents alone would miss cycles across a batch. Keep a visited set so a pre-existing cycle from concurrent edits cannot stall validation. There is no migration, dependency or web bundle change.

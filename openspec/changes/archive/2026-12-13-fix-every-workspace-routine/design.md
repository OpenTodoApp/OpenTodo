## Context

A routine's world (`internal/rules`) holds the owner's tasks, projects and labels. A routine of one workspace narrows it (`inWorkspace`); a routine of every workspace (`workspace_id` null) reads it whole. Its trigger and condition name labels by id, and each workspace has its own labels, so an id names a label of one workspace only.

## Decisions

### D1. A label of an every-workspace routine is read by name, at run time

The world indexes the owner's live labels by name (trimmed, lower case) once, when an every-workspace routine first reads a label, and only when the owner has two or more workspaces. A label whose own `workspace_id` names a workspace the owner does not belong to is left out, so the routine never acts on a workspace the owner is not a member of. The trigger holds for the named label or a namesake; the condition reads a task's or note's labels with their namesakes added, so `any`, `all` and `none` keep their meaning per name. Nothing is stored: a rename, a new label or a moved project counts from the next event, and every device converges as before.

Alternative rejected: rewriting the routine's label ids when a project moves. It writes the user's routine behind their back and still misses a label made in the other workspace.

### D2. Only Every workspace

A routine of one workspace keeps its one label, as does a shared project's routine (labels are personal there). With one workspace nothing changes.

## Data model impact

None: no field, op, migration or route.

## Interface budget

No screen changes.

## Risks

- Two labels with one name in the same workspace both count for an every-workspace routine, as they do in a filter query.

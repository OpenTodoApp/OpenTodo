## Why

Duplicating a task copies it and its open subtasks but drops their link attachments, so
a recurring workflow whose steps link to documents and folders has to be re-linked by
hand each time (#3929).

## What Changes

- Duplicate copies the live link attachments of the task and of each copied subtask.
- Files and comment attachments are not copied (their bytes stay with the original).

Out of scope: copying files, an "Include attachments" switch, project duplication and
templates (the template file format has no links). Advances no ROADMAP.md item.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `attachments`: new requirement "Duplicating a task keeps its links".

## Impact

`web/src/lib/templates.ts` (`duplicateTask`, `Plan.keys`), its test. New `attachment`
ops in the same batch, authored by the user, as Attach → Add a link writes. No new
field, route or string.

# Sections in the Inbox

## Why

People who keep incoming tasks apart before processing them (work and home, say) had nowhere to do that in the Inbox: sections existed only in projects, and labels are meant for processed tasks in many workflows (GitHub issue #2495). With sections, a short slot can be spent processing one part of the Inbox.

## What Changes

- The Inbox offers "+ Add section"; its sections work like a project's in the list (rename, colour and icon, reorder, fold, delete, drag tasks in, add a task in a section), without flow or board.
- An Inbox section is a section with the empty project id. The server already keeps such a section in the person's own scope, like an Inbox task, so nothing changes on the server or in the op schema.
- The Inbox's Display options gain Group by **Section**, the new default; without sections the Inbox looks as before.

Not **BREAKING**.

Out of scope: Inbox sections in REST, the CLI and the agent tools, which list sections by project; Process the Inbox ignores sections.

ROADMAP: not on the roadmap; GitHub issue #2495.

## Capabilities

### Modified Capabilities

- `sections-and-boards`: ADDED "Sections in the Inbox".
- `builtin-view-options`: MODIFIED the Inbox's Group by (Section, the default).

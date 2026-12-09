# Shared-in tasks follow "Add new tasks"

## Why

With Settings › Capture › Quick add › Add new tasks set to At the top of the list, a task shared in from the Android share menu (or the browser extension's share page) still landed at the bottom (GitHub issue #2083).

## What Changes

- The share capture screen places the task, or each task of a multi-line share, where Add new tasks says, as list quick add, the shell's quick add and the command bar already do.

Not **BREAKING**.

ROADMAP: not on the roadmap; GitHub issue #2083.

## Capabilities

### Modified Capabilities

- `share-capture`: ADDED "Shared tasks follow Add new tasks".

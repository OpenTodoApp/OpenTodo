# Completion and release fields

## Why
Completed tasks did not record whether the work shipped with a release, or how a task was closed (fixed, not an issue, deferred, cannot reproduce, duplicate or other) with a reason when not actually fixed.

## What Changes
- Add task fields `release` (boolean, default false), `completion_method` (single select among 修改完成/不是问题/暂不处理/无法复现/重复问题/其他) and `completion_note` (reason).
- These fields are visible and editable only on completed tasks; reopening hides them while retaining their values, and completing again restores them.
- Saving an empty completion method stores **修改完成**. Any other method requires a non-empty completion note.
- Completed task details show and edit the fields. The completed list shows Completion method as a column and Release as a toggleable column.
- Completed display options gain multi-select completion method filters and a release filter; filters combine with project/order/show-on-rows settings.
- Expose `release`, `completion_method` and `completion_note` in the agent REST task routes and MCP task read/write tools, with task responses carrying the three fields even before they are written.

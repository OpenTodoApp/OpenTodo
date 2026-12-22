# Groups with tasks first

## Why

A project with many sections can show its empty sections before the one holding the current tasks, so people scroll to find the group they work in. The section order stays the project's own, but the working sections should be reachable first when asked.

## What Changes

- A project's Display options offer **Group order** under **Group by**, with **Default order** (the selected section order) and **Groups with tasks first**. The option appears in the List layout while grouped by Section and in the Board layout's section columns.
- With **Groups with tasks first**, sections with open tasks come before empty ones, both as list headings and as board columns; a section whose open tasks are all in its folded **Later** counts, and each set keeps the section position order. The Completed column stays last. The default puts groups with tasks first; Default order keeps the section order unchanged.
- Stored on the project's personal preferences as boolean `nonempty_groups_first` (additive op field, default `true`), synced per field like the other display options; Missing or unknown reads as the default.

No route, no environment variable, no new dependency.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `list-display-options`: a project's section groups can put groups with tasks first.

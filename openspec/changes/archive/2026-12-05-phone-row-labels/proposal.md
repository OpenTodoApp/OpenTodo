# Labels on phone rows

## Why

A phone row shows one line of facts (when, subtasks, repeat, project), so a person who groups tasks by label, by place for instance, has to open each task to see its labels (GitHub issue #2427). **Show on rows** (change `list-row-fields`, GitHub issue #2263) lets a list choose which properties its rows show, but the phone row did not read it.

## What Changes

- A phone row's facts end with the task's labels, as one fact: their names, separated by commas, after a tag icon. The label whose page is open is left out, as on a desktop row.
- A phone row follows the list's **Show on rows**: turning off Labels, Date or Project leaves that fact out of the phone rows too. The toggle is the one the display panel already offers on the phone; nothing is added to the panel.
- The row keeps its limit of four facts.

Not **BREAKING**: no data or op change. Presentation only, so it is the same offline.

Out of scope: the other Show on rows properties (estimate, assignee, deadline, start, origin, energy) stay on the task page on a phone; the phone calendar rows and widgets.

ROADMAP: not on the roadmap; GitHub issue #2427. Depends on `list-row-fields`.

## Capabilities

### New Capabilities

### Modified Capabilities

- `phone-ui`: ADDED "Labels and Show on rows on phone rows".

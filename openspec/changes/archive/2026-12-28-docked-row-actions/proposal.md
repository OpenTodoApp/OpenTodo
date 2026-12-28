## Why

The row of the task shown beside the list (the side panel, the Inbox's split) hid its revealed actions even on hover, since `state-fixes`, because the panel has the same actions. With a mouse that makes scheduling the open task a trip across the screen instead of one click on its row (GitHub issue #3724). "Revealed row actions" already says every row shows them on hover.

## What Changes

- The docked task's row reveals its actions on hover like every other row. At rest they stay hidden, and focus on the open control alone still shows none.

## Impact

- `web/src/index.css`: one rule removed. No data or server change.

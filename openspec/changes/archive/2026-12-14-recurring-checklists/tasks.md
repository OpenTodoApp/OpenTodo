## 1. Data and completion

- [x] 1.1 `reopen_subtasks` in the op schema and generated files.
- [x] 1.2 The device's completion of a series reopens the completed subtasks in its batch.
- [x] 1.3 Every server completion path does the same (`SubtasksToReopen`).
- [x] 1.4 `create_tasks` and `update_tasks` take `reopen_subtasks`; `update_tasks` takes `habit_ask` alone.

## 2. Screen

- [x] 2.1 The checkbox under the rule in the detail panel, for a repeating task that is not a habit.

## 3. Checks

- [x] 3.1 Tests: the device and the assistant tools reopen, except trashed and self-repeating subtasks; nothing without the option.

## 1. Field and server

- [x] 1.1 Declare `reminder.at_time` in the op schema and regenerate it
- [x] 1.2 `zoned.AtTimeOffset` / `KeptOffset` with tests; server due changes rewrite the offset; a new offset without `at_time` clears it
- [x] 1.3 Server quick add parse and `ot add --natural` carry `at_time`

## 2. Web

- [x] 2.1 Quick add writes `at_time`; due changes rewrite the offset (`followerFirings`); a reminder set by hand clears it
- [x] 2.2 Tests: unit and through `createTask` / `updateTask`

## 3. Finish

- [x] 3.1 Changelog fragment, `make check`

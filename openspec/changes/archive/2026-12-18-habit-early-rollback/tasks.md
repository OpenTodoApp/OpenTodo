# Tasks: Early check-in rollback

- [x] 1. Today-first `checkIn` when today is scheduled and not kept; extend `planUncheck` to roll back a future current occurrence.
- [x] 2. Make the future current-occurrence day editable/clearable with series rollback (`editableDay`, day-menu callers, `setPastDay`).
- [x] 3. Add TS coverage (daily due-tomorrow logs today; early weekly undo restores Friday; future current day clearable) and run the habit suites.
- [x] 4. Run `make openspec-validate`, `make docs-check`, and `make check`; rebuild, redeploy, verify on Android, and push to PR #3008.

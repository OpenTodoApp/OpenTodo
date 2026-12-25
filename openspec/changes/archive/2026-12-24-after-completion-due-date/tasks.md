## 1. Fix

- [x] 1.1 `nextFree` (web) and `Rule.NextFree` (Go) no longer jump a
  completion-relative rule over a record on the date counted from the
  completion day. Verify: the new shared vector "completion-relative,
  completed again the same day" in `web/src/lib/occurrences.vectors.json`
  (web `occurrences.test.ts`, Go `TestNextFreeSharedVectors`), which failed
  with the due date three days late before the fix.
- [x] 1.2 Completing the same task four times on one day keeps one due date.
  Verify: `npx vitest run src/lib/recurring.test.ts -t 3589` in `web/`.

## 2. Docs and checks

- [x] 2.1 `docs/recurrence.md` states the same-day behaviour and the changelog
  fragment is `changelog.d/Fixed/after-completion-due-date.md`. Verify:
  `make docs-check`, `make openspec-validate`, and the web and Go test suites
  named in the pull request.

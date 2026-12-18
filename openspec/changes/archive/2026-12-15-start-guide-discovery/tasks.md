## 1. Data

- [x] 1.1 `user_prefs.tips` in `internal/sync/ops.go` Schema; `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; `go test ./internal/sync`
- [x] 1.2 `lib/tips.ts`: read, mark offered (keeps unknown ids), the habit and repeat checks; `lib/tips.test.ts`

## 2. Start guide and Settings → Features

- [x] 2.1 `featureLine` and `FEATURE_DISCOVERY_ORDER` in `lib/features.ts`; `WorkspaceFeatures` `described`
- [x] 2.2 Steps task → more → work; Add more intro, lines, order and "What each one does"; Settings row line
- [x] 2.3 Settings → Features: described tiles and the link
- [x] 2.4 Tests: `firstRun.test.tsx`, `FeaturesSettings.test.tsx`, plain-words test (`npm test` in web/)

## 3. Suggestions

- [x] 3.1 Habit: `completeWithUndo` adds "Track as a habit" to the completion toast; tests
- [x] 3.2 Repeat: the list's quick add offers "Repeat every day/week"; tests

## 3b. In sight

- [x] 3.3 `MoreFeaturesButton` in the sidebar footer beside the bell, its sheet and Hide this button; `blocks` icon via `scripts/icons-sync.mjs`; `moreFeatures.test.tsx`

## 4. Docs, translations, checks

- [x] 4.1 `docs/what-else.md` (screen `first-run/more`), Workspace features and Your first task updated; `make docs`, `make docs-check`
- [x] 4.2 Strings in every locale; `make i18n-check`
- [x] 4.3 Changelog fragment; `make check`; shots at 1280 and 390 in light and dark

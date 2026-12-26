## 1. Data

- [x] 1.1 Add `project_prefs.card_covers` and `task.cover` to the op schema and regenerate (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`); update the API surface fixtures; `go test ./...`.

## 2. Web app

- [x] 2.1 `coverId(task, attachments)` picks the cover (D2, D3); unit tests in `web/src/lib`.
- [x] 2.2 Board menu item "Show covers on cards" writes `card_covers`; cards show `CardCover` when on (D5, D6). Tests in `web/src/app` (`boardCovers.test.tsx`); `npm test`, `npm run build`, `make bundle-budget`.
- [x] 2.3 Attachments list offers "Use as cover" / "No cover" while covers are on (D4); tests.
- [x] 2.4 Translations for the new messages (`make i18n-check`); shots at 1280 and 390 px, light and dark; guide picture.

## 3. Wrap up

- [x] 3.1 Boards guide, decision row, changelog fragment, `make docs`, `make docs-check`, `make openspec-validate`, `make check`.

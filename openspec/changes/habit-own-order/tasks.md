# Tasks

## 1. Build

- [x] 1.1 Add `habits_manual_order` (kOrderList) to `user_prefs` in `internal/sync/ops.go`, regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` and `go test ./internal/httpapi -run TestV1SurfaceIsAdditive -update`; verify `go test ./internal/sync ./internal/httpapi`
- [x] 1.2 Order habits by the stored list within each part (`web/src/lib/habitOrder.ts`) in the Habits model (board, rows, phone, sidebar) and Today's pills; verify with `web/src/lib/habitOrder.test.ts`
- [x] 1.3 Move up / Move down in the habit menus and the phone hold sheet, Alt+Up / Alt+Down on rows, a mouse drag on the week board, "Order changed" with Undo; verify with `web/src/app/habits/habitOrder.test.tsx`
- [x] 1.4 Guide (`docs/habits.md`, `docs/habits-phone.md`), design decision row, changelog fragment, locales in every language; verify `make docs-check` and `npm run check`
- [x] 1.5 Look at the Habits screen at 1280 and 390 px, light and dark, and attach the shots to the pull request; run `make check`

# Tasks

## 1. Widget (D1, D2)

- [x] 1.1 `TodayListWidget` (small, medium, large) with `TodayProvider`, in the widget bundle; `WidgetPublication.todayListKind` reloaded with the others. Verified: iOS build and tests in CI where a macOS runner is assigned.
- [x] 1.2 `TodayListWidgetView`: header with the count, `TaskRows` without details in the small size, "+N more", empty, locked and not-yet-filled lines. Verified: as 1.1.
- [x] 1.3 The three new phrases in `Shared/Localizable.xcstrings`, in every language of the catalog. Verified: `make repo-check`.
- [ ] 1.4 A look on a real iPhone in the three sizes, light and dark (after the merge; a cloud session has no device). Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

## 2. Docs, release

- [x] 2.1 Docs: the widgets section of `docs/ios-app.md`. Verified: `make docs-check`.
- [x] 2.2 Changelog fragment `changelog.d/Added/today-list-widget.md`. Verified: `make repo-check`.

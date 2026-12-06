# Tasks

- [ ] Add `Theme.OpenTodo.Overlay`, overlay card drawable, send icon drawable, and `activity_quick_add_overlay.xml`
- [ ] Implement `QuickAddOverlayActivity.kt` (translucent Home Screen overlay, IME insets, background save via `HiddenRun.enqueueQuickAdd`, encrypted fallback to `MainActivity`)
- [ ] Route `add_task` in `ShortcutActivity.kt` to `QuickAddOverlayActivity` when configured, and register `QuickAddOverlayActivity` in `AndroidManifest.xml`
- [ ] Add localized overlay strings across all 10 Android locales and unit tests in `QuickAddOverlayTest.kt`
- [ ] Verify `make android`, `make openspec-validate`, and `make i18n-check`

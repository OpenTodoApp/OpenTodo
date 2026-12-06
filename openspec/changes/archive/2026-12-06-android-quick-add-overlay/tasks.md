# Tasks

- [x] Add `QuickAddOverlayActivity` hosting OpenTodo's in-app `QuickAddSheet` 1:1 in a transparent WebView overlay over the Home Screen (with `ShellStore` instant load, auto-focus + keyboard raise, nested-picker Back handling, and sign-in fallback)
- [x] Route quick-add shortcuts in `ShortcutActivity` to `QuickAddOverlayActivity` without opening `MainActivity`
- [x] Add unit tests (`QuickAddOverlayTest`) and verify `make android` and `make openspec-validate`

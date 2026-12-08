# Proposal

## Why

Long-pressing the OpenTodo app icon on Android and tapping **Add task** (`add_task` in `res/xml/shortcuts.xml`) currently launches `MainActivity`, which loads the full web app behind the quick-add sheet. When capturing a quick thought from the Home Screen, loading the entire app interrupts the user's flow and takes noticeably longer than a lightweight overlay.

## What Changes

- Add a translucent, bottom-anchored **Quick add overlay** (`QuickAddOverlayActivity`, `Theme.OpenTodo.Overlay`) drawn directly over the Android Home Screen without opening `MainActivity` or loading the full app behind it.
- Route the app-icon **Add task** shortcut (`ShortcutActivity` when `opentodo-open:/?add=...` and a server is configured) to `QuickAddOverlayActivity`.
- On submit, when the account supports background quick-add (`Prefs.quickAddReply` and not locked), enqueue the existing `HiddenRun.enqueueQuickAdd` background save (idempotent UUID, full quick-add syntax parsing via `applyNotificationAdd`, offline op-log storage, failure notification fallback) and dismiss the overlay immediately back to the Home Screen.
- When the account is encrypted (so a background run cannot hold the account key) or no server is configured yet, fall back cleanly to `MainActivity` (`/?add=<typed text>`) so nothing typed is lost.

Out of scope: duplicating the web quick-add parser or writing op-log entries directly in Kotlin (all task semantics remain in the web engine's `applyNotificationAdd`); changing the order or entries of `res/xml/shortcuts.xml`. Nothing is **BREAKING**: no new permissions, no server/API changes, no bridge contract changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: updates the Android app-icon "Add task" quick action to show a floating quick-add overlay over the Home Screen without loading the full app behind it.

## Impact

- Android: `QuickAddOverlayActivity.kt`, `ShortcutActivity.kt`, `AndroidManifest.xml`, `themes.xml`, `activity_quick_add_overlay.xml`, drawables (`quick_add_overlay_bg.xml`, `ic_send.xml`), strings in all 10 locales, and unit tests (`QuickAddOverlayTest.kt`).
- Web: none (reuses the existing `/?add=<text>&id=<uuid>` background quick-add handler in `web/src/lib/shellQuickAdd.ts`).

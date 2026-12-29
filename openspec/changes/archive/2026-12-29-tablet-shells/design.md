 # Design: tablet-shells

 ## Audit (1.1)

 Read from the code and WebKit's behaviour; the device check (3.2) confirms each on an iPad.

 - **Keys.** The web view is the scene's first responder whenever the page has focus, so hardware keys reach the page's single `keydown` listener (`web/src/app/shortcuts/dispatch.ts`) as in Safari. Nothing in the shell intercepts them. The app had no `UIKeyCommand` and no `.commands`, so holding Cmd showed nothing.
 - **Pointer.** WKWebView on iPadOS reports `(pointer: fine)` and `(hover: hover)` while a trackpad or mouse is connected and delivers hover as mouse events, as Safari does; the web app's `pointer-fine:` rules and hover looks apply without a bridge. So no fallback is added (D2).
 - **Windows.** The iPad app declares no `UIRequiresFullScreen`, supports every orientation and has one scene; SwiftUI resizes the web view with the window, and the web app lays out by its width (`tablet-layouts`). Android: the activity is resizable by default from API 24 when targeting it, but the manifest did not say so, and `MainActivity` restarted on `keyboard`, `navigation` and `density` changes: attaching a keyboard to a tablet or some folds reloaded the page.

 ## D1. Keyboard

 Keys reach the page as they are. For the shortcut overlay the app scene gets `.commands` with a "Go" menu: New Task (⌘N), Search (⌘K), Today (⌘1), Inbox (⌘2), Upcoming (⌘3). Each sends the version 2 channel's `shortcut` intent with the page's registry id (`list.quick-add`, `global.palette`, `go.today`, `go.inbox`, `go.upcoming`); the web app runs it with `runShortcut(id)`, the dispatcher's own resolution without a key (the innermost active frame with a handler, the same dialog rules), and answers `not-found` when nothing ran. So the registry stays the one source of what a shortcut does. The closure that sends reaches the scene's commands as a `focusedSceneValue` of the shell view, so the menu is disabled on the setup and sign-in screens. A key the menu claims (⌘K) runs the same action as the page's own binding.

 ## D2. Pointer

 Nothing to add: WebKit gives the page a fine, hover-capable pointer with a trackpad (audit). The device check confirms it.

 ## D3. Windows

 Android: `resizeableActivity="true"` on the application, and `MainActivity`'s `configChanges` gain `keyboard`, `navigation` and `density`, so a resize, a fold, a hardware keyboard or a density change reach the running activity; the web view relays out from its new size. WindowManager's hinge reporting stays for a later change.

 ## D4. Tests

 XCTest for the key commands posting ids; a JVM test reads the manifest; device checks on an iPad with a Magic Keyboard and on an Android tablet or foldable.

## Data model, size and budget

- Data model: none. No op field, no synced preference, no route.
- Container image and server memory: unchanged (web and shell only).
- First load: about 0.1 KB gzip (the shortcut event listener). The entry chunk is at 147.4 of 148 KB (web/bundle-budget.json), so anything that would land in it is loaded lazily or paid for by a cut in the same change; `make bundle-budget` decides.
- Interface budget (docs/interface-guide.md): no new chrome.

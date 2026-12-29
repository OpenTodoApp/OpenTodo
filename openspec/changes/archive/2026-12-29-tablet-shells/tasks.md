## 1. iPad

- [x] 1.1 Audit: key events, pointer media queries and Stage Manager sizes in the current app; findings in design.md
- [x] 1.2 Key commands for the main shortcuts (the scene's `.commands`) sending shortcut ids as the `shortcut` intent, run by `runShortcut`; `KeyCommandsTests`, `dispatch.test.ts`, `ShellChannelHost.test.tsx`
- [x] 1.3 Fine pointer and hover with a trackpad (bridge fallback only if the audit needs it): not needed (audit, D2); confirmed in 3.2

## 2. Android

- [x] 2.1 `resizeableActivity="true"`; resize and fold keep state; JVM test reads the manifest (`TabletWindowsTest`)

## 3. Check

- [x] 3.1 `make android`; the iOS CI job; `npm test` in web/ for the shortcut event
- [ ] 3.2 Device check rows on an iPad with a Magic Keyboard (shortcuts, overlay, pointer, split view, Stage Manager) and an Android tablet or foldable Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

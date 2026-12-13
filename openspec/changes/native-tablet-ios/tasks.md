iOS tasks run `make ios` on the CI's macOS runner. Simulator rows run on the CI's iPad simulator or a rented Mac, recorded as such. This change needs `native-lists-ios` and `native-quick-add-ios` merged, and `tablet-shells` (iPad half).

## 1. The tablet frame (iOS)

- [ ] 1.1 `NavStack.layout(setting:widthPt:onServerPage:)` with the widths of design D1. Verified by an XCTest at 412, 599, 600, 673, 899, 900 and 1366 pt and the list width rule.
- [ ] 1.2 `SidebarSurface` and `SidebarScreen` (design D2) over the `sidebar-seeded.json` and `sidebar-locked.json` fixtures. Verified by an XCTest (entries, folds sent with route `sidebar`, a locked account's destinations only).
- [ ] 1.3 `FrameController` lays out sidebar, content and pane (D1, D3), with `frame.sidebar` and `navigate` `replace`. Verified by a frame XCTest on the iPad simulator: a task from the Inbox at 1180 pt shows in the pane and marks the row; Back closes it.
- [ ] 1.4 Keyboard (D4). Verified by an XCTest: Space and Delete on a focused row send the row's actions; `q` from a focused list reaches the web view.
- [ ] 1.5 Quick add as a form sheet from 600 pt (D5). Verified by a snapshot in the CI gallery.
- [ ] 1.6 Tablet screenshots (iPad 1180 × 820 pt landscape and 820 × 1180 pt portrait, light and dark) in the CI gallery.

## 2. Check and document

- [ ] 2.1 Simulator rows in `mobile/AUDIT.md` on the iPad simulator: each native list beside the sidebar, the pane, Back, rotation, Split View at a third and a half, Stage Manager resized across 900 pt, the keyboard, quick add, a locked account, VoiceOver on the sidebar, the largest text size. Verified by each row's result and where it ran.
- [ ] 2.2 `docs/ios-app.md` (Native screens on iPad) and `changelog.d/Added/native-tablet-ios.md`. Verified by `make docs-check`.
- [ ] 2.3 `make openspec-validate`, `make repo-check` and `make check` pass, with the full CI run including iOS. Verified by their exit codes.

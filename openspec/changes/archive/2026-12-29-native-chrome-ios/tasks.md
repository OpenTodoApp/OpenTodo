# Tasks

iOS tasks run `make ios` on the CI's macOS runner (the project has no Mac). The device checks run on the owner's iPhone through TestFlight. This change needs `native-chrome-android` and `native-lists-polish` archived.

## 1. The frame

- [x] 1.1 `Frame/NavStack.swift`: screen records and pictures, mirrored from `navigated` by its step, the 8-picture cap, and the rule for when the frame is drawn (D1). Verified by `NavStackTests`, which carry over the Android `NavStackTest` cases.
- [x] 1.2 `Bridge.capabilities` lists `frame` on an iPhone with iOS 17 or later, and `Prefs` keeps the setting. The page's `frame-setting` sets it, and the shell answers with `frame { setting, hosted, insetBottom }`. Verified by `ChannelTests` (capabilities) and `FrameControllerTests` (the setting's round trip).
- [x] 1.3 `Frame/TabBar.swift`: the destinations in the person's order with Search last, the counts, the holds with a haptic, and showing and minimising from `chrome`. Also Reduce Motion, one name size under Dynamic Type, and the VoiceOver names. The lucide icons go in the asset catalog. Verified by `FrameControllerTests` (order, counts, a tap and a hold send `tab`) and by gallery shots in light and dark at the default and the largest accessibility text size.
- [x] 1.4 `Frame/FrameController.swift` in `ShellView`:
  - `counts`, `chrome` and `navigated` from the channel;
  - pictures with `takeSnapshot`;
  - push and pop slides, with the reveal after two display frames (D3);
  - the left-edge swipe (D4);
  - `memory-low`.

  Verified by `FrameControllerTests` driving a page that speaks the channel: a push, `back` from the swipe, `open-drawer` at a root, and no frame while the setting is off.
- [x] 1.5 `Frame/ColdStart.swift`: the picture and counts kept on going to the background and drawn at launch until `ready` and the page has drawn. Never for an encrypted or locked account, and deleted on lock, sign-out and server change. Verified by `ColdStartTests` (the storage rules) and `FrameControllerTests` (the picture goes once the page has drawn, and when the page is on another screen).

## 2. Measure and check

- [ ] 2.1 Device check rows in `mobile/AUDIT.md`, on the owner's iPhone through TestFlight: Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
  - tabs and counts, holds, minimising;
  - push and back at every depth, with the swipe;
  - the drawer at a root;
  - the Settings round trip, switch on and off;
  - cold start, a locked account;
  - VoiceOver on the tab bar, the largest text size;
  - launch to first frame.

  Needs `ios-distribution` 4.7. Verified by each row's result.
- [x] 2.2 `docs/ios-app.md`: Native screens (beta), what it changes and how to turn it off. `mobile/README.md`: the iOS frame. Changelog fragment `changelog.d/Added/native-chrome-ios.md`. Verified by `make docs-check`.
- [x] 2.3 `make openspec-validate`, `make repo-check` and `make check` pass, with the full CI run including iOS. Verified by their exit codes.

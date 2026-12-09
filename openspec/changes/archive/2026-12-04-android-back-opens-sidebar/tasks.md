# Tasks

## 1. Web app

- [x] 1.1 `onRootBack` and `ROOT_BACK_EVENT` in `lib/shell.ts`, capability `root-back`; `useOverlay` option `backToClose`. The Shell opens a closed phone drawer without a history entry and declines (closing that drawer) otherwise. Verified by `phoneDrawer.test.tsx`.
- [x] 1.2 Shared fixture `root-back.json` (script, wait, answers run against the real listener) and `root-back` in `capabilities.json` `visibleOnly`. Verified by `shellBridge.fixture.test.ts`.

## 2. Android

- [x] 2.1 `Bridge.ROOT_BACK_SCRIPT`, `ROOT_BACK_WAIT_MS`, `rootBackHandled`, the capability in the visible app; `MainActivity` asks the page on its first screen and leaves on anything but `"true"` or after the wait. Verified by `BridgeFixtureTest.rootBackFollowsTheFixture` in `make android` (CI).
- [x] 2.2 Device check on a phone: Back on Today opens the sidebar, Back again leaves; a sidebar opened with the menu button closes with Back; on a tablet Back leaves. Checked on an Android 17 emulator with gesture navigation (phone); the tablet case is covered by the page declining when the sidebar is a column.

## 3. Docs

- [x] 3.1 `docs/android-app.md` Back section; changelog fragment.

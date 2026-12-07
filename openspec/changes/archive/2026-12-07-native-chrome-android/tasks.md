# Tasks

Web tasks run `npm test` and `npm run build` in `web/`, plus `make shots` at 390 px in light and dark for the hosted pages. Android tasks run `make android` and are tried on the owner's two Android phones with a debug build (adb over Wi-Fi or USB, see `mobile/README.md`). This change needs `bridge-contract` and `native-kit` archived.

## 1. Contract and web hosted mode

- [x] 1.1 Contract: the `frame` capability and shell event (`setting`, `hosted`, `insetBottom`), the `navigated` fields (`title`, `depth`, `step`, `canGoBack`, `painted`), the page events `chrome` and `frame-setting`, the intents `navigate`, `back`, `tab`, `open-drawer` and `open-quick-add`, and `counts.tabs`. Verified by `make bridge-contract` and new fixtures.
- [x] 1.2 Web hosted flag and its effect on `TabBar.tsx`, `phoneFrame.tsx`, the page transition hook and the edge swipe, with the bar's footprint from `insetBottom`. Verified by vitest (each part off when hosted, on otherwise) and `make shots` of hosted Today, a project and Settings at 390 px.
- [x] 1.3 Web: `navigated` with depth, step and `painted` (after the route's first paint), `chrome` (bar shown, minimised, add button) when it changes, and the requests handled through the router and the existing drawer and quick-add functions. Verified by vitest with a fake channel: a link tap reports a deeper route, `back` from a task reports depth 0, an encrypted account reports no titles.
- [x] 1.4 Settings → Appearance → Native screens (beta), shown only with `frame` in the capabilities, six languages. Verified by a happy-dom test and `make i18n-check`.

## 2. The Android frame

- [x] 2.1 `frame/Frame.kt`: the Compose frame around the existing web view, used below 600 dp when the setting is on. The setting is read from `SharedPreferences` and recreates the content on change. Verified by a Compose UI test (frame present, web view under it) and a JVM test of the width rule.
- [x] 2.2 `frame/TabBar.kt`: destinations in the person's order, Search last, counts from `counts`, holds, showing and minimising from `chrome`, reduced motion, accessible names with counts. Verified by Compose UI tests for each `app-shell` "Phone navigation" scenario and by gallery states.
- [x] 2.3 `frame/NavStack.kt` and `Snapshot.kt`: screen records, `PixelCopy` capture at half scale, push and pop animations, predictive back with the previous snapshot, the 8-snapshot cap, the black-capture fallback and clearing on `memory-low`. Verified by JVM tests of the stack and an instrumented test pushing a task and going back with the back gesture.
- [x] 2.4 Left-edge swipe: `back` on a pushed screen, `open-drawer` at a root. Verified by an instrumented test.
- [x] 2.5 Cold start: stored theme, last counts, last root snapshot (not while locked, deleted on lock, sign-out and server change), crossfade on `painted`. Verified by an instrumented test and a JVM test of the storage rules.

## 3. Measure and check

- [x] 3.1 `FrameTimingTest` (`am start -W`) on the CI emulator, and by hand on both phones (`am start -W`, `dumpsys gfxinfo`): launcher to first frame, launcher to `painted`, tab switch, push and pop frame times. Record the numbers in this design. Verified by the recorded table. The umbrella budget (first frame from the snapshot within 400 ms on the slowest phone) needs the first frame before the web view exists, which the frame cannot give: it moves to `native-today-android` 2.7 (the headless entry), as the design records.
- [x] 3.2 Device check rows in `mobile/AUDIT.md`: tabs and counts, holds, minimising, push and back to every depth, predictive back, edge swipe at a root and on a page, Settings round trip, switch on and off, cold start, locked account, TalkBack on the tab bar, 200% font scale. Run on the one Android phone available (OnePlus 6, Android 11), four rounds; predictive back (Android 13+), TalkBack, a locked account, the second phone and the confirmation of the last fixes move to `native-today-android` 3.2. Verified by each row's result and hardware recorded.
- [x] 3.3 `docs/android-app.md`: Native screens (beta), what changes, how to turn it off. `mobile/README.md`: the frame and hosted mode. Changelog fragment `changelog.d/Added/native-chrome-android.md`. Verified by `make docs-check`.
- [x] 3.4 `npm test`, `npm run build`, `make android`, `make openspec-validate`, `make repo-check` and `make check` pass. Verified by their exit codes (full CI run 47802952877, Android emulator and iOS included).

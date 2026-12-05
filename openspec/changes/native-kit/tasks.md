# Tasks

Web tasks run `npm test` and `npm run build` in `web/`. Android tasks run `make android`. iOS tasks run the CI `ios` job. Every component task lands its gallery states in the same pull request, so CI shows them. This change needs `bridge-contract` group 3 merged (the channel carries `theme`).

## 1. Tokens and theme

- [x] 1.1 `scripts/tokens.mjs`: `tokensKotlin()` and `tokensSwift()` for spacing, radii, type scale, row heights, hit target, durations, curves and the fallback OpenTodo Light and Dark roles. `make tokens-native` writes `Tokens.kt` and `Tokens.swift`, and `repo-check` fails when they are stale. Verified by a test in `scripts/tokens.test.mjs` comparing the emitted values with the CSS ones, and `make repo-check`.
- [x] 1.2 Contract: the `theme` event and the `Roles` definition (design D2). Verified by `make bridge-contract` and fixtures `theme-default.json`, `theme-palette.json` (Solarized, with adapted colours) and `theme-user.json`.
- [x] 1.3 Web: `web/src/lib/theme/nativeRoles.ts` resolves the roles from the same values as the CSS variables, and the channel sends `theme` on open and on every change. Verified by vitest: each built-in theme's roles equal the computed CSS values, and a change of theme or light/dark side sends one event.
- [x] 1.4 Android `kit/Theme.kt` and iOS `Kit/Theme.swift`: hold the current roles, persist the last ones, choose the side by the system or the forced mode, and fall back by the generated table. Verified by JVM tests and XCTest over the three fixtures.
- [x] 1.5 Inter bundled (TTF subsets matching the web app's) in both apps, with `web/src/assets/fonts/OFL.txt` shipped beside it in each app and named in each app's licence notices. Verified by the CI builds, the OFL text present in the built APK and app bundle, and `scripts/tokens.test.mjs`. The gallery state showing every weight lands with the gallery (4.1, 4.2).

## 2. Compose in the Android app

- [x] 2.1 Compose BOM, `foundation`, `ui`, `animation`, `material-ripple`, and the Kotlin Compose compiler plugin, pinned. R8 full mode. Measure the release APK before and after, and record both in this design. Verified by `make android`, `:app:checkDependencies` passing and the size difference at most 4 MB.
- [x] 2.2 The reproducible build still holds with Compose. Verified by `scripts/android-repro.sh` on the branch's head comparing two builds (the Android reproducible build workflow on 4bf87d8c: two builds identical, run 47557832206).
- [x] 2.3 ~~Macrobenchmark module (test-only) and a baseline profile for the kit, generated in CI.~~ Moved to `native-today-android` 3.1 (design, as built): the kit alone draws only the debug gallery, so its profile and first frame would measure nothing a person opens. Verified by the moved task in `native-today-android/tasks.md`.

## 3. Components

- [x] 3.1 `PriorityCircle` in Compose and SwiftUI: states, colours from roles, fill animation with the `success` haptic, reduced motion. Verified by gallery states and unit tests of the state machine on both platforms.
- [x] 3.2 `TaskRow`: row view input, two-line title, details with tones, badges, press feedback rule, swipe hint areas, accessibility name and custom actions. Verified by gallery states (long titles, every badge, overdue, done, at 2x text), a Compose UI test and an XCTest of the accessibility elements.
- [x] 3.3 `SectionHeader`, `EmptyState` and `UndoToast` (Undo sends the `undo` intent through the channel). Verified by gallery states and a test that the toast's button posts `undo` with the token.
- [x] 3.4 `Sheet` with drag to dismiss and keyboard avoidance, and `PageHeader` with clear, frosted and accent-light states. Verified by gallery states (top, scrolled) and a Compose UI test and an XCUITest of the drag threshold.
- [x] 3.5 `PullToSync` and `Haptics` mapped to the existing kinds. Verified by gallery states and the existing haptic kind fixtures.

## 4. Gallery and review loop

- [x] 4.1 Android `KitGalleryActivity` (debug source set) and the instrumented `KitGalleryShots` writing PNGs in light, dark, 1.0x and 2.0x, including a state showing every Inter weight. The CI `android` job uploads them. Verified by the artifact on the pull request.
- [x] 4.2 iOS `KitGalleryShots` with `ImageRenderer` at iPhone and iPad widths, light and dark, `.large` and `.accessibility3`, including a state showing every Inter weight. The CI `ios` job uploads them. Verified by the artifact on the pull request.
- [x] 4.3 `scripts/contact-sheet.mjs` and a CI step making one contact sheet per platform, in the gallery artifact with its states listed in the job summary (design, as built). Verified by `scripts/contact-sheet.test.mjs` and the sheets in this change's CI run (run 47564174601: 40 Android and 72 iOS photographs).
- [x] 4.4 `mobile/README.md`: the kit, its components, how to add a state to the gallery and how to read the contact sheet. Verified by `make docs-check`.

## 5. Parity list

- [x] 5.1 `mobile/contract/parity.json` (empty surfaces for now) and `scripts/native-parity.mjs` in `make repo-check`: unknown requirement names fail, and a mirrored requirement modified after the surface's last update warns. Verified by `scripts/native-parity.test.mjs` with a fake spec tree.

## 6. Close

- [x] 6.1 Changelog fragment `changelog.d/Changed/native-kit.md` (internal: the apps bundle the app's typeface). Device check rows: ~~the gallery on both Android phones (debug build) and the TestFlight build's gallery screen on the iPhone~~ the gallery is debug-only and a TestFlight build has none, so the owner reviews the two contact sheets and the phones check the kit where it first ships (`native-today-android` 3.2). Verified by the rows in `mobile/AUDIT.md` (Owner reviews; Not run).
- [x] 6.2 `npm test`, `npm run build`, `make android`, the CI `ios` job, `make openspec-validate`, `make repo-check` and `make check` pass. Verified by their exit codes (CI run 47564174601 on 07041723, every job green).

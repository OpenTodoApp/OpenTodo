# Native kit: tokens, the account's theme and shared components in Compose and SwiftUI

Step 2 of the umbrella change `native-surfaces` (phase 1, foundations). Read its design for the rules every step follows (D11), the budgets (D11.5) and how iOS work is checked without a Mac (D10).

## Why

The first impression of a native surface is how it looks: the row, the circle that fills, the section header, the sheet, the toast. If every surface draws these on its own, the apps will drift from the web screens and from each other. The account's theme also has to reach native code. Themes are chosen per account, synced, and include sixteen palettes and user-made themes, so native code cannot hard-code colours.

The iOS half has a second reason. With no Mac, SwiftUI can only be seen through CI. A component gallery rendered to images on every pull request is the review loop that makes iOS work possible at all.

## What Changes

- **Static tokens for native code**, generated from `web/src/index.css` by the existing token exporter (`scripts/tokens.mjs`): spacing, radii (including the 16 px phone card radius), the type scale, row heights, hit targets and motion (`--duration-ui`, `--duration-emphasis`, `--duration-moment`, the calm and spring curves), written as `Tokens.kt` and `Tokens.swift`.
- **The account's theme at runtime**: the web app sends the resolved colour roles of the current theme, for the light and the dark side, as the `theme` event of bridge version 2 (`bridge-contract` D7). That covers surfaces, text tones, accent, status, priority P1 to P4, label colours, the hairline and the frost. A theme change on any device reaches native code with the next sync. A shell that has not received a theme uses OpenTodo Light and Dark, generated from the tokens.
- **The app's typeface in native code**: Inter, the face the web app already ships, bundled in both apps so a native surface and a hosted web page side by side use the same letters. A theme that picks another face is honoured the same way the web app honours it.
- **Components**, in Jetpack Compose and SwiftUI with the same names, the same anatomy and the same behaviour: the priority circle (its states and its fill animation), the task row drawn from a row view (title on up to two lines, detail line, badges, swipe hints, accessible name and actions), the section header (with an optional action), the empty state, the native toast with Undo, the bottom sheet with drag to dismiss, the page header (clear at the top, frosted after scrolling, the accent light behind the title), the pull to sync indicator, and haptic kinds.
- **A gallery**: every component in every state, in light and dark, at the default and the largest text size. Android draws it in a debug-only screen and in an instrumented test that saves images. iOS renders it in XCTest with `ImageRenderer`. CI uploads both and posts one contact sheet per platform on the pull request.
- **Jetpack Compose arrives in the Android app** (AndroidX, so the "AndroidX only" rule holds), with the size cost measured and kept within the umbrella's budget.
- **The parity list**: `mobile/contract/parity.json` names, for each surface, the phone requirements it mirrors. A check fails when a named requirement no longer exists in `openspec/specs`, so a renamed or removed web requirement cannot be forgotten by a surface.

Not **BREAKING**. No new environment variable, no op field and no server change. No screen a person sees changes in this step: the components appear only in the debug gallery.

## Out of scope

- Any surface, the tab bar and navigation: `native-chrome-android`, `native-today-android` and their iOS counterparts.
- Native theme editing. The theme editor stays a hosted web page.
- Widgets: they keep their own drawing code. A later change may move them onto the kit, which is not planned in this plan.
- Material Design components. The kit is OpenTodo's look, drawn with Compose foundation and SwiftUI primitives.

ROADMAP.md: "Native surfaces", phase 1.

## Capabilities

### New Capabilities

None. `native-surfaces` is introduced by the umbrella. This step adds to it, and its delta carries the capability's purpose in case it is archived first.

### Modified Capabilities

- `native-surfaces`: native rows and components look and behave like the phone's, and the theme reaches native code.
- `native-shells`: the `theme` event's content and the typeface the apps bundle.

## Impact

- New: `mobile/android/app/src/main/java/app/opentodo/kit/`, `mobile/ios/OpenTodo/Kit/`, generated `Tokens.kt` and `Tokens.swift`, the gallery (Android debug source set, iOS test target), `mobile/contract/parity.json`, `scripts/native-parity.mjs`.
- Changed: `scripts/tokens.mjs` (Kotlin and Swift writers), the contract (`theme`), `web/src/lib/theme` (the resolved roles for the event), `mobile/android/app/build.gradle.kts` (Compose and the Kotlin Compose compiler plugin), `project.yml` (Kit sources and the font), the CI `android` and `ios` jobs (gallery images, contact sheets).
- Size: Android APK +2 to 4 MB with Compose after R8 (measured in task 2.1, budget 4 MB), Inter adds about 0.3 MB to each app, iOS has no new framework, and the web first load is unchanged.

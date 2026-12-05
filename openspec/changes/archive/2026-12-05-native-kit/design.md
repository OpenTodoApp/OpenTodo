# Design: native-kit

## Context

- Tokens live in `web/src/index.css` as `--ot-*` custom properties (colour roles for light and dark) and as motion, radius and spacing variables. `scripts/tokens.mjs` already extracts the colour blocks for the site bundle.
- Themes are resolved in the web app (`web/src/lib/theme`, `themes` and `design-system` specs). The `system-bars` capability already sends one resolved colour to the shells.
- The web app uses Inter (`web/src/assets/fonts/InterVariable-latin.woff2`, SIL Open Font Licence).
- The Android app is View-based with `appcompat`, has no Compose, minSdk 26 and R8 on in release builds. Its release classpath is checked by `checkDependencies`.
- iOS has a deployment target of 16.4. `ImageRenderer` exists from iOS 16. CI runs the `ios` job on macOS runners. There is no local Mac.
- The widget rows' anatomy ("Widget rows like the app's") and the phone rows (`phone-ui` "The look of the phone lists", `app-shell` rows) are the visual reference.

## Goals / Non-Goals

**Goals:** native components indistinguishable from the phone screens in a side-by-side screenshot, with platform-correct physics. One vocabulary across Compose, SwiftUI and the web, so a surface's change names components rather than drawing code. A review loop for SwiftUI without a Mac.

**Non-Goals:** a general design system for other apps, Material or Cupertino stock controls, and moving the widgets onto the kit.

## Decisions

### D1. Static tokens are generated, colours are not hard-coded

`scripts/tokens.mjs` gains `tokensKotlin()` and `tokensSwift()`. They write the spacing scale, radii, type scale (size, line height, weight, tracking), row heights, the 44 px hit target, durations and easing curves (CSS `cubic-bezier` values become `CubicBezierEasing` and `UnitCurve.bezier` or `Animation.timingCurve`). They also write the OpenTodo Light and Dark colour roles as the **fallback theme** only. `make check` fails when the generated files are stale (the same check pattern as `bridge-contract`). As built (task 1.1): the generator reads the values from `index.css` itself (the `@theme` blocks, the first `:root` with the durations, the touch and compact row rules) and the fallback roles from `web/src/lib/theme/reference.json`, which `themes-sync` resolves from the same stylesheet, converted from OKLCH to sRGB as the web app's resolver draws (`#rrggbbaa` for a translucent role such as the scrim). The roles are every reference token but the chart ramp and the desktop-only `pop` and `sidebar`: 81, the label palette's soft and text steps included, since a label chip draws with them. Kotlin carries ARGB `Long`s, Swift RGBA `UInt32`s, both keyed by the role's camel-case name. A missing token fails the generator rather than writing a guess. Rejected: hand-copied constants, which drift. A JSON tokens file read at runtime gives no type safety and has a start cost.

### D2. The runtime theme travels as roles, not as CSS

The `theme` event carries `{ id, version, light: Roles, dark: Roles, radiusScale, density, typeface }`, where `Roles` is the closed list of colour roles the native components use (about 40: canvas, surface, raised, text strong, normal, muted and faint, accent and its on-colour, hairline, frost, danger, warning, success, info, P1 to P4, the 12 label colours, selection, focus ring), each `#rrggbb` or `#rrggbbaa`. The web app resolves them with the same code that writes the CSS variables, so contrast adaptations (`notes.adapted`) are already applied. The shell keeps the last theme in private storage and draws the next cold start with it before the engine is ready. The light or dark side follows the system, or the account's choice when it forces one, as the web app does.

Rejected: sending the whole CSS block and parsing it natively, which is fragile and ties native code to CSS syntax. Theme ids with a native copy of the palettes don't work for user themes.

As built (tasks 1.2, 1.3): the event is `ShellTheme` in `mobile/contract/schema/theme.json` as `{ id, light, dark, side?, radius, density, typeface, listSize?, titleWeight? }`. There is no `version` field: `id` is a hash of the rest, so it changes with any change and the shell skips a repeat. `radius` carries the five radii the theme sets, plus `phoneCard`, which stays 16. `side` is present only when the account forces a side. `Roles` is a map of 81 roles, every stylesheet token except the chart ramp and the desktop-only `pop` and `sidebar`, under the same names as `FallbackRoles` (`scripts/tokens.mjs`). A role the shell does not know is ignored, and a missing role falls back to the table. `web/src/lib/theme/nativeRoles.ts` builds the event. A side with a theme of its own reads the resolved tokens the app writes into its sheet. A side showing OpenTodo Light or Dark reads the stylesheet through a hidden probe, so a custom accent comes out as drawn. `ShellChannelHost` sends the event after `ready` and on every `applyAppearance`. The three fixtures pin it, and `scripts/tokens.test.mjs` checks that `FallbackRoles` equal the default fixture's roles exactly.

As built (task 1.4): `KitTheme` (`kit/Theme.kt` and `Kit/Theme.swift`) has the same API on both platforms, so it can be tested without a UI. It keeps the last event in the shell's preferences (`theme` on Android, `shell.theme` on iOS) and skips a repeated id or a payload it cannot read. `isDark` follows `side`, or else the system. `roles` lays the sent side over `FallbackRoles`. `radius`, `density` and `typeface` fall back to the OpenTodo defaults. `Bridge` on Android and `ShellView` on iOS feed it the channel's `theme` events. Compose and SwiftUI read it once the components arrive (groups 2 and 3).

### D3. One typeface: Inter, bundled

Both apps bundle Inter as a variable TTF (latin, latin-ext, Greek and Cyrillic subsets, matching the web app's coverage), about 0.3 MB. Rationale: inside the native frame, a hosted web page and a surface sit side by side, and two typefaces would show the seam at once. Dynamic Type and Android font scale scale it. iOS scales it relative to a text style, so it follows Dynamic Type (as built: `kitFont`, below). When the account's theme picks the system face, both apps use SF Pro or Roboto, as the web app does.

Rejected: system fonts always. They feel native in isolation, but they make every hosted page look foreign next to a surface.

As built (task 1.5): the TTF is the web app's own file, `InterVariable-latin.woff2`, decoded by `scripts/fonts-native.sh` (fontTools, pinned, with no timestamp, so the output is reproducible). It has the same latin subset and the weight and optical-size axes, and is 191 KB in each app. The web app ships Latin only, so the apps do too, and Greek and Cyrillic fall back to the system face in both. It is one variable file, which Android (minSdk 26) and iOS (16.4) both draw at any weight. Neither app has a native licence screen, so `OFL.txt` ships beside the font in each bundle, and `docs/design-system.md` names it. `scripts/tokens.test.mjs` checks that both apps carry the same file, that the licence matches the web app's, and that `UIAppFonts` lists the font. The gallery state that shows every weight comes with the gallery (task 4.1 and 4.2). That state showed that SwiftUI's `.weight()` on a custom variable face rounds to a few instances on iOS (100 to 300 alike, 400 and 500 alike, 600 to 700 alike), so a medium label drew as regular. iOS now sets Inter on its `wght` axis through Core Text, and `kitFont(step, weight:)` scales it with Dynamic Type through `@ScaledMetric` (relative to the step's text style), which also makes the system faces follow Dynamic Type.

### D4. Components and their contracts

Each component takes view data from the bridge contract, never domain objects:

| Component | Input | Behaviour that must match the phone |
| --- | --- | --- |
| `PriorityCircle` | priority, state (open, done, pending, disabled), recurrence mark | P1–P3 colours, P1 and P2 filled, P4 neutral; the fill animation on complete with the `success` haptic; reduced motion fills without movement |
| `TaskRow` | row view (id, title, detail, badges, tone, actions, accessible name) | title up to two lines, detail line muted with the overdue tone, 44 px minimum height, press feedback after 60 ms and never during a scroll (`press-feedback-delay`), swipe hint areas when the row allows the actions, the screen reader actions from `actions` |
| `SectionHeader` | title, count, optional action | the phone's group header; the action is a text button (for example Reschedule) |
| `EmptyState` | title, optional action | the phone's calm empty state |
| `UndoToast` | message, undo token, duration | bottom, above the tab bar, swipe to dismiss, Undo sends the `undo` intent |
| `Sheet` | content, detents | drag to dismiss as `sheet-drag-dismiss` specifies; the keyboard pushes content, never covers the field |
| `PageHeader` | title, menu items, scroll offset | clear at the top with the accent light behind the title, frosted with a hairline once the title has scrolled away (`phone-ui` "The look of the phone lists") |
| `PullToSync` | sync state | pull down to sync, never a reload (`pull-to-sync`) |
| `Haptics` | kind | the kinds of `haptic-kinds`, mapped as the shells already map them |

Compose is built on `foundation`, `ui`, `animation` and `material-ripple` (the ripple only, recoloured), with no `material3`. SwiftUI uses system primitives. Both expose the same names and parameters, so a later change can say "a `TaskRow` per row, `SectionHeader` with Reschedule" for both platforms.

As built (tasks 3.1 and 3.3): `PriorityCircle` follows the phone row's check as the web app draws it (`PhoneRow`). It is a 24 px ring in the P1 to P3 role, or `borderInput` for P4. Done is the `faint` fill with the `onAccent` mark. The table above says P1 and P2 are filled; the phone fills none of them, so the kit does not either. Completing pops with `row-check-pop` (0.8, 1.15 at 60 %, 1, over the emphasis duration on the spring curve) and plays the `success` haptic. The pop is left out under reduced motion. The shared state machine `Check` (open, pending, done, plus an enabled flag) decides what a tap asks the engine for, and it is tested on both platforms. `SectionHeader`, `EmptyState` and `UndoToast` follow `ListGroupHeader`, `EmptyState` and the bulk undo toast. `Undo.send` posts the `undo` intent with `{ token }`. The intent itself is declared in the contract by `native-today-android` 1.1, with the other task intents and the web app's handler.

As built (tasks 3.2, 3.4, 3.5): `TaskRow` takes a `RowModel` holding what the view hands over: the title, priority, done, at most four facts with a tone and a colour mark, the accessible name, the check's label, the actions and read-only. Its press shows the `selected` fill. Inside a scrolling list both platforms hold it back until the touch is not a scroll: Compose waits its tap timeout and SwiftUI waits its own delay, close to the web's 60 ms. The swipe hint areas arrive with the swipes in `native-today-android`, because the kit has no gesture to hint at yet. The gesture rules are `Gestures` on both platforms, with the web's numbers, and they are tested on their own:
- Sheet: closes past 80 or on a flick of 0.5 per ms after 24, with a rest under 100 ms.
- Pull: locks at 12, resistance 0.5, syncs at 64, travels at most 96.
- Header: frosted once the large title has gone.

`Sheet` moves from its handle and header. Dragging its body when its content is at the top comes with the first sheet whose body scrolls. `PageHeader` is the bar, and `PageTitle` and `PageGlow` are the large title and the accent light, which are two radial washes as in `.phone-glow`. Android frosts with the canvas at 94 % (`PAGE_BAR_FROST`), because a Compose view cannot blur what lies behind it: the gallery showed that the web's 85 %, without the blur, lets a row's circle show through the bar. The sheet insets its header by 16, so a title lines up with the rows below it. iOS adds the system's thin material under the same tint. `PullToSync` on Android draws the web's mark with the web's numbers. On iOS it is the system refresh control (`refreshable`), which iPhone users know, with the same rules: one sync per pull, nothing reloaded. Haptics go through the existing `Haptic` and `Haptics` mappings, whose kinds `haptics.json` pins.

### D5. The gallery and the review loop

- Android: a `debug` source set screen, `KitGalleryActivity`, which lists every component state. An instrumented test (`KitGalleryShots`) runs on the CI emulator, captures each state with `captureToImage()` in light and dark at font scale 1.0 and 2.0, and writes PNGs that CI uploads.
- iOS: a test class (`KitGalleryShots`) renders each state with `ImageRenderer` at the iPhone 16 and iPad (10th generation) widths, in light and dark, at `.large` and `.accessibility3`, and writes PNGs. The `ios` CI job uploads them.
- `scripts/contact-sheet.mjs` (Node, no dependencies beyond what `make shots` already uses) composes each platform's PNGs into one image per run, which the CI job attaches to the pull request as a comment through the existing `post-reply.yml` path. *As built:* a comment cannot show an image from a run's artifact, and hosting the sheets on a branch (as `ui-baselines` does) is more machinery than one reviewer needs, so the sheet goes into the platform's gallery artifact as `contact-sheet.png` and the job summary lists every state and variant it holds. The script reads and writes PNGs with Node's zlib alone; one row per state, one column per variant (device, side, text size), each shot averaged down to 270 px wide.
- No pixel-diff baselines in this step. The images are for human and agent review. Baselines can come later if drift appears.

### D6. Compose in the Android app

The Kotlin Compose compiler plugin and the Compose BOM pinned with the other versions (`play-production` D4 keeps builds reproducible). Compose hosts are `ComposeView`s inside the existing activity, so the View-based shell keeps working while surfaces arrive. R8 full mode, and a baseline profile for the kit generated in CI with the Macrobenchmark module (test-only). Budget: at most 4 MB added to the release APK. If it is exceeded, `material-ripple` is replaced by an own indication and the font subsets are cut, before phase 2.

As built (task 2.1): the Compose BOM is 2026.09.00 (Compose 1.12.1). The December BOM's Compose 1.13 needs compileSdk 37.1, and the app pins 37.0 with the other build tools. The Kotlin Compose plugin is 2.4.21, the same version as Kotlin. The dependencies are `foundation`, `ui`, `animation` and `material-ripple`, all AndroidX, so `:app:checkDependencies` passes. R8 full mode is AGP's default and nothing turns it off. `kit/Kit.kt` holds `ProvideKit`, which gives the current `KitValues` (the side's roles, radius, density, font family) through a composition local and follows `KitTheme.onChange` and the system's side. It also holds `Kit.current` and the kit's ripple, which is material-ripple's `createRippleModifierNode` in the side's strong text colour with no material theme. Inter is one `FontFamily` of the variable font at the type scale's weights.

Measured by building the unsigned release APK (`:app:assembleRelease`): 1,192,204 bytes before Compose and 1,987,059 bytes with a Compose screen. That screen was a `ComponentActivity` with `setContent`, `ProvideKit`, a `LazyColumn` of 50 clickable `BasicText` rows with the kit's ripple, and an `AnimatedVisibility`. The difference is +0.79 MB, well inside the 4 MB budget, so `material-ripple` stays. The screen was only for the measurement and was removed. `activity-compose`, which it used, is not a dependency: surfaces are `ComposeView`s in the existing activity.

### D7. The parity list

`mobile/contract/parity.json`: `{ "<surface>": { "mirrors": ["phone-ui#A calm Today on a phone", "app-shell#Phone tab bar", …], "hosted": ["<requirement drawn by opening the web page>"] } }`. `scripts/native-parity.mjs` checks that each named requirement exists in `openspec/specs` and that each surface listed in `native-surfaces` requirements has an entry. It runs in `make repo-check`. When a mirrored requirement is MODIFIED by an archived change after the surface's last update (by archive date), the script prints a warning naming the surface, which is the trigger for demotion (umbrella D7).

As built (task 5.1): each entry also carries `updated` (YYYY-MM-DD), the date the surface was last brought up to date. The warnings are compared with it. A malformed entry fails, as an unknown name does. The list is `{}` until the first surface. The check that every surface named by `native-surfaces` has an entry waits for that capability to be archived into `openspec/specs`, because it names no surface yet.

## Data model, size and budget

- Data model: none. The theme is a resolved copy of the account's already-synced preference, stored in the shell's private storage only.
- Web first load: unchanged. The `theme` event's code is in the lazy channel chunk.
- Android APK: Compose +0.79 MB (measured in 2.1), Inter +0.19 MB. iOS: Inter +0.19 MB.
- Server and container: unchanged.
- Interface budget: no screen changes in this step. Components keep the phone's chrome and row numbers.

## Risks / Trade-offs

- [Compose's first composition adds start time] → Baseline profile and measuring the first gallery frame in the Macrobenchmark. Budget: under 120 ms on the slowest phone. Otherwise the start surface is drawn with a lighter path in `native-today-android`. *As built:* the Macrobenchmark module and the baseline profile move to `native-today-android` 3.1. Until a surface ships, Compose draws only the debug gallery, so a profile would hold the gallery's code paths and the first frame would time a screen nobody opens; Today's own fling and cold start are the numbers that matter, and its profile covers the kit's components as Today uses them.
- [`ImageRenderer` output differs from on-device rendering for some effects (frost, blur)] → Effects that need the real compositor are marked in the gallery and checked on TestFlight. The frost is approximated with the canvas colour at 92% in the renderer.
- [Variable fonts on Android below API 26] → minSdk is 26, so variable font support is present. Weight axes are set explicitly.
- [Theme roles grow] → Additive contract. A role the shell does not know is ignored, and a missing role falls back to the nearest one in the generated table.

## Migration Plan

Nothing user-visible ships. The gallery is debug-only. Rollback is reverting the pull requests.

# OpenTodo apps: native shells and native surfaces

Thin apps around the OpenTodo web app (OpenSpec change `native-shells`). A shell never bundles the web app: it loads it from the user's own server, so sessions, IndexedDB, the service worker and the capture screen work exactly as in the installed web app, and the shell needs no release when the web app changes. What only a native app can do (reminders without a push service, the share menu, widgets, biometric unlock) goes through a small, versioned bridge.

- `android/`: the Android app (Kotlin, one `app` module, AndroidX only; OpenSpec change `native-shells`).
- `ios/`: the iOS app (Swift, one app target and two extensions, no third-party code; OpenSpec change `ios-shell`).
- Desktop (`desktop-shell`) is a separate change.

## Architecture: one engine, native surfaces

The plan for these apps is the umbrella OpenSpec change [`native-surfaces`](../openspec/changes/native-surfaces/). The web app stays the only **engine**: IndexedDB, `mutate()` and the op log, sync, end-to-end encryption, the quick-add parser, recurrence, rules and translations. The apps add a **native frame** (tab bar, add button, navigation, back) and **native surfaces**, the screens used every day, drawn in Compose and SwiftUI. Every other page is the web app, **hosted** inside the frame. Watches are companions of the phone app.

```
native frame (shell) ── native surfaces ◄─ views ─┐
        │                    │                    │  bridge v2 (mobile/contract)
        └── hosted web pages └── intents ─────────►  engine = the web app in its web view ── /api/v1/sync ── server
```

What goes where:

| Belongs in | What |
| --- | --- |
| The engine (`web/`) | Anything about tasks: what a list contains, its order and groups, dates and deadline words, which actions a row allows, every write (through `mutate()`), parsing, encryption and every translated text a row shows |
| A surface (`android/…/surfaces`, `ios/OpenTodo/Surfaces`) | Drawing a view, gestures, animation, haptics, optimistic drawing and sending intents |
| The shell (`android/`, `ios/`) | The frame, the web view, the bridge, notifications, widgets, background runs, biometrics and anything the system offers only to apps |

The rule: **no task semantics in Swift or Kotlin.** If a surface needs a decision, the view carries it. A surface never reads the database, never calls the server and never holds the account key. Until the native frame ships, the apps are the shells described below. Each step of the plan updates this section.

### Working on the apps from a home computer

Android work goes fastest with Android Studio and its emulators (phone, tablet and Wear OS) on a computer, plus a real phone for the device checks. Connect a phone with USB once, or without a cable (Android 11 and later): on the phone, open Developer options, then Wireless debugging, then Pair device with pairing code, and run `adb pair <ip>:<port>` and `adb connect <ip>:<port>` on the computer. Then `cd mobile/android && ./gradlew :app:installDebug` installs a debug build. iOS needs no cable: the iPhone gets builds through TestFlight from CI ([below](#the-ios-app-testflight-from-ci)).

## Building the Android app

Needs JDK 17 or later and the Android SDK (platform 37.0, build tools 36.0.0) with `ANDROID_HOME` set; the Gradle wrapper downloads Gradle itself (checksum pinned).

The release build is reproducible (OpenSpec change `play-production`): the same tag gives the same APK apart from the signature, whatever the machine, the path, the time or the Gradle cache. That holds for this pinned toolchain, which CI and the F-Droid recipe use:

| Tool | Version | Pinned in |
| --- | --- | --- |
| JDK | Microsoft Build of OpenJDK 21.0.13.1 (setup-java calls it `21.0.13+1`), signature checked (F-Droid: its build server's default, Debian's OpenJDK 21) | `java-version` in `.github/workflows/ci.yml` and `android-repro.yml` |
| Gradle | 9.9.4 | `distributionUrl` and `distributionSha256Sum` in `android/gradle/wrapper/gradle-wrapper.properties` |
| Android Gradle Plugin | 9.5.3 (Kotlin 2.4.21) | `android/build.gradle.kts` |
| Build tools | 36.0.0 | `buildToolsVersion` in `android/app/build.gradle.kts`; the SDK step in CI |

The APK carries no build-time, machine or checkout metadata: no dependency block (`dependenciesInfo`, which F-Droid refuses) and no commit file (`vcsInfo`); the version comes only from `OPENTODO_VERSION`. `scripts/repo-checks.test.mjs` fails when one of the pins goes missing or this table stops naming it.

```sh
scripts/android-repro.sh v0.20.0                                  # build the tag twice, compare
scripts/android-repro.sh v0.20.0 opentodo-android-0.20.0.apk      # compare a release APK with a build of its tag
```

The second form needs `apksigcopier` (`python3 -m pip install --require-hashes -r scripts/release/requirements-repro.txt`): it copies the release APK's signature onto the local build and checks that the result verifies, which is exactly F-Droid's check. A mismatch names the files inside the APK that differ. CI runs the comparison on every release tag (a mismatch fails the release before anything is published), and **Actions → Android reproducible build** runs it on any tag or commit.

```sh
make android          # unit tests, lint, the checks below, debug APK and the instrumented-test APK
cd mobile/android && ./gradlew :app:assembleDebug
adb install app/build/outputs/apk/debug/app-debug.apk
```

Debug builds use `applicationIdSuffix = ".debug"` (`app.opentodo.debug`, launcher label **OpenTodo Debug**) so they can be installed side by side with the signed release app (`app.opentodo`). Release builds remain `app.opentodo`.

Without a local SDK, the image CI's tooling is closest to works too:

```sh
docker run --rm -v "$PWD:/r" -w /r ghcr.io/cirruslabs/android-sdk:35 make android
```

Checks that `make android` runs besides the unit tests and lint:

| Task | Fails when |
| --- | --- |
| `:app:checkDependencies` | the release runtime classpath holds anything but AndroidX and Kotlin (no third-party SDK, design D8) |
| `:app:checkTranslations` | a language (`values-de`, `-es`, `-fr`, `-it`, `-pt`) misses a key of `values/strings.xml` |
| `:app:checkStoreMetadata` | the manifest's permissions differ from `store/permissions.txt`, a listing language is missing in `fastlane/metadata/android/`, or `data-safety.md` or `play-review.md` is missing |

The version comes from `OPENTODO_VERSION` (CI sets it from the tag; local builds are `0.0.0-dev`), the version code is `major·10000 + minor·100 + patch`.

## Building the iOS app

The official build is signed and uploaded to TestFlight in CI ([below](#the-ios-app-testflight-from-ci)). To build it yourself you need a Mac with Xcode 16 or newer and an installed iOS simulator runtime. The Xcode project is generated by [XcodeGen](https://github.com/yonaskolb/XcodeGen) from `ios/project.yml` and committed, so Xcode alone is enough; after editing `project.yml`, run `xcodegen generate` in `mobile/ios` and commit the result.

```sh
make ios                                   # unit tests on a simulator, unsigned device build, dependency check
make ios-archive                           # the TestFlight job's unsigned archive, signed ad hoc
SIM="iPhone 16" make ios                   # a specific simulator
cd mobile/ios && open OpenTodo.xcodeproj   # Run, with your team selected for signing
```

`make ios` is not part of `make check` (it needs macOS). CI's `ios` job runs it on a macOS runner, only when `mobile/ios` or the workflow changes. `WalkthroughTests` is skipped there; it needs a server and runs in the on-demand iPhone walkthrough workflow (`docs/ios-app.md`).

### Signing for a device

Pick a team for the three targets and Run. A free Apple ID can sign the app but not the App Groups capability the two extensions share data through, so an app-only build means removing `OpenTodoWidget.appex` and `OpenTodoShare.appex` from the app target's embedded content, deleting the two targets and dropping **App Groups** from `OpenTodo` — locally, never committed. Everything except the widget and the share sheet then works, and the app needs renewing from Xcode after seven days. The widget and the share sheet need a paid membership with one App Group on all three targets. `docs/ios-app.md` has the steps for both.

Two build settings matter:

| Setting | Effect |
| --- | --- |
| `OPENTODO_APP_BOUND_HOST` | empty (the default): a portable build that opens any server, without a service worker, so it needs the network; its Info.plist has no `WKAppBoundDomains` at all, since the key alone, even with a placeholder, denies the bridge on every other server (`ios-bridge-portable`). Set to a host name (`todo.example.com`, at most ten, comma separated): the "App-bound domains" build phase writes them as `WKAppBoundDomains`, and only for those origins `limitsNavigationsToAppBoundDomains` is switched on at runtime, which is what gives the web app its service worker, its precache and an offline start (design D2) |
| `OPENTODO_VERSION` | the version the shell reports to the web app and the app's `CFBundleShortVersionString`; `CFBundleVersion` is `major·10000 + minor·100 + patch` |

A build without `OPENTODO_VERSION` reports `0.0.0-dev`, which is older than `MIN_SHELL_APP` (`0.10.0`) in `web/src/lib/shell.ts`, so the web app's About screen calls that build outdated. `make ios` and CI pass the version from `git describe`, so this only affects a plain Run from Xcode.

Measured on iOS 27 in the simulator (design D2): without a matching app-bound domain, `'serviceWorker' in navigator` is `false` — iOS only exposes the service worker API to app-bound origins or the default browser. With the domain listed and the flag on, the service worker registers, precaches 126 files and the app starts offline from them. An app-bound domain is *not* a licence to skip the bridge's origin check: App-Bound Domains also gate message handlers and injected scripts, which is the second reason the list is opt-in.

## How it fits together

| File | What it does |
| --- | --- |
| `SetupActivity`, `ServerAddress`, `HealthCheck` | first-run screen: https, or http only for local addresses after a warning; `GET /api/v1/health`, then `/healthz` for older servers, names the failure (no network, not OpenTodo, untrusted certificate, refused) |
| `MainActivity`, `LaunchHold` | the full-screen `WebView` on the configured origin; the launch screen (the icon over `launch_background`: the theme's window background before Android 12, the system's splash screen from 12) kept until the web app says with `painted` that it has drawn, or the page can be drawn, five seconds at most (the web view is transparent meanwhile, so the page runs its frames); a page of the server that nothing answers under the launch screen opens from the phone's copy (`ShellCache`) after 3 seconds, with the launch screen kept until it draws, or shows the error screen at the five seconds without one, whose Try again opens the page that failed (`AnswerWatch`, `android-unreachable-server`); other origins open in the browser; file chooser; back; shares; "Change server" (long-press the app icon) |
| `Bridge` | the bridge, injected with `WebViewCompat.addWebMessageListener` and `addDocumentStartJavaScript`, both restricted to the configured origin |
| `ReminderSchedule`, `Reminders.kt` | the handed-over schedule, exact alarms (inexact when refused), notifications with Snooze 10 min and Dismiss, re-arming after a reboot; `withdrawReminders` closes a completed task's shown notifications, and while one shows without UnifiedPush the app syncs every 15 minutes (`android-withdraw-without-push`); urgent reminders (`android-urgent-alarms`) as alarm clocks when exact, rung on the `urgent` channel (alarm audio, insistent) with a full-screen `AlarmActivity` over the lock screen, `UrgentAlarms` (the asking rule) |
| `GeofenceSchedule`, `Geofences.kt` | location reminders: the handed-over regions, at most 19 registered as platform proximity alerts (`LocationManager`, no Play services), the nearest to the last known position, re-ranked on leaving a 1 km region around it; a notification with Done and Dismiss on a crossing in the reminder's direction, at most once an hour per reminder; registered again after a reboot or an update |
| `HiddenRun` | the hourly refresh and notification actions: the web app in a hidden `WebView` until it calls `backgroundDone()`, at most 90 seconds |
| `UnifiedPush.kt`, `PushReceiver`, `WebPush.kt` | reminders by push (`shell-push`): the UnifiedPush connector written against the specification (broadcasts, no library), its exported receiver, which ignores every intent without the stored token, and `aes128gcm` decryption (RFC 8291) with the platform's crypto; a pushed reminder is shown by the alarm's own notification code, once per reminder, then a background run syncs. The key pair and secret are made on the phone and deleted with the registration |
| `FocusModel`, `Focus.kt` | the Focus session (`focus-live-activity`): the publication parsed, an ongoing notification on the low-importance "Focus" channel with a chronometer counting down (or up for Flowtime), Pause/Resume opening the app, and one exact alarm (inexact when refused) that replaces it with "Session done"/"Break over" unless the app is on screen; shown and armed again after a reboot |
| `WidgetModel`, `Widgets.kt` | the Today and quick-add widgets (`RemoteViews`), drawn from the last publication only; Today is a list filled by `TodayListService` (Earlier and Today headings, a `+` for quick add), and a row tap goes to `WidgetActionActivity` (an activity template, no window, so opening the task is never a blocked background start; android-widget-list): the circle hides the row, queues the id and runs `HiddenRun` once, expedited, at `/?complete=<id>&complete=<id>…` with every queued tick, so the web app writes each completion as its own op; an unconfirmed tick shows the task again after 30 minutes (`WidgetPending`). Upcoming (`UpcomingWidget`, `UpcomingListService`) is the same list with a heading per day; its ticks are pending per occurrence (`id@date`), so a repeating task shows under its next date at once, and a run sends `<id>@<due>` when the publication lists `complete-on`, so the web app advances an occurrence once (android-upcoming-calendar-widgets) |
| `NoteWidget.kt`, `NoteConfigActivity.kt` | the New note widget (android-note-widget): the Quick add widget's button with the note icon, opening `/notes?new=1` or `/notes?new=1&template=<id>` (a user template's note id, or `builtin:<slug>`), with the chosen template's title as its summary; its settings pick Blank note, a published template and the widget's own theme, kept per widget in `Prefs` |
| `CalendarModel`, `CalendarWidget.kt` | the Calendar widget: six weeks of `RemoteViews` cells (three layouts, so colours stay in resources), a dot per day with open tasks, a tap opening `/day/<date>` (or `/upcoming` while the workspace has Calendar off); the arrows are broadcasts to the provider, the month per widget id in `Prefs` |
| `BiometricKeyStore` | the account key under a Keystore AES-GCM key that needs a strong biometric for every use and is invalidated by an enrolment change |

Certificates: `res/xml/network_security_config.xml` trusts the system and the user-installed authorities, nothing else; an untrusted certificate is refused, never bypassed. Android backup and device transfer exclude everything the app stores.

## How the iOS app fits together

| File | What it does |
| --- | --- |
| `OpenTodo/SetupView`, `ServerAddress`, `HealthCheck` | first-run screen with the same address rules as Android (`https`, or `http` only for local addresses, typed explicitly and shown as not encrypted); an address without a scheme is shown as the `https://` origin it is reached over, a Unicode host is sent as Punycode, and Connect is active only for a well-formed address; `GET /api/v1/health`, then `/healthz` for older servers, names the failure (no answer, not OpenTodo, untrusted certificate, must be https) |
| `OpenTodo/ShellView` | the `WKWebView` on the configured origin, hidden over the launch screen's colour (`LaunchBackground` in the asset catalog, named by `UILaunchScreen`) until the web app says with `painted` that it has drawn, or a page has loaded, five seconds at most, origin-locked navigation, other origins and `mailto:`/`tel:` in the system browser (only the schemes the bridge allows), the system's own certificate check (no bypass, and a private authority the user installed works), pull to refresh (a reload) until the page takes the pull over with `pullHandled`; a load of the server's page that nothing answers for 3 seconds, at launch, on Try again or after a WebContent crash, counts as offline and opens from the web view's cache under a fresh launch-screen cap, else the offline screen; only once a page of that origin has loaded (`Prefs.loadedOrigin`), so a first start waits for the server (`AnswerWatch`, `ios-unreachable-server`) |
| `OpenTodo/Bridge` | the bridge: a document-start `WKUserScript` that defines `window.opentodoShell` on the configured origin, and one `WKScriptMessageHandlerWithReply` that checks the frame's origin and main-frame flag again |
| `OpenTodo/Reminders`, `OpenTodo/Notifications` | the handed-over schedule: `UNUserNotificationCenter`, at most 64 pending notifications, Done, Snooze 10 min and Dismiss as background actions that need the phone unlocked, kept in `notification-actions.json` (App Group) until a hidden run's web app says with `backgroundDone` that it stored `/?reminder=…&action=…&at=…` (tried again at the next opening and background refresh; after five runs that did not store it, the next opening hands it to the visible app; `ios-notification-actions-background`), and to the visible app while it is in front; a tap carrying `opentodo://task/…` into the web app; notifications are shown while the app is in front; urgent reminders (`ios-urgent-alarms`) ring as AlarmKit alarms on iOS 26 (`Alarms`, `AlarmKitScheduler`, `SnoozeReminderIntent`: the permission with the first urgent reminder in the visible app, one alarm per reminder under a UUID derived from its id, Stop and Snooze 10 min opening `/?reminder=…&action=snooze`), compiled only with an SDK that has AlarmKit and weak-linked; a notification otherwise; `withdrawReminders` removes a completed task's shown notifications and stops its ringing alarm (`ios-withdraw-reminders`) |
| `OpenTodo/Version` | the app version from `CFBundleShortVersionString`, short form `major·10000 + minor·100 + patch` for the store metadata |
| `OpenTodo/BackgroundRefresh` | a `BGAppRefreshTask` (about hourly, at iOS's discretion) that runs the web app in an offscreen `WKWebView` until it calls `backgroundDone()`, at most 25 seconds, to refresh the schedule; it never asks for the notification permission |
| `OpenTodo/FocusActivity`, `OpenTodo/FocusLive`, `OpenTodoWidget/FocusActivityWidget` | the Focus session (`focus-live-activity`): the publication parsed, at most one Live Activity (ActivityKit; the lock screen and the Dynamic Island draw the clock from dates, `staleDate` at the planned end), Pause/Resume links to `opentodo://focus?action=…&token=…` (the running session's token, kept in the app's own defaults; without it a link only opens Focus, as on Android), and one local notification at the planned end, silent while the app is in front; the Live Activities switch in iOS Settings is honoured |
| `OpenTodo/WidgetPublication`, `OpenTodoWidget/TodayWidget` | the Today widget (WidgetKit, medium): rows from the last publication, counts only while locked, no request of its own |
| `OpenTodo/CaptureQueue`, `OpenTodo/Intents/AddTaskIntent` | Siri's **Add task** (`apple-shortcuts`): the line goes to `capture-queue.json` in the App Group (at most 50, readable once the phone was unlocked after a restart, out of backups), a hidden run of the web app makes it a task under the same id, and Siri says within 8 seconds whether it is added or saved for later; emptied at sign-out and by `Change server` |
| `OpenTodoWidget/AddWidget`, `Shared/QuickAddIntent` | the **Add task** button on the Home Screen, the Lock Screen and, on iOS 18, in Control Center; each opens quick add, empty |
| `OpenTodoShare/ShareViewController` | the share sheet: text, links and files (10 files, 20 MB each, 25 MB in all) through the App Group, then `opentodo://share?files=1` and the `opentodo-files` message into the capture screen |
| `OpenTodo/ApplePush`, `OpenTodo/DueReminders`, `OpenTodoNotify/NotificationService` | delivery through the push relay (`ios-push-relay`): registration with Apple, the due token in the Keychain under the App Group, the background wake that runs `HiddenRun`, and the notification extension, which asks the user's own server what is due (8 s, no redirect) and otherwise shows the generic text |
| `OpenTodo/BiometricKeyStore` | the account key in the Keychain under `kSecAccessControlBiometryCurrentSet`, so an added face or finger invalidates it |
| `OpenTodo/AppBoundDomains` | reads `WKAppBoundDomains` (only a one-server build has it) and turns `limitsNavigationsToAppBoundDomains` on only for those origins |

Storage, the schedule, the widget data and the key are in the app's container and the App Group; nothing is backed up to iCloud unless the phone's own backup is on, and `Change server` (long-press the icon) asks once and then deletes all of it.

## The bridge, version 1

`window.opentodoShell` exists only on pages of the configured server's origin. The web side is `web/src/lib/shell.ts`; a method the shell does not list in `capabilities` is never called, and without the bridge the web app behaves as in a browser.

The iOS shell reports `platform: "ios"` and the same members; `scheduleReminders` answers `"granted"` or `"denied"` (iOS has no exact-alarm permission, so never `"exact-denied"`), `widgets`, `share`, `links`, `focus`, `haptics` on an iPhone and — with Face ID or Touch ID enrolled — `biometric`. It does not list `files`: WebKit downloads what the web app saves, from the page or the server, and the shell opens the export sheet.

| Member | Capability | Shape | Notes |
| --- | --- | --- | --- |
| `bridge` | | `1` | changes only when a method's shape changes |
| `platform` | | `"android"` | |
| `app` | | `"0.10.0"` | the shell's version; Settings → About warns below the web app's `MIN_SHELL_APP` |
| `capabilities` | | `string[]` | `reminders`, `widgets`, `geofences` (Android), `push` (Android), and in the visible app `share`, `links`, `obsidian-links`, `biometric` (when a strong biometric is enrolled) |
| `scheduleReminders(json)` | `reminders` | `→ Promise<"granted" \| "denied" \| "exact-denied">` | `[{id, taskId, fireAt, title?, urgent?}]`, the next 7 days (`urgent: true` only on an urgent reminder, which the iOS and Android shells ring as an alarm where they can); replaces the stored schedule; asks for the notification permission once, in the visible app and only for a schedule with a reminder; never opens a settings page (`exact-denied` is answered instead) |
| `scheduleGeofences(json)` | `geofences` | `→ Promise<"granted" \| "foreground-only" \| "denied" \| "unavailable">` | `{version: 1, ask?, regions: [{id, taskId, lat, lon, radius, on: "arrive"\|"leave", title?}]}`, at most 100; replaces the stored regions, registered only with background location; asks for fine, then background location only with `ask` in the visible app; the position never reaches the web view |
| `testNotification()` | `reminders` | `→ Promise<boolean>` | shows a notification now |
| `withdrawReminders(json)` | `withdraw-reminders` (also a background run) | `void` | `[{id, before}]`, the reminders of tasks completed in the last 7 days, newest completion first, each with the latest moment whose firings are over (now; for a repeating task its occurrence's completion, or up to the firing its reminder stands on), at most 500, with every hand-over of the schedule; the shell removes a delivered notification of a listed reminder shown at or before `before`, and stops its ringing alarm (ios-withdraw-reminders, android-withdraw-without-push) |
| `readCaptures()` | `capture` (iOS, also a background run) | `→ Promise<string>` | the lines added with Siri or a Shortcut that wait, `[{id, text, createdAt, source}]`, oldest first, at most 50; the web app makes each a task with that id, on start, when shown, after each sync and once unlocked (apple-shortcuts) |
| `ackCaptures(json)` | `capture` | `void` | the ids that are tasks now; the shell forgets them |
| `forgetCaptures()` | `capture` | `void` | sign-out: the shell forgets every line |
| `applePushRegister()` | `apple-push` (iOS builds with the push entitlement) | `→ Promise<{token, environment, dueToken} \| {error}>` (JSON) | the visible app only: asks for the notification permission and hands over a new due token this once; `error` is `denied`, `unavailable` or `failed` |
| `applePushRenew()` | `apple-push` (also a background run) | `→ Promise<{token, environment} \| {error}>` (JSON) | Apple's address again, never the due token |
| `applePushState()` | `apple-push` (also a background run) | `→ Promise<{available, authorized, registered, tokenChanged}>` (JSON) | asks nobody anything |
| `applePushForget()` | `apple-push` (also a background run) | `void` | off, sign-out, a locked encrypted account: the due token is deleted and the phone leaves Apple's push |
| `publishWidget(json)` | `widgets` | `void` | `{updatedAt, locked, count, overdue, tasks: [{id, title?, time?, date?, project?, priority, overdue}], actions?: ["complete"]}`, at most 50 tasks; `locked` means counts only; `date` only on an overdue task, `project` the project's name (none for the Inbox); `actions` lists `complete` when the web app completes a task at `/?complete=<id>` in a background run, and only then does the Android widget draw its circles; per-row `due`, `actions` with `complete-on` (the web app reads `/?complete=<id>@<due>` and completes the task only while it is due then), `today` and `dayStart` (the app's logical day), optional `upcoming: {count, tasks: [{id, title?, date, time?, due?, project?, priority}]}` (Upcoming after today in day order, at most 50, `date` the day a row is under; locked: the count only) and `calendar: {weekStart, dayView, days?: {"YYYY-MM-DD": n}}` (open tasks per day over the six month grids, a repeating task on its next date; `weekStart` 0 = Sunday; `dayView` false while the current workspace has Calendar off; locked: no `days`) |
| `biometricStore(keyB64)` | `biometric` | `→ Promise<boolean>` | 32-byte raw account key; shows the biometric prompt |
| `biometricRead()` | `biometric` | `→ Promise<string \| null>` | the key after the prompt; `null` when cancelled, never stored or invalidated |
| `biometricForget()` | `biometric` | `void` | deletes the stored key |
| `openExternal(url)` | `links` | `void` | http(s), `mailto:` and `tel:` in the system browser or app; with `obsidian-links` also an Obsidian note link of exactly the form `obsidian://open?vault=…&file=…` (no other Obsidian action, no other custom scheme) |
| `saveFile(json)` | `files` (Android, visible app) | `→ Promise<"more" \| "saved" \| "cancelled" \| "failed">` | one chunk of a file made in the page, `{id, name, type, data, last}` with `data` base64 (256 KB before encoding), in order; `more` until the chunk with `last`, which opens the system's save dialog; a new `id` discards an unfinished file. Files from the server need no bridge: the shell fetches a same-origin download itself and opens the same dialog |
| `haptic(kind)` | `haptics` (visible app; iPhone only on iOS) | `void` | `tick` or `success`, the platform's own feedback, no permission; any other kind is ignored |
| `openAlarmSettings()` | `alarm-settings` (Android 12 and later, visible app) | `void` | opens the system page where the user allows exact alarms for the app; the shell never opens it by itself |
| `allowUrgentAlarms()` | `urgent-alarms` (Android 12 and later, visible app) | `void` | the user turned **Urgent** on: opens the system page for exact alarms, then (Android 14 and later) for full-screen notifications, each only when missing and once per device; never at a hand-over |
| `backgroundDone()` | `background` (a background run only) | `void` | the web app has synced, stored a notification action and handed over the schedule and the widget data; the shell ends the run. Without the call the run ends at its limit |
| `pullHandled()` | `pull-refresh` (iOS, visible app) | `void` | the page showing handles a pull down itself (the web app's pull to sync), so the shell turns its own pull to refresh, which reloads, off until another page loads; the web app calls it on every load. Android has no pull to refresh and does not list it |
| `painted()` | `first-paint` (visible app) | `void` | the web app has drawn its first frame with its own content (the loading skeleton or a screen), so the shell shows its web view without waiting for the page's load; the web app calls it once per load. A background run does not list it |
| `pushSubscribe(vapidKey)` | `push` (Android; registering only in the visible app) | `→ Promise<string>` | registers with the user's UnifiedPush app (the visible app may open its link screen) with the server's VAPID public key; the JSON text of `{endpoint, p256dh, auth}` (a Web Push subscription: the `https` endpoint, the 65-byte public key and the 16-byte secret, base64url without padding) or of `{error: "no-distributor" \| "cancelled" \| "failed" \| "action-required" \| "network"}`. The private key never crosses the bridge |
| `pushState()` | `push` (also a background run) | `→ Promise<string>` | the JSON text of `{available, registered, endpoint?, p256dh?, auth?}`: whether a UnifiedPush app is installed, and the registration; asks the user nothing. The web app subscribes a new endpoint on the server and removes the old one |
| `pushUnsubscribe()` | `push` | `void` | unregisters from the UnifiedPush app and deletes the keys (the switch turned off, sign-out) |
| `publishFocus(json)` | `focus` (visible app) | `void` | the whole Focus session on every change (focus-live-activity D1): `{v: 1, state: "running"\|"paused"\|"done"\|"none", taskId?, title?, mode?, phase?: "work"\|"break", breakKind?, cycle?, cycleLength?, phaseStartedAt?, runningSince?, elapsedMs?, plannedEndAt?, plannedMs?}`. `runningSince` only while it runs, `plannedEndAt` only for a running timed phase, `title` only with task names on and no encryption. Android shows an ongoing notification with a system chronometer and Pause/Resume and arms one alarm at `plannedEndAt` for "Session done"/"Break over"; iOS shows one Live Activity (lock screen and Dynamic Island, `Text(timerInterval:)` or `Text(_:style: .timer)`, `staleDate` at `plannedEndAt`) and schedules one local notification at that time, silent while the app is open. Both remove the end alert on `paused`, and everything on `done` (iOS keeps a done activity 15 minutes), `none` and "Change server". The web app then shows no service-worker notification of its own |

The iOS shell reports `platform: "ios"` and the same members; `scheduleReminders` answers `"granted"` or `"denied"` (iOS has no exact-alarm permission, so never `"exact-denied"`), `widgets`, `share`, `links` and — with Face ID or Touch ID enrolled — `biometric`.

Addresses the shell opens in the web app: `/?task=<id>` (a notification tap or the widget's row), `/?reminder=<id>&action=snooze|dismiss` (a notification action; `done|dismiss` for a location reminder), `/?add=<text>`, `/?complete=<id>` (the Today widget's circle; applied only in a background run, never in the visible app, which any app can open at an address), `/today` and `/share?title=…&text=…&url=…[&files=1]` (shares; files follow as the `opentodo-files` message, the same one the browser extension posts — the extension's own per-file check is `ShareMap`, at most 10 files, 20 MB each, 25 MB in all). The same addresses arrive as links: `opentodo://task/<id>`, `opentodo://reminder/<id>?action=snooze|dismiss`, `opentodo://add?text=…` and `opentodo://share`. The Focus notification opens `/focus`, and its Pause and Resume open `/focus?action=pause|resume`, which the web app applies as Space does and removes from the address. Every value is percent-encoded when it goes into the path, and only `snooze` and `dismiss` survive as actions (and, from an Android location reminder's notification, `done`).

## The bridge contract and the channel, version 2

Every JSON payload that crosses the bridge is defined once in [`mobile/contract`](contract/README.md) and generated into TypeScript, Kotlin and Swift (`make bridge-contract`); the shared fixtures in `mobile/contract/fixtures` are written by the web app's tests and read by both apps' tests. A shell reports the contract version it was generated from as `schema`.

The version 2 **channel** carries what native surfaces need: views, intents and events, as envelopes `{v: 2, id, kind, name?, args?, data?, seq?, error?}` (bridge-contract D4 to D8). A shell that lists `surfaces` and sets `schema` gets it; the web app opens it only then (`web/src/lib/shellChannel.ts`, loaded lazily) and serves it while signed in (`web/src/app/ShellChannelHost.tsx`).

| Side | Where | What it does |
| --- | --- | --- |
| Web app | `web/src/lib/shellChannel.ts` | checks every envelope, answers a bad request `invalid`, runs the view providers and intent handlers, sends a subscription's first value as its answer and then at most one push per 16 ms, only on change, remembers intent ids for 10 minutes, at most 16 subscriptions and 512 KB a message, and leaves out what is newer than the shell's `schema` |
| Android | `app/…/Channel.kt` (`SurfaceChannel`) | the listener `opentodoShellChannel` on the configured origin; keeps the top frame's reply proxy, holds what it sends until the page speaks, sends the subscriptions again on `ready`, drops stale pushes |
| iOS | `OpenTodo/Channel.swift` (`SurfaceChannel`, `ChannelPort`) | the handler `opentodoChannel` in the page world, `callAsyncJavaScript` to `window.__opentodoChannel.receive`, the same behaviour as Android |

Views today: `counts` (`{inbox, today, nextTimedToday?: {id, title?, time}, locked}`). Events from the page: `ready`, `locked`, `unlocked`, `signed-out`, `navigated` (`{route, title?, canGoBack}`), `server-upgraded`; from the shell: `visible`, `hidden`, `memory-low`. Settings → About shows the channel's state and the messages it dropped.

**Adding a view.** 1. Define its data (and arguments, if any) in a schema file of `mobile/contract/schema` and name it under `x-channel.views` with the `since` of the next contract version, raising `mobile/contract/VERSION` if needed; run `make bridge-contract`. 2. Register a provider in the web app (`channel.view(name, emit => stop)`), computed from the same functions the web screens use. 3. Add a fixture from the real provider in `shellBridge.fixture.test.ts` and read it in `ContractFixtureTest.kt` and `ContractFixtureTests.swift`. 4. Subscribe from the surface with `SurfaceChannel.subscribe(name)` and decode the data with the generated type. **Adding an intent** is the same with `x-channel.intents` and `channel.intent(name, handler)`, whose handler calls the function the web screen calls and answers `applied` (with an undo token), `queued` or a refusal code.

## The native kit

The kit (`app/…/kit/` on Android, `OpenTodo/Kit/` on iOS) is the small set of components every native surface draws with. It decides only how things look and feel; words, states and actions come from the web app's views (native-kit D4), and an action goes back as an intent.

- **Theme.** The web app sends `theme` with the 81 resolved colour roles for each side, the radius, the density and the typeface (`web/src/lib/nativeRoles.ts`). `KitTheme` keeps the last one (so a cold start draws it before the page loads), picks the side the person or the system chose, and falls back to the generated OpenTodo table. `ProvideKit` hands it to the components as `Kit.current` (Compose) or `\.kit` (SwiftUI).
- **Tokens and type.** Sizes, durations and easings are generated from the web app's CSS (`Tokens.kt`, `Tokens.swift`, `make tokens-native`). Inter ships in both apps as the variable font decoded from the web app's file (`scripts/fonts-native.sh`).
- **Components.** `PriorityCircle` (the check, with its pop and the `success` haptic), `TaskRow`, `SectionHeader`, `EmptyState`, `UndoToast` (Undo sends the `undo` intent with the change's token), `PageHeader`, `Sheet` (drag to dismiss with the web app's numbers), `PullToSync` and the haptics. Their rules live in plain objects (`Check`, `RowLook`, `Undo`, `Gestures`) with unit tests on both platforms.
- **Compose without Material.** The Android kit uses `foundation`, `ui` and `animation` only, with the ripple from `material-ripple`, so the app is about 0.8 MB larger.

**The gallery.** Every component state is a gallery state: `KitGallery.kt` (debug source set, `KitGalleryActivity`) and `KitGallery.swift` (debug builds). `KitGalleryShots` photographs each state in light and dark at two text sizes; CI uploads the PNGs as the `kit-gallery-android` and `kit-gallery-ios` artifacts. To add a state, add an entry to `GALLERY_ROWS` (Android) and to the list in `KitGallery.swift` with the same name, then compare the two artifacts side by side: the same name must look like the same thing. Each artifact holds `contact-sheet.png` (`scripts/contact-sheet.mjs`): one row per state, one column per variant in the order the job summary lists them, on grey, so a transparent edge shows.

## The native frame (Android)

With **Native screens** on (`Prefs.nativeScreens`, set from the web app's Settings through `frame-setting`; on while nothing is stored, native-default) and a window under 600 dp, `frame/Frame.kt` draws the tab bar (`frame/TabBar.kt`, Compose, over the web view) and moves between screens itself (native-chrome-android). The web app is told with the shell event `frame { setting, hosted, insetBottom }` and, while hosted, leaves out its own tab bar, add button, page transitions and edge swipe (`web/src/app/nativeFrame.ts`).

- **What the bar shows** comes from the page: `counts` (the counts and the person's tab order), and `chrome { shown, minimised, add }`, sent when the page would show, minimise or hide its own bar. A tap or a hold is the `tab` intent, so the web app's own tap and hold code runs; the add button is `open-quick-add`.
- **Screens.** There is one web view. `frame/NavStack.kt` mirrors the web history from `navigated` (`step` push, pop or replace, `depth`) and keeps a picture of each screen (`frame/Snapshot.kt`: `PixelCopy` at half scale, at most eight, dropped on `memory-low`, a lock and a sign-out). A push slides the page in over the old picture once `navigated` says `painted` (or after 250 ms); a pop slides the leaving picture off. Back, its predictive preview and the 20 dp left-edge swipe show the picture below while they move, then send `back`; the swipe at a root sends `open-drawer`.
- **Cold start.** On stop, the list on screen is kept as a picture with its counts (`frame/ColdStart.kt`); the next launch draws it with the bar in place of the launch screen and fades it into the page on `painted`. Never for an encrypted account (`counts.encrypted`), deleted on a lock, a sign-out and a server change.
- The frame's rules are plain functions (`NavStack.framed`, `NavStack.move`) with JVM tests; the bar has Compose UI tests (`FrameTabBarTest`) and the gallery state `frame-tab-bar`.

## The native frame (iPhone)

The same frame on an iPhone with iOS 17 or later (native-chrome-ios): the app lists `frame` only there, and an iPad keeps the web chrome. `Frame/FrameController.swift` puts its layers around the one `WKWebView` (`FrameHostView`: the picture below, the page, the picture leaving, the SwiftUI tab bar of `Frame/TabBar.swift`) and follows the same events and intents as on Android. `insetBottom` is the bar's 72 pt and the home indicator's area. Over a sign-in page of another origin the frame steps aside.

- **Screens.** `Frame/NavStack.swift` is the Android stack's port. Pictures come from `WKWebView.takeSnapshot` at half width, at most eight, dropped on `memory-low`, a lock and a sign-out. A push waits for `painted` and two display frames (400 ms at most). The left-edge swipe (`UIScreenEdgePanGestureRecognizer`) drags the page's picture over the one below and sends `back` past half the width or on a flick; at a root it sends `open-drawer`. Under Reduce Motion nothing slides.
- **Cold start.** `Frame/ColdStart.swift`: the JPEG in Application Support, its server, build, route, day and counts in `UserDefaults` (`frame.cold.*`), with the Android rules.
- **Today.** `Surfaces/List/` (native-today-ios) is the Android list surface in Swift: `ListSurface` (an `ObservableObject`: the `today` subscription, the overlay with its 10-second restore, the toast, the folds and the intents as the view prepared them) and `ListModel`, with `ListScreen` drawing them in the system `List`. Its swipe actions complete and schedule, its context menu holds the row's actions, `onMove` reorders within a section, and `.refreshable` sends `sync`. The frame shows it as a `UIHostingController` layer over the page on Today at depth 0, steps it aside on `covered`, waits 400 ms for the first view, hides the web view from VoiceOver meanwhile, and takes a push's picture from the layer. The view is kept beside the cold start's picture (`frame-list.json`) and drawn at the next launch, its intents waiting in the channel.
- **Lists.** The same `ListSurface` with a `route` draws Inbox, Upcoming and a project from the `list` view (native-lists-ios), when the page's `navigated` says `list: true`. The frame keeps the last four lists' surfaces by route (`ListLayer` holds the one shown), so going back draws a list at once; a list's own page (`pageWanted`) shows over it until the route changes, and a launch draws the kept view by its `view` field. `WeekStrip` is Upcoming's strip; the project's `hue` tints the glow and its `mark` sits by the title.
- **iPad keys.** `KeyCommands.swift` (tablet-shells): the scene's `.commands` list New Task, Search, Today, Inbox and Upcoming in the Cmd-hold overlay, each sending the `shortcut` intent with the web registry's id, which the page runs with `runShortcut`. Other keys reach the page as they are.
- **Quick add.** `Surfaces/Add/` (native-quick-add-ios) is the Android sheet in Swift: `QuickAddSurface` (the line, the `quick-add` query at most every 30 ms with stale answers dropped, the spans and dismissed parts moved with each edit in UTF-16 offsets, the `quick-add` intent, the draft) and `QuickAddSheet`, whose field is a `UITextView` so the spans can be tinted. The frame hosts it in its own layer over everything, opens it from the add button where `chrome.addTask` is true, from the Inbox hold and from a section's `+`, and falls back to `open-quick-add`.
- Tests: `OpenTodoTests/FrameTests.swift` (the stack, the bar's order and names, the cold start, the controller driven over the channel, the native Today in the frame); `ListSurfaceTests` (the Android `ListModelTest` cases and the surface's intents); `ListScreenTests` (a row's words, 200 rows, the Today shots in the `kit-gallery-ios` artifact); the gallery state `tab-bar`.

**Parity.** `mobile/contract/parity.json` lists, per native surface, the web requirements it mirrors and the date it was last brought in line; `make repo-check` fails on an unknown requirement and warns when a mirrored one changed since (`scripts/native-parity.mjs`).

## Testing

- JVM unit tests (`./gradlew :app:testDebugUnitTest`): address rules, the health check against a local socket, schedule parsing, the widget model, share mapping and limits, the offline copy of the web app.
- The web side's tests run with `npm test` in `web/` (`shell.test.ts`, `shellPublish.test.ts`, `shellActions.test.ts`, `shellNotifications.test.tsx`, `aboutShell.test.tsx`, `e2ee.test.ts`).
- Instrumented tests on an emulator (`app/src/androidTest`, `./gradlew :app:connectedDebugAndroidTest` with an emulator or a phone attached). CI's `android` job runs them on an API 34 Google APIs emulator with a cached AVD. A local stand-in server (MockWebServer, test-only) answers the health check and serves the pages:

  | Class | Covers |
  | --- | --- |
  | `SetupActivityTest` | the first-run screen: local http after the warning, public http refused with the https offer, an invalid address, a server that isn't OpenTodo, nothing listening, an untrusted certificate |
  | `BridgeTest` | `window.opentodoShell` on the server's origin and absent on another one, a call answered through the message channel, links to other sites in the system browser, back, the offline screen |
  | `ShareTest` | text, a lone link, two photos as the `opentodo-files` message, a share waiting for the first-run screen |
  | `ReminderTest` | an exact alarm firing, the inexact fallback, Snooze and Dismiss through the hidden run, a tap opening the task, re-arming after a reboot |
  | `WidgetTest` | the Today widget in a bound host: rows, counts and "+ n more", counts only while locked, no request of its own |
  | `AddToPhoneDeviceTest` | the system's questions for the quick settings tile and the Quick add widget, refused and accepted, with the answer the page gets |
  | `BiometricTest` | without an enrolled finger: no `biometric` capability, nothing stored, the wrapped key forgotten; the prompt with an enrolled finger is skipped on the emulator and checked in the device smoke test |

  The tests allow exact alarms with `appops` and bind the widget with `appwidget grantbind`; turning exact alarms off in-process would stop the app, so the fallback is armed through `Scheduler.arm(…, exact = false)`.
### Device smoke test

Record each run here: date, device, Android version, server version.

| Step | Result |
| --- | --- |
| First run: enter the server, sign in | not run yet |
| Offline start after the first run | not run yet |
| Share a link, then two photos | not run yet |
| A reminder with the app closed | not run yet |
| Snooze from the notification | not run yet |
| Today widget after a change on another device (within the hour) | not run yet |
| Biometric unlock of an encrypted account | not run yet |
| Change server | not run yet |

## Testing the iOS app

- Unit tests (`make ios`, `OpenTodoTests`): the address rules, the health check's status and error mapping, the origin signatures, the version and version-code rules, the reminder schedule (future only, sorted, capped), the urgent-alarm rules (`AlarmTests`: permission, candidates, ids, the difference to the armed alarms), the widget publication round trip, the share mapping and limits, the bridge script and its capability list, the background-request defaults, no app-bound domain in the portable build, the bridge on a page from a server on an ordinary host (`BridgeOnAServerTests`), the bundle's build number against its version, and what App Review reads from the bundle (the export compliance key, both privacy manifests).
- UI tests (`make ios`, `OpenTodoUITests`): the first-run screen in the real app — an unusable address is refused, a public `http` address is refused with the `https` suggestion as a button. They start from a clean install (`-OPENTODO_RESET`).
- Not covered automatically, because no simulator command can grant a notification permission or tap: the notification prompt and the delivered reminder, the share sheet end to end, the Face ID prompt, the widget on a home screen. `docs/ios-app.md` says what these should do; record a run here when you do it.
- The background refresh cannot be run in the simulator at all: `BGTaskScheduler.submit` answers `BGTaskScheduler is not available on this platform.` (`BGTaskSchedulerErrorDomain` code 1), so even the debugger's `_simulateLaunchForTaskWithIdentifier:` hook does nothing. It is the one part that is only ever exercised on a device.

| Device smoke test | Result |
| --- | --- |
| First run against a real server over https | not run yet |
| Reminders scheduled, one firing with the app closed | not run yet |
| Snooze and Dismiss from the notification | not run yet |
| Urgent reminder on iOS 26: the alarm prompt, an alarm with the phone locked, Snooze 10 min, Stop, Urgent cleared, sign-out; a notification on iOS 18 | not run yet |
| Share a link, then two photos | not run yet |
| Today widget after a change on another device | not run yet |
| Face ID unlock of an encrypted account | not run yet |
| Focus Live Activity: a Pomodoro with the phone locked, Pause from the lock screen, the Dynamic Island, "Session done" after the end, the app killed and reopened | not run yet |
| Offline start in an `OPENTODO_APP_BOUND_HOST` build | not run yet (the simulator run in the PR was this one) |

## Release signing

Release builds are signed only in CI, on a `v*` tag, in the `android-sign` job, which waits for approval in the `signing` environment, from four secrets: `ANDROID_KEYSTORE_BASE64` (the keystore file, base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. The job writes `keystore.properties` and the keystore to the runner's temporary directory, builds `opentodo-android-<version>.apk` and `.aab` (the AAB with `-Popentodo.play=true`, the Google Play build without location permissions until Play approves background location; `scripts/android-store-check.sh` checks both on every CI run), deletes both files, and the release job attaches the two files with build provenance. Without the secrets the tag build skips signing with a warning. Never commit a keystore or `keystore.properties` (both are ignored).

**Two certificates** (`play-production` D1, changed by Play's key upgrade of 26 October 2026). The release key signs the GitHub APK, and F-Droid publishes that same signed APK (`AllowedAPKSigningKeys` in the F-Droid metadata), so those two install over each other. Its certificate's SHA-256 is

`ff2eacdf7e79712e44fdd9d2e3110891e712c170ea516bd3fbbecc291072befa`

(`CN=Raffaele Pizzari, O=OpenTodo, C=DE`). The signing step prints it to the job summary with `apksigner verify --print-certs` and fails when it differs from the one in `android/store/fdroid/app.opentodo.yml`. Google Play signs what it delivers with its own app signing key since the upgrade:

`e2669a539e03370b3bcae306fecf0633ac37592d83bd60c880ca50aeccc83932`

so moving between Play and GitHub or F-Droid needs an uninstall. `docs/android-app.md` publishes both fingerprints for users.

**Google Play upload.** After the release, the `play` job of a final tag (no suffix) takes the AAB and `scripts/release/play-upload.mjs` puts it on Play's internal testing track with the CHANGELOG notes (Play Developer API, a service account, no dependency). The secrets are in the `release` environment: `PLAY_SERVICE_ACCOUNT_JSON` (a service account with "Release apps to testing tracks" only, so CI can never promote to production) is required, and without it the job warns and succeeds. When `PLAY_UPLOAD_KEYSTORE_BASE64`, `PLAY_UPLOAD_KEYSTORE_PASSWORD`, `PLAY_UPLOAD_KEY_ALIAS` and `PLAY_UPLOAD_KEY_PASSWORD` are set, the job first replaces the release key's signature with the **upload key**'s; without them the release-signed AAB goes up as it is. A leaked upload key is reset by Google without changing the app's identity; the release key never goes to Play again after the one-time enrolment.

The store listing (name, summary, description, icon, feature graphic, phone screenshots and each release's notes, six languages) is the Fastlane folder at the repository root, `fastlane/metadata/android/`: F-Droid reads it from the commit it builds (it never looks under the recipe's `subdir`), and the Play listing is copied from it; [`fastlane/README.md`](../fastlane/README.md) says what makes each file. The other store files live in `android/store/`: `data-safety.md` (the Play form: no data collected, no third-party SDK), `play-review.md` (App access with the demo instance, the exact-alarm declaration, the content rating answers), `fdroid/app.opentodo.yml` (fdroiddata metadata without texts, the source of truth for F-Droid's copy) and `permissions.txt`.

### The iOS app: TestFlight from CI

The official iOS build comes from TestFlight and the App Store. As the copyright holder, the author of OpenTodo allows distributing its iOS app through Apple's App Store and TestFlight; anyone can still build it from source as above. It is signed and uploaded in CI with no Mac and nothing stored: no certificate, profile or password lives in this repository or in a secret (OpenSpec change `ios-distribution`, D9).

**The secrets**, in the `release` environment: `APPLE_TEAM_ID` (the ten-character team id), `ASC_KEY_ID` and `ASC_ISSUER_ID` (App Store Connect → Users and Access → Integrations → App Store Connect API, a team key), and `ASC_KEY_P8` (the content of the key's `.p8` file, pasted whole). The key's role is App Manager; if the signing step answers 403 on `certificates`, Apple wants an Admin key for creating a distribution certificate, and replacing `ASC_KEY_ID` and `ASC_KEY_P8` is enough.

**What a run does** (`.github/workflows/ios-testflight.yml`):

1. `scripts/release/appstore.mjs register`: registers every bundle ID of the app (`BUNDLE_IDS`) with App Groups, and the app itself with Push Notifications, when missing; safe to repeat.
2. The version from the last tag (`1.2.0`) and the build number `major·10000 + minor·100 + patch` (`10200`); a later upload of the same version takes the next free `10200.1`, `10200.2`, …, which TestFlight requires.
3. `scripts/release/ios-testflight.sh archive` with the newest Xcode on the runner: built with signing off, then signed ad hoc with each target's entitlements. The `ios` job runs this step (`make ios-archive`) on every iOS change.
4. A new key and CSR on the runner; `appstore.mjs sign` creates an Apple Distribution certificate and an App Store profile per bundle ID through the API, checks they carry the App Group, and the app's production push, and writes `ExportOptions.plist`; they go into a keychain made for the run.
5. `xcodebuild -exportArchive`, then `xcrun altool --upload-package` with the API key.
6. "What to test" from the version's CHANGELOG section, once Apple has the build.
7. For a final tag, once Apple has processed the build: `appstore.mjs submit` makes the App Store version (released after approval), sets What's New from the CHANGELOG section in every localization, attaches the build and submits it for review. It withdraws an earlier version that is still waiting for review and moves it to this release (#1976), leaves a version that is already submitted, in review or approved alone, and `--dry-run` (the default of a run by hand, **app_store** `dry-run`) only logs what it would write. **app_store** `submit-only` with a **build_number** uploads nothing and submits that build.
8. Always, even after a failure: the keychain and the key file are deleted. The certificate and the profiles of a build that was uploaded stay: Apple checks the signature again when the build is submitted for TestFlight or App Store review, and a revoked certificate makes it fail with ITMS-90035 "Invalid Signature". Their private key never left the runner, so nobody can sign with them. A run that uploaded nothing revokes its certificate and deletes its profiles.
9. When Apple refuses a new certificate because the team is at its limit, `sign` revokes the oldest certificate this workflow made (the one named by the oldest "OpenTodo CI" profiles), deletes its profiles and tries again. Builds signed with it can no longer be submitted for review, which with one release a week only affects older builds. A certificate made by hand is never touched. Apple emails the account holder about each certificate created and revoked.

**When it runs:** after the GitHub release of a final tag (never a release candidate), and by hand: **Actions → iOS TestFlight → Run workflow**, with a release tag (`v1.2.0`) and, rarely, a build number. It refuses a branch or a commit: the job holds the App Store Connect key, so it only runs a tag's code. Without the secrets it warns and succeeds. A failed upload never touches the release. Nothing is submitted for review; that is a step in [RELEASING.md](../RELEASING.md).

**Bundle IDs:** the iOS app is `app.open-todo.ios` (widget `.widget`, share extension `.share`, notification extension `.notify`, watch app `.watchkitapp` and its `.widget`, App Group `group.app.open-todo`), built on the project's domain open-todo.app, while Android stays `app.opentodo`: Apple refused `app.opentodo` because another developer team already holds it. **Actions → iOS register IDs → Run workflow** only registers and reports: each identifier (already there, or registered now), whether the App Store Connect app record exists, and what the API cannot do. If `app.open-todo.ios` belongs to another team, it fails and says so: change the prefix in `ios/project.yml` (and regenerate the Xcode project), the App Group and `scripts/release/appstore.mjs`. Two things are done once by hand, on the web: register the App Group `group.app.open-todo` (developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → App Groups) and tick it on each identifier, and create the app record (App Store Connect → Apps → + → New App, bundle ID `app.open-todo.ios`). The TestFlight job stops and says which while either is missing.

**Store material** for App Store Connect is in `ios/store/`: the listing text, the App Privacy answers ("Data Not Collected"), the export compliance reasoning (`ITSAppUsesNonExemptEncryption` is `NO`) and the notes for App Review.

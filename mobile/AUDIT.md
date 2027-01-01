# Mobile audit: why the apps feel like a website, and the plan

2026-12-05. The plan is now [`native-surfaces`](../openspec/changes/native-surfaces/): the web app stays the only engine, and the apps draw a native frame and the everyday screens natively around it (`mobile/README.md`, "Architecture: one engine, native surfaces"). The findings and rounds below are the history that led there.

2026-11-13. The Android and iOS apps are shells around the web app. The owner decided to keep that and make the shells feel native; the React Native app that was tried in `mobile/app` was removed on 2026-11-21.

The audit read both shells and the web app on a phone. Paths are from the repository root.

## Findings

### Reminders (the complaint)

`shell-reminders-on` turns reminders and task names on by default, asks for exact alarms with an explanation and ends a hidden run on a signal. `shell-push` brings push to the Android app through UnifiedPush. Push to the iPhone and the limits of iOS remain.

Both shells only fire reminders the web app handed them while it ran.

| Finding | Where |
| --- | --- |
| **Off by default.** The device switch defaults to off and sits in Settings → Notifications. A fresh install never fires a reminder and never asks for the permission. | `web/src/lib/shellPublish.ts:76` |
| The hand-over covers 7 days, and happens only while a page runs. | `web/src/lib/shellPublish.ts:23,113` |
| With the app closed, a hidden run loads the whole web app about hourly: a fixed 30 s on Android with no completion signal; on iOS only when the system allows it, never after a force quit. A reminder created on another device arrives after the next successful run, or not before it is due. | `mobile/android/.../HiddenRun.kt`, `mobile/ios/OpenTodo/BackgroundRefresh.swift` |
| No push reaches a shell. The server sends web push (VAPID) and ntfy, Pushover, Gotify; a web view has no push manager. Android: fixed by `shell-push` (UnifiedPush). iPhone: see Open. | `internal/push`, `internal/channels` |
| Android 14+: exact alarms are denied by default; the shell asks once, with no explanation. | `mobile/android/.../Bridge.kt:104` |
| iOS: at most 64 pending notifications; Done, Snooze and Dismiss open the app (a local notification cannot change a task by itself). | `mobile/ios/OpenTodo/Reminders.swift:38`, `AppModel.swift:83` |
| Notification text is the generic "Task reminder" unless the user opts in to titles. | `Reminders.kt:115`, `Reminders.swift:74` |

### Broken

Fixed by `shell-repairs`, apart from the share extension; each still needs its check on a phone.

| Finding | Where |
| --- | --- |
| **Downloads do nothing** in both shells: recovery key, two-factor codes, exports, attachments. | no `setDownloadListener`, no `WKDownloadDelegate` |
| **iOS Face ID unlock** has no `NSFaceIDUsageDescription`. | `mobile/ios/OpenTodo/Info.plist` |
| **Android Back** exits the app after the first exit and resume: the callback is disabled and never re-enabled. | `MainActivity.kt:134` |
| **Haptics**: `navigator.vibrate` only. Android has no `VIBRATE` permission; iOS has no vibrate. | `web/src/app/motion.ts:314` |
| iOS status bar icons ignore the app theme (`lightIcons` parsed, never applied). | `mobile/ios/OpenTodo/Bridge.swift:14` |
| iOS share extension opens the app through a responder-chain `openURL:`, fragile on iOS 18. | `OpenTodoShare/ShareViewController.swift:90` |

### Startup and offline

The splash and the skeleton are fixed by `shell-first-paint`; each still needs its check on a phone. The stored copy for the iOS store build is open.

| Finding | Where |
| --- | --- |
| No splash on either platform: a blank screen until the page paints; a slow server shows nothing. | `themes.xml`, `Info.plist:65` |
| ~~The iOS store build has no service worker, so it cannot start offline.~~ Fixed (#1458): when the server is unreachable at launch the shell opens the app from the web view's cache. WKWebView cannot intercept the real origin's requests the way Android's `ShellCache` does, so this uses the web view's own HTTP cache (`.returnCacheDataDontLoad`); a cold cache still needs the network once. | `ShellView.swift`, `ShellCache.kt` |
| The loading skeleton does not show the phone's tab bar and header. | `web/src/app/App.tsx:191` |

### Web giveaways

Fixed by `shell-touch`, `pull-to-sync`, `page-transitions`, `edge-swipe-menu`, `edge-swipe-back`, `sheet-drag-dismiss`, `no-double-tap-zoom`, `disable-touch-zoom` and `phone-row-titles`, apart from back-to-close on WebKit and windowed lists; each still needs its check on a phone.

| Finding | Where |
| --- | --- |
| No `-webkit-tap-highlight-color`, no `-webkit-touch-callout`, no `overscroll-behavior` on the page; `user-select: none` only on task rows; pinch and double-tap zoom on. | `web/src/index.css` |
| iOS link previews and bounce are on; pull to refresh reloads the whole app. Android has no pull to refresh. | `ShellView.swift:53` |
| No transitions between screens, no edge swipe for the drawer, no drag to dismiss on dialog sheets. | `web/src/app/router.ts:462`, `web/src/ui/overlay/Dialog.tsx` |
| Back-to-close for overlays is off on WebKit. | `web/src/ui/overlay/useBackToClose.ts:20` |
| List text is 13 px on phones. | `web/src/index.css:118` |
| Lists are not windowed; every row stays in the DOM. | `web/src/app/task-list/rowBlocks.ts` |

### Already good

Bottom tab bar, row swipes, sheets on phones, safe areas, 16 px fields, 44 px targets, Android Back closing overlays, share in, widgets, biometric unlock on Android, notification actions on Android, reboot re-arming, local-first offline data.

### Dead or unused

Nothing to delete in the shells: every class is wired. Small leftovers: the `share` capability is advertised and never read (the native-shells spec uses it as an example); the bridge types name the `desktop` platform of the planned desktop shell; `geofences` and `requestMicrophone` are Android-only. Both shells check their capability lists against one shared fixture (`shellBridge.fixture.test.ts`).

## Plan

Each step is one OpenSpec change, ships on its own, and ends with a check on a real phone.

Done: `shell-repairs`, `shell-reminders-on`.

Second round (2026-11-14, from the interface tour at 360 px and what was left above): `touch-keyboard-hints`, `shell-touch`, `phone-row-titles`, `phone-header-room`, `sheet-drag-dismiss`, `pull-to-sync`, `shell-first-paint`. Issues #1337 to #1343.

Third round (2026-11-14, what the second found and left): `touch-pressed-states`, `phone-bar-overflow`, `phone-titles-everywhere`. Issues #1349 to #1351. Then `shell-push` (#1344), Android through UnifiedPush.

Fourth round (2026-11-14, a new tour at 360 px): `phone-row-controls`, `touch-sheet-focus`, `phone-calendar-chrome`, `touch-no-tooltips`. Issues #1359 to #1362.

Fifth round (2026-11-14, the tour after the fourth: 43 findings, from over 186): `phone-fab-clearance`, `phone-icon-picker`, `phone-task-page-targets`, `phone-stats-period`, `phone-timeline-rows`. Issues #1368 to #1372.

Sixth round (2026-11-14, the first tour at 768 px with touch, a tablet held upright): `tablet-header-room`, `touch-sidebar-names`, `reminder-card-compact`, `phone-fab-scroll-room`, `today-no-shift`. Issues #1379 to #1383.

Since (2026-11-15 to 22, under the open umbrella change `mobile-native-feel` and after it): `press-feedback-delay`, `touch-input-mode`, `row-lift-overscroll`, `swipe-back-follows`, `status-bar-scroll-top`, `app-links`, `ios-keyboard-bar`, `tablet-layouts`.

Seventh round (2026-11-25): **a phone UI of its own**, `phone-ui-trial`. After six rounds the apps still read as "a responsive version". Looking at the screens showed why polish had run out: Today and the task page already had a large title, two-line rows, 44 px fact rows and editors as bottom sheets. What was left of the desktop was the design itself: a grip on every row, a bar of buttons in a group's header, an add field and an add button on one screen, facts behind "More properties". So the owner decided to try screens designed only for a phone, in their own part of the web app (`web/src/phone/`), running on the hooks the desktop screens run on. This is how TREK (`liketrek/TREK`), a web app in web-view apps like ours, is built.

- **The trial:** Today, the task page and a date sheet, behind **New phone screens** in Settings, off by default and kept on the device. The design was drawn in Storybook first and approved against screenshots of the present screens.
- **The destination, if it passes:** the phone UI is what both apps and a phone browser show below 768 px, with every function of the web app in it, screen by screen; a screen without a phone view keeps its present layout meanwhile. A tablet later shows two phone screens side by side, so the screens are written as panes.
- **The gate:** both screens on real phones, switch on and off, in front of the people who gave the feedback. Verdict: *the reviewers' is not yet recorded*. The owner tried both screens on an iPhone (Chrome, iOS 27) on 2026-11-25, found them good and decided to go on to the whole phone UI before that verdict: every function of the web app in it, starting with every task list (`phone-lists`).
- **If it fails:** the web view is the limit, and the native app (`native-app-foundation`) is the remaining way; the screen designs carry over.

After the trial (2026-11-25): the phone UI grew to the whole app in three steps, `phone-lists` (every task list, at parity), `phone-all-screens` (the phone header and the phone task row on every screen) and `phone-ui-default` (on by default below 768 px, the switch kept as the way back on a device). On 2026-11-27 the owner decided the way back is no longer needed: `phone-ui-only` removes the switch, so the phone UI is the only thing a screen narrower than 768 px shows. Checked by the unit tests, the layout and accessibility check over the whole inventory with the phone screens, the visual baselines, an end-to-end check of the gestures, the time benchmark's phone profile, and in the Android app on an emulator (API 34). Still to do on real devices: Safari and the iPhone app, an Android phone, and system Back over a sheet, which the emulator cannot show.

Open:

- **Push to the iPhone app**: an iPhone only takes pushes signed with the app's key, so a self-hosted server needs a relay the project would run, or an app signed by whoever runs the server. Not planned. Android has it through `shell-push` ([#1344](https://github.com/OpenTodoApp/OpenTodo/issues/1344)).
- The iOS store build opens offline from the web view's cache after one successful load (#1458); a first-ever launch with nothing cached still needs the network.
- Still open after the third round: display options are a button in the phone bar, so a very long project name is cut at about 24 characters; windowed lists; universal links; lock-screen widgets.
- The iOS share extension still opens the app through the responder chain (`ShareViewController.swift:90`).
- Back-to-close for overlays stays off on WebKit (`web/src/ui/overlay/useBackToClose.ts:20`).
- `tablet-shells` (hardware keyboards, window resizing) and `focus-live-activity` continue as steps of `native-surfaces`.

A modern look (2026-11-27, `phone-modern-look`): the owner asked for the phone UI to look like a modern phone app, not only to work like one. The tab bar floats with the add button beside it, Today opens with tiles for done, up next and late, Upcoming with the week ahead, and the lists have a light behind their titles and rounder cards. Checked by the full CI run (every layout leg in Chromium and WebKit, French, German, safe area, end-to-end, accessibility, visual).

Owner sign-off (2026-11-28): after testing the phone UI on a phone, the owner approved it ("Tutto bene, la approvo") and asked for 1.11.0 to be released with it. The device and system were not stated, so the device check below is not recorded as done for a named phone.

## Device check, after each step

Every result names where it ran (rule of `native-surfaces`, "Device checks name the hardware"): the device and its system version, or the emulator or simulator and, for iOS, whether on a CI or a rented Mac. A row that cannot run says "not run" and why.

Fresh install, then: a reminder set on another device fires with the app closed, after a force quit and after a reboot; Done from the notification completes the task; a download saves; Back and the back swipe go back; cold start shows no blank screen, online and offline.

Native feel (`mobile-native-feel`), on an iPhone and an Android phone:

- A scroll that starts on a row does not flash it; a pressed circle dims alone (`press-feedback-delay`).
- After taps, no row keeps a hover look and no control a focus ring; with VoiceOver and with TalkBack the focused control still shows its ring; an iPad keyboard's Tab shows it again (`touch-input-mode`).
- A held task row and a held sidebar row rise before the menu or the drag, and settle when lifted early; with reduced motion only the tint shows; no glow or stretch at a list's end in the Android app (`row-lift-overscroll`).

## Tester script (native-surfaces D12)

The same testers, every round, on their own phone (and a tablet or watch where they have one). Each takes about 15 minutes.

1. Add three tasks: one by quick add, one from a widget or the notification, one on the watch where there is one.
2. Complete one from the list and one from the watch, then Undo one.
3. Reorder two tasks in a project.
4. Open a project, then a task, and go back to Today with the back gesture.
5. Scroll a list of 200 tasks fast, then return to the top with one tap.
6. Open Settings, change the theme, and come back.
7. On a tablet: rotate it, use split view, and use a keyboard shortcut.

Then rate 1 to 5: "feels made for this device" and "easy to use", and say in one sentence what you would show a friend. The plan succeeds when the median is at least 4.5 on both, on Android and iOS, and no tester names a native screen as "feels like a website".

| Round | Date | Platform | Tester | Made for this device | Easy to use | What they would show | What felt like a website |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline (before phase 2) | | | | | | | |

## Tries left by shipped changes (2026-12-29)

These changes shipped in a published release and were archived with their last try still open, so the list of open changes shows only work in progress. Each row is one sitting's step, most important first; tick it here with the device and the date. A try that finds a problem becomes an issue or a new change, not a reopened one. The changes' own rows in the sweep below were moved here.

### iPhone (the TestFlight app)

| # | Shipped change · task | What to do | Time | Result · device |
| --- | --- | --- | --- | --- |
| 1 | `widget-tick-now` 1.4 | Tick a task on the widget with the app closed; it shows completed on another device within a minute | 3 min | |
| 2 | `ios-unreachable-server` 1.3, `ios-keep-page-offline` 1.3 | Server off (e.g. Tailscale off): relaunch, the cached Today within about 3 s, no black screen; pull to refresh ends within 3 s; open a task from a reminder or widget, Today stays | 10 min | |
| 3 | `native-today-ios` 3.2 | Today: complete by swipe and by circle, Undo, schedule, the hold menu, reorder, Reschedule on Earlier, Select, pull to sync, a cold start, a locked account, VoiceOver, the largest text, a fling of 200 rows | 10 min | |
| 4 | `native-lists-ios` 2.1, `native-chrome-ios` 2.1 | Inbox, Process, Upcoming's week, a project's folds, Display options and Board from the menu, a label; switching by tab and drawer; a cold start on a project | 10 min | |
| 5 | `native-quick-add-ios` 2.1 | Quick add: same lines as the web sheet, offline add, Undo, each tool, a dismissed chip, three pasted lines, More options, VoiceOver, the largest text | 5 min | |
| 6 | `native-list-move` 4.3, `native-list-reorder` 3.3, `native-row-menu` 2.3 | Move to another day, Morning to Evening, into another section; drag in Upcoming, Inbox, a project, a label (the web shows the same order); Move up, More actions → Labels | 10 min | |
| 7 | `native-list-menus` 3.3, `native-row-details` 3.3 | More options in a project, a label, Inbox, Today, Upcoming; a section's Rename and Add a section; a Detailed project with notes, estimate and assignee; One line | 5 min | |
| 8 | `app-intents-engine` 3.1 | Each Siri intent by voice and from Shortcuts, offline and locked | 10 min | |
| 9 | `today-list-widget` 1.4, `calendar-widget-titles` 3.3 | The Today list widget and the calendar widget at each size, light and dark | 5 min | |
| 10 | `focus-live-activity` 2.7 | A Pomodoro locked, Pause from the lock screen, the Dynamic Island, the stale "Session done", the app killed and reopened | 10 min | |
| 11 | `ios-quick-look` 2.1 | Open an attached photo and a PDF; Save Image; the recovery key's save dialog | 3 min | |
| 12 | `caret-after-marks` 2.1 | A word at the end of a note, double-tap, Bold, space and a word: the new word is plain | 2 min | |
| 13 | `drag-edge-scroll` 1.4, `phone-board` 4.4 | Hold a task and a sidebar project and move them; hold a board card at the edge (app and Safari) | 5 min | |
| 14 | `phone-one-date-sheet` 3.2 | The date sheet in the app | 2 min | |
| 15 | `app-sso-system-browser` 2.3 | Sign-in with Google through the system browser, linking from Settings, an older server | 10 min, a server with Google sign-in | |
| 16 | `duo-side-bar` 1.4 | iPhone Duo (simulator, iOS 27.1 or later): outer display, inner upright and sideways, split view | rented Mac | |
| 16b | `duo-bar-in-system-strip` 1.4 | iPhone Duo, closed: Projects and Today; the tabs and Add stand under the time and battery, and the page reaches that column (with row 16) | rented Mac | |
| 17 | `task-completion-sound` 3.2 (iOS half) | `make ios` on Xcode with the waveform test; the sound in Normal and Silent with music playing | rented Mac and phone | |

### Android phone

| # | Shipped change · task | What to do | Time | Result · device |
| --- | --- | --- | --- | --- |
| 1 | `android-reminders-on-time` 3.3 | Battery optimisation on: move a reminder on the computer; the phone follows before it rings | 10 min | |
| 2 | `android-urgent-alarms` 1.7 | Urgent on (Play and GitHub builds) on Android 14+ and 12: the settings pages, the alarm locked, Done, Snooze, Dismiss, Do Not Disturb | 15 min, both phones | |
| 3 | `notification-done-after-sync` 1.3, `notification-action-retry` 2.3 | Complete today's occurrence on the web while the phone is offline, reconnect, Done on the next notification; Done with the server unreachable, then once it is back | 15 min, laptop | |
| 4 | `android-upcoming-calendar-widgets` 2.4, `android-project-widget` 2.3, `calendar-widget-titles` 2.4 | Both widgets: scroll, tick online and offline, a repeating task, day and month taps, light and dark, resize; two Project widgets, switch one from its title | 15 min | |
| 5 | `android-quick-add-notification` 3.2 | The quick-add notification on Android 13+ and on 8 to 12 | 10 min, both phones | |
| 6 | `android-reveal-on-paint` 3.1 | Cold start shows the page at its first frame, no blank screen | 2 min | |
| 7 | `focus-live-activity` 3.5 | A session in the background, Pause from the notification, the session-end notification | 5 min | |
| 8 | `app-sso-system-browser` 3.3 | Sign-in with Google in the browser tab, linking, closing the tab, the app killed while the tab is open | 10 min, a server with Google sign-in | |

### Both phones

| # | Shipped change · task | What to do | Time | Result · device |
| --- | --- | --- | --- | --- |
| 1 | `icon-quick-actions` 3.2 | Each app icon quick action from a running app and from a cold start; Change server's confirmation; the labels in German | 10 min | |
| 2 | `first-copy-skeleton` 1.3 | Sign in on an empty device to a large account: loading rows, then the tasks, never an empty screen first | 5 min | |
| 3 | `glow-and-widget-colours` 2.4 | A theme of one's own, light and dark: the top glow and the widgets in its colours | 5 min | |
| 4 | `phone-timeline` 3.3 | A tap on a timeline bar opens the task, a bar's ends by finger, the grid under a held bar (apps and Safari) | 5 min | |
| 5 | `formatting-row-pressed` 2.1, `phone-control-facts` 2.3 | Bold and Checklist show as pressed, the screen reader reads Bold as on; the six controls read with a finger | 5 min | |
| 6 | `restore-phone-title-swipe` | A short swipe on a task's title, released: the keyboard opens | 1 min | |
| 7 | `task-completion-sound` 3.2 (Android half) | The completion sound in Normal, Silent and Vibrate, with music playing | 3 min | |

### Tablets

| # | Shipped change · task | What to do | Result · device |
| --- | --- | --- | --- |
| 1 | `tablet-shells` 3.2 | iPad with a Magic Keyboard (shortcuts, overlay, pointer, split view, Stage Manager); an Android tablet or foldable | |

### In the browser (a look, no device)

| # | Shipped change · task | What to look at | Result |
| --- | --- | --- | --- |
| 1 | `all-workspaces` 5.3 | All workspaces: the switcher, Today, Week at 1280 and 390 px | |
| 2 | `subtask-line-tokens` 2.1 | `a` on a task, type `Book hotel tomorrow p1 #Work`: two chips, `#Work` plain with its note | |
| 3 | `latvian-quick-add` | Quick add in Latvian: a task is created, also offline and after reconnecting | |
| 4 | `completed-in-place` 4.2, `detailed-row-notes` 3.2, `inbox-scheduled-held` 3.2, `share-sub-projects` 2.2, `number-column-totals` 2.1 | The shots each pull request should have carried: a project with completed tasks in place, a Detailed list with notes, a held Inbox row, a shared sub-project, the Columns layout's totals | |

### Elsewhere

| # | Shipped change · task | What to do | Result |
| --- | --- | --- | --- |
| 1 | `helm-httproute` 3.1 | A cluster with a Gateway API implementation: install with `httpRoute.enabled=true`, open OpenTodo through the Gateway and sign in | |

## Sweep 2026-12 (native-surfaces phase 0)

Every open device run, owner review and on-phone check of the mobile changes, in one place, so one session with the phones closes them. Tick the task in its change when its row passes, and record the device here.

What you need: the iPhone with the OpenTodo app from TestFlight (rows marked *app*; if TestFlight is not set up yet, `ios-distribution` 4.7 comes first) and Safari with the installed web app; an Android phone with the GitHub or Play build, and the other Android phone for the rows that ask for an older Android; a laptop signed in to the same account to make changes "elsewhere".

### iPhone

| Change · task | What to do | Needs | Time | Result · device |
| --- | --- | --- | --- | --- |
| `ios-shell` 9.1 | First run against your server over https; then a link to another site (opens Safari) and a server with a certificate the phone does not trust (refused, never bypassed) | app | 5 min | |
| `ios-shell` 9.2 | A reminder fires with the app closed; Snooze and Dismiss from the notification; a tap opens the task | app | 5 min | |
| `ios-shell` 9.3, 4.3, `ios-distribution` 3.4 | Share a link from Safari and two photos from Photos; once more before a server is set up | app | 5 min | |
| `ios-shell` 9.4 | Today widget on the Home Screen; change a task on the laptop; the widget follows | app | 5 min | |
| `ios-shell` 9.5, 5.2 | Face ID unlock of an encrypted account; then re-enrol Face ID: the passphrase is asked | app, encrypted test account | 5 min | |
| `ios-shell` 9.6 | Background refresh: add a task on the laptop, leave the phone locked for an hour, check the widget | app | 1 h (waiting) | |
| `apple-shortcuts` 2.6, 3.4 | Siri "Add task" locked and offline, Action Button, "What's on today"; lock-screen widgets locked and unlocked; Control Center control (only if those groups are built) | app | 10 min | |
| `ios-web-location` 3.2 | With location allowed: does WebKit show its own prompt on a sign-in page's empty frame? Record the answer | app | 5 min | |
| `native-kit` 6.1 (on a phone) | The gallery is in debug builds only: on a phone it needs a debug APK over adb, or Xcode for the iPhone. The kit first reaches a phone in `native-today-android`, whose device check (3.2) covers it | `native-today-android` 3.2 |

### Android

| Change · task | What to do | Needs | Time | Result · device |
| --- | --- | --- | --- | --- |
| `phone-ui-trial` 6.4 | Emulator API 34 and 37 with the switch: covered by the phone UI being the only UI since `phone-ui-only`; record as superseded if nothing differs | emulator or phone | 5 min | |

### `native-chrome-android` 3.2: the frame (OnePlus 6)

OnePlus 6 (`ONEPLUS A6003`), Android 11, gesture navigation, 384 dp wide, debug APK and server from the pull request's commits, four rounds on 2026-12-06 and 2026-12-07 (OpenTodoApp/OpenTodo#2609 comments 7464519825, 7471659036, 7478221076, 7479213998).

| Row | Result · device |
| --- | --- |
| Tabs and counts | Pass: counts follow completions and tasks made on the server, live. OnePlus 6 |
| Holds | Pass: holding Inbox opens quick add, the task lands in the Inbox. OnePlus 6 |
| Minimising | Pass: labels drop and the add button hides while scrolling, back after. OnePlus 6 |
| Push and back | Pass from round 3: pushes slide in painted (the first one after an update can be blank once, chunks not cached), every pop slides. OnePlus 6 |
| Predictive back | Not run: needs Android 13+. Moves to `native-today-android` 3.2 |
| Edge swipe on a page | Pass: goes back. At a root, system Back takes the edge under gesture navigation (design D2). OnePlus 6 |
| Settings round trip | Pass. OnePlus 6 |
| Switch on and off | Pass: applies at once both ways. OnePlus 6 |
| Cold start | Pass from round 3: picture kept 6/6 and shown first 8/8, no "Inbox zero" 0/8. A 1–3 frame blink before the rows and the old build's picture after an update were fixed after round 3 (`109cb987`) and are confirmed in `native-today-android` 3.2. Launch 1.7–2.2 s: `native-today-android` 2.7 |
| Locked account | Not run: no encrypted test account on the phone. Covered by `FrameTest.anEncryptedAccountKeepsNoPicture` on the CI emulator; device row moves to `native-today-android` 3.2 |
| TalkBack on the tab bar | Accessibility tree checked (names with counts, `selected`, "Add task"); TalkBack itself not run. Moves to `native-today-android` 3.2 |
| 200% font scale | Pass from round 3 with a clipped "g"; fixed with a 6 dp inset after it, confirmed in `native-today-android` 3.2. OnePlus 6 |
| Second Android phone | Not run: one Android phone available. Moves to `native-today-android` 3.2 |

### `native-today-android` 3.1 and 3.2: the native Today (OnePlus 6)

OnePlus 6 (`ONEPLUS A6003`), Android 11, gesture navigation, WebView 158. Two rounds: a debug APK at `bb288f8d` on 2026-12-07 (OpenTodoApp/OpenTodo#2645 comment 7486627678), then a release APK (minified, baseline profile, compiled `speed-profile`) at `1794035d` on 2026-12-08 (comment 7511683008). One Android phone: the second one's rows are in the owner's table below.

| Row | Result · device |
| --- | --- |
| Same as the web | Pass in round 2: Up next card, Done ring, Late card, Reschedule ▾, rows in rounded cards, both themes. The gaps it listed (the sun badge, repeat and subtask icons, Close the day, the line between rows, the ≡ colour) were fixed after it (`ef8501f3`). OnePlus 6 |
| Complete by tap and swipe, Undo | Pass. OnePlus 6 |
| Schedule by swipe | Pass: the page's date sheet opens. Behind it the web Today shows. OnePlus 6 |
| Hold menu | Pass from round 2: above the tab bar, Back closes it. OnePlus 6 |
| Reorder | Pass: the order holds after a sync, a relaunch and on the laptop. OnePlus 6 |
| Reschedule on Earlier | Pass, on the server too. OnePlus 6 |
| Repeating task | Pass: it leaves Today and comes back on its next date. OnePlus 6 |
| Cards and tiles | Pass: Up next, Late and Close the day open their pages and Back returns. Done today and the briefing are not buttons, as on the web. OnePlus 6 |
| Select (⋯) | Pass from round 2: above the tab bar, Back closes it. OnePlus 6 |
| Live change from the laptop | Pass: gone within 3 s, no reload. OnePlus 6 |
| Pull to sync | Pass. OnePlus 6 |
| Cold start | Pass in round 2. With Today as the start view and a kept Today: `am start -W` median **233 ms** (226–238). With native screens off: 401 ms, and a blank page before Today. Today with its rows is the first screen 5/5. With Inbox as the start view: 176 ms, Inbox first 5/5. Two faults it found were fixed after it (`eaad7bca`): a Today visited just after choosing it as the start view kept no picture, and a changed start view, or the next day, still drew the old Today. Round 1 (debug APK): 1832 ms. OnePlus 6 |
| Scrolling 200 rows | Native steadier than the web: 3.4–4.1 % janky, p90 14 ms, p99 18–20 ms. Web: 5–37 % janky, p99 23–28 ms. About 40 of 1280 frames are still over 16 ms. OnePlus 6 |
| 200% font scale | Pass: the tiles stack, whole; "Upcoming" whole. OnePlus 6 |
| Reduced motion | Pass: the row doesn't follow the finger and a full swipe acts on release. The setting is read at start. OnePlus 6 |
| Offline, TalkBack, locked account, predictive back, second phone | Not run here: in the owner's table below |

### `native-lists-android` 3.1 and 3.2: the native lists (OnePlus 6)

OnePlus 6 (`ONEPLUS A6003`), Android 11, WebView 158, release APK (minified, baseline profile, compiled `speed-profile`) at `f56fc13`, on 2026-12-08 (OpenTodoApp/OpenTodo#2695 comment 7518098387). The account is the seeded one, plus: an Inbox of 203 tasks; a List-layout project of 200 tasks in two sections, with 5 completed tasks and a note; a label on 28 tasks. Rows marked "fixed" were changed after this round, with a test for each; they are re-checked on the phone before the change is promoted.

| Row | Result · device |
| --- | --- |
| Side by side with the web | Pass: same tasks, order and headings in all four lists. The rows of a project and a label named their own project and label (fixed: left out, as the web leaves them out). Upcoming's briefing line was missing (fixed: the header's lead line). The web's Inbox Process button, the subtasks' fold chevron, a project's colour dot, "% done" and its sections' "+" are web-only for now (design, Open questions). OnePlus 6 |
| Complete and schedule | Pass: swipe right completes, Undo reopens it on the server; swipe left opens the date sheet. OnePlus 6 |
| Move to project | Pass: the hold menu has Move to project, the web picker opens over the list, and the move is reviewed first (bulk-edit D6, as on the web) and then applied with an Undo toast. Undo itself was not reached in time. OnePlus 6 |
| Fold a project section | Pass on the phone, natively and in the web list. A fold is this device's state in the web list too (`setSectionCollapsed`), so the laptop keeps its own: the spec said otherwise and was corrected. OnePlus 6 |
| Upcoming's week | Pass: dots match, empty days are disabled, a tap scrolls to the day. A tap on a calm later day left it folded (fixed: it opens). No calendar subscription on the account: events checked by `ListsUiTest` only. OnePlus 6 |
| A project's completed tasks and note | Pass: "Completed" folded, unfolds; the note card opens the project's page. OnePlus 6 |
| Board and back | Pass: the web board shows; List again is native. OnePlus 6 |
| Switching lists | Pass by tab: the rows are there in the first frame both ways. By the drawer: the web project page showed for a moment before the native one (fixed: the canvas waits up to 400 ms for the first view), and the list behind the drawer's scrim is the web one while the drawer is open (the drawer is the page's). OnePlus 6 |
| Cold start on a project | Fail, 1 of 5 (fixed): under Last used, the launch's Inbox at the root reached the frame before the start view opened the project, and the frame forgot the kept list. The root's `navigated` now waits for the start view. First launch drew the rows in 261 ms. OnePlus 6 |
| 200% font | Pass, readable. The week's weekdays were cut (fixed: the pills grow to 130%, their names and the headings in full). The tab bar's "Upcoming" shrinks below the others (the frame's, `native-chrome-android`). OnePlus 6 |
| TalkBack | From the accessibility tree: the pills read "Thu 10, 3 tasks", empty days disabled. A section heading was plain text (fixed: a button read "Thursday, Dec 10, 3 open tasks" with expand and collapse). TalkBack itself not run. OnePlus 6 |
| Upgrade over an older build | Once, after `install -r` over the native Today's build, the Inbox stayed the web list across launches; a clean install draws it natively. Not reproduced; watched in the owner's use. OnePlus 6 |

### `native-quick-add` 3.1 and 3.2: the native quick add (OnePlus 6)

OnePlus 6 (`ONEPLUS A6003`), Android 11, WebView 158, Gboard 18.6, gesture navigation, release APK (minified, baseline profile, compiled `speed-profile`) at `d7daf19e`, server from the same commit, on 2026-12-08 (OpenTodoApp/OpenTodo#2702 comment 7525061320). Rows marked "fixed" were changed after this round, with a test for each; they are re-checked on the phone before the change is promoted.

| Row | Result · device |
| --- | --- |
| Ten lines, native and web | Pass: same chips and the same task on the server for each pair. `Read Friday notes` with Friday dismissed differs only through More options (below). Shared by both sheets, so not this change's: "9" after "tomorrow" is not read as a time, "on the 1st" stays in a repeat's title, "next week" is Sunday. OnePlus 6 |
| Offline add | Pass: shown in the Inbox at once, on the server about 8 s after going back online. OnePlus 6 |
| Undo | Pass: the toast's Undo removes the task. A second add's toast kept the first one's time and went early (fixed: each toast has its own five seconds). OnePlus 6 |
| Tools | Pass: Date (with No date on a dated line), Priority and Project in place of their token, Label at the end; each followed by its chip. OnePlus 6 |
| Dismissing a chip | Pass: the words stay, the tint goes, the dashed dates come back, the task has no date. OnePlus 6 |
| Paste of three lines | Pass: "3 tasks added", one Undo removes all three. OnePlus 6 |
| More options | Fail (fixed): the web sheet opened with the line but read a dismissed date again. The intent's dismissed parts now go to the web sheet with the line. Nothing is added by More options itself. OnePlus 6 |
| Notes' add button | Pass: a web note. TalkBack names the frame's button "Add task" in Notes too (the frame's word, `native-chrome-android`). OnePlus 6 |
| Inbox hold | Pass: the native Inbox with the sheet open and the keyboard up. OnePlus 6 |
| Back, gesture, edge swipe | Pass: the keyboard first, then a tool's list, then the sheet; the page under it stays. OnePlus 6 |
| TalkBack | From the accessibility tree: the field, "Project: Home" with its dismiss, the tool names, the dashed dates left out. The field kept its placeholder as its name with text in it (fixed: only while empty). TalkBack itself not run. OnePlus 6 |
| 200% font | Fail (fixed): the words "More options" pushed send off the right edge. More options is now an icon like the tools, so the row keeps its width at any font size. Dashed pills touched their text (fixed: 4 dp inside). OnePlus 6 |
| Hardware Enter | A hardware Enter put a new line in the field (fixed: Enter sends, Shift+Enter is a new line). OnePlus 6 |
| Look | The chips had no field icons and a miss was a red pill where the web sheet's is a neutral dashed one (fixed: the web sheet's icons and dashed miss). The web sheet's one tint per kind and its dashed Project and Label chips are web-only for now. OnePlus 6 |
| Encrypted, locked account | Not run: the test account is not encrypted. `FrameTest` covers a locked answer opening the web sheet. |
| + right after the web sheet closed | Once, a + about 1.5 s after closing the web sheet opened the web sheet again; not reproduced in two more tries. Watched in the owner's use. OnePlus 6 |

### `native-lists-polish` 3.1: the lists' and the sheet's polish (OnePlus 6)

OnePlus 6 (`ONEPLUS A6003`), Android 11, release APK at `cc0071ec`, server from the same commit, on 2026-12-09. The account is the seeded one, plus an Inbox of 217 tasks and the projects "Prova nativa", "Altro" and "Casa". Rows marked "fixed" were changed after this round, with a test for each; they are re-checked on the phone before the change is promoted.

| Row | Result · device |
| --- | --- |
| Inbox's Process | Pass: Process beside •••, the triage opens. After the activity was recreated (a text-size change, sometimes a cold start) the Inbox stayed the web list, on every tab switch (fixed: the shell sends its subscriptions again on each `ready`, which the page also says once its tasks load; the web app answered the Inbox's "subscription id in use" and the list took the failure for an older server. A subscription sent again now starts over, on both shells. This was also the "Upgrade over an older build" row of `native-lists-android`). The icon-only Process at 200% and an empty Inbox were not reached. OnePlus 6 |
| Subtask fold | Pass: folds and opens at once; the web list in the app shows the same fold. The laptop's browser keeps its own, as for sections: a fold is this device's state on the web too. OnePlus 6 |
| Project's dot and line | Pass: the dot in the project's colour and "17% done". Members not reached (one user). OnePlus 6 |
| Section's "+" | Pass: the task lands in the section; `#Altro` lands in Altro with no section; the green + adds with no section. OnePlus 6 |
| Display options and layouts | Pass: Display options changes the native list; Board, Timeline and Calendar change the layout in the app. The laptop keeps its own layout, as the web does (`saveViewMode`, this device's). OnePlus 6 |
| Tab bar at 200% | Pass: four labels of one size, none cut. OnePlus 6 |
| Tint and placeholders | Pass with "tomorrow": date violet, priority orange, project slate, in light and dark; dashed Project and Label open their tools. "domani" stays plain: the account's quick-add languages are English only. OnePlus 6 |
| Frames per keystroke | 91 frames for 21 keys typed by `adb shell input` (about 4.3, as before), 64 janky with High input latency on all 91. `gfxinfo` counts the window's frames, the cursor's blink and adb's input included, not the field's redraws, so it does not measure D8; `QuickAddSurfaceTest` checks that an unchanged answer writes nothing. OnePlus 6 |
| Opening and sending | Pass: the green button sends (on the server). The sheet sat at the bottom for two frames before the keyboard came, then jumped (fixed: the sheet shows with the keyboard, or after 250 ms without one). OnePlus 6 |
| The launch's picture | Once, after an ignored "Reload to update" and a forced restart, the launch's picture of the Inbox stayed over the page for minutes while the app moved underneath (the bar worked, the page took no touch); back from the background it was gone. Not reproduced on a second cold start (fixed as far as the frame can tell: the picture's 6 s limit no longer runs on the page's view, waiting for the web view to draw gives up after 1 s, and a page on another screen than the picture ends it). OnePlus 6 |
| First tap | Twice, the first tap after a project opened did nothing (the chevron, a section's "+"). Not yet reproduced; watched in the next round. OnePlus 6 |

### Both phones (the apps and the installed web app)

| Change · task | What to do | Needs | Time | Result · device |
| --- | --- | --- | --- | --- |
| `phone-ui-trial` 7.1 | Scroll Today, the task page transition both ways, a sheet with the keyboard open, system Back over a sheet | iPhone, Android | 10 min | |
| `phone-lists` 7.4 | Every list: open, complete, Undo, swipe, hold menu, drag, select, add, the menu; no console error | iPhone, Android | 20 min | |
| `upcoming-widget-options` 2.2 | The Upcoming widget with Start with Today on and off, Show repeating occurrences on and off (a projected date has no circle and opens its task), Upcoming ordered by title; a widget from the previous release ticking a projected date completes nothing | Android | 10 min | Not run: no device or emulator where the change was made; unit tests and the CI emulator only |
| `android-client-certificates` 2.3 | Against a server behind mutual TLS with a `.p12` installed in Android's settings: first run opens the picker and connects; cancel, then Choose certificate; a refused certificate; reopen the app and a widget tick offline then online without a prompt; a download; Change server → Forget certificate asks again; removing the certificate in Android's settings asks again | Android, a proxy requiring client certificates | 20 min | Not run: no device or emulator where the change was made; unit tests and the CI build only |

### Owner reviews (on a phone, no checklist)

| Change · task | What to look at | Time | Findings |
| --- | --- | --- | --- |
| `phone-calendar` 6.1 | Week, Month and Day on a phone | 10 min | |
| `phone-triage` 6.1 | Process the Inbox on a phone | 10 min | |
| `phone-split-planning` 4.1 | Plan an Inbox into a day by tapping and by dragging, on the iPhone and on Android | 10 min | |
| `phone-delight` 4.4 | The screenshots of each item at 390 px in both themes | 5 min | |
| `native-today-android` 3.2 and 3.3 | Use the native Today for three days (the owner and two testers), and once each: airplane mode, complete two tasks, back online; TalkBack over the rows, tiles and tab bar; a locked encrypted account (no rows, no kept Today); predictive back on Android 13+; the second Android phone | three days | |
| `native-kit` 6.1 | The two kit contact sheets (`contact-sheet.png` in the `kit-gallery-android` and `kit-gallery-ios` artifacts of the pull request's CI run): does each part look like the web app's, in both themes and at the largest text | 5 min | 2026-12-05, on the two contact sheets of CI run 47566730068: "mi sembra tutto ok" |

### Not run: no hardware yet

| Change · task | Needs | Runs in |
| --- | --- | --- |
| `native-tablet-android` 2.3, 2.4, 2.5 (`q`), 3.1: the native sidebar, the task pane, resize and fold, the keyboard, quick add, TalkBack, 200% font. Shipped without them by the owner's choice (2026-12-12) | Pixel Tablet and Pixel Fold emulators, or an Android tablet | before `native-default` |
| `notes-on-the-go` 1.1, 1.2: Voice note from the icon (running app and cold start), "New note" and "Record a voice note" through Siri, the labels in German | an Android phone and an iPhone | the owner's next device run |
| `widget-ring-dial`: the iPhone Today widget at three sizes, the Lock Screen dial in its tinted look, the watch complication on a face, the Android ring header in light and dark | an iPhone, an Apple Watch, an Android phone or emulator | the owner's next TestFlight run |

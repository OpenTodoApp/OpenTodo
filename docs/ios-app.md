---
title: The iOS app
summary: "The OpenTodo app for iPhone and iPad, from the App Store or built from source: connect it to your server, reminders without push, sharing, widgets and Face ID unlock."
audience: user
section: Reference
specs: []
screens: []
order: 23
---
# The iOS app

The OpenTodo app for iPhone and iPad opens your own OpenTodo server, like the [installed web app](install-phone.md#iphone-and-ipad), and adds what only an app can do: the share sheet, a Today widget and Face ID unlock of an encrypted account. It needs iOS 16.4 or later and an OpenTodo server; it talks to nothing else.

## Install it

The official app is in the App Store: [OpenTodo for iPhone and iPad](https://apps.apple.com/us/app/opentodo/id6832200428). It is the first release, so expect some rough edges, and [say what to improve](feedback-and-support.md). New builds go to testers through TestFlight, Apple's app for testing, and every OpenTodo release is sent to Apple's App Store review the same day: the App Store update arrives once Apple approves it, usually within a few days. The app's version is the server release it belongs to, so until then the App Store shows the previous one. A release that follows before Apple has started reviewing the previous one takes its place.

As the copyright holder, the author of OpenTodo allows distributing its iOS app through Apple's App Store and TestFlight. You can still build the app yourself from source ([Building it](#building-it)).

## Connect to your server

On first start the app asks for your server's address, the one you open in the browser (for example `todo.example.com`). An address without a scheme is reached over `https`, and the field shows it as `https://todo.example.com` before anything is sent; the app never tries `http` by itself and never follows a redirect to another address. Plain `http` is only used when you type it, only for addresses on your own network, and the screen then says the connection is not encrypted; everything else must be `https`. **Connect** becomes active once the address is well-formed. After connecting, **Settings → About** shows the exact address under **OpenTodo for iOS**. The screen says what is wrong when it can't connect:

- **No answer**: the first start needs the network. Check the address and the connection.
- **Not an OpenTodo server**: the address answers, but not like OpenTodo. Check for typos.
- **Certificate not trusted**: the phone doesn't trust the server's certificate. The app uses iOS's own check and does not offer to skip it; a private authority you installed on the phone is fine.
- **Must be reached over https**: the app suggests the `https` address; tap it and try again.

To point the app at another server later, long-press its icon and choose **Change server**. It asks first, because it also forgets the cached web app and its data, including changes that have not reached the server yet.

### Single sign-on and login walls

OpenTodo's own **Sign in with …** button (see [Single sign-on](self-hosting/sso.md)) opens the provider's page in Safari's sign-in sheet (iOS asks first whether OpenTodo may use your server's address to sign in) asks you to confirm with **Continue**, and brings you back to the app signed in, so providers that refuse sign-in inside apps, such as Google, work too. Close the sheet to cancel. A login wall in front of the server (Pangolin, Authelia, Authentik's proxy, Cloudflare Access, oauth2-proxy) is different: once the app is connected, when the wall asks again, its sign-in page opens inside the app, with a bar above it that names the site you are signing in on (the app has no address bar); the **×** in the bar, or swiping back, returns to your server. If a sign-in can't continue in the app (for example a page left open for a long time), the app says so and offers **Sign in here** to start again.

Only pages the sign-in leads through stay in the app; a link to another site on a sign-in page (a privacy policy, a help page) opens in Safari, like every other link. The app's first-run check does not pass a login wall: let the wall bypass `/api/v1/health` and `/healthz` (the [Android guide](android-app.md#bypassing-the-wall-instead) lists the paths). The hourly background refresh never follows the wall's redirect; while its session has expired, the refresh waits until you next open the app. A wall that signs in with a provider that refuses apps (Google answers "Error 403: disallowed_useragent") needs a password, a passkey or a bypass for the app's paths. An app built for one server with app-bound domains (see [Building it](#building-it)) can only show the pages of the hosts it declares, so add the provider's host to `OPENTODO_APP_BOUND_HOST` too.

## Reminders

Your server's reminders arrive as notifications with the task's name, without setting anything up; iOS asks to allow notifications when your first reminder is there, never at launch. They are scheduled on the phone from the web app's own data: the next seven days, with **Done**, **Snooze 10 min** and **Dismiss** on the notification. They work without opening the app: the app completes the task or moves the reminder in the background, as if you had done it in the app. On the Lock Screen iOS asks for Face ID, Touch ID or your passcode first. If the phone can't do it right then, it keeps the action and does it at its next background refresh or when you open the app. No push service is involved and nothing leaves the phone. Once a task is completed, on any device or by someone you share it with, its notification goes away when the app has synced: when you open it, or at its next background refresh. **Settings → Notifications** in the app turns them off, and turns the task names off. With [end-to-end encryption](e2ee.md) task names are off from the start and a notification reads **OpenTodo reminder**: turn on **Show decrypted task titles** there to see the name, also on the lock screen. Locking your account also takes the reminders already shown away. Nothing more is sent to your server, and the switch is for this phone only.

Two limits come from iOS. A WKWebView cannot receive web push, so unlike the [installed web app](push-notifications.md) the app has no push of its own; it refreshes the schedule whenever you open it, and iOS lets it refresh in the background about hourly when it decides to. Reminders that change while the app is closed can therefore arrive late, and notifications further away than seven days are not scheduled at all. To get those on time too, turn on **Deliver on time** in **Settings → Notifications**, once your server's owner allows it: your server then wakes the phone through [a relay that never sees a task](push-relay.md).

### App icon badge

The app's icon shows how many of today's tasks are open, the same number as **Today** and as the [installed web app's badge](app-icon-badge.md), and **Settings → Notifications → App icon badge** chooses what it counts on this phone (Today, Earlier or Off). It follows every change while the app runs and changes synced at its background refresh, takes the new day's number when you open the app or at the next background refresh after the day turns, and goes away when nothing is left. iOS shows it only once notifications are allowed; the app never asks for it on its own, so allow notifications with your first reminder or **Send a test notification**.

### Urgent reminders

A reminder marked **Urgent** (in its menu in the task panel, on any device) rings as an alarm on iOS 26 and later: it sounds over silent mode and Focus, fills the lock screen with the task's name (or **OpenTodo reminder** with task names off) and keeps ringing until you tap **Stop** or **Snooze 10 min**. Snooze opens the app, which moves the reminder ten minutes for every device; Stop only silences it, and the reminder can still be dismissed in the app. iOS asks to allow alarms the first time the app is handed an urgent reminder while it is open; if you don't allow them, or change it later in iOS **Settings → OpenTodo**, urgent reminders arrive as ordinary notifications. They do too on iOS 18 and earlier, and for a reminder that reaches the phone only at its time. Turning reminders off in **Settings → Notifications**, signing out and **Change server** remove the alarms set for later; an alarm already ringing rings until you stop it, except after **Change server**.

## Location reminders

[Location reminders](location-reminders.md) do not fire in the iPhone app yet: it does not offer **Location reminders on this phone**, and the reminders say **Fires on your phone**. Watching places with iOS region monitoring (When In Use, then Always) comes in a later version of the app; until then they fire in the [Android app](android-app.md#location-reminders).

## Opening the app

The app opens on its background colour, light or dark with the phone, and shows the page once it has loaded, so no white screen comes between them. A server that takes longer than five seconds gets the page as far as it has loaded; one that can't be reached gets the usual message.

Long-press the app icon for **Add task** (quick add), **Today**, **Voice note** (a [voice note](voice-notes.md), ready to record) or [**Change server**](#connect-to-your-server).

## Links to tasks

A task's link in a calendar event, from the [calendar feed](calendar-feeds.md) or [calendar sync](calendar-sync.md), opens Safari. On a task's page Safari shows a banner with **Open**, which opens the task in the app. On a [link that completes a task](android-app.md#complete-a-task-from-an-nfc-tag) (the task's link with `?complete`), the app asks **Complete task** as the web app does. The app only opens links to the server it is connected to. Once you close the banner, Safari stops showing it on that site. iOS can't open these links in the app straight away, because a self-hosted server's address can't be built into the app.

## Offline

The app from TestFlight or the App Store opens any server, and iOS gives such an app no service worker. When the server is unreachable at launch, or has not answered within three seconds, the app opens from its last copy in the web view's cache and reads the tasks it already holds, and syncs once the server answers again; the first launch, before the app has loaded once, still needs the network, and says so when there is none. For a full offline start with the precache, use the [installed web app](install-phone.md#iphone-and-ipad), or build the app for your one server: set `OPENTODO_APP_BOUND_HOST=todo.example.com` when you build, and it gets the whole installed-web-app treatment, the service worker, the precache and an offline start.

## Sharing into OpenTodo

The app appears in the share sheet of other apps. A link, some text or files open the capture screen, ready to save: up to ten files, 20 MB each and 25 MB together — check your server's own limit per file. A share that arrives before you have entered a server waits until you have.

## Siri and Shortcuts

Ask Siri **"What's on today in OpenTodo"**: it answers with today's count, the overdue count and up to five tasks with their times, from the list the app last published, without opening the app or asking the server. While your phone is locked, or for an encrypted account that was locked at the time, it gives the counts only. A list from an earlier day comes with its date. **"Open Today in OpenTodo"** and **"Open quick add in OpenTodo"** open the app there. **"New note in OpenTodo"** opens a new note, and **"Record a voice note in OpenTodo"** opens the recording sheet.

**"Add a task in OpenTodo"** asks what to add and saves it without opening the app or unlocking the phone. Say it as you would type it in [quick add](quick-add.md): "call the dentist Friday at ten, priority two". Siri answers **Added to OpenTodo** once the task is there. When the app cannot file it in a few seconds (no connection, or an encrypted account that is locked), Siri says it is saved on the device, and the app adds it the next time you open it or unlock it. Until then your words wait on the phone, protected by iOS but not by your encryption passphrase. "Tomorrow" still means the day after you said it. Up to 50 tasks can wait; signing out or changing the server deletes them, and the sign-out question says how many there are. Open the app once after updating it before you ask Siri; if Siri keeps saying that OpenTodo didn't answer, update your server.

Siri also acts on the tasks you have. **"Complete a task in OpenTodo"** and **"Reschedule a task in OpenTodo"** ask which task, offering today's tasks and matching what you say, and Reschedule asks for the day. **"Find tasks in OpenTodo"** reads out up to five open tasks by their words, project or due day. The app answers these itself from what is on your phone, also offline, so the change syncs as any other. An encrypted account has to be unlocked first; if the app takes too long to answer, Siri says so and nothing changes.

All nine are in the Shortcuts app, ready to use in your own shortcuts, and any of them can go on the Action Button (**Settings → Action Button → Shortcut**). To tick a chore where it happens, make a personal automation **When NFC tag is scanned** that runs **Complete a task** with that task chosen: a tap on the tag completes it (a repeating task moves to its next date). Siri knows the phrases in each of the app's languages that it speaks itself.

## Widgets

**Today** shows your day as a ring that closes as you complete tasks, from the last thing the web app published. The small size shows the ring with what is left and your next task; the medium size shows how many are done, your next task with its time and the minutes to it, and **Done**; the large size shows the ring and the tasks due today and the overdue ones, with the time and priority, and **Add task**. Tap a task to open it; **Back** returns to the widget's list. On iOS 17 and later, tap **Done** or the circle beside a task to complete it: it leaves the widget at once, and the app records the completion within seconds, in the background, without opening, as if you had ticked it in the app (a repeating task moves to its next date); the widget then also shows what changed on your other devices. Offline, the completion waits on the phone until the app next runs (when you open it, or at its background refresh), and the task stays hidden until then. If the completion could not be recorded (an older server, an expired session), the task comes back half an hour later; tick it in the app. For an encrypted account the widget shows counts only, without circles, until you unlock.

**Today list** shows the same tasks as a list to tick off your day without opening the app: **Today** and how many are left at the top, then today's tasks and the overdue ones, each with the circle that completes it (iOS 17 and later). Each task shows its title at the size of the phone's text and, under it, its time and its project with the project's colour; with larger text the widget shows fewer tasks rather than smaller words. On iOS 17 and later, **Today** and **Upcoming** at the top of the medium and large sizes switch the widget to [Upcoming](today-and-upcoming.md), each task under its day, and the widget keeps that choice. The large size lays out your day: the tasks with a time in order under **Morning**, **Afternoon** and **This Evening**, with a line at the current time, then the tasks without one. While [Today shows your calendar events](calendar-events-in-today.md), the day's timed events of the calendars connected to OpenTodo sit among the tasks by their start, with a bar in their calendar's colour and their end time; nothing comes from the phone's own calendar. On an iPad the extra large size shows the day beside Upcoming. When everything is done the widget says so and names the next day with tasks. Tap a task to open it, or anywhere else to open Today.

**Next task** (iOS 17 and later) shows the next task of today, the first with a time still to come or else the first of the list, with **Done** and **Tomorrow**: **Tomorrow** moves the task to tomorrow, keeping its time, in the background as **Done** does. On the Lock Screen it shows the task and the minutes to it.

**Habits** shows today's [habits](habits.md) as rings in the medium size, each in its colour and with how much of an amount is done, and this week as dots in the large size, one per day with a check-in. The small size shows the first habit still to do. On iOS 17 and later, tap a ring to check the habit in for today without opening the app: an amount habit goes up one step. A day without a check-in is an empty dot: the widget counts no streak and shows nothing in red. Tap elsewhere to open Habits.

On iOS 17 and later, the Today widgets come up in a Smart Stack in the half hour before a task with a time.

On the **Lock Screen**, Today draws your day as a dial: the tasks with a time are dots on a clock face, the next one larger, with the minutes left to it beside it or under it. Titles there are hidden while the phone is locked if you turned off **Lock Screen Widgets** under **Settings → Face ID & Passcode**.

**Add task** is a button that opens quick add, for the Home Screen and the Lock Screen. On iOS 18 and later there is also an **Add task** button for Control Center, the corners of the Lock Screen and the Action Button. **Settings → Capture** in the app shows the steps to add them.

**Inbox** lists the tasks in your [Inbox](process-the-inbox.md) in the current workspace the same way, with the same circles; tap outside a task to open the Inbox.

**List** (iOS 17 and later) shows the list you pick: Today, [Upcoming](today-and-upcoming.md) (each task under its day), the Inbox, one [project's](projects.md) open tasks or a [saved view's](saved-views.md), with the same circles. Touch and hold the widget, then **Edit Widget**, to pick it; each List widget keeps its own, and one you have not edited shows Today. It comes in every Home Screen size and on the Lock Screen, where it shows the list's first two tasks. In the medium and large sizes, **+** opens quick add for that list: a task added from Today is due today, from Upcoming tomorrow, from a project in that project. Tap outside a task to open the list. A Project widget you placed before becomes a List widget showing the same project.

**Calendar** (iOS 17 and later) shows the month in the large size, or this week and the next in the medium size, with today marked and, in each day, the names of its first tasks on their project's colour, then **+2** for the rest. Tap a name to open that task, or elsewhere in a day to open it in [Day](calendar-views.md); while the current workspace has [Calendar switched off](workspace-features.md), Upcoming opens instead. Turn on **Show completed** in **Edit Widget** to list the tasks you completed each day too.

In these widgets, a task looks as it does in the app: its circle in the colour of its [priority](priorities.md), and under the title its time, its project, its [deadline](deadlines-and-start-dates.md) (in red once it is due or past) and how many of its subtasks are done.

With a [theme](themes.md) of your own, the home-screen widgets wear its surface and accent, following the phone's light or dark side (the surface from iOS 17); with OpenTodo's own theme they keep their usual look. The app passes a new theme to the widgets when you open it.

Version 1.2.0 of the app never filled the widget, never scheduled reminders and offered browser push in **Settings → Notifications**. Update the app from the App Store or TestFlight and open it once; the widget fills and reminders are scheduled.

## Theme colours

The area behind the page (under the status bar, and when you pull past the top or the bottom) takes the bar colour of your [theme](themes.md), and the app remembers it for the next launch. The status bar's icons turn light or dark with the theme, so they stay readable when the app's theme differs from the phone's appearance.

## Pull to sync

Pulling a page down from its top [syncs now](offline-and-sync.md#the-sync-status) and keeps what you had open. With a server that does not have pull to sync yet, the pull reloads the page instead, as it did before.

## Saving files

An image or a PDF attached to a task opens in the system's preview: the share button saves it to Photos or Files, or sends it. Everything else the app saves opens the system's save dialog, where you choose a place in Files: the recovery key and recovery codes, an export, a theme, any other attachment. Cancel and nothing is saved.

## Focus on the lock screen

While a [Focus](focus.md#outside-the-app) session runs or is paused, a Live Activity on the lock screen and in the Dynamic Island shows the task, the phase (**Work · 2 of 4**, **Short break**, **Paused**) and a clock that iOS keeps running by itself. A tap opens the Focus screen; **Pause** and **Resume** open the app and pause or resume the session there. When the planned end passes it reads **Session done** or **Break over**, and a notification arrives at that moment if notifications are allowed. With **Start breaks automatically** on, the break starts once you next open the app. With task names off in **Settings → Notifications** it reads **Focus session** instead of the task. Turn it off in iOS **Settings → OpenTodo → Live Activities**. Signing out and **Change server** remove it.

## Haptic feedback

Completing a task gives the phone's success tap, and adding a task or picking up a row a light one. Flipping a switch or choosing a segment with your finger gives a selection click, and a failure message the error tap. Turn it off in **Settings → Appearance → Haptic feedback**.

**Task completion sound** beside it is off by default. When enabled, it plays a short cue after completing a task in the foreground. The iPhone stays quiet in Silent mode.

## Touch

Tapping does not flash, holding a button or a tab does not select its label, and holding a link does not lift a preview of it. Text in tasks, notes and comments is selected and copied the usual way: hold a word. Pulling a list past its top no longer drags or reloads the app. Pinch to zoom works everywhere, unless you turn it off for this device in **Settings → Appearance → Allow pinch zoom**. The app's text follows Dynamic Type (**Settings → Accessibility → Display & Text Size → Larger Text** on the iPhone); **Settings → Appearance → Text size** in the app overrides it. Tap the status bar to scroll back to the top of a list, a note or the calendar, or of an open sheet or panel.

## iPad with a keyboard and trackpad

With a hardware keyboard, the [keyboard shortcuts](keyboard.md) work as they do in a browser. Hold **⌘** to see the main ones: **⌘N** new task, **⌘K** search, and **⌘1**, **⌘2** and **⌘3** for Today, Inbox and Upcoming. A trackpad or mouse shows hover states as on a computer. The app runs in Split View, Slide Over and Stage Manager windows of any size, and keeps what you were doing when you resize them.

## Face ID unlock

On a phone with Face ID or Touch ID, the [encrypted account](e2ee.md) offers **Unlock with Face ID next time**. After you unlock with the passphrase, the app keeps a copy of the account key encrypted by the Secure Enclave under a key that opens only with your face or finger, and the unlock screen offers that from then on; the passphrase still works.

The copy never leaves the phone. It is deleted when you sign out, reset the passphrase, turn encryption off, change servers, or when the account key changes, and iOS makes it unusable when faces or fingers are added or removed to the device.

## Voice notes and photos

The web app records voice notes and can attach a photo taken with the camera. iOS ends an app that asks for either without declaring it first, so the app declares both and the system's question comes from the app; as everywhere else, only your server is ever loaded, so no other page can ask. The Android app declares the microphone and asks the first time you dictate. It does not declare the camera: the phone's camera app [takes the photo](android-app.md#taking-a-photo).

## Native screens

**Settings → Appearance → Native screens** lets the app itself draw the tab bar, the add button and the moves between screens on an iPhone or iPad with iOS 17 or later. A task or a project slides in over the page you were on, and a swipe from the left edge slides it away again. At Inbox, Today or Upcoming the same swipe opens the menu. The other pages, their sheets and their menus stay the same. It is on at first and applies to this device only, at once; turn the switch off for the web app's own look.

Today is drawn by the app too. Swipe a task to the right to complete it, or to the left to pick a day. Hold a task for its actions, or hold it and move your finger to put it elsewhere in its group. Tap it to open it, and pull the list down to sync. When the app starts, the Today you left shows at once. With VoiceOver, each task's actions are in the Actions rotor.

Inbox, Upcoming and your projects are drawn the same way, with the project's colour beside its title. Upcoming's week strip jumps to a day. Hold a task and move it to change its place in its section, as in Today, or past a heading to move it to another day, part of the day, project group or section. Holding a task also shows Today, Tomorrow, **Move up** and **Move down**, and **More actions…** opens the page's full menu for it (Edit, Add subtask, Deadline, Labels, Assign, Duplicate and the rest). Going back to a list you have seen shows it at once, and when the app starts, the list you left shows at once. Boards and the other pages stay the same.

**More options** at the end of a list's **•••** menu opens the page's own menu for that list (a project's, a label's, the Inbox's, Today's or Upcoming's) with everything in it. Today's menu has **Display options** too. In a project you can edit, **Add a section** is in the menu and each section has its own **•••** menu (rename, move, archive, delete and the rest).

The **add button** opens the app's own quick add, with the keyboard already up. The words it understands are tinted in their chip's colour and shown as chips (tap a chip's × to keep its words as text), and the buttons below add a date, a priority, a project or a label. Send adds the task to the list you are on, with Undo, and the field stays open for the next one; pasting several lines adds them all. The **+** beside a section adds into that section, and holding the Inbox tab opens quick add over the Inbox. **More options** opens the page's own quick add with your line, for notes, voice and files. In Notes the add button still adds a note, and a locked account opens the page's quick add.

It is off at first and applies to this device only, at once. To go back to the usual look, turn the switch off.

### On iPad

On an iPad, or any window 600 pt wide or more, the app shows its own sidebar beside the lists, with the same places, favourites, projects, labels and filters, counts and folds as the page's sidebar. From 900 pt a task opens in a pane beside its list, which keeps its place and marks the open task; opening another task replaces it, and Back closes it. Below 900 pt a task slides in over the list, as on an iPhone. In a narrow Split View or Stage Manager window the sidebar shrinks to a rail of icons. Quick add opens as a sheet in the middle of the screen. With a hardware keyboard, Space completes the focused task with Undo and Delete deletes it; every other key is a [keyboard shortcut](keyboard.md) of the page.

## Apple Watch

The Apple Watch app shows Today from your iPhone: tap a task to complete it, and the **+** adds one by dictation, scribble or keyboard, as quick add on the phone would read it. It has two complications. **Today**, in a round slot, shows one number: the minutes to your next task when it is less than an hour away, with a ring that closes as it nears, otherwise how many tasks are left today, in the day's ring, and a tick when nothing is left; in a corner, the line at the top or a wide slot it shows the minutes and the next task. **Add task** is a + that opens a new task: tap the button, or double tap on a watch that has the gesture, and say it, with its day and time ("Call Marco tomorrow at 9"). Spoken forms work as in [quick add by voice](quick-add.md#voice): "priority two" sets the priority, and "remind me to" at the start is dropped. The watch never syncs or talks to your server itself: everything goes through the OpenTodo app on your iPhone, which answers even when it is closed. A task added on the watch waits on the iPhone, as one added with Siri does, until OpenTodo can file it. While an encrypted account is locked, the watch shows the count only.

It comes with the iPhone app: open the **Watch** app on your iPhone, find OpenTodo and tap **Install**.

## Building it

Instead of installing it, you can build the app yourself and sign it for your own devices, for example to get the offline start above. Needs a Mac with Xcode 16 or newer and an iOS simulator runtime:

```sh
make ios                             # unit tests on a simulator, an unsigned device build, the dependency check
open mobile/ios/OpenTodo.xcodeproj   # then Run, with your team selected for signing
```

Running it in the simulator needs nothing more than Xcode. For your own iPhone you need a team in Xcode, and that is where the one paid part sits.

### On your own iPhone

**Everything but the widget, the share sheet and push: a free Apple ID is enough.** The widget, the share sheet and the notification extension share their data with the app through an App Group. That and push are paid capabilities, so a personal team cannot sign them. Remove them for a local build — these edits stay on your Mac, do not commit them:

1. Select the `OpenTodo` target ▸ **General** ▸ *Frameworks, Libraries, and Embedded Content*, select `OpenTodoWidget.appex`, `OpenTodoShare.appex` and `OpenTodoNotify.appex` and remove them with −.
2. Delete the `OpenTodoWidget`, `OpenTodoShare` and `OpenTodoNotify` targets in the project navigator.
3. On `OpenTodo` ▸ **Signing & Capabilities**, remove **App Groups** and **Push Notifications** with −, then pick your personal team.

Reminders, Face ID, the certificate and local-network behaviour and the background refresh all work in that build. A free build stops launching after seven days; run it again from Xcode to renew it.

**Widget and share sheet included: a paid Apple Developer Program membership.** Add your account in Xcode ▸ Settings ▸ Accounts, select the team on every target, and keep **App Groups** on each of them with one group name — `group.app.open-todo`, or your own if the name is taken. Xcode registers it in the developer portal on the first signing attempt. **Deliver on time** needs [a relay of your own](push-relay.md#run-your-own-relay), because the project's relay wakes only the project's app.

Either way the first run on a device needs **Developer Mode** on (iPhone ▸ Settings ▸ Privacy & Security) and, for a free team, trusting the developer under Settings ▸ General ▸ VPN & Device Management. If Xcode reports that the bundle identifier is taken, change the `app.open-todo.ios` prefix in `mobile/ios/project.yml` for every target and run `xcodegen generate`.

### Walkthrough

To look at the app on several iPhones without a Mac, run **Actions → iPhone walkthrough** (`gh workflow run ios-walkthrough.yml --ref <branch>`). On a macOS runner it builds the server, seeds an account and walks the app through first run, sign-in, the lists, a project, a task, quick add, completing, swiping and dragging, search, the calendar and Settings (`mobile/ios/OpenTodoUITests/WalkthroughTests.swift`), on an iPhone SE (3rd generation), an iPhone 16, an iPhone 16 Pro Max and an iPhone 16 in dark mode with the largest text. The `ios-walkthrough` artifact holds one PNG per step and device and `summary.txt`, with what the accessibility audit found and the steps it could not reach. The walk reports and never fails. After it, `NativeScreensTests` checks the native screens once (search opens a task's sheet, a card dragged on the board changes section, Repeat and Reminder are native menus on the task page, every element has a name) and fails the run when one breaks. `scripts/ios-walkthrough.sh` runs the same on a Mac. `PerfTests`, run by hand against an account with thousands of tasks, measures launch, opening the Inbox, scrolling and memory.

### Store screenshots

`scripts/ios-store-shots.sh [out-dir]` makes the App Store screenshots on a Mac with Xcode, from `bin/opentodo` (`make build`). It starts a local demo server, signs in with **Try the demo** and photographs Today, Upcoming, Projects, a project, quick add and a task (`mobile/ios/OpenTodoUITests/StoreShotsTests.swift`). It runs on a 6.9-inch iPhone (1320 × 2868) and a 13-inch iPad (2064 × 2752), in light mode and English, with the status bar at 9:41. The PNGs land in `dist/ios-store-shots/screenshots`, named `<device>-<shot>.png`, at the sizes App Store Connect takes. It builds for the Simulator, so no signing is needed. It erases the two simulators it uses.

`mobile/README.md` describes the files, the bridge and the build settings; `openspec/changes/ios-shell` records the decisions and what was measured on the platform.

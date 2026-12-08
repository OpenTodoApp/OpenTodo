# native-surfaces Specification

## Purpose
Defines native surfaces: screens and watch views that the Android and iOS apps draw natively from views the web app computes. It covers the guarantees every such surface keeps: one engine, intents only, a web fallback, the account's theme and accessibility, encrypted accounts, device checks and promotion to default.

## Requirements

### Requirement: Native rows and controls look like the phone's
A native surface SHALL draw tasks, groups, empty lists, sheets, page headers, the undo message and pull to sync as the phone screens do: the same row anatomy (the priority circle in the priority's colour with P1 and P2 filled, the title on up to two lines, the details line with the overdue tone, at least 44 points of height), the same group headers and their actions, the same card radius, the same clear-then-frosted page header with the accent light behind the title, the same press feedback that waits 60 ms and never shows during a scroll, and the same haptic kinds. Completing a task SHALL fill the circle with the phone's motion and haptic, and without movement under reduced motion. The texts, colours as theme roles and accessible names SHALL come from the view. This is presentation only and changes no data.

#### Scenario: Side by side
- **WHEN** the same Today is drawn by the native surface and by the phone screen at the same width, theme and text size
- **THEN** each row shows the same circle colour and fill, the same title lines, the same details and the same group headers

#### Scenario: Largest text size
- **WHEN** the device uses the largest accessibility text size
- **THEN** each row grows to fit its title and details, nothing is cut off, and every control stays reachable

### Requirement: The account's theme reaches native code
A native surface SHALL draw with the colour roles of the account's current theme for the current light or dark side, as the web app resolves them (including colours adapted for contrast), with the account's typeface. The app SHALL keep the last theme it received, so a cold start draws in it before the web app is ready, and SHALL use OpenTodo Light and Dark when it has never received one. A theme chosen on any device SHALL reach the surface after the next sync, offline included once synced. The theme is a copy of an already-synced preference and adds no data.

#### Scenario: A user theme
- **WHEN** the person made their own theme in the editor on the laptop and chose it, and the phone syncs
- **THEN** the native surfaces draw in that theme's colours, like the web screens

#### Scenario: Cold start
- **WHEN** the app starts with Gruvbox Dark chosen and the web app has not loaded yet
- **THEN** the first native frame is drawn in Gruvbox Dark, not in the default theme

### Requirement: The native frame on Android phones
With Native screens on, the Android app SHALL draw the phone's tab bar, its add button and the navigation between screens natively, around the web pages, below 600 dp of window width. The tab bar SHALL behave as `app-shell` "Phone navigation" specifies: the destinations in the person's order with Search last, the counts on Inbox and Today, the holds, the minimising while scrolling and none of it under reduced motion. Opening a deeper page SHALL push a screen with the platform's transition, and the system back gesture, the predictive back preview and the left-edge swipe on a pushed page SHALL return to the previous screen. At a tab's root the left-edge swipe SHALL open the menu drawer. Every web page SHALL keep its content, its header, its sheets and its dialogs. The frame writes no data. Offline the frame works fully, because it shows the web app's pages and the counts computed from local data.

#### Scenario: Switch tabs
- **WHEN** Native screens is on and the person taps Upcoming in the tab bar on Today
- **THEN** Upcoming shows without a web transition, and the tab bar does not redraw or move

#### Scenario: Predictive back
- **WHEN** the person opens a task from Today and starts the system back gesture
- **THEN** Today's previous screen shows behind the task page as the gesture moves, and releasing returns to Today with the task page gone

#### Scenario: Drawer at a root
- **WHEN** the person swipes right from the left edge on Today
- **THEN** the menu drawer opens, as it does without the frame

#### Scenario: The last row stays readable
- **WHEN** a list of twenty tasks is scrolled to its end with the frame
- **THEN** the last row's title and details are above the native tab bar and the add button

#### Scenario: A tablet window
- **WHEN** the app's window is 700 dp wide with Native screens on
- **THEN** the app shows the web screens as without the frame

### Requirement: The Native screens setting
The Android app, and the iOS app once it has the frame, SHALL offer **Native screens (beta)** in Settings → Appearance when the app and the web app both support the native frame. It SHALL be off by default and SHALL apply at once without a reload of the data, keeping the current route. It SHALL be stored on the device only and never synced. With it off, the app SHALL behave exactly as before this capability.

#### Scenario: Turn it on
- **WHEN** the person turns Native screens on in Settings
- **THEN** the native tab bar appears, Settings stays open as a page in the frame, and Back returns to the screen before Settings

#### Scenario: Not offered
- **WHEN** the app runs against a server whose web app does not support the frame
- **THEN** Settings → Appearance shows no Native screens setting

### Requirement: Native Today on Android
With Native screens on, Today in the Android app SHALL be a native surface that shows what the phone Today shows (`phone-ui` "Today at a glance", "A calm Today on a phone", "A quieter Today and Upcoming on a phone" and "Phone details that say a thing once"): the tiles, the Earlier group with its Reschedule action, the day's groups, today's events, Done today when it is shown, and the empty state, in the same order and with the same words. A row SHALL complete with a tap on its circle or a swipe to the right, SHALL offer scheduling with a swipe to the left, SHALL show its actions in a menu on a hold, SHALL be reordered by a drag where the phone allows it, and SHALL open the task's page on a tap. Every change SHALL be an intent the web app applies through its own operations with Undo, as the phone's actions are. Offline, the changes are stored as operations and synced with the next sync, and they converge through the op log like the phone's.

#### Scenario: Complete by swipe
- **WHEN** the person swipes "Water the plants" to the right in the native Today
- **THEN** the circle fills, the row leaves, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: Reschedule the late tasks
- **WHEN** the person taps Reschedule on the Earlier group and chooses Tomorrow
- **THEN** every task of the group moves to tomorrow through the web app, the group leaves, and Undo puts them back

#### Scenario: Undo
- **WHEN** the person completes a task and taps Undo in the message
- **THEN** the task is open again, in its place, as Undo does on the phone screen

#### Scenario: A repeating task
- **WHEN** the person completes a task that repeats every Monday
- **THEN** it moves to next Monday, as on the phone screen

#### Scenario: Open a task
- **WHEN** the person taps a row
- **THEN** the task's page opens as a page of the app, and Back returns to the native Today at the same scroll position

### Requirement: Parts of Today that open the web page
The native Today SHALL show the briefing, the habits, the away notice, Close the day, Log a win and the planned and tracked totals as compact cards with the summary the web app gives, exactly when the phone Today shows them, and a tap on a card SHALL open the matching page or sheet of the app. Choosing Select in Today's menu SHALL show the web Today in selection mode until selection ends. Nothing of the phone Today SHALL be out of reach. This is presentation only.

#### Scenario: Habits
- **WHEN** two of four habits are done today
- **THEN** the habits card says so, and a tap opens the habits strip's page, where a check-in works as before

#### Scenario: Select
- **WHEN** the person chooses Select in the native Today's menu
- **THEN** the web Today shows in selection mode, and ending the selection returns to the native Today

### Requirement: Today opens at once
The native Today SHALL keep its last content on the device under the same rules and protection as the widget publication, and SHALL draw it on a cold start before the web app is ready, then replace it with the live content without a jump. Changes made before the web app is ready SHALL be applied once it is, in order, once. For an encrypted account, no content SHALL be kept or drawn while the account is locked.

#### Scenario: Cold start
- **WHEN** the person opens the app after a night, with Native screens on
- **THEN** yesterday's last Today shows at once, and today's content replaces it as soon as the web app has computed it

#### Scenario: Complete during the start
- **WHEN** the person completes a task in the first second after opening the app
- **THEN** the row leaves at once, and the task is completed once, when the web app is ready

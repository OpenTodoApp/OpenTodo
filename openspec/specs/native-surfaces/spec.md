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

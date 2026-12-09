# Spec Delta

## Purpose

Defines native surfaces: screens and watch views that the Android and iOS apps draw natively from views the web app computes. It covers the guarantees every such surface keeps: one engine, intents only, a web fallback, the account's theme and accessibility, encrypted accounts, device checks and promotion to default.

## ADDED Requirements

### Requirement: A surface draws what the web app computed
A native surface SHALL draw only views the web app computed and handed over through the shell's bridge: the sections, rows, texts, colours as theme roles, badges, allowed actions and accessible names of a list. The shell SHALL NOT read the device's local database, SHALL NOT call the server, SHALL NOT hold or receive the account key, and SHALL NOT decide task semantics itself (ordering, grouping, dates, deadline words, which actions a row allows). A view SHALL show the same tasks, in the same order and with the same words, as the phone screen it mirrors shows at the same moment. Offline, a surface SHALL keep working from the views the web app computes from its local data. Because a surface writes nothing itself, convergence is the web app's and unchanged.

#### Scenario: Same list as the phone screen
- **WHEN** Today holds eight open tasks, two of them overdue, and the person opens Today once with Native screens on and once with it off
- **THEN** both show the same eight tasks under the same section titles, in the same order, with the same detail words on each row

#### Scenario: Offline
- **WHEN** the phone has no network and the person opens Today with Native screens on
- **THEN** the native Today lists the tasks of the local data, and nothing waits for the network

#### Scenario: No request of its own
- **WHEN** the app is used with Native screens on and the device's traffic is inspected
- **THEN** every connection goes to the configured server from the web app, as before, and none from the native surfaces

### Requirement: A surface changes data only through the web app
Every change a native surface makes (completing, reopening, reordering, moving, scheduling, prioritising, adding, deleting, undoing) SHALL be an intent the web app applies through its own operations, exactly as the matching action on the phone screen does: the same operations, the same undo entry and the same message. Offline, the intent SHALL be stored as operations on the device and synced with the next sync, converging with edits on other devices through the op log like any other edit. A surface MAY draw the expected effect at once, and SHALL restore what it drew when the web app does not confirm the change within 10 seconds while it runs, showing the web app's message. An intent made before the web app is ready SHALL wait, in order, and be applied once it is ready.

#### Scenario: Complete from the native Today
- **WHEN** the person taps the circle of "Call the plumber" in the native Today
- **THEN** the row leaves at once, the web app completes the task through its operations with an Undo in the message, and the laptop shows it completed after the next sync

#### Scenario: Complete offline
- **WHEN** the phone has no network and the person completes a task in a native list
- **THEN** the completion is stored on the phone as an operation, reaches the server with the next sync, and converges with an edit of the same task on the laptop as completing it in the web app would

#### Scenario: Before the web app is ready
- **WHEN** the person completes a task in the first second after a cold start, before the web app has loaded
- **THEN** the row leaves at once, and the completion is applied once the web app is ready, once

#### Scenario: A change the web app refuses
- **WHEN** an intent names a task that another device deleted before this phone synced
- **THEN** the surface restores the row it had hidden, then drops it with the next view, and shows the web app's message

### Requirement: Every surface has a web equivalent and a way back
A native surface SHALL exist only for a screen the web app also has, and the apps SHALL offer **Native screens** in Settings → Appearance as a setting of the device, shown only when the shell and the web app both support native surfaces. With the setting off, or with a web app or a shell that does not support native surfaces, the app SHALL show the web screens as before. A route without a native surface SHALL open as the web page inside the app. When a surface cannot draw a view (an unknown view version, or no answer from the web app within 3 seconds after it is ready), the app SHALL show the web page for that route instead, and record the reason in Settings → About → Diagnostics on the device only. The setting is not synced and touches no task data.

#### Scenario: Turn it off
- **WHEN** the person turns Native screens off
- **THEN** the app shows the web screens at once, on the same route, without a reload of the data

#### Scenario: An older server
- **WHEN** a shell that supports native surfaces loads a web app that does not
- **THEN** Settings has no Native screens setting and every screen is the web screen

#### Scenario: A screen that is not native
- **WHEN** the person opens Settings with Native screens on
- **THEN** Settings opens as the web page inside the app, with the native back gesture returning to the previous screen

### Requirement: Surfaces follow the account's look and the device's accessibility
A native surface SHALL draw with the account's current theme for the current light or dark side, the account's language and the device's text size, bold text, contrast and reduced-motion settings. A theme change on any device SHALL reach the surface with the next view. Each row SHALL have the accessible name the web app gives it, every action SHALL be reachable without a gesture (through the screen reader's actions or a menu), and the surface SHALL remain usable at the largest text size the system offers. This changes no data.

#### Scenario: Theme chosen on the laptop
- **WHEN** the person chooses Solarized Dark on the laptop and the phone syncs
- **THEN** the native Today draws in Solarized Dark's colours, as the web screens do

#### Scenario: Screen reader
- **WHEN** TalkBack or VoiceOver reads a row of the native Today
- **THEN** it reads the same name as the web screen's row, and Complete and Open are offered as actions

#### Scenario: Reduced motion
- **WHEN** the system requests reduced motion and the person completes a task
- **THEN** the row leaves without movement, and the change is still applied

### Requirement: Encrypted accounts on native surfaces
For an end-to-end encrypted account, views SHALL carry task content only while the account is unlocked on the device. A surface SHALL keep content in memory, and SHALL store it on the device only under the same rules and the same file protection as the widget publication. While the account is locked, the views SHALL carry counts only, and the app SHALL show the web app's unlock screen. A watch SHALL receive titles only while the phone's account is unlocked. The account key SHALL never reach a surface or a watch.

#### Scenario: Locked account
- **WHEN** an encrypted account is locked and the person opens the app with Native screens on
- **THEN** the unlock screen shows, and no task title is drawn before the account is unlocked

#### Scenario: Watch while locked
- **WHEN** the phone's encrypted account is locked
- **THEN** the watch shows today's count without titles

### Requirement: Device checks name the hardware
Every change that adds or alters a native surface SHALL add rows to the device check list in `mobile/AUDIT.md` and SHALL NOT be archived until those rows have run. Each row's result SHALL name where it ran: a named real device, or an emulator or simulator, and for iOS whether on a rented or CI Mac. A row that needs hardware the project does not have MAY run on an emulator or simulator, recorded as such. A surface SHALL NOT become the default on a platform until its rows have passed on at least one real device of that platform. This touches no data.

#### Scenario: iPad without an iPad
- **WHEN** a tablet change's iPad rows can only run in the iPad simulator on a rented Mac
- **THEN** they are recorded as "simulator, rented Mac", the change can be archived, and the iPad layout stays behind the switch until a real iPad run passes

### Requirement: A surface becomes the default only when it keeps up
A native surface SHALL be shown by default only after it implements every requirement of the phone screen it mirrors, or opens the web page for the parts it does not draw, and after its device checks have passed on a real device. A surface that no longer implements a requirement the phone screen gained SHALL be replaced by the web page for that route until it does. This touches no data.

#### Scenario: The web screen gains a feature
- **WHEN** a release adds a new row badge to the phone Today and the native Today does not draw it
- **THEN** with the default setting the app shows the web Today, and the native Today returns as the default once it draws the badge

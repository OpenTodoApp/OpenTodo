# Spec Delta

## Purpose

Defines native surfaces: screens and watch views that the Android and iOS apps draw natively from views the web app computes. It covers the guarantees every such surface keeps: one engine, intents only, a web fallback, the account's theme and accessibility, encrypted accounts, device checks and promotion to default.

## ADDED Requirements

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

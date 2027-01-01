## ADDED Requirements

### Requirement: Native lists select several tasks and drag them together
With Native screens on, in the Android and iPhone apps, choosing Select in the menu of a native list (Today, the Inbox, Upcoming, a project in its List layout, a label) SHALL put that list in selection mode on the native screen: each row shows a selection circle in place of its check, a tap on a row ticks or unticks it, swipes and the hold menu are off, the header names how many tasks are ticked and offers Done, which ends the selection, and a bar at the bottom offers Complete, Delete and More actions. Complete and Delete SHALL act on every ticked task in one step with Undo, as the web selection bar's do, and end the selection. More actions SHALL show the web list in selection mode with the same tasks ticked, where every action of the web selection bar is offered. Where the web list drags ticked tasks together (the Inbox and a project in its List layout the person may edit; Upcoming's days), a hold and a move on a ticked row SHALL carry every ticked task: on release they gather, in the order the list showed them, where the row was dropped, beside the nearest row that is not ticked, in that section, as the web list's drag of ticked tasks writes it; in Upcoming they move to the day they were dropped in, keeping their times. The tasks SHALL show there at once, and the drop SHALL be one step with Undo. Rows that are not ticked SHALL not lift while the list selects, and a list where the web list does not drag ticked tasks together (Today, a label) SHALL lift none. A drop the web app refuses (tasks of several projects, a day the tasks are already on, above the first heading) SHALL write nothing, and the rows SHALL go back. Offline the change is stored as operations and synced with the next sync. An app or web app from before this change SHALL show the web list in selection mode, as before.

#### Scenario: Three tasks into another section
- **WHEN** the person chooses Select in a project's menu, ticks "Buy paint", "Sand the door" and "Call the plumber", and drags "Sand the door" under the heading "Weekend"
- **THEN** the three tasks show under "Weekend" in the order they had, a message says "3 tasks moved" with Undo, and the laptop shows the same after the next sync

#### Scenario: Two tasks to Friday
- **WHEN** the person selects two tasks of Tuesday in the native Upcoming and drags one of them under a task of Friday
- **THEN** both tasks move to Friday, with Undo

#### Scenario: Complete several
- **WHEN** the person ticks four tasks in the native Inbox and taps Complete
- **THEN** the four tasks leave the list, a message offers Undo, and the selection ends

#### Scenario: More actions
- **WHEN** the person ticks two tasks and taps More actions
- **THEN** the web list shows in selection mode with the same two tasks ticked, and its bar offers Schedule, Move and the rest

#### Scenario: A list that keeps its own order
- **WHEN** the person selects tasks in the native Today
- **THEN** a hold on a ticked row does not lift it, and Complete, Delete and More actions work as in any list

#### Scenario: An older web app
- **WHEN** an app with this change shows a list from a web app before it
- **THEN** Select shows the web list in selection mode, as before

## MODIFIED Requirements

### Requirement: Parts of Today that open the web page
The native Today SHALL show the briefing, the habits, the away notice, Close the day, Log a win and the planned and tracked totals as compact cards with the summary the web app gives, exactly when the phone Today shows them, and a tap on a card SHALL open the matching page or sheet of the app. Choosing Select in Today's menu SHALL select on the native screen (see "Native lists select several tasks and drag them together"); with an app or web app from before that, it SHALL show the web Today in selection mode until selection ends. Nothing of the phone Today SHALL be out of reach. This is presentation only.

#### Scenario: Habits
- **WHEN** two of four habits are done today
- **THEN** the habits card says so, and a tap opens the habits strip's page, where a check-in works as before

#### Scenario: Select
- **WHEN** the person chooses Select in the native Today's menu
- **THEN** the native Today shows its rows with selection circles, and Done returns to the native Today as it was

### Requirement: Native Today on iPhone
With Native screens on, Today in the iPhone app on iOS 17 or later SHALL be a native surface inside the native frame that shows and does what the native Today on Android shows and does: the tiles, the cards, the Earlier group with its Reschedule action, the day's groups, today's events, Done today when it is shown, and the empty state, in the same order and with the same words; complete with the circle or a swipe to the right, schedule with a swipe to the left, the row's actions on a hold, reorder by a hold and a move where Today allows it, select several tasks, and the task's page on a tap. Every action SHALL be reachable with VoiceOver without a gesture. Every change SHALL be an intent the web app applies through its own operations with Undo. Sheets and Display options SHALL show the web Today under them, as on Android. On iPad and on iOS 16 Today SHALL stay the web Today.

#### Scenario: Complete by swipe on iPhone
- **WHEN** the person swipes "Water the plants" to the right in the native Today on iPhone
- **THEN** the row leaves with the success haptic, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: VoiceOver
- **WHEN** a VoiceOver user focuses a row and chooses the Schedule action from the rotor
- **THEN** the date sheet opens for that task, as a swipe to the left does

#### Scenario: Cold start on iPhone
- **WHEN** the person opens the app with Native screens on, and the last screen was Today
- **THEN** the last Today shows at once with the tab bar, and the live Today replaces it as soon as the web app has computed it

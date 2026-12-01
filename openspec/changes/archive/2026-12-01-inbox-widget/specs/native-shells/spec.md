# Spec Delta

## ADDED Requirements

### Requirement: Inbox widget
The Android app and the iOS app SHALL each offer an **Inbox** home-screen widget beside the Today widget, listing the tasks the app's Inbox lists (open tasks of the current workspace without a project or a schedule whose parents are not placed either, without kept subtasks), in the Inbox's order as its Display options choose it, each subtask after its parent (ordered by urgency, the score leaves out a running timer, which the widget learns of only with the next publication), with each task's title and priority flag; a header with the count and the time of the last update. On Android the list SHALL scroll, up to the 50 the web app publishes, with a button that opens quick add and a last line naming how many more tasks the app has; on iPhone the widget SHALL show the first tasks that fit. A tap on a task SHALL open it in the app, and a tap on the header (on iPhone, anywhere outside a task) SHALL open the Inbox. When the publication says the web app can complete tasks, each row SHALL have a completion circle that completes the task as the Today widget's does: hidden at once, completed by the web app through its own operations in a background run (on iPhone, the next time the app runs: when it is opened or at its background refresh), stored on the device as an operation and synced with the next sync when offline, converging through the op log like any other completion, and shown again if no publication confirms it within 30 minutes (on iPhone, of the run that applied it). Below iOS 17 the rows SHALL have no circle. The widget SHALL read only data the web app published through the bridge with the Today list, stored in the app's private storage (on iOS, the app group the widget shares with the app), SHALL follow the theme in light and dark, and SHALL never make a request of its own. While an encrypted account is locked, the web app SHALL publish the Inbox's count alone, and the widget SHALL show that count without titles or circles. A publication from a web app that publishes no Inbox SHALL leave the widget asking the person to open the app.

#### Scenario: Undated tasks on the home screen
- **WHEN** the Inbox holds "Ask Sam about the bike" and "Idea for the garden" with its subtask "Sketch it", none with a date or a project
- **THEN** the Inbox widget lists the three in the Inbox's order, "Sketch it" right after "Idea for the garden", and its header shows 3

#### Scenario: The current workspace's Inbox
- **WHEN** the person switches from the Personal workspace to Work
- **THEN** the next publication lists Work's Inbox in the widget, not Personal's, and the header shows Work's count

#### Scenario: The Inbox's order
- **WHEN** the person orders the Inbox by title, descending, in its Display options
- **THEN** the next publication lists the widget's tasks in that order, each subtask still after its parent

#### Scenario: Placed tasks stay out
- **WHEN** a task in the Inbox gets a due date or is moved to a project
- **THEN** the Inbox widget no longer lists it after the next publication

#### Scenario: Complete from the Inbox widget
- **WHEN** the user taps the circle of "Ask Sam about the bike" in the Inbox widget
- **THEN** the row disappears and the count drops at once, and the web app completes the task in a background run, so the laptop shows it completed after the next sync

#### Scenario: Complete offline from the Inbox widget
- **WHEN** the phone has no network and the user taps a row's circle in the Inbox widget
- **THEN** the completion is stored on the phone as an operation and reaches the server with the next sync, and the widget does not list the task in the meantime

#### Scenario: Open the Inbox
- **WHEN** the user taps the Inbox widget's header
- **THEN** the app opens on the Inbox

#### Scenario: Locked encrypted account
- **WHEN** the device is locked
- **THEN** the Inbox widget shows the number of Inbox tasks without titles or circles

#### Scenario: An older server
- **WHEN** the web app's publication carries no Inbox
- **THEN** the Inbox widget asks the person to open OpenTodo once

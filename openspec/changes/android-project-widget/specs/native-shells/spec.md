# Spec Delta

## ADDED Requirements

### Requirement: Project widget
The Android app SHALL offer a **Project** home-screen widget that lists one project's open tasks, the project chosen per widget. The widget SHALL show the project's name at the top with its count of open tasks and the time of the last update, a button that opens quick add, and the project's tasks (without kept subtasks) in the order the project's Display options choose (by position unless the user chose another order, as the project's list; GitHub issue #3230), each subtask after its parent, with each task's title, priority circle and, when set, due date, time, deadline and subtasks done of all, in a list that scrolls, up to the 20 the web app publishes per project, with a last line naming how many more tasks the project has that opens the project in the app. A tap on a task SHALL open it in the app. Adding the widget SHALL ask which project it shows, and a tap on the project's name SHALL show the list of projects over the home screen, without opening the app, the current one marked; picking one SHALL switch that widget to it. Each Project widget SHALL keep its own project, stored on the device only (it is not account data, is never an operation and does not sync), forgotten when the widget is removed or the person signs out. The list of projects SHALL be the projects the app's sidebar shows (neither archived nor trashed) in its order, of every workspace, at most 50. When the publication says the web app can complete tasks, each row SHALL have a completion circle that completes the task as the Inbox widget's does: hidden at once, completed by the web app through its own operations in a background run, stored on the device as an operation and synced with the next sync when offline, converging through the op log like any other completion, and shown again if no publication confirms it within 30 minutes. The widget SHALL read only data the web app published through the bridge with the Today list, stored in the app's private storage, SHALL follow the theme in light and dark, and SHALL never make a request of its own. While an encrypted account is locked, the web app SHALL publish each project's count alone, without names or tasks, and the widget SHALL show the chosen project's count without a name, titles or circles, and the list of projects SHALL ask the person to unlock the app. A widget whose project the publication no longer lists, and a publication from a web app that publishes no projects, SHALL leave the widget asking the person to choose a project or to open the app.

#### Scenario: One project on the home screen
- **WHEN** the person adds a Project widget and picks "Garden", whose open tasks are "Buy seeds" and "Plan the beds" with its subtask "Measure"
- **THEN** the widget shows "Garden" with 3 and lists the three in the project's order, "Measure" right after "Plan the beds"

#### Scenario: The project's own order
- **WHEN** the person orders "Garden" by Due date in its Display options
- **THEN** the widget lists its tasks by due date too, after its next update

#### Scenario: Switch project from the widget
- **WHEN** the person taps "Garden" at the top of the widget and picks "Work" in the list that appears over the home screen
- **THEN** the widget shows Work's tasks, and the app does not open

#### Scenario: Each widget its own project
- **WHEN** the person has two Project widgets, one on "Garden" and one on "Work", and switches the first to "Home"
- **THEN** the first shows Home's tasks and the second still shows Work's

#### Scenario: Complete from the Project widget
- **WHEN** the user taps the circle of "Buy seeds" in the Project widget
- **THEN** the row disappears and the count drops at once, and the web app completes the task in a background run, so the laptop shows it completed after the next sync

#### Scenario: Complete offline from the Project widget
- **WHEN** the phone has no network and the user taps a row's circle in the Project widget
- **THEN** the completion is stored on the phone as an operation and reaches the server with the next sync, and the widget does not list the task in the meantime

#### Scenario: The project is archived
- **WHEN** the project a widget shows is archived or trashed in the app
- **THEN** after the next publication the widget asks the person to choose a project

#### Scenario: Locked encrypted account
- **WHEN** the device is locked
- **THEN** the Project widget shows its project's number of open tasks without a name, titles or circles, and a tap on its top asks the person to unlock the app

#### Scenario: An older server
- **WHEN** the web app's publication carries no projects
- **THEN** the Project widget asks the person to open OpenTodo once

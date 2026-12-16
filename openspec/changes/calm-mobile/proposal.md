# Proposal

## Why

On a phone OpenTodo shows too much at once: many controls are ones a person never uses on a phone, the screens are dense, and the number of buttons makes the app feel busy. People ask for an app that is beautiful but also natural and minimal. The maintainer explored this in a clickable prototype with three directions and chose "Calma" (light finish "Luce", dark finish "Notte"), then refined every screen of the phone and the tablet in it. This change brings that design into the workbench as a proposal, and later into the web app and the native shells.

This change advances the "Native surfaces" milestone (a calmer phone and tablet before Native screens become the default). It adds no ROADMAP.md item.

## What Changes

- **Four tabs, as icons.** Today, Upcoming, Inbox and Projects sit in one floating pill at the bottom, icons only, with the round New task button beside it. Search moves to the top-left of every root screen; the bell shows only while there is something unread.
- **One quiet line under a task.** A row is the title, then one line with the project's dot and name; the time stands on the right. Calendar events sit among the tasks with a colour bar in place of the check.
- **Today.** Habits are one row ("Habits · 0 of 3") that opens the Habits page, where long names fit and each habit shows its reminder.
- **Upcoming.** A strip of seven days with fixed circles stays at the top; tapping a day scrolls the agenda to that day's first task. A day without tasks says "Nothing planned".
- **Projects.** Each project is a card with its colour dot, "2 of 7", segmented progress and its next task. Notes, Habits and Calendar are tiles under the projects, shown only while the feature is on. A project opens on a header with its icon, a progress bar and large section titles.
- **The task page.** Date, Reminder and Project stay as rows; every other fact the task has no value for is behind one **Add detail** row that opens a sheet grouped Schedule (Start, Deadline, Repeat) and Details (Priority, Labels, Assignee, Estimate, Location, Blocked by, Parent task, File). Tapping a fact opens a sheet with Change and Remove (Clear for Date and Reminder).
- **Tablet: bar and panel.** The four tabs become a floating icon rail on the leading edge; the list is centred and wider; a task opens in a panel that floats over the trailing side and closes with ×. Add detail opens as chips inside the panel.

## Out of Scope

- The visual tokens themselves (colours, type scale): Calma Luce and Notte are drawn with today's tokens; if a token must change, that is decided when the design is built.
- Desktop layouts at 1024 px and wider, other than the tablet range.
- Any data, sync or API change. The design moves controls; it adds no field and no route.
- The native implementations (SwiftUI, Compose). They follow once the web build is merged, per `mobile/README.md` "one engine, native surfaces".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `phone-ui`: new requirements for the tab pill, the Projects tab, the Today habits row, the Upcoming day strip, the Add detail sheet and the tablet bar and panel.

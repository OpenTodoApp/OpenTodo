# Design: widget-ring-dial

## Context

- Prototype: the Design canvas "Widget OpenTodo: tre varianti" (A Calma, B Anello, C Quadrante, Luce and Notte). The maintainer chose B on the home screens and C on the Lock Screen and the watch.
- Proposal stories: `Proposals/widget-ring-dial` (`web/src/proposals/widget-ring-dial.stories.tsx`): iPhone Home Screen ring, Android Today ring, iPhone Lock Screen dial, Apple Watch dial.
- Patterns used (docs/design-patterns.md): the task row with its circle, the accent for the one primary action (Done), the Calma surfaces (Luce, Notte).

## Decisions

### D1. The ring is done today out of done today plus open today
The ring's fraction is `completed.today / (completed.today + count)` from the publication the web app already sends (the Completed widget's numbers). With nothing done and nothing open the ring is full and the widget says there is nothing left. Without `completed` (an older web app) the widget draws no ring, only the count, as before.

### D2. The next task
The next task is the first open task of today with a time at or after now; without one, the first open task. The minutes to it come from the timeline's entry, one a minute for the next hour (D4), so they move between publications.

### D3. Done on the medium widget
Done is the row circle's action with a label: the same `CompleteTaskIntent` (iOS 17), so a tick hides the task at once and the web app completes it in a background run. Where the publication does not allow completing, Done is not drawn.

### D4. The dial
A 12-hour face. Each of today's open tasks with a time (the publication lists open tasks only) is a dot at its time on a circle inside the ticks: a ring, larger and filled in the accent for the next one, filled and muted once ticked on the widget. The hands show the entry's time; the timeline has an entry every minute for the next hour and WidgetKit asks again after the last (no request of its own), so the hands and the minutes move each minute. In the Lock Screen's and the watch's tinted modes everything is one colour and the dots still differ in size and fill, not hue alone.

### D5. The watch learns the times from the phone
`WatchRow` gains an optional `time` ("HH:mm"), filled by the phone from the Today widget's publication by task id. An older phone sends none and the dial draws only the hands and the minutes words it has. The watch still never syncs and holds no key (watch-companion-ios D1).

### D6. Android
The Android Today widget keeps its scrolling list and its sizes. Its header gains the ring (a bitmap drawn once per update, as a RemoteViews has no arc) with the open count inside and "n of m done" under the title. A layout per size (Android 12's size map) with the next task and Done was left out: it needs a device check that this change cannot do, and the list already has a circle per row. The widget accent becomes the Calma emerald, as in the app.

## Interface budget

Widgets are outside the web app's screens: no chrome rows, no sidebar destinations, no new shortcuts. A row shows at most the title, the time or the overdue date.

## Risks / Trade-offs

- [No device here] → simulator and emulator builds and tests in CI; the Lock Screen and the watch on a device before promotion, recorded in `mobile/AUDIT.md`.
- [The dial needs times] → tasks without a time are not on the dial; the rectangular widget and the small ring still name the next one.

# Design: widget-ring-dial

## Context

- Prototype: the Design canvas "Widget OpenTodo: tre varianti" (A Calma, B Anello, C Quadrante, Luce and Notte). The maintainer chose B on the home screens and C on the Lock Screen and the watch.
- Proposal stories: `Proposals/widget-ring-dial` (`web/src/proposals/widget-ring-dial.stories.tsx`): iPhone Home Screen ring, Android Today ring, iPhone Lock Screen dial, Apple Watch dial.
- Patterns used (docs/design-patterns.md): the task row with its circle, the accent for the one primary action (Done), the Calma surfaces (Luce, Notte).

## Decisions

### D1. The ring is done today out of done today plus open today
The ring's fraction is `completed.today / (completed.today + count)` from the publication the web app already sends (the Completed widget's numbers). With nothing done and nothing open the ring is full and the widget says there is nothing left. Without `completed` (an older web app) the widget draws no ring, only the count, as before.

### D2. The next task
The next task is the first open task of today with a time at or after now; without one, the first open task. The minutes to it are drawn by the system from a date (`Text(date, style: .relative)` on iOS), so they move between publications without a timeline entry per minute.

### D3. Done on the medium widget
Done is the row circle's action with a label: the same `CompleteTaskIntent` (iOS 17) and the same Android activity template, so a tick hides the task at once and the web app completes it in a background run. Where the publication does not allow completing, Done is not drawn.

### D4. The dial
A 12-hour face. Each of today's tasks with a time is a dot at its time on a circle inside the ticks: filled when done, a ring when open, larger and filled in the accent for the next one. The hands show the entry's time; the timeline has an entry every 5 minutes for the next hour (WidgetKit keeps them; no request), so the hands move in 5-minute steps. In the Lock Screen's and the watch's tinted modes everything is one colour and the dots still differ in size and fill, not hue alone.

### D5. The watch learns the times from the phone
`WatchRow` gains an optional `time` ("HH:mm"), filled by the phone from the Today widget's publication by task id. An older phone sends none and the dial draws only the hands and the minutes words it has. The watch still never syncs and holds no key (watch-companion-ios D1).

### D6. Android sizes
The Android Today widget keeps its scrolling list. Its header gains the ring (a bitmap drawn once per update, as the Calendar widget's cells) with "n of m done". When the widget is two cells high or less, the provider uses the medium layout (ring, next task, Done) through the size map of Android 12 (`RemoteViews(Map<SizeF, RemoteViews>)`); older Android keeps the list.

## Interface budget

Widgets are outside the web app's screens: no chrome rows, no sidebar destinations, no new shortcuts. A row shows at most the title, the time or the overdue date.

## Risks / Trade-offs

- [No device here] → simulator and emulator builds and tests in CI; the Lock Screen and the watch on a device before promotion, recorded in `mobile/AUDIT.md`.
- [The dial needs times] → tasks without a time are not on the dial; the rectangular widget and the small ring still name the next one.

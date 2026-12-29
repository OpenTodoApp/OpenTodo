# Proposal

## Why

A user asked for a home-screen widget like the iOS Reminders widget or TickTick's: a plain list of today's tasks with checkboxes, ticked right on the widget (issue 3566). On Android the Today widget already is that list. On iPhone the Today widget shows a ring (widget-ring-dial, the maintainer's choice): only its large size lists the tasks with circles, the small and medium sizes show the ring and the next task. A person who wants to tick off the day from a small or medium widget cannot.

## What Changes

- **A second iPhone widget, Today list**, beside the Today widget, in the small, medium and large sizes: "Today" and the number of open tasks at the top, then today's and overdue tasks as the Today widget lists them, each with its completion circle (iOS 17 and later), and "+N more" on the last line when they do not all fit. The medium and large rows show the same details as the other list widgets; the small rows show the title only. A tap on a task opens it, a tap elsewhere opens Today. Locked, empty and not-yet-filled states are the other list widgets'.
- The Today widget with the ring stays as it is.

Out of scope: Android, whose Today widget already is this list; a configurable list (the Project widget does that); Lock Screen sizes. No ROADMAP.md item: an enhancement from user feedback. Nothing is **BREAKING**: no op, route, field or variable is added; it reads the publication the Today widget reads.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: a new requirement, "Today list widget on the iPhone".

## Impact

- iOS: `TodayListWidget` and `TodayListWidgetView` in `OpenTodoWidget/TodayWidget.swift` (the bundle lists it), `TaskRows` gains a `details` switch, `WidgetPublication.todayListKind` reloaded with the others; three phrases in `Shared/Localizable.xcstrings`.
- Docs: the widgets section of `docs/ios-app.md`. Changelog fragment.

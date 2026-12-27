# Proposal

## Why

A person who works with OpenTodo mostly from the iPhone's Home Screen widget finds the widgets lacking (issue 3745): there is no Upcoming list on the iPhone (Android has one), the list widgets have no + to add a task to that list, and there is no small size or Lock Screen list. The maintainer saw three directions on a canvas and chose **B · One list of your choice**: one widget in which the person picks the list, with its +, in every size.

## What Changes

- **The Project widget becomes the List widget.** In **Edit Widget** the person picks Today, Upcoming, Inbox, a project or a saved view; a new widget shows Today until one is picked. A widget already placed keeps its project or view.
- **Upcoming on the iPhone**: the List widget draws Upcoming's tasks under a heading for each day ("Tomorrow", then the weekday and date), from the Upcoming list the web app already publishes for Android.
- **Sizes**: small (titles only), medium and large, and the Lock Screen's rectangle (the list's name and count, then its first two titles).
- **A + in the header** (medium and large) opens quick add for that list: a task added from Today is due today, from Upcoming tomorrow, from a project in that project, from the Inbox undated; from a saved view as from the Inbox. This is the web app's own rule for a list's quick add (`taskDefaults`), now also for an opening from a widget that names its list.
- "+N more" on the last line when rows are left over, as the Today list widget.

The Today, Today list, Inbox and Calendar widgets stay as they are. No op, route, field or server setting is added; the shell's `/?add=` address gains an optional `list`. Nothing is **BREAKING**: an older web app ignores `list`; an older publication without Upcoming makes the List widget ask the person to open the app.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: "Project widget on the iPhone" becomes the List widget.

## Impact

- iOS: `OpenTodoWidget/TodayWidget.swift` (the List widget: `WidgetListContent`, its entity query with the app's lists, sizes and +), `OpenTodo/WidgetPublication.swift` (`Upcoming`, `addLink`, the lists' choices), `OpenTodo/AppModel.swift` (`opentodo://add?list=`), four phrases in `Shared/Localizable.xcstrings`.
- Web: `lib/shellActions.ts` reads `list` with `add`; `app/QuickAddSheet.tsx` takes that list's defaults for an opening from outside.
- Docs: the widgets section of `docs/ios-app.md`. Changelog fragment.

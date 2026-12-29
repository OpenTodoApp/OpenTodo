## Why

On Android every widget's "+" opens the same quick add, with no date or project (#3644): adding from the Today widget needs Today set by hand. The iPhone's List widget already opens quick add on its list (`opentodo://add?list=today`), and the web app reads `/?add=&list=<list>` since then.

## What Changes

- The Today, Upcoming, Inbox and Project widgets' "+" on Android open `/?add=&list=today` (`upcoming`, `inbox`, `project:<id>`). A Project widget showing a saved view, and the Quick add widget, keep the plain `/?add=`.
- With native screens on, the native sheet opens on that list's route (`/today`, `/upcoming`, `/inbox`, `/project/<id>`) instead of the screen on top, so it starts with that list's date or project. With native screens off, the web app's sheet reads `list` as it already does for the iPhone.

## Capabilities

### Modified Capabilities
- `native-shells`: a widget's "+" opens quick add on the widget's list.

## Impact

`mobile/android/.../Widgets.kt` (`WidgetStore.addPath`, `addRoute`), `MainActivity.kt`, `frame/Frame.kt`, a JVM test. No web, server, op or sync change.

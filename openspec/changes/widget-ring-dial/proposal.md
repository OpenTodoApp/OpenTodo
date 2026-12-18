## Why

The widgets show the right tasks but look like a plain list, and the iPhone has only a medium Today widget, nothing for the Lock Screen, and a bare text complication on the Apple Watch. The maintainer wants widgets that are beautiful, useful at a glance and a little experimental. In the clickable prototype (three variants, Luce and Notte) the maintainer chose "B, with the Dial on the Watch".

## What Changes

- The Today widget on the iPhone comes in three sizes and shows the day as a ring that closes as tasks are completed: small (the ring with what is left, the next task under it), medium (the ring with done of all, the next task with its time, the minutes to it and a Done button), large (the ring, today's rows with their circles, Add task).
- The Android Today widget gets the same ring in its header and, when it is two rows high, the medium layout with the next task and Done.
- New Lock Screen widgets on the iPhone draw the day as a dial: the tasks with a time as dots on a clock face, the hands at the current time, the next task filled and the minutes to it; a rectangular one with the next task over a line of the day; an inline one with the minutes and the title.
- The Apple Watch complication becomes the same dial (circular, rectangular, inline and corner).
- Every widget keeps its rules: data only from the web app's publication, counts only while locked, completion only through the web app's own operations.

Out of scope: new data in the bridge contract (the ring uses the Completed widget's `today` count, already published), Wear OS (dropped from the native plan), interactive complications on the watch. Advances ROADMAP "ios-shell" (the Today widget) and "apple-shortcuts" (iOS widgets).

## Capabilities

### Modified Capabilities

- `native-shells`: adds "The Today widget's ring" and "Lock Screen widgets on the iPhone".
- `native-surfaces`: adds "The watch complication as a dial".

## Impact

`mobile/ios/OpenTodoWidget/TodayWidget.swift`, `mobile/ios/OpenTodoWatchWidget/TodayComplication.swift`, `mobile/ios/Shared/Watch/WatchModel.swift` (an optional `time` per row), `mobile/ios/OpenTodo/WatchLink.swift`, the Android Today widget (`Widgets.kt`, its layouts and drawables). No change to the op log, the server, the web app or the bridge schema.

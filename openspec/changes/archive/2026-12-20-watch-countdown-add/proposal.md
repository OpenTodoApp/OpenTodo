## Why

On a real Apple Watch the round Today complication drew a 12-hour dial with hands. In a small slot it read as a second clock, too small to see the dots, and it repeated what the watch face already shows. The maintainer wants a complication worth a slot, and asked for a small one that adds a task by voice. In the prototype (variants A minutes, B count, C both, D add) the maintainer chose "Add + Today A", with only a number in the slot.

## What Changes

- The round Today complication shows one number in a ring: the minutes to the next task while it is within the hour (the ring closes as it nears), otherwise the number of tasks left today in the day's ring, and a tick once nothing is left. No hands and no words.
- A second complication, **Add task**, round or corner: a + that opens the watch app on a new task; one tap on the large button takes it by dictation, scribble or keyboard, and the phone reads it as quick add does (day and time included).
- The rectangular, inline and corner Today complications stay as they are.

Out of scope: places in quick add (quick add reads no location on any device: a separate change), interactive complications, the iPhone Lock Screen dial (unchanged). Advances ROADMAP "watch-companion-ios".

## Capabilities

### Modified Capabilities

- `native-surfaces`: "The watch complication as a dial" becomes "The watch complications".

## Impact

`mobile/ios/OpenTodoWatchWidget/TodayComplication.swift` (the round view, the Add widget, a widget bundle), `mobile/ios/OpenTodoWatch/OpenTodoWatchApp.swift` (opens on a new task from `opentodo://add`), `mobile/ios/Shared/Watch/DayDial.swift` (the countdown), the watch app's URL scheme, one new string. No change to the op log, the server, the web app or the bridge.

## Context

The emulator test of the Project widget's picker (API 34) shows the title change; the reporter's Pixel (Android 17, Pixel and Octopi launchers) does not, and the Today widget's header has the same symptom. The list, drawn by its own factory, follows. The header is set by `updateAppWidget` while the sheet is still over the home screen.

## Decisions

- D1: redraw after the sheet. When a sheet that changed something is destroyed, every widget is drawn again 400 ms later on the main thread with the application context. It costs one extra draw per change and cannot show anything older. It does not claim to be the cause; the reporter is asked to try it.
- D2: TickTick's spelling. "every (week|month) N (days|times)" is the same target as "N days a week"; the limits stay 7 a week and 31 a month. "null" in Quote is TickTick's empty value.

## Risks

- If the cause is elsewhere, the redraw changes nothing; #3304 stays open until the reporter confirms.

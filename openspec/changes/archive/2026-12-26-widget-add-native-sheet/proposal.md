# Widget "+" opens the native sheet

A widget's "+" opens the non-native composer with the non-native Inbox behind it, even with native screens on (#3643). The shortcut and tile already open the native sheet (#3596); every widget "+" opens the same `opentodo-open:/?add=` address, so it should too.

The cold start draws placeholder chrome (`shown`, no `addTask`) before the page sends its own. The outside-add decision read that placeholder as the page's answer and fell back to the web sheet on `ready`, before the first real `chrome` arrived.

## What changes

- The frame tracks whether the web app's first `chrome` arrived and waits for it while hosted; the cold start's placeholder no longer decides.

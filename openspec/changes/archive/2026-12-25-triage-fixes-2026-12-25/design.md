## Decisions

- D1: count words. A vocabulary's `countWords` maps two to twelve (two to ten in Polish and Russian) to their number, read by `countAt` after the number and the "one" words, so every phrase that takes a count takes them ("in two weeks", "every three days", "remind me two hours before"). Latvian and Turkish have none yet: their counts inflect, or "on" (ten) is too common a word. A count word with no unit after it stays in the title.
- D2: Someday's Clear calls `unparkWithUndo`, the step Bring back takes, so Undo puts the task back in Someday.
- D3: outside adds on Android. `opentodo-open:/?add=` asks the frame first. With native screens on it waits for the web app's `ready` and its first `chrome`; the native sheet opens where `addTask` is true, otherwise the web app's own sheet through the `open-quick-add` intent. With native screens off, or a page that is not the web app on a warm start, the address loads as before.
- D4: reusable lists. Only the web sheet suggests ticked items (reusable-suggest-sheet), so `addTask` is false on a reusable list and the + of either native frame opens it.
- D5: the panel follows after the paint. `useSidePanel` docks the cursor's task in a timer after the next animation frame and cancels it when the cursor moves on, so the move's paint holds only the two rows; the panel shows the task the cursor stops on.

## Risks

- D3 cannot be tried without a device here; the Android build runs in CI. On a web app older than the frame's `chrome` event the web sheet opens, as today.

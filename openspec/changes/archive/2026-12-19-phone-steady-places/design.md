# Design

## D1. The add button on Habits adds a habit

The round button is the screen's one add (as on Notes, notes-home): on the Habits list it opens the New habit form, and the header's **+** is dropped on the phone. Opening quick add for a task there was the other choice; a habit is what a person adds on that screen, and a task can still be added from any list. A habit's own page keeps no button, as a note's page has none.

`offersQuickAdd` returns true for `/habits` without an id. The shell's `AddButton` takes the screen's kind (`task`, `note`, `habit`) for its label and action; the native frames get `addTask: false` there, so their button sends `open-quick-add` back, and the shell's handler opens the habit form.

## D2. The tiles first

Notes, Habits and Calendar move above the project cards. The person asked for them pinned at the bottom; a pinned row over a scrolling list costs a row of height on every scroll position and sits under the tab bar's fade, while the top of the page is just as fixed and costs nothing. Same proposal stories as calm-mobile (`Proposals/calm-mobile`, variant "riquadri", where the prototype had the tiles on top). Interface budget: the tiles are content, not chrome; no new chrome row, no shortcut.

No data model impact; no dependency.

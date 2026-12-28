# Next-action choices are readable and discoverable

In the weekly review's project walk, "Add a next action" can list the project's open tasks, but long titles are cut to one line in a narrow list with no way to read them, and nothing says ↓ opens the list on a computer (#3837). The field looks like it only accepts new text.

## What changes

- The empty next-action field lists the project's open tasks as it gets focus, with none chosen — what a touch screen already did, now on a computer too. Enter alone still adds what was typed; Esc closes the list.
- A listed task's title wraps whole in its row instead of truncating, so tasks with similar beginnings can be told apart. No native `title` tooltip: the design system keeps cut text in its own Tooltip, and a tabbable cut title inside a listbox would break the combobox pattern.

Out of scope: the reusable list's ticked suggestions keep their one-line rows; no new text, so no new translations; no op, route or data change. ROADMAP.md: none (a fix from an issue).

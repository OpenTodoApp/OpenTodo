# Design

## D1 The Notes group (proposal A)

Proposals/project-notes-together drew three alternatives: A a Notes group under the tasks, B one folded "1 note" line above them (as Linked references), C only counts in the header. A was chosen: B hides the note, which is the problem the user reported, and C still needs a second page. The group uses the list's group header (`ListGroupHeader`, docs/design-patterns.md "Group headers") with the count, and the Notes page's own row (`NoteRow`), so a note looks the same in both places. It sits after the tasks, the completed rows and Add section, so the task list stays whole above it, and is not drawn on Board, Timeline or Calendar layouts, which have their own shapes.

The rows are the project's standalone notes that are not deleted or shelved (notes-shelve), most recently changed first, at most 5 with "Show all n" opening Notes narrowed to the project. A row opens the note. Its trailing action is the Notes page's row menu: Pin, and for whoever may edit tasks in the project Make task (note-tasks: the note stays, the task links back), Turn into task and Delete; on a pointer device it reveals on hover or focus like other row actions. A separate Make task icon was tried and dropped in review: its check-circle reads as "done" next to a note, and the menu keeps both screens alike. The header's New note creates a note in the project and opens it.

## D2 Loading

The project page is in the first load; the notes table is not (lib/noteRows is imported only by lazy chunks). The group is a lazy chunk fetched on a project page, which renders nothing until the notes are read, so the first-load budget is unchanged and nothing shifts while the page paints (the group is below the tasks).

## D3 Back to the tasks

On Notes, when the search field holds exactly one project chip (`in:`) and no other project chip, a line under the field reads "n open tasks" with the project's mark and opens the project's page. It counts the project's open tasks in this workspace from the tasks already loaded on Notes; with none it is not drawn.

## Data, budget

No data model change, no op field. Interface budget: no new chrome above a list's first item (the group is below the tasks; the Notes line is under the search field, which already counts as chrome only on Notes, where the list's first item follows it: chrome rows stay at 2 on Notes because the line replaces nothing above the field and only shows in a narrowed list). No new shortcut. Patterns used: group headers, note rows, hover-reveal row actions.

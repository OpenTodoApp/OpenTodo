# Design

## Removing a line for a task trashed in the app

`patchNote` already walks every task line of a note it looks at, and `planWhole` looks at every note holding a task whose row changed in the app. A line whose task was live at the last sync (`base`) and is trashed or gone in the app now is cut from the note with its line end; nothing else in the note moves. Only that transition counts, so lines of tasks trashed before (by the app before this change, or by the vault itself when their line vanished, kept in `State.Gone`) are never cut: a line that comes back still restores its task. When the note was edited too, `mergeTask` already writes the line to `.opentodo/conflicts/<note>` ("trashed in the app") before the plan runs. The task's subtasks trashed with it lose their lines the same way; text under a line stays. A held or unread note keeps its base for those tasks, so the line goes on the sync that reads it. The note is backed up before its first write as for any change.

A task restored from the Trash has no line any more and is open, so `wholeAdds` puts it in `OpenTodo.md` as for any task made in the app.

## The brake

After the pull the engine counts the printed lines whose task is live in `base` and not in `app` (`appTrashedLines`). `TrashError` gains `Lines`; the sync stops when tasks to trash plus lines to cut pass `MaxTrash` without `AllowTrash`. A dry run warns the same way. The CLI and plugin say which of the two it is.

## The hold

`halfSaved` holds a file cut short of what the last sync wrote. A whole vault keeps no prefix hashes of the notes (they are the person's, and the state would hold one hash per line of the vault), so `cutShort` falls back to "shorter and not ending in a line break", which every Obsidian note without a final newline matches after any deletion. Obsidian saves notes in one write; the two-step save the hold guards against shows as an empty file, which stays held. In a whole vault only empty notes are held.

## Size

The plugin bundle was at its 400 KB budget to the byte; this adds 3.9 KB (two strings in each of nine locales, the brake count and the line cut). The budget goes to 408 KB, leaving about 4 KB; how to make room for more languages (the Catalan change) stays the maintainers' choice.

Data model: none. Image size and memory: unchanged.

# Design

## D1. A personal `resurface` entity keyed by the note's id

One row per note the person has decided on in Resurface, entity id = the note's id. Fields: `next_day` (YYYY-MM-DD, the logical day it is due again), `step` (0 to 3, the position in the intervals 3, 7, 30, 90 days) and `seen_day` (the logical day of the last decision, which counts it in today's few). Like `review` and `project_prefs` it falls in the scope resolver's default branch, the author's personal scope, so it syncs to the person's own devices only, even for a note in a shared project. It is not content (no encryption), and converges by last-writer-wins per field. A note without a row has never come back.

Rejected: a field on `note` (shared with every member of a shared project), and one JSON map in `user_prefs` (one register for every note: two devices deciding on two notes would lose one).

## D2. The queue

Eligible: standalone notes, not deleted, not shelved, not templates, not daily notes, that the person can see. A note is **due** when its row's `next_day` is today or earlier, or, without a row, when it last changed before today. The queue orders notes without a row that changed yesterday first, then the rest by due day (a row's `next_day`, or the day the note last changed), oldest first. A note decided today (`seen_day` = today) is out of today's queue.

Today's few: the first `notes_per_day − decided today` notes of the queue. The sidebar's dot shows while that is more than zero. The weekly review's Notes step lists every due note not decided today, without the cap.

Pure functions in `lib/resurface.ts`, over local rows; offline as everything else.

## D3. The actions are one batch each

- Keep: the row's `step` + 1 (at most 3) and `next_day` = today + the interval of the new step; `seen_day` = today. The first Keep brings it back in 3 days. The Undo notice reads "Back in {n} days".
- Make task: the changes of `planMakeTask` (note-tasks) and the row as for Keep, in one batch.
- Shelve: `note.shelved_at` (notes-shelve) and `seen_day` = today, in one batch.

Each is one Undo entry (lib/undo `applyBatch`), so Ctrl/Cmd+Z and the toast's Undo put the note back in the queue.

## D4. The screen

Route `/notes/resurface` (view `resurface`). The note at the prose measure, its age ("8 months ago"), project and labels in the meta line above, the rendered note below; a click on the note opens it in the note editor (the panel on a computer, the page on a phone). The counter ("2 of 5") is the header's meta. Three buttons under the note: Keep (primary), Make task, Shelve, with their keys (D5) in the tooltips. The next note swaps in; with motion it fades in over the ui duration. When the queue is empty: EmptyState "Done for today" with Back to notes.

Phone: a bottom bar of the three buttons (48 px). Swipes use `rowSwipe.beginSwipe` on the note: right past the commit distance keeps, left shelves; the action's word shows under the moving note.

## D5. Keys

Declared in `lib/shortcuts.ts`, scope view `notes` (only while Resurface is open): `→` Keep, `t` Make task, `e` Shelve (the Notes page's Shelve key), `Enter` open the note, `Escape` back to notes. `g b` opens Resurface (global). Every key shows in tooltips and the cheat sheet.

## D6. Setting

`user_prefs.notes_per_day`, a number, default 5. 0 is Off: no sidebar row dot, the Notes step reads done and says Resurface is off, and the screen says it is off with a link to the setting. A value outside 1 to 20 reads as 5 and is kept. In Settings → General → Notes, a select: Off, 3, 5, 10, 20.

## D7. Weekly review

A step `notes` after `sweep` in Get clear, titled "Notes". Done when no note is due. It embeds the Resurface card (the same component, without the page) over every due note not decided today.

The export carries the rows; an import leaves them out, and notes then come back as if never decided on.

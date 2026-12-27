# Design

## D1. Data model: two additive fields, the name is content

`task.waiting_on` (kString, default `""`, **content**: encrypted with the title for an account with end-to-end encryption) holds the name as typed, trimmed, at most 80 characters. `task.waiting_since` (kDate, default `null`, not content) is the local day it was set. Both are plain last-writer-wins fields, so concurrent edits converge without repair; offline they apply locally first like every write. No server check: a name is not an account, and the server cannot read it under encryption. Old clients ignore both fields and never clear them.

The name is never a member id and is never sent anywhere but the user's own server. An unreadable encrypted name (a device without the key) reads as no name.

## D2. Where it is set: inside Assignee (variant C)

Prototype canvas "Persone fuori dall'app" (https://claude.ai/artifact/MUbwEs8tY6SeZRAkXtwgZG), three variants at 1280 and 390, Luce and Notte:

- **A · "Waiting on" field.** A separate field in the panel beside Assignee.
- **B · People on the task.** A "People" field with several names and a "Waiting on them" switch.
- **C · Inside Assignee** (recommended, built here): the assignee picker (design-patterns "Pickers", the Combobox) gains a group "Not in the app" with the names already used on any task, most used first, one per name whatever its case, and the Combobox's create option for a new name.

Choice: waiting for the maintainer (card in the project thread, 2026-12-27); C is built as the recommended one. Rules for C:

- Picking an outside name writes `waiting_on`, `waiting_since` (today, or kept when the same name is picked again) and clears `assignee_id` and `co_assignees` in one step of undo history.
- Every write of the task's people (a member, Unassigned, the editor's Clear, the personal "Show in Assigned to me") clears `waiting_on` and `waiting_since` in the same step.
- A rotating task offers no outside names.
- A personal project (only the user): the Add menu offers "Waiting on someone", which opens the Assignee editor with the switch and, under "Waiting on", the outside names only.

## D3. How it reads

- Rows: desktop rows put a person outline, the name and the time ("Marco · 3d", "Marco · today") where the assignee chip stands; phone rows and native rows get the fact `waiting` after the deadline, with the same words and a screen-reader label "Waiting on Marco for 3 days". Show on rows' Assignee hides it. "3d" is the deadline countdown's unit. The tone stays muted: waiting is not late (the prototype's amber was dropped to keep the row's tones, and the deadline already uses the hourglass).
- Task panel: the Who line's assignee part reads "waiting on Marco · 3d", next to "waits for …" of a blocked task.
- Waiting: a task with an outside name and no members is waiting and is not actionable (no next action, not in Next). Waiting groups it under the name (one group per name whatever its case), sorted with the members' groups by name, before "Blocked by another task". The Go digest counts a project as planned when it has an actionable or a waiting task, so its result does not change.

Native shells: the fact reaches Android and iOS rows through the existing contract (`ShellRowFact.kind` "waiting", drawn as text); no Swift or Kotlin change.

Interface budget: no new row of chrome, no new task property (the person stays the one Assignee property), no new shortcut, one new Add menu entry in personal projects.

## D4. Image size and memory

No dependency. One short string and one date per task that uses it; the picker reads the names only while it is open.

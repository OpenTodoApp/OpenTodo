## ADDED Requirements

### Requirement: Making a task from a note
The user SHALL make a task from a standalone note and keep the note: Make task creates one task with the note's title (an untitled note's first line, else "Untitled note"), project and labels, an empty description, and the origin `{kind: "note", id: <the note's id>, title: <that title>}`, in one batch with one Undo. The note SHALL be unchanged. Make task SHALL be offered in the note's menu wherever it shows (List rows, Stream entries, the open note), in the Stream's row actions, and on `t` for the focused note, and SHALL be offered to no viewer. It SHALL work offline as a local batch. Turn into task SHALL keep its behaviour.

#### Scenario: Task made, note kept
- **WHEN** the user chooses Make task on the note "Kitchen plan" in "Home" with the label "errand"
- **THEN** a task "Kitchen plan" is in "Home" with the label "errand" and a chip reading "Kitchen plan", the note is unchanged, and Undo removes the task

#### Scenario: Untitled note
- **WHEN** the user presses `t` on the focused Stream entry of an untitled note starting "Call the plumber about the boiler"
- **THEN** a task "Call the plumber about the boiler" is made and the note stays in the Stream

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens that project's note
- **THEN** neither the menu nor the row actions offer Make task, and `t` does nothing

### Requirement: Tasks from this note
An open standalone note SHALL list, under its text and links, the tasks whose origin is that note, under the heading "Tasks from this note" (without a count): open tasks first in their usual order, then done ones, as compact task rows that can be ticked and opened. With no such task the group SHALL not be drawn. The list SHALL be computed on the device and update live.

#### Scenario: Two tasks made
- **WHEN** the user made two tasks from the note "Kitchen plan" and ticked one of them
- **THEN** the open note shows "Tasks from this note" with the open task first and the done one after it

#### Scenario: None
- **WHEN** no task was made from the open note
- **THEN** no "Tasks from this note" heading is drawn

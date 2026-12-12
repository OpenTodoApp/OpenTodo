# note-to-plan Specification

## Purpose
A note that holds a plan becomes a project in one step, and the two stay linked.

## Requirements

### Requirement: Making a project from a note
A standalone note open for editing that has at least one top-level list line not yet linked to a task SHALL offer Make a project in the `/` menu and in the touch toolbar's More menu. It SHALL create a project named after the note whose description links to the note; each heading with turned lines under it SHALL become a section in note order; each top-level line of a bullet, ordered or check list SHALL become a task, parsed like quick add, in the section of the nearest heading above it, or without a section before the first heading. A ticked line SHALL make a completed task. Nested lines, paragraphs and lines already linked to a task SHALL stay unchanged. At most 100 lines SHALL be turned at once, and the notice SHALL say so when more were left. Task notes SHALL NOT offer it.

#### Scenario: Headings and lists
- **WHEN** Ada chooses Make a project in the note "Bathroom refresh" with the heading "Before the plumber" over three list lines and "Painting" over two
- **THEN** a project "Bathroom refresh" exists with the sections "Before the plumber" and "Painting" holding three and two tasks

#### Scenario: Nested lines stay
- **WHEN** a list line has a nested line under it
- **THEN** only the top-level line becomes a task and the nested line stays text

### Requirement: Note and project stay linked
Each turned line SHALL become a live task link with its circle, every task SHALL have the note as its origin, and ticking either SHALL show both done. Running Make a project again SHALL NOT turn lines that are already tasks.

#### Scenario: Tick in the project
- **WHEN** Ada completes "Order grout" in the project
- **THEN** its line in the note shows a ticked circle

### Requirement: One undo
Undo right after Make a project SHALL trash the project with its sections and tasks and restore the lines as they were, offline as online.

#### Scenario: Undo
- **WHEN** Ada presses Ctrl+Z right after
- **THEN** the project is in the trash and the note's lines are plain list lines again

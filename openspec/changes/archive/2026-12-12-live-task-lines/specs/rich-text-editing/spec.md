## ADDED Requirements

### Requirement: Task lines
A paragraph whose only content is a link to a task SHALL read as a task line, in the editor and in rendered Markdown: the task's circle at the line's start in place of the link's icon, then the task's current title. Activating the circle SHALL complete the task, or reopen it when done, with the same feedback and Undo as ticking the task's row, and SHALL not move the caret. The line SHALL read the task's done state live, so completing the task anywhere ticks the line. The circle SHALL be a button named "Complete {title}" or "Reopen {title}" with its pressed state, a 44 px target on touch. Any other content in the paragraph SHALL make it an ordinary line with a link. A link to a habit SHALL keep its own mark and no circle.

#### Scenario: Tick from the note
- **WHEN** the user clicks the circle of the line "Send agenda" in a meeting note
- **THEN** the task "Send agenda" is completed, the line reads done, and Undo reopens it

#### Scenario: Tick from the Stream
- **WHEN** the user clicks the circle of a task line in a Stream entry
- **THEN** the task is completed and the note does not open

#### Scenario: Completed elsewhere
- **WHEN** "Send agenda" is completed from Today on another device and this one syncs
- **THEN** the line in the note reads done without a write to the note

#### Scenario: Typing beside the link
- **WHEN** the user types "by Friday" after the link on a task line
- **THEN** the line shows the link with its icon and no circle

## ADDED Requirements

### Requirement: Completion metadata
Completed tasks SHALL show and allow editing **Release** (boolean, default false), **Completion method** (single select: 修改完成, 不是问题, 暂不处理, 无法复现, 重复问题, 其他) and **Completion note**. The three fields SHALL be hidden and not editable on open tasks, while stored values are retained across reopening.

#### Scenario: Empty method saved
- **WHEN** a completed task's completion method is left unselected and saved
- **THEN** the stored completion method becomes **修改完成**.

#### Scenario: Non-default method without note
- **WHEN** a user selects a method other than **修改完成** and leaves the completion note empty
- **THEN** saving is blocked with a prompt to enter the note.

### Requirement: Completed list columns and filters
The Completed list SHALL show **Completion method** as a column and SHALL offer **Release** as a toggleable column. Completed display options SHALL allow filtering by one or more completion methods and by release state, and those filters SHALL combine.

#### Scenario: Filter by methods
- **WHEN** the user filters Completed by **暂不处理** and **不是问题**
- **THEN** completed tasks with either method are listed, and adding a release filter narrows them further.

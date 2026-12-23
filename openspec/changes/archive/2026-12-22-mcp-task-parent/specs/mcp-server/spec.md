## ADDED Requirements

### Requirement: Change a task's parent through MCP

Each `update_tasks` item SHALL accept a non-empty task ID as `parent_id` to set or replace the parent, or `null` to detach. Omission SHALL preserve the parent. Project and section SHALL stay unchanged. Offline devices SHALL converge at next sync by last writer wins on the parent field.

#### Scenario: Reject an unavailable parent
- **WHEN** a parent is missing, deleted or inaccessible
- **THEN** the whole call fails with `not_found` and nothing changes

#### Scenario: Reject invalid parents
- **WHEN** a parent value is invalid, points outside the project or creates a cycle
- **THEN** the whole call fails with `-32602` and nothing changes

#### Scenario: Nest an existing task
- **WHEN** an assistant sets the parent of “Book hotel” to “Plan trip” in the same project
- **THEN** the original task appears under “Plan trip” with its section unchanged

#### Scenario: Reverse the relationship
- **WHEN** one call puts “Plan trip” under “Book hotel” and clears the parent of “Book hotel”
- **THEN** “Book hotel” is top level and “Plan trip” is its subtask, regardless of item order

#### Scenario: Reject a cycle across edits
- **WHEN** a single call makes two tasks each other's parent
- **THEN** the call fails with invalid arguments and neither task changes

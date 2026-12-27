## MODIFIED Requirements

### Requirement: Rule validation
The sync and API write paths SHALL accept a `trigger` only when it is an object with a `kind` from the closed set `task.created`, `task.completed`, `task.reopened`, `label.added`, `label.removed`, `assigned.to_me`, `task.moved`, `task.changed`, `due.reached`, `overdue`, `schedule`, `manual`, `webhook`, `note.created`, `note.edited`, `note.label.added`, with exactly the members that kind takes: `label.added`, `label.removed` and `note.label.added` a `label_id`; `manual` an optional `on` of `"task"` (the default when absent) or `"note"`; `task.moved` a `project_id` and an optional `section_id`; `task.changed` a `fields` list of 1 to 7 distinct names from `due`, `deadline`, `start`, `project`, `section`, `priority` and `assignee`; `schedule` an `at` (`HH:MM`, whole minutes) and exactly one of `weekdays` (a non-empty list of 1 to 7, Monday first) or `month_days` (a non-empty list of distinct days from 1 to 31 and `"last"`); every other kind no further member. A `condition` SHALL be `null` or an object of at most one predicate per key from the closed set in "Conditions", each with values of the stated shape; for a note trigger (`note.created`, `note.edited`, `note.label.added`, or `manual` with `on: "note"`) only the `project` and `labels` predicates SHALL be accepted, read from the note's project and labels. A note trigger SHALL be accepted only with `steps`, never with `actions`, which act on tasks. `actions` SHALL be an object with at least one key from the closed set in "Actions" and no other key, with enumerations and bounds as stated there, or `null` when `steps` is a list. `steps` SHALL be `null` or a list valid by `routines` "Routine steps" and "Step types": known kinds, unique ids, references only to visible outputs, accepted types, at most 20 steps and 32 KB. The sync path checks shape only; the API additionally resolves every id (labels and projects exist and are not deleted, a section belongs to its project, a webhook belongs to the user, the project of a project action is not shared), the same for every id inside `steps`, and reports unavailable steps as warnings (`routines` "Step availability"). Anything else SHALL be refused as invalid and change nothing.

#### Scenario: Webhook trigger
- **WHEN** a client submits `trigger: {kind: "webhook"}`
- **THEN** the rule is saved; and `trigger: {kind: "webhook", on: "note"}` is rejected as invalid

#### Scenario: Unknown trigger kind
- **WHEN** a client submits `trigger: {kind: "task.starred"}`
- **THEN** the write is rejected as invalid and the rule is unchanged

#### Scenario: Schedule with no weekday
- **WHEN** a client submits `trigger: {kind: "schedule", at: "18:00", weekdays: []}` or `at: "6pm"`
- **THEN** the write is rejected as invalid

#### Scenario: Empty actions
- **WHEN** a client submits `actions: {}` or `actions: {colour: "red"}`
- **THEN** the write is rejected as invalid

#### Scenario: Days of the month
- **WHEN** a client submits `trigger: {kind: "schedule", at: "09:00", month_days: [1, 15]}` or `month_days: ["last"]`
- **THEN** the rule is saved; and `month_days: [0]`, `month_days: []`, `month_days: [1, 1]` or both `weekdays` and `month_days` are rejected as invalid

#### Scenario: Unknown label through the API
- **WHEN** a script PATCHes `actions: {add_labels: ["<deleted label id>"]}` on `/api/v1/rules/{id}`
- **THEN** the response is 400 `invalid_input` naming the id and nothing is written

#### Scenario: Project action on a shared project
- **WHEN** a script POSTs a rule whose actions move tasks into a project shared with other accounts
- **THEN** the response is 400 `invalid_input` saying rules act only on personal projects, and nothing is written

#### Scenario: Manual trigger
- **WHEN** a client submits `trigger: {kind: "manual"}`
- **THEN** the rule is saved and fires only when run by hand

#### Scenario: Neither actions nor steps
- **WHEN** a client submits a rule with `actions: null` and `steps: null`
- **THEN** the write is rejected as invalid

#### Scenario: Note trigger with a task condition
- **WHEN** a client submits `trigger: {kind: "note.created"}` with `condition: {priority: {in: [1]}}`
- **THEN** the write is rejected as invalid naming `condition.priority`

#### Scenario: Note trigger with actions
- **WHEN** a client submits `trigger: {kind: "note.label.added", label_id: "<todo>"}` with `actions: {priority: 1}` and `steps: null`
- **THEN** the write is rejected as invalid, saying a note trigger needs steps

#### Scenario: Manual on a note
- **WHEN** a client submits `trigger: {kind: "manual", on: "note"}` with valid steps, and an older client reads the routine
- **THEN** the routine is saved, and the older client lists it as "Made with a newer version" and leaves its trigger unchanged

#### Scenario: Task changed without fields
- **WHEN** a client submits `trigger: {kind: "task.changed"}`, `fields: []` or `fields: ["title"]`
- **THEN** the write is rejected as invalid and the rule is unchanged

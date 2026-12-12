## ADDED Requirements

### Requirement: Routines while a project is kept away
While any project of the account is kept away, an AI assistant SHALL NOT create, change, turn on or run a routine, a test run included: each SHALL fail with the tool error `unavailable` and change nothing. Turning one off and trashing one SHALL stay allowed. A kept-away project's routines SHALL be left out of every routine tool and resource, and run records SHALL show assistants counts and codes only, never the items a run went over.

#### Scenario: Routine changes refused while a project is kept away
- **WHEN** "Health" is kept away and an allowed assistant calls `create_routine`, `update_routine`, `run_routine` with `test: true` and `set_routine_enabled` with `enabled: true`
- **THEN** each answers the tool error `unavailable`, and no routine is created, changed, turned on or run

#### Scenario: Turning off stays open
- **WHEN** "Health" is kept away and the assistant turns its own routine off, then trashes it
- **THEN** both succeed

#### Scenario: A kept-away project's routine is hidden
- **WHEN** "Health" has the routine "Health review" and is kept away
- **THEN** `list_routines` leaves it out and `get_routine` naming it answers `not_found`

#### Scenario: Run records without item ids
- **WHEN** a routine ran over a task of "Health" before it was kept away, and the assistant then calls `list_routine_runs` and `get_routine_run`
- **THEN** both answer the run's outcome and counts, and neither names the task, its changes or a proposal

#### Scenario: Offline and convergence
- **WHEN** a phone offline edits a routine and syncs while "Health" is kept away
- **THEN** the edit converges as any op does, because the rule applies only to assistant tools

## MODIFIED Requirements

### Requirement: Time entry write tools
`start_timer` SHALL start a running time entry on a task for the token's user with device `agent:<token-id>`. When another entry of the user runs, it SHALL be refused with the tool error `timer_running` (naming the running entry's task when the caller may read it) unless the call carries `stop_running: true`, in which case the running entry ends at the new start in the same batch. `stop_timer` SHALL stop the user's running entry, or answer `not_found`. `log_time` SHALL write closed entries whose end is after the start, at most 24 hours long and not in the future. `update_time_entries` SHALL change `started_at`, `ended_at` or `note` of entries the same token created and SHALL refuse others with `not_permitted`. No tool SHALL delete an entry. Viewers of a shared project SHALL get `forbidden`. The entries SHALL converge with device edits under `time-tracking` "One running entry per user".

#### Scenario: Log a Pomodoro worked beside the person
- **WHEN** an allowed assistant calls `log_time` with a 25 minute entry on "Write the report" from 09:00 to 09:25
- **THEN** the task's Time entries show the entry on every device after sync, labelled as added by the AI assistant

#### Scenario: The person's timer is running
- **WHEN** the person runs a Focus session on task A and an assistant calls `start_timer` for task B without `stop_running`
- **THEN** the result is the tool error `timer_running` naming task A and the person's entry keeps running

#### Scenario: Explicit takeover
- **WHEN** the assistant calls `start_timer` for task B with `stop_running: true`
- **THEN** A's entry ends at B's start, B's entry runs, and the Focus screen on the person's device shows the session as stopped elsewhere after sync

#### Scenario: Editing the person's entry
- **WHEN** an assistant calls `update_time_entries` on an entry the person tracked in the app
- **THEN** the result is the tool error `not_permitted` and the entry is unchanged

#### Scenario: Invalid range
- **WHEN** an assistant calls `log_time` with an end before the start or a 30 hour entry
- **THEN** the response is a `-32602` error naming the fields and nothing is written

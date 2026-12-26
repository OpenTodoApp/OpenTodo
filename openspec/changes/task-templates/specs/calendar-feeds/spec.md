## MODIFIED Requirements

### Requirement: Feed content
`GET /feeds/{secret}/tasks.ics` SHALL answer `text/calendar` with one `VEVENT` per open, non-trashed task that is not templated (`task-templates` "A task can be a template") and that the user can see (own and shared projects, not archived) whose due date lies from 30 days before to 365 days after the request day. Completed, trashed, templated and undated tasks SHALL NOT appear. The feed SHALL carry a calendar name and an `ETag` for conditional requests.

#### Scenario: Completed or undated tasks
- **WHEN** a task is completed, trashed, in an archived project or has no due date
- **THEN** it does not appear in the feed

#### Scenario: Shared project task
- **WHEN** a task in a project shared with the user is due next week
- **THEN** it appears in the user's feed

#### Scenario: Conditional request
- **WHEN** a calendar app repeats the request with the `ETag` it received and nothing changed
- **THEN** the response is 304 with no body

#### Scenario: A task becomes a template
- **WHEN** a task due next week is in the feed, its parent's tree becomes a template, and a calendar app repeats the request with the `ETag` it received
- **THEN** the response is 200 with a new `ETag` and without that task, and the task is in the feed again after Stop using as template

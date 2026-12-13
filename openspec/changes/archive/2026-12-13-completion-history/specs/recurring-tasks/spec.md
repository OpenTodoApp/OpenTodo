## ADDED Requirements

### Requirement: Completion history of a repeating task
The panel and the page of a repeating task that is not a habit SHALL show, when any of its occurrences was completed, a read-only Completed section with their number and the day each was completed, newest first: the completion's own day after the user's day start, never the due date or the deadline. It SHALL list the five newest and offer Show all for the rest. Skipped occurrences and reopened ones SHALL not be listed. It SHALL read the occurrence records of the series' whole lineage on the device, so it works offline and shows a completion made on another device after sync.

#### Scenario: Newest first
- **WHEN** a weekly task was completed on 2 November, skipped on 9 November and completed on 16 November
- **THEN** its panel shows Completed 2 with 16 November above 2 November

#### Scenario: After completion
- **WHEN** a task that repeats every 3 months after completion was completed on 4 September and on 10 December
- **THEN** both days are listed

#### Scenario: Long history
- **WHEN** a task has been completed 12 times
- **THEN** the five newest days are shown with Show all (12), which shows all twelve

#### Scenario: Offline
- **WHEN** the device is offline and the user completes the task
- **THEN** the day appears at the top of the list at once

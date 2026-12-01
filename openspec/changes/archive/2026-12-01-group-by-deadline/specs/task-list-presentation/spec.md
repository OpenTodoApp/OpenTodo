## MODIFIED Requirements

### Requirement: Words for tasks that are late
The web app, the Daily check, the Today display, the weekly review and the digest SHALL NOT use the word "overdue" or its translations for the user's tasks. A group of tasks whose day has passed SHALL be called "Earlier"; a count of them "n from earlier"; a sentence about them "still open from earlier". Measurements keep their words: Statistics' "completed late" and "slipped", and the deadline countdown's "nd over". On Today grouped by deadline, the group of the day's tasks whose deadline has passed SHALL be called "Deadline passed", because Earlier is already Today's first group (OpenSpec `builtin-view-options` "What each view keeps"); every other deadline grouping calls it Earlier. The filter query keyword `overdue` and the REST API are unchanged. The one exception is the project health word Overdue (statistics "Project health"): it names the state of a project on All projects, not a group or count of the user's tasks. The words SHALL be translated in every interface language and checked by the translation check.

#### Scenario: Daily check
- **WHEN** the Daily check lists two tasks due before today
- **THEN** their group is labelled "Earlier" and nothing on the page reads "overdue"

#### Scenario: Weekly review's Look back
- **WHEN** Look back shows two tasks due before today
- **THEN** its note reads "2 from earlier" and the step reads as done once both have a new date or are completed

#### Scenario: Carry over in Close the day
- **WHEN** Carry over lists a task that was due on Monday
- **THEN** its row shows Monday's date in the danger tone and the step's text says "still open from earlier", not "overdue"

#### Scenario: Statistics keep their measurements
- **WHEN** Statistics shows "completed late 3" and "slipped 2"
- **THEN** both words are unchanged

#### Scenario: Query keyword unchanged
- **WHEN** the user enters `overdue & #Home` in the Filter view
- **THEN** the query runs as before and the results page's group labels do not read "Overdue"

#### Scenario: Project health is the exception
- **WHEN** a project has an open task due before today
- **THEN** All projects reads "Overdue · 1 late" for it, while Today, the Daily check and the weekly review still call that task's group "Earlier"

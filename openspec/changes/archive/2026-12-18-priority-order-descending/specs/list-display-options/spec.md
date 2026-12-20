## ADDED Requirements

### Requirement: Priority order starts with priority 1 first
Choosing **Priority** in Order by, from a Display options panel or with the keyboard (a project's, a label's or the Inbox's page, Today, Upcoming, a saved view or the New view page), SHALL set the direction to descending, which lists priority 1 first, together with the order. The person MAY reverse it afterwards under More options or with the keyboard, and that direction SHALL be kept as stored, also after a reload or on another device. Choosing Priority while it is already the order SHALL write nothing. The direction SHALL be the existing stored `sort_dir`, written locally first as an operation that works offline and converges per field by last-writer-wins like every display option; a direction already stored with Priority SHALL NOT be rewritten.

#### Scenario: Priority 1 first
- **WHEN** the user orders the label "errand" by Priority from its Display options
- **THEN** the priority-1 task is listed first, More options shows Descending (p1 first), and the label stores `sort_by` `priority` with `sort_dir` `desc`

#### Scenario: A reversed direction stays
- **WHEN** the user then chooses Ascending (p4 first) and later presses `r o p` on the same page
- **THEN** the list stays priority 4 first and nothing is written

#### Scenario: From the keyboard
- **WHEN** the user presses `r o p` on a saved view ordered by due date
- **THEN** the view is ordered by priority with priority 1 first and the notice reads "Order by: Priority · Descending (p1 first)"

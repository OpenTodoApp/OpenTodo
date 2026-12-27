## ADDED Requirements

### Requirement: Tasks without a date first or last in a view
A saved view's Display options SHALL offer, under More options, **No date** with "At the bottom", the default, and "At the top", stored on the view as `undated` ("first" or empty; the views API also accepts "last") and applied like on a project page (`list-display-options` "Tasks without a date first or last") to the view's order by due date, deadline or a date field and to its grouping by due date or deadline.

#### Scenario: A view with undated tasks first
- **WHEN** the view "Errands" is grouped by due date and the user picks No date → At the top
- **THEN** its "No date" group comes first, and the view's API record reads `"undated": "first"`
